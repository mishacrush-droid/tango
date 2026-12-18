# ADR 0002 — Production Ledger (`CHART_V2`), Immutability Triggers & Independent Reconciliation

- **Status**: Accepted (`R0` Disabled Foundation; fee collection gated on `D-FEE-001`)
- **Date**: 2026-11-12 *(Updated 2026-12-18 for 12-account `CHART_V2` & `RC-FLAT-490-HT-V1`)*
- **Deciders**: Finance Engineering, CFO / Statutory Accounting Lead

## Context

Stage 1 used a 2-account mirror chart (`CHART_V1_STAGE1_MIRROR`) to verify principal conservation in demos. Commercial Séquestre requires separated tracking of safeguarded principal holds, principal liabilities, unearned upfront client fee liabilities (`DEFERRED_CLIENT_FEE_LIABILITY`), Tango fee receivables/revenue HT, French collected VAT (`20%`), PSP processing fees, chargeback/SEPA return receivables, and suspense exceptions, plus database-enforced immutability and independent statement reconciliation.

## Decision

1. **12-Account Production Chart (`CHART_V2_PRODUCTION_ACCOUNTS`)**:
   - Defined in `packages/ledger/src/stage2-production-ledger.ts`.
   - Integer euro cents (`BIGINT` in PostgreSQL, safe integer bounds `<= 100_000_000` cents per transaction) with zero floating-point math.
   - Upfront client-borne fees sit in `DEFERRED_CLIENT_FEE_LIABILITY` upon funding (zero revenue or VAT at funding) and are recognized into `TANGO_FEE_REVENUE_HT` + `FR_VAT_COLLECTED_PAYABLE` strictly upon milestone release; refunds reverse principal and deferred client fee net of actual non-refundable PSP commission (`PSP_PROCESSING_FEE_EXPENSE`).
   - While `FEE_COLLECTION_ENABLED=false` (`D-FEE-001 = BLOCKED_DECISION`), fee quotes record `0` collected cents (`feeCollectionEnabled: false`) and forbid posting live fee revenue lines unless explicitly authorized.
2. **PostgreSQL Immutability Triggers**:
   - Migration `0002_stage2_expand.sql` installs `prevent_financial_record_mutation_fn()` blocking `UPDATE` on `ledger_transactions`, `ledger_entries`, and `fee_quotes`, and blocking `DELETE` on live financial rows (`is_live_record = TRUE` or `fee_collection_enabled = TRUE`).
   - Corrections occur exclusively via new balanced `COMPENSATING_CORRECTION` journals linked via `reverses_transaction_id`.
3. **Independent Settlement Reconciliation & Hold**:
   - `importSettlementReportAndReconcile` compares external settlement statements against internal `ledger_transactions` by `providerReference` and movement type.
   - Any variance or late settlement after cancellation opens a `reconciliation_exceptions` row and sets `sequestres.reconciliation_hold = true`, blocking payouts/completion while keeping disputes and supervised multi-source refunds operable.
   - Clearing an exception requires Maker/Checker dual-control approval (`makerUserId !== checkerUserId`) and a compensating journal.

## Consequences

- **Positive**: Auditable double-entry integrity enforced at both domain and PostgreSQL trigger layers; SQL-aggregated balance queries (`getSqlAggregatedLedgerSummary`) eliminate in-memory full-table scans.
