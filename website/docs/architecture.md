# Tango Architecture — Stage 1 MVP & Stage 2 Commercial Séquestre (`R0`)

## 1. Package Boundaries & Runtime Composition

Both `apps/web` and `apps/worker` initialize via `composeRuntimeServices` (`packages/db/src/composition.ts`), which executes `getValidatedRuntimeCapabilities` (`packages/config/src/capabilities.ts`) to fail closed before binding ports or claiming jobs if any unsafe combination is configured.

1. **`@tango/config`**: Environment validation, preflight decision registry (`D-PSP-001`..`D-OPS-001`), `assertSafeRuntimeStartup`, `ObservabilityRegistry`, and recursive PII/PAN/IBAN/token/contract redaction (`redactSensitiveFields`).
2. **`@tango/domain`**: Pure deterministic domain rules:
   - Provisional pricing & `TrustTierService` (`<= 1 000 €` Free, `NEW` 4.9% min `9 €`, `PROVEN` 2.9%, `TRUSTED` 1.9% cap `990 €`).
   - State machines for `Sequestre`, `Milestone`, `Payment`, `ProviderAttempt`, `ExtendedKycStatus`, `StorageQuarantineStatus`, `Dispute`, and `AiJob`.
   - 7-role Staff RBAC (`assertStaffActionAuthorized` with 10-minute server-side MFA freshness), Maker/Checker separation (`assertMakerCheckerSeparation`), and statutory late-payment math (`calculateStatutoryLatePaymentFigures`).
3. **`@tango/ledger`**: Preserves `CHART_V1_STAGE1_MIRROR` for Stage 1 demos and adds `CHART_V2_PRODUCTION_ACCOUNTS` (11 accounts), immutable `fee_quotes`, safe integer monetary bounds, and `reconcileSettlementAgainstInternalJournals`.
4. **`@tango/payments`**: Preserves `SimulatedPspProvider` (`PAYMENTS_MODE=simulated`) while introducing `ProviderNeutralPaymentAdapter` (zero `scenario` fields), `KycProvider`, `DeterministicNeutralTestPaymentAdapter`, `GatedBlockedPaymentAdapter`, raw-body HMAC key rotation (`verifyWebhookWithKeyRotation`), and non-poisoning `computeWebhookRejectionId`.
5. **`@tango/storage`**: Unified `StorageProvider` (`LocalPrivateStorageProvider` + `S3CompatiblePrivateStorageProvider`), upload quarantine (`UPLOADED -> QUARANTINED_SCANNING -> CLEAN | REJECTED`), EICAR/PE/ELF/script detection, read-time SHA-256 tamper verification, legal-hold deletion protection, and fault-isolated `safeExtractDocumentText`.
6. **`@tango/ai`**: Strictly isolated from `@tango/ledger`, `@tango/payments`, and `node:*` (enforced by `scripts/lint.mjs`). Contains EU model allowlist, prompt-injection/PII sanitizer, Contract Radar (`>= 90%` precision on 108-contract golden corpus), deterministic-guarded Communications Engine, Scope-to-Séquestre Beta, and Design-only Acceptance Assistant Beta (`>= 85%` accuracy on 25-case golden set).
7. **`@tango/notifications`**: `LocalMailCatcherProvider`, `TransactionalEmailService` (bounce/complaint suppression list + human gate for dunning), and `GatedBlockedESignatureProvider`.
8. **`@tango/db`**: Non-destructive expand-backfill migrations (`0001_initial.sql`, `0002_stage2_expand.sql` with PL/pgSQL immutability triggers), `PostgresDistributedRateLimiter`, `TangoApplicationService` (Stage 1), and `TangoStage2ProductionService` (Stage 2).

---

## 2. Core Financial & Security Invariants

1. **Durable Intent Before Network Call**: `payment_intents`, `funding_reservations`, `fee_quotes`, `hosted_return_nonces`, and `outbox_events` commit atomically before any external PSP call; `UNKNOWN_OUTCOME` attempts block blind retries until provider lookup completes.
2. **UX-Only Hosted Return**: `/s/return/[nonce]` never credits funds or ledger balances.
3. **Atomic Webhook & Ledger Commit**: Raw-body HMAC verification runs before trusting `eventId`; invalid signatures log to `webhook_rejections` without poisoning `webhook_inbox`; domain state, balanced ledger lines, and `PROCESSED` inbox status commit in one DB transaction.
4. **PostgreSQL Trigger Immutability**: `prevent_financial_record_mutation_fn` blocks `UPDATE` on `ledger_transactions`, `ledger_entries`, and `fee_quotes`, and blocks `DELETE` on live financial rows.
5. **Reconciliation Hold & Per-Source Refunds**: Settlement variances or late settlements after local cancellation set `sequestres.reconciliation_hold = true` (blocking payouts while keeping disputes and multi-source refunds operable) until resolved via Maker/Checker-approved compensating journals.
6. **Phishing-Resistant Staff Authority & Worker Fencing**: Sensitive `/ops` mutations require fresh WebAuthn/recovery-code step-up (`<= 10 min`); background workers coordinate via `worker_leases` and monotonic `fencing_token` checks.

---

## 3. Related Stage 2 Documentation

- Decision Manifest: [`docs/release/stage-2-release-manifest.md`](./release/stage-2-release-manifest.md)
- State Transitions: [`docs/transitions.md`](./transitions.md)
- ADRs `0001`–`0005`: [`docs/adr/`](./adr/)
- Chart of Accounts & Safeguarding Diagrams: [`docs/finance/chart-of-accounts-and-fee-mappings.md`](./finance/chart-of-accounts-and-fee-mappings.md)
- Provider Events & Webhooks: [`docs/payments/provider-event-mappings-and-webhooks.md`](./payments/provider-event-mappings-and-webhooks.md)
- RGPD Data Map, DPIA & AI Governance: [`docs/privacy/data-map-dpia-retention-and-ai-governance.md`](./privacy/data-map-dpia-retention-and-ai-governance.md)
- Incident, Reconciliation & Sept 2027 PA Runbooks: [`docs/runbooks/incident-and-operations-runbooks.md`](./runbooks/incident-and-operations-runbooks.md)
- Canary Plan (`C0`–`C4`) & Unfilled Templates: [`docs/release/canary-plan-and-templates.md`](./release/canary-plan-and-templates.md)
- Stage 2 `R0` Certification Report: [`docs/release/stage-2-certification-report.md`](./release/stage-2-certification-report.md)
