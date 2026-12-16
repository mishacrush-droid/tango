# Provider-Neutral Payment Execution & Canonical Webhook Pipeline

## 1. Durable Intent & Outbox Sequence

1. **Pre-Flight Checks**: `TangoStage2ProductionService.createDurableFundingIntent` verifies:
   - `platform_controls.emergency_stop_active === false`
   - `sequestres.accepted_version !== null` and `sequestres.reconciliation_hold === false`
   - Freelancer KYC capabilities (`recheckFreelancerKycCapabilities` -> `canAcceptFunding === true`)
   - Cohort allowlist & per-transaction exposure caps (`live_max_per_tx_cents`)
2. **Single Atomic Pre-Provider DB Commit**:
   - Inserts `payment_intents`, `funding_reservations`, immutable `fee_quotes`, `hosted_return_nonces`, and `outbox_events` (`payment_intent.dispatch`).
   - Enforces canonical request fingerprint matching on `idempotency_key` (`IdempotencyConflictError` on mismatch).
3. **Out-of-Transaction Provider Dispatch**:
   - `dispatchPendingPaymentIntent` creates a `provider_attempts` row (`DISPATCH_PENDING`, `provider_reference = NULL`), invokes `ProviderNeutralPaymentAdapter.createHostedFundingAttempt` outside any DB transaction, and updates the attempt status.
   - Network timeouts record `UNKNOWN_OUTCOME`; blind retries are blocked (`UnknownOutcomeLookupRequiredError`) until `reconcileUnknownAttemptOutcome()` queries the provider by `idempotencyKey`.

## 2. Canonical Provider Events (`canonicalProviderEventSchema`)

| Canonical Event | Domain Effect | Ledger Posting |
|---|---|---|
| `payment.requires_action` / `payment.pending` / `payment.authorized` | Updates pending status; ignored (`staleIgnored: true`) if payment already `SUCCEEDED` | None |
| `payment.succeeded` (normal) | Confirms `funding_reservations`, updates `milestones.funded_cents`, transitions séquestre to `ACTIVE` | `FUNDING_CONFIRMED` |
| `payment.succeeded` (after local cancel/expiry) | Records safeguarded funds, opens `CRITICAL` `LATE_SETTLEMENT_AFTER_CANCELLATION` exception, sets `reconciliation_hold = true` | `FUNDING_CONFIRMED` (held) |
| `payment.failed` / `payment.expired` / `payment.cancelled` | Releases `funding_reservations` (`RELEASED_RESERVATION`) | None |
| `payment.chargeback` / `payment.sepa_return` | Opens `CRITICAL` `UNEXPECTED_CHARGEBACK_OR_RETURN` exception, sets `reconciliation_hold = true` | Reversal / Suspense |
| `release.succeeded` / `release.failed` / `release.returned` | Finalizes `psp_instructions` and updates `milestones.released_cents` or opens return exception | `MILESTONE_RELEASE_CONFIRMED` on success |
| `refund.succeeded` / `refund.failed` | Updates `psp_instructions` and `payments.refunded_cents` per source leg | `REFUND_CONFIRMED` on success |
| `kyc.capabilities_updated` | Updates `kyc_verifications` and propagates `kyc_restriction_hold` to freelancer's séquestres | None |

## 3. Raw-Body HMAC Verification, Key Rotation & Non-Poisoning

- **Dual-Secret Verification**: `verifyWebhookWithKeyRotation` verifies `t=<unix>,v1=<hmac>` over the exact raw request body against `PSP_WEBHOOK_SECRET` and optional `PSP_WEBHOOK_PREVIOUS_SECRET` within `PSP_WEBHOOK_TOLERANCE_SECONDS` (`300s`).
- **Non-Poisoning Rejections**: Invalid signatures or replay-window failures write `whrej_<sha256>` into `webhook_rejections` and **never** touch `webhook_inbox.event_id`, preventing attackers from pre-poisoning legitimate provider `eventId` values.
- **Unmatched Quarantine**: Validly signed webhooks whose `providerReference` has not yet appeared locally are stored in `webhook_inbox` with `processing_status = 'UNMATCHED_QUARANTINED'` and replayed automatically by the leased worker (`replayQuarantinedUnmatchedWebhooks`).
