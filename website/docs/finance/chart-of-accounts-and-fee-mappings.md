# Production Chart of Accounts (`CHART_V2`), Fee Vectors & Safeguarding Flows

> [!IMPORTANT]
> **Current Gate Status (`R0`)**: `D-FEE-001` and `D-PSP-001` remain `BLOCKED_DECISION` (selected launch PSP: **Lemonway**, ACPR CIB 16568, pending signed contract, REGAFI PSP-agent registration, and credentials). In default runtime (`FEE_COLLECTION_ENABLED=false`, `LEDGER_CHART_VERSION=CHART_V1_STAGE1_MIRROR`), Tango collects `0,00 €` in live fees and posts zero live fee-revenue lines. `CHART_V2` and rate card **`RC-FLAT-490-HT-V1`** are implemented and verified in `packages/ledger/src/stage2-production-ledger.ts` and `tests/stage2-foundation.test.ts` ready for CFO + Tax Counsel sign-off.

## 1. Rate Card `RC-FLAT-490-HT-V1` (Locked 2026-12-17)

* **Product scope:** Escrow-only (*Tango Séquestre* + MVP AI workflow tools included). No subscription, no free tier.
* **Commission rate:** Flat **`4.9% HT`** (`490 bps`) per milestone tranche.
* **Minimum fee:** **`€9.00 HT`** (`900 cents`) per milestone tranche (applies below `€183.67` principal; never doubled on partial funding slices of the same milestone).
* **Maximum cap:** **None** (uncapped on large deals).
* **VAT (TVA):** **`+20%`** French standard VAT (`2000 bps`, configurable for tax-counsel / reverse-charge overrides) → `5.88% TTC` (`€10.80 TTC` minimum).
* **Fee bearer:** `SPLIT_50_50`, `FREELANCER` (100%), or `CLIENT` (100%). Under `SPLIT_50_50`, HT and VAT odd-cent remainders are assigned to the client (`floor` to freelancer) so separate HT/VAT invoices reconcile to the exact cent.
* **Revenue recognition:** **Earned strictly upon milestone release.** Upfront client-borne fees sit in `DEFERRED_CLIENT_FEE_LIABILITY` while in cantonment (zero revenue or VAT at funding).
* **Refund policy:** On a refunded milestone, Tango refunds 100% of principal + any unearned client fee (`DEFERRED_CLIENT_FEE_LIABILITY`) **minus the actual non-refundable PSP commission** across all fee-bearer modes. Zero fee revenue or VAT is recognized on refunded milestones.
* **Contested dispute mediation (separate):** Working assumption `€49.00 HT + 2%` of the disputed amount, borne by the losing party (to be finalized prior to commercial go-live).

## 2. `CHART_V2` Production Account Catalog (12 Accounts)

| Account Code | Class | Normal Balance | Purpose |
|---|---|---|---|
| `PSP_SAFEGUARDED_PRINCIPAL_HOLD` | `SAFEGUARDED_CONTROL` | `DEBIT` | Client principal & upfront unearned client fee held in Lemonway safeguarded cantonment (never Tango corporate cash) |
| `SEQUESTRE_PRINCIPAL_LIABILITY` | `LIABILITY` | `CREDIT` | Segregated principal obligation owed to Freelancer (upon milestone approval) or Client (upon refund) |
| `DEFERRED_CLIENT_FEE_LIABILITY` | `LIABILITY` | `CREDIT` | Upfront client-borne TTC commission held as unearned liability until milestone release (refunded on cancellation) |
| `PSP_PAYOUT_IN_TRANSIT` | `ASSET` | `DEBIT` | In-transit SEPA release payouts awaiting confirmation |
| `PSP_REFUND_IN_TRANSIT` | `ASSET` | `DEBIT` | In-transit per-source refund instructions back to original funding rails |
| `TANGO_FEE_RECEIVABLE` | `ASSET` | `DEBIT` | Earned platform commission receivable transferred to Tango fee wallet upon milestone release |
| `TANGO_FEE_REVENUE_HT` | `REVENUE` | `CREDIT` | Earned Tango Séquestre commission net of VAT (`HT`), recognized strictly upon milestone release |
| `FR_VAT_COLLECTED_PAYABLE` | `LIABILITY` | `CREDIT` | French standard collected VAT (`20%` = `2000 bps`) payable to DGFiP, recognized strictly upon milestone release |
| `PSP_PROCESSING_FEE_EXPENSE` | `EXPENSE` | `DEBIT` | Direct PSP acquiring/rail processing cost observed on settlement statements (credited on refund PSP recovery) |
| `PSP_SETTLEMENT_CLEARING` | `LIABILITY` | `CREDIT` | Clearing account for PSP processing fee settlement prior to bank statement matching |
| `DISPUTE_CHARGEBACK_RETURN_SUSPENSE` | `ASSET` | `DEBIT` | Disputed card chargeback or SEPA return claim pending recovery |
| `RECONCILIATION_VARIANCE_SUSPENSE` | `LIABILITY` | `CREDIT` | Temporary suspense tracking for unmatched settlement variances under `reconciliation_hold` |

---

## 3. Expected-Cent Fee & VAT Verification Vectors (`RC-FLAT-490-HT-V1`)

All calculations use integer euro cents (`BIGINT` in PostgreSQL; `MAX_SAFE_PLATFORM_AMOUNT_CENTS = 100_000_000`).

| Vector | Milestone Principal | Rule | Fee HT | French VAT (`20%`) | Fee TTC | Client Gross Charge | Freelancer Net Payout |
|---|---|---|---|---|---|---|---|
| **Vector A — Minimum Fee (`€100` tranche, Client)** | `10_000` (`100,00 €`) | `min 900c HT` | `900` (`9,00 €`) | `180` (`1,80 €`) | `1_080` (`10,80 €`) | `11_080` (`110,80 €`) | `10_000` (`100,00 €`) |
| **Vector B — `€1,000` (No Free Tier, Client)** | `100_000` (`1 000,00 €`) | `490 bps HT` | `4_900` (`49,00 €`) | `980` (`9,80 €`) | `5_880` (`58,80 €`) | `105_880` (`1 058,80 €`) | `100_000` (`1 000,00 €`) |
| **Vector C — `€3,600` M1 (`SPLIT_50_50`)** | `360_000` (`3 600,00 €`) | `490 bps HT` | `17_640` (`176,40 €`) | `3_528` (`35,28 €`) | `21_168` (`211,68 €`) | `370_584` (`3 705,84 €`) | `349_416` (`3 494,16 €`) |
| **Vector D — `€10,000` (Freelancer-Borne)** | `1_000_000` (`10 000,00 €`) | `490 bps HT` | `49_000` (`490,00 €`) | `9_800` (`98,00 €`) | `58_800` (`588,00 €`) | `1_000_000` (`10 000,00 €`) | `941_200` (`9 412,00 €`) |
| **Vector E — `€100,000` (Uncapped, Client)** | `10_000_000` (`100 000,00 €`) | `490 bps HT` | `490_000` (`4 900,00 €`) | `98_000` (`980,00 €`) | `588_000` (`5 880,00 €`) | `10_588_000` (`105 880,00 €`) | `10_000_000` (`100 000,00 €`) |
| **Vector F — Refund of Vector C (`4_100c` PSP fee)** | `360_000` + `10_584` deferred fee | Gross − PSP fee | `0` revenue | `0` VAT | `0` | Refunded `366_484` (`3 664,84 €`) | `0` |

---

## 4. Safeguarding Fund-Flow Diagram (Lemonway Target, Gated on `D-PSP-001`)

```mermaid
flowchart LR
  Client["Client Payor (CB/Card or SEPA Credit Transfer)"]
  HostedCheckout["Lemonway Hosted Checkout / vIBAN (Gated on D-PSP-001)"]
  SafeguardedHold["Lemonway Safeguarded Cantonment Wallet (Never Tango Balance Sheet)"]
  FreelancerBank["Verified Freelancer IBAN (KYC/KYB Verified)"]
  TangoFeeWallet["Tango Fee Wallet (Earned Fee HT + VAT Only on Release, Gated on D-FEE-001)"]

  Client -->|"1. Fund Principal + Client Fee TTC (if any)"| HostedCheckout
  HostedCheckout -->|"2. Verified Webhook Confirmed (Fee Deferred)"| SafeguardedHold
  SafeguardedHold -->|"3a. Milestone Approved: Net Payout"| FreelancerBank
  SafeguardedHold -.->|"3b. Milestone Approved: Earned Fee HT + VAT"| TangoFeeWallet
  SafeguardedHold -->|"3c. Refund: Principal + Unearned Fee - PSP Cost"| Client
```
