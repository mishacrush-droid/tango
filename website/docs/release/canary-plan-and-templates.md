# Staged Canary Rollout Plan (`C0`–`C4`) & Unfilled Certification Templates

> [!WARNING]
> **No Fabricated Transactions**: Because `D-PSP-001` through `D-OPS-001` are `BLOCKED_DECISION` and no sandbox/live PSP credentials have been supplied, no `R1`–`R5` transactions have been executed. All registers below are intentionally marked `UNFILLED_TEMPLATE` for human execution once decisions are signed.

## 1. Canary Cohort Progression (`C0` -> `C4`)

| Cohort | Target Scope | Per-Tx Cap (`LIVE_MAX_PER_TX_CENTS`) | Aggregate Cap (`LIVE_MAX_AGGREGATE_CENTS`) | Promotion Gate (Minimum `7` Clean Days) |
|---|---|---|---|---|
| **`C0` (`R0` Current)** | Simulated local/CI only (`PAYMENTS_MODE=simulated`) | `0` (Live disabled) | `0` (Live disabled) | All `R0` unit, DB, security, AI golden, and Playwright suites green |
| **`C1` (`R2` Internal)** | Internal staff/founder test entities (`<= 3` allowlisted IDs) | `50_000` (`500,00 €`) | `200_000` (`2 000,00 €`) | `100%` webhook verification, `0` reconciliation exceptions, `0` ledger invariant errors |
| **`C2` (`R3` Design Pilot)** | Invited French design freelancers (`<= 15` allowlisted IDs) | `300_000` (`3 000,00 €`) | `3_000_000` (`30 000,00 €`) | `14` days clean daily settlement reconciliation, `< 1%` `UNKNOWN_OUTCOME` rate |
| **`C3` (`R4` Expanded Pilot)** | Vetted creative freelancers (`<= 100` allowlisted IDs) | `1_500_000` (`15 000,00 €`) | `25_000_000` (`250 000,00 €`) | `30` days clean operations, dispute SLA adherence `100%`, monthly AI cost `<= 1,50 €/user` |
| **`C4` (`R5` Commercial GA)** | General French freelancer availability | Policy-configured | Policy-configured | Executive, Finance, Legal, Security, and Ops sign-off |

---

## 2. Sandbox & Canary Transaction Register (`UNFILLED_TEMPLATE`)

| Execution Date | Environment (`sandbox` / `live`) | Cohort | Scenario (`Card` / `SEPA` / `Release` / `Multi-Source Refund`) | `intent_id` / `instruction_id` | `provider_reference` | Gross Cents | Ledger `tx_id` | Statement Match `run_id` | Verifier |
|---|---|---|---|---|---|---|---|---|---|
| `UNFILLED_TEMPLATE` | `UNFILLED_TEMPLATE` | `UNFILLED_TEMPLATE` | `UNFILLED_TEMPLATE` | `UNFILLED_TEMPLATE` | `UNFILLED_TEMPLATE` | `UNFILLED_TEMPLATE` | `UNFILLED_TEMPLATE` | `UNFILLED_TEMPLATE` | `UNFILLED_TEMPLATE` |

---

## 3. Daily Settlement Reconciliation Sign-Off Sheet (`UNFILLED_TEMPLATE`)

- **Statement Period**: `UNFILLED_TEMPLATE`
- **PSP Statement SHA-256 (`report_sha256`)**: `UNFILLED_TEMPLATE`
- **Reconciliation Run ID (`rrun_...`)**: `UNFILLED_TEMPLATE`
- **Matched Count / Variance Count**: `UNFILLED_TEMPLATE`
- **Finance Maker Signature & Timestamp**: `UNFILLED_TEMPLATE`
- **Finance Checker Signature & Timestamp**: `UNFILLED_TEMPLATE`
