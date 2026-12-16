# Stage 2 Incident, Operations, Dispute & Sept 2027 PA Discovery Runbooks

## 1. Emergency Stop Drill (`platform_controls.emergency_stop_active`)
- **Trigger**: Suspected PSP webhook key compromise, systemic settlement discrepancy, or runaway dispatch.
- **Procedure**:
  1. Sign into `/ops` and complete phishing-resistant **WebAuthn MFA Step-Up** (`10 min` freshness window).
  2. Activate **Emergency Stop** with a written justification (recorded in `privileged_audit_logs`).
  3. **Effect**: Immediately halts `createDurableFundingIntent` and `createDurableReleaseInstruction`. Dispute intake, reconciliation imports, and supervised `createMultiSourceRefundInstructions` remain operable so client funds are never trapped.
  4. Clear Emergency Stop only after `runGlobalLedgerInvariantAudit()` and reconciliation verify `0` open critical exceptions.

## 2. PSP Outage & `UNKNOWN_OUTCOME` Recovery
- **Symptoms**: Elevated `provider_attempts` in `UNKNOWN_OUTCOME` (`PROVIDER_TIMEOUT_UNKNOWN`).
- **Rule**: Never blind-retry timed-out dispatches (`UnknownOutcomeLookupRequiredError`).
- **Procedure**: Run `reconcileUnknownAttemptOutcome(attemptId)` once PSP read APIs recover; if the provider never recorded the attempt, it transitions cleanly to `FAILED` so a fresh idempotent attempt can be created.

## 3. Webhook Backlog, Key Rotation & Unmatched Quarantine
- **Forged Floods**: Verify `webhook_rejections` count in `/ops`; legitimate `webhook_inbox` rows remain unpoisoned.
- **Secret Rotation**: Deploy new secret as `PSP_WEBHOOK_SECRET` and move prior secret to `PSP_WEBHOOK_PREVIOUS_SECRET` for `24h` overlap before retiring the old key.
- **Out-of-Order Webhooks**: Inspect `UNMATCHED_QUARANTINED` count in `/ops` -> click **Rejouer Webhooks Orphelins** (or let the leased worker run `replayQuarantinedUnmatchedWebhooks()`).

## 4. Settlement Reconciliation Mismatch
- **Symptoms**: `reconciliation_runs.status = 'VARIANCE_DETECTED'`, `sequestres.reconciliation_hold = true`.
- **Procedure**:
  1. `FINANCE_OPERATOR` (Maker, stepped-up MFA) inspects `reconciliation_exceptions` (`MISSING_IN_LEDGER`, `MISSING_IN_SETTLEMENT`, `AMOUNT_VARIANCE`, `LATE_SETTLEMENT_AFTER_CANCELLATION`, `UNEXPECTED_CHARGEBACK_OR_RETURN`).
  2. Maker submits `createMakerCheckerRequest` (`POST_COMPENSATING_JOURNAL`).
  3. Distinct `FINANCE_APPROVER` (Checker, `checkerUserId !== makerUserId`, stepped-up MFA) approves via `decideMakerCheckerRequest`.
  4. Execute `resolveReconciliationExceptionWithCompensatingJournal` -> posts balanced `COMPENSATING_CORRECTION` and clears `reconciliation_hold`.

## 5. Malware Quarantine Hit, AI Outage & Data Breach
- **Malware Hit (`quarantine_status = 'REJECTED'`)**: Object remains blocked from attachment/download (`StorageQuarantineBlockedError`); notify uploader to submit a clean PDF/PNG export; never override `REJECTED` verdict.
- **AI Outage / Drift / Cost Alert (`> 1,50 €/user/month`)**: Toggle **Coupe-circuit IA** (`AI_KILL_SWITCH_ACTIVE`) in `/ops`; core Séquestre agreement, funding, delivery, ledger, and dispute flows continue with zero degradation.
- **Data Breach (RGPD Art. 33/34)**: Revoke staff sessions (`revokeAllStaffSessions`), rotate `SESSION_SECRET` / `CLIENT_TOKEN_PEPPER` / `PSP_WEBHOOK_SECRET`, preserve `privileged_audit_logs`, and notify CNIL within `72h` via DPO if personal data risk is confirmed.

## 6. PostgreSQL Backup, PITR & Restore Drill
- **Cadence**: Continuous WAL archiving (PITR) + daily encrypted logical snapshot; monthly restore drill into isolated staging verifying `applySchemaMigrations`, `runGlobalLedgerInvariantAudit()`, and `/api/ready === 200`.

## 7. Support, Human Dispute Resolution & External Mediation
- **SLAs**: Acknowledgement `<= 1 business day`; `AWAITING_INFO` evidence window `5 business days`; human analyst review target `<= 5 business days`.
- **Authority**: Only stepped-up `DISPUTE_MEDIATOR` / `FINANCE_APPROVER` staff can execute the 5 outcomes (`RESUME_DELIVERY`, `RELEASE_PRINCIPAL`, `REFUND_ALL`, `SPLIT_REFUND_RELEASE`, `CLOSE_WITHOUT_MOVEMENT`). Unresolved legal contests are referred to agreed commercial mediation or competent French courts with exported immutable audit/ledger packages.

## 8. September 2027 French E-Invoicing (`Plateforme Agréée` / Factur-X) Partner Discovery Record
- **Scope Boundary**: Stage 2 issues ordinary non-PA invoices/credit notes only once `D-INV-001` is approved (currently watermarked `DRAFT-` in `R0`). Native Factur-X / UBL / CII exchange and e-reporting are **Stage 3+ (`Sept 2027` mandate for micro-entreprises/PME issuance)**.
- **Stage 2 Readiness Actions**: `ordinary_invoices` already snapshots structured HT, VAT, TTC, credit-note `reverses_invoice_id`, and party SIRET metadata so a certified French *Plateforme Agréée (PA / PDP)* adapter can map cleanly in Stage 3 without retrofitting historical Séquestre records.
