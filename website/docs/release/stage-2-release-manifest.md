# Tango Stage 2 — Commercial Séquestre Release Manifest & Decision Register

- **Document ID:** `REL-MANIFEST-STAGE-2`
- **Last Updated:** `2026-11-12`
- **Current Release Level Achieved:** **`R0 — Disabled foundation complete`**
- **Live Money Status:** **DISABLED (`PAYMENTS_MODE=simulated`, `FUNDING_ENABLED=false`, `RELEASE_ENABLED=false`, `REFUND_ENABLED=false`, `FEE_COLLECTION_ENABLED=false`)**

---

## 1. Release Level Definitions & Honest Status

| Level | Meaning | Current Status |
| :--- | :--- | :--- |
| **R0 — Disabled foundation complete** | Provider-neutral production substrate and domain changes implemented; all live capabilities off | **ACHIEVED (Verified in code & automated suites)** |
| **R1 — PSP sandbox certified** | Selected-provider sandbox conformance and end-to-end tests pass; no real-money authorization implied | **BLOCKED (`D-PSP-001` & sandbox credentials required)** |
| **R2 — Internal live canary** | Human-authorized, company-funded, capped real-money verification completed | **NOT STARTED (Requires human authorization & `R1`)** |
| **R3 — External canary** | Small invited customer cohort completed with reconciliation, support, and dispute evidence | **NOT STARTED (Requires human authorization & `R2`)** |
| **R4 — Commercial release** | Approved pricing, legal documents, support, Copilot, and controlled rollout enabled | **NOT STARTED (Requires all `D-*` sign-offs & `R3`)** |
| **R5 — Stage 2 business gate** | Real operating metrics meet canonical business targets (150 active freelancers, €3M+ annualized volume, <5% dispute rate, >60% funding conversion) | **NOT STARTED (Operating business gate)** |

---

## 2. Preflight Decision Register (`D-PSP-001` – `D-OPS-001`)

> **Hard-Stop Policy:** No vendor (Lemonway, Mangopay, Stripe, e-signature provider, or Plateforme Agréée), fee collection rule, legal wording, or live AI document processing has been invented or enabled without signed owner/approver evidence. All provider-dependent live capabilities fail closed when their governing decision is `BLOCKED_DECISION`.

| ID | Status | Owner | Approver | Jurisdiction | Effective / Review Date | Evidence Link | Enabled Scope | Expected Test Vectors / Gate Criteria |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **D-PSP-001** | `BLOCKED_DECISION` | Payments & Partnerships Lead (`UNASSIGNED_HUMAN_OWNER`) | CEO + Legal Counsel + ACPR Compliance Officer | FR / EU (CMF L.523-1 / PSD2) | `PENDING_APPROVAL` | `UNFILLED_EVIDENCE_LINK` | `PAYMENTS_MODE=simulated` only. Hosted live/sandbox PSP checkout, live KYC/KYB, and live SEPA/Card rails remain **disabled**. | Selected PSP API specification, webhook HMAC/signature vectors, SEPA rail selection (SCT vs SDD), per-transaction/aggregate limits, and safeguarding account flow. |
| **D-FEE-001** | `BLOCKED_DECISION` | Head of Finance (`UNASSIGNED_HUMAN_OWNER`) | CEO + Statutory Accountant | FR (CGI / PCG) | `PENDING_APPROVAL` | `UNFILLED_EVIDENCE_LINK` | `FEE_COLLECTION_ENABLED=false`. Stage 1 provisional fee estimates (`<= 1 000 €` Free, `NEW` 4.9% min 9 €, `PROVEN` 2.9%, `TRUSTED` 1.9% cap 990 €) remain **estimate-only** (`collectedFeeCents = 0`). | Canonical Stage 1 estimate vectors (`100_000` cents → `0`; `100_001` cents NEW → `4_900`; `1_200_000` cents NEW 30% acompte → `58_800` estimate, `360_000` initial principal, `0` collected). Production VAT, odd-cent split, and fee-refund vectors pending Finance sign-off. |
| **D-LEGAL-001** | `BLOCKED_DECISION` | External French Commercial Counsel (`UNASSIGNED_HUMAN_OWNER`) | CEO + General Counsel | FR (Code civil / Code de commerce) | `PENDING_APPROVAL` | `UNFILLED_EVIDENCE_LINK` | `ESIGNATURE_ENABLED=false`. Stage 1 versioned SHA-256 agreement snapshots and explicit client acceptance checkboxes remain labeled as non-certified / demonstration agreements in Stage 1 mode. | Canonical SHA-256 snapshot hash vectors, material-revision re-versioning (`v1` → `v2`), e-signature provider selection or counsel-approved click-to-accept evidence standard, and legal-hold retention rules. |
| **D-INV-001** | `BLOCKED_DECISION` | Finance & Tax Counsel (`UNASSIGNED_HUMAN_OWNER`) | CFO / CEO | FR (CGI Art. 289 / 2026–2027 E-Invoicing Reform) | `PENDING_APPROVAL` | `UNFILLED_EVIDENCE_LINK` | `ORDINARY_INVOICE_ISSUANCE_ENABLED=false`. All generated invoices remain watermarked `"DRAFT — Stage 1 demo; not a certified electronic invoice."` No PA connectivity or Factur-X/UBL/CII claim enabled. | Sequential draft/ordinary numbering, credit-note reversal arithmetic, party/tax snapshot immutability, and September 2026 / September 2027 Plateforme Agréée (PA) discovery milestone tracking. |
| **D-AUTH-001** | `BLOCKED_DECISION` | Security & Operations Lead (`UNASSIGNED_HUMAN_OWNER`) | CTO + Head of Finance | FR / EU | `PENDING_APPROVAL` | `UNFILLED_EVIDENCE_LINK` | Provider-neutral RBAC (`SUPPORT_READ_ONLY`, `KYC_REVIEWER`, `DISPUTE_MEDIATOR`, `FINANCE_OPERATOR`, `FINANCE_APPROVER`, `SECURITY_ADMIN`, `BREAK_GLASS`), WebAuthn/TOTP MFA step-up, and Maker/Checker dual-control (`makerUserId !== checkerUserId`) enforced in code; live monetary thresholds default to `0` (blocking live money). | Step-up freshness window (`300s`), self-approval rejection (`maker === checker`), 5 human dispute-resolution outcomes, and break-glass audit trail vectors. |
| **D-AI-001** | `BLOCKED_DECISION` | Privacy Officer (DPO) + AI Lead (`UNASSIGNED_HUMAN_OWNER`) | CEO + DPO | EU (RGPD / EU AI Act Art. 50) | `PENDING_APPROVAL` | `UNFILLED_EVIDENCE_LINK` | `AI_ALLOW_REAL_DOCUMENTS=false`, `AI_CONTRACT_RADAR_ENABLED=false` (in live mode), `AI_COMMUNICATIONS_ENABLED=false` (in live mode), `AI_SCOPE_TO_SEQUESTRE_BETA=false`, `AI_ACCEPTANCE_DESIGN_BETA=false`. Deterministic offline/mock evaluation and Stage 1 demo flows remain active in demo/test mode. | Golden sets: Contract Radar `>= 90%` flag precision (100+ annotated contracts), Design Acceptance Assistant `>= 85%` checklist accuracy, deterministic `€40` + `BCE+10pt` dunning figures, 1-retry schema validation, and `> €1.50/active user/month` cost alert. |
| **D-INFRA-001** | `BLOCKED_DECISION` | Platform / DevOps Lead (`UNASSIGNED_HUMAN_OWNER`) | CTO + CISO | EU (`eu-west-3` Paris / EU residency) | `PENDING_APPROVAL` | `UNFILLED_EVIDENCE_LINK` | Local/CI embedded & Docker PostgreSQL, S3-compatible storage adapter (disabled in live until bucket/KMS supplied), distributed DB rate limiter, structured redacted logging, and root CI workflow enabled. | Startup fail-closed matrix on insecure origins, placeholder secrets, local storage in live mode, or missing trusted-proxy configuration. |
| **D-OPS-001** | `BLOCKED_DECISION` | Head of Operations (`UNASSIGNED_HUMAN_OWNER`) | COO / CEO | FR / EU | `PENDING_APPROVAL` | `UNFILLED_EVIDENCE_LINK` | Operations queues (Disputes, KYC, Webhooks/Outbox, Reconciliation, Storage Quarantine, Maker/Checker, AI Review, Emergency Stop) and runbooks implemented; live on-call roster unfilled. | Incident runbooks for PSP outage, webhook backlog, reconciliation variance, malware quarantine, AI outage, data breach, and emergency stop. |

---

## 3. Server-Enforced Runtime Capability Matrix (Default Values)

```text
PAYMENTS_MODE=simulated
PSP_PROVIDER=simulated
KYC_PROVIDER=simulated
STORAGE_DRIVER=local
FUNDING_ENABLED=false
RELEASE_ENABLED=false
REFUND_ENABLED=false
FEE_COLLECTION_ENABLED=false
ESIGNATURE_ENABLED=false
ORDINARY_INVOICE_ISSUANCE_ENABLED=false
AI_ALLOW_REAL_DOCUMENTS=false
AI_CONTRACT_RADAR_ENABLED=false
AI_COMMUNICATIONS_ENABLED=false
AI_SCOPE_TO_SEQUESTRE_BETA=false
AI_ACCEPTANCE_DESIGN_BETA=false
EMERGENCY_STOP_ACTIVE=false
```
