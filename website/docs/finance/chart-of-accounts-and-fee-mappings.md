# Production Chart of Accounts (`CHART_V2`), Fee Vectors & Safeguarding Flows

> [!IMPORTANT]
> **Current Gate Status (`R0`)**: `D-FEE-001` and `D-PSP-001` are `BLOCKED_DECISION`. In default runtime (`FEE_COLLECTION_ENABLED=false`, `LEDGER_CHART_VERSION=CHART_V1_STAGE1_MIRROR`), Tango collects `0,00 €` in live fees and posts zero live fee-revenue lines. `CHART_V2` is implemented and verified in `packages/ledger/src/stage2-production-ledger.ts` and `tests/stage2-foundation.test.ts` ready for CFO + Tax Counsel sign-off.

## 1. `CHART_V2` Production Account Catalog (11 Accounts)

| Account Code | Class | Normal Balance | Purpose |
|---|---|---|---|
| `PSP_SAFEGUARDED_PRINCIPAL_HOLD` | `SAFEGUARDED_CONTROL` | `DEBIT` | Client principal & gross funds held in licensed PSP safeguarded cantonment (never Tango corporate cash) |
| `SEQUESTRE_PRINCIPAL_LIABILITY` | `LIABILITY` | `CREDIT` | Segregated principal obligation owed to Freelancer (upon milestone approval) or Client (upon refund) |
| `PSP_SETTLEMENT_CLEARING` | `ASSET` | `DEBIT` | In-transit PSP settlement clearing prior to bank statement matching |
| `TANGO_OPERATING_CASH` | `ASSET` | `DEBIT` | Tango corporate operating bank account (receives only earned Tango fees + collected VAT) |
| `TANGO_FEE_RECEIVABLE` | `ASSET` | `DEBIT` | Earned platform fee receivable deducted from settlement hold |
| `TANGO_FEE_REVENUE_HT` | `REVENUE` | `CREDIT` | Earned Tango Séquestre commission net of VAT (`HT`) |
| `FR_VAT_COLLECTED_PAYABLE` | `LIABILITY` | `CREDIT` | French standard collected VAT (`20%` = `2000 bps`) payable to DGFiP |
| `PSP_PROCESSING_FEE_EXPENSE` | `EXPENSE` | `DEBIT` | Direct PSP acquiring/rail processing cost observed on settlement statements |
| `REFUND_IN_TRANSIT_CLEARING` | `LIABILITY` | `CREDIT` | Multi-source refund instructions in flight back to original funding rails |
| `CHARGEBACK_RETURN_RECEIVABLE` | `ASSET` | `DEBIT` | Disputed card chargeback or SEPA return claim pending recovery |
| `RECONCILIATION_SUSPENSE_EXCEPTION` | `LIABILITY` | `CREDIT` | Temporary suspense tracking for unmatched settlement variances under `reconciliation_hold` |

---

## 2. Expected-Cent Fee & VAT Verification Vectors

All calculations use integer euro cents (`BIGINT` in PostgreSQL; `MAX_SAFE_PLATFORM_AMOUNT_CENTS = 100_000_000`).

| Vector | Principal | Tier & Rate | Fee HT | French VAT (`20%`) | Fee TTC | Client Gross Charge | Freelancer Net Payout |
|---|---|---|---|---|---|---|---|
| **Free Tier (`<= 1 000,00 €`)** | `100_000` (`1 000,00 €`) | `NEW` (`0 bps`) | `0` | `0` | `0` | `100_000` (`1 000,00 €`) | `100_000` (`1 000,00 €`) |
| **Vector A — Client-Borne** | `1_000_000` (`10 000,00 €`) | `PROVEN` (`290 bps`) | `29_000` (`290,00 €`) | `5_800` (`58,00 €`) | `34_800` (`348,00 €`) | `1_034_800` (`10 348,00 €`) | `1_000_000` (`10 000,00 €`) |
| **Vector B — Freelancer-Borne** | `1_000_000` (`10 000,00 €`) | `TRUSTED` (`190 bps`) | `19_000` (`190,00 €`) | `3_800` (`38,00 €`) | `22_800` (`228,00 €`) | `1_000_000` (`10 000,00 €`) | `977_200` (`9 772,00 €`) |
| **Vector C — 50/50 Odd-Cent Split** | `1_034_518` (`10 345,18 €`) | Odd TTC `30_001` (`300,01 €`) | `30_001` (`vat=0` test) | `0` | `30_001` | Principal + `15_001` (`+1c` remainder to Client) | Principal − `15_000` (`floor` to Freelancer) |

---

## 3. Safeguarding Fund-Flow Diagram (Gated Commercial Architecture)

```mermaid
flowchart LR
  Client["Client Payor (Card/CB or Selected SEPA Rail)"]
  HostedCheckout["Licensed PSP Hosted Checkout (Gated on D-PSP-001)"]
  SafeguardedHold["Licensed PSP Safeguarded Cantonment Account (Never Tango Balance Sheet)"]
  FreelancerBank["Verified Freelancer IBAN (KYC/KYB Verified)"]
  TangoOperating["Tango Corporate Operating Account (Earned Fee HT + VAT Only, Gated on D-FEE-001)"]

  Client -->|"1. Hosted Funding"| HostedCheckout
  HostedCheckout -->|"2. Signed Webhook Confirmed"| SafeguardedHold
  SafeguardedHold -->|"3a. Human Milestone Approval or Ops Dispute Split"| FreelancerBank
  SafeguardedHold -->|"3b. Per-Source Refund"| Client
  SafeguardedHold -.->|"3c. Earned Commission Only (Disabled in R0)"| TangoOperating
```

---

## 4. Financial Authority & Governance Boundary Diagram

```mermaid
flowchart TD
  ClientHuman["Client Human Actor"]
  FreelancerHuman["Freelancer Human Actor"]
  OpsMaker["Staff Ops Maker (WebAuthn MFA <= 10 min)"]
  OpsChecker["Staff Finance Checker (Distinct Actor + WebAuthn MFA)"]
  CopilotAI["Tango Copilot AI (Isolated Package: Zero Payment/Ledger Access)"]
  DomainLedger["Tango Domain & Immutable PostgreSQL Ledger"]

  ClientHuman -->|"Accept Version / Approve Milestone / Open Dispute"| DomainLedger
  FreelancerHuman -->|"Submit Deliverable / Approve Dunning Draft"| DomainLedger
  OpsMaker -->|"Propose Compensating Journal / Dispute Decision"| OpsChecker
  OpsChecker -->|"Dual-Control Approval"| DomainLedger
  CopilotAI -.->|"Advisory Flags & Draft Proposals Only (Human Gate Required)"| FreelancerHuman
```
