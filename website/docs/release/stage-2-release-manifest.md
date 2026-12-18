# Tango Stage 2 — Commercial Séquestre Release Manifest & Decision Register

- **Document ID:** `REL-MANIFEST-STAGE-2`
- **Last Updated:** `2026-12-18`
- **Current Release Level Achieved:** **`R0 — Disabled foundation complete`**
- **Live Money Status:** **DISABLED (`PAYMENTS_MODE=simulated`, `FUNDING_ENABLED=false`, `RELEASE_ENABLED=false`, `REFUND_ENABLED=false`, `FEE_COLLECTION_ENABLED=false`)**

---

## 1. Release Level Definitions & Honest Status

| Level | Meaning | Current Status |
| :--- | :--- | :--- |
| **R0 — Disabled foundation complete** | Provider-neutral production substrate and domain changes implemented; all live capabilities off | **ACHIEVED (Default startup mode: `PAYMENTS_MODE=simulated`)** |
| **R1 — PSP sandbox certified** | Selected-provider sandbox conformance and end-to-end tests pass; no real-money authorization implied | **IMPLEMENTED FOR SANDBOX (`LemonwayRestV2Client` + 1:1 Lemonway v2 Conformance Emulator + Hybrid Sandbox UI; promotes to `R1` when `PAYMENTS_MODE=sandbox`, `PSP_PROVIDER=lemonway`, `D_PSP_001_SANDBOX_APPROVED=true`; external `sandbox-api.lemonway.fr` live-network run awaits Lemonway Sandbox API key & IP whitelist)** |
| **R2 — Internal live canary** | Human-authorized, company-funded, capped real-money verification completed | **NOT STARTED (Requires human authorization & `R1`)** |
| **R3 — External canary** | Small invited customer cohort completed with reconciliation, support, and dispute evidence | **NOT STARTED (Requires human authorization & `R2`)** |
| **R4 — Commercial release** | Approved pricing, legal documents, support, Copilot, and controlled rollout enabled | **NOT STARTED (Requires all `D-*` sign-offs & `R3`)** |
| **R5 — Stage 2 business gate** | Real operating metrics meet canonical business targets (150 active freelancers, €3M+ annualized volume, <5% dispute rate, >60% funding conversion) | **NOT STARTED (Operating business gate)** |

---

## 2. Preflight Decision Register (`D-PSP-001` – `D-OPS-001`)

> **Hard-Stop Policy:** No vendor (Lemonway, Mangopay, Stripe, e-signature provider, or Plateforme Agréée), fee collection rule, legal wording, or live AI document processing has been invented or enabled without signed owner/approver evidence. All provider-dependent live capabilities fail closed when their governing decision is `BLOCKED_DECISION`.

| ID | Status | Owner | Approver | Jurisdiction | Effective / Review Date | Evidence Link | Enabled Scope | Expected Test Vectors / Gate Criteria |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **D-PSP-001** | `BLOCKED_DECISION` | Payments & Partnerships Lead (Co-founders) | CEO + Legal Counsel + ACPR Compliance Officer | FR / EU (CMF L.523-1 / PSD2) | `2026-12-18` (`PENDING_APPROVAL`) | `UNFILLED_EVIDENCE_LINK` | Selected launch PSP: **Lemonway** (ACPR CIB 16568, Dedicated vIBAN enabled, `CARD_CB` capped at `3 000 €`, `SEPA_DIRECT_DEBIT` disabled). Default runtime stays `PAYMENTS_MODE=simulated`; live money remains **disabled** until SAS incorporation, signed contract, static EU egress IP, and ACPR REGAFI registration. | Lemonway REST API v2 conformance, Verify-by-Fetch webhook authentication (URL token + IP allowlist + API pull), per-leg saga idempotency (`psp_instruction_legs`), `CARD_CB <= 3 000 €` cap, chargeback/recall handling, and daily wallet/settlement reconciliation. |
| **D-FEE-001** | `BLOCKED_DECISION` | Head of Finance (Co-founders) | CEO + French Tax Counsel + Statutory Accountant | FR (CGI art. 256 / 260 B / 231 / PCG) | `2026-12-18` (`PENDING_APPROVAL`) | `UNFILLED_EVIDENCE_LINK` | `FEE_COLLECTION_ENABLED=false`. Locked rate card `RC-FLAT-490-HT-V1` (`4,9 % HT` per milestone tranche, min `9,00 € HT`, uncapped, no free tier, `+20 % TVA` → `5,88 % TTC`, 3-way bearer, earned strictly upon milestone release, refund minus actual non-refundable PSP commission) remains estimate-only pending tax-counsel VAT sign-off. | Canonical `RC-FLAT-490-HT-V1` vectors (min `9,00 € HT`, uncapped `100 000 €`, `12 000 €` `30/40/30` HT/VAT/TTC odd-cent splits, zero revenue/VAT at funding via `DEFERRED_CLIENT_FEE_LIABILITY`, recognition on release, net-of-PSP refund + `SC` fee recovery). |
| **D-LEGAL-001** | `BLOCKED_DECISION` | External French Commercial Counsel | CEO + General Counsel | FR (Code civil art. 1956–1960, 1366–1368 / Loi 71-1130 art. 54 / C. com. L. 441-10) | `2026-12-18` (`PENDING_APPROVAL`) | `UNFILLED_EVIDENCE_LINK` | `ESIGNATURE_ENABLED=false`, `DEADLINE_AUTO_RELEASE_ENABLED=false`. Fixed lawyer-drafted modular B2B templates + Simple Electronic Signature (SHA-256 + OTP + RFC 3161 timestamp, `<= 10 000 €`) for `C1/C2`; external accredited French mediator for Stage 2 disputes. | Canonical SHA-256 snapshot hash vectors, material-revision re-versioning (`v1` → `v2`), separate Lemonway CGU acceptance evidence, CPI art. L.131-3 IP transfer clauses, and 10-year legal-hold archive. |
| **D-INV-001** | `BLOCKED_DECISION` | Finance & Tax Counsel | CFO / CEO | FR (CGI Art. 289 / 2026–2027 E-Invoicing Reform) | `2026-12-18` (`PENDING_APPROVAL`) | `UNFILLED_EVIDENCE_LINK` | `ORDINARY_INVOICE_ISSUANCE_ENABLED=false`. In `C1/C2`, Tango emits only its own `4,9 % HT` fee invoices once approved (freelancer invoices stay `DRAFT` helpers until *mandat de facturation* / Sept 2027). Tango SAS registers with a Plateforme Agréée (PA) immediately upon KBIS for mandatory reception (live Sept 1, 2026). | Sequential ordinary numbering, 4 mandatory Sept 2026 mentions (client SIREN, delivery address, operation category `PS`, VAT option), credit-note reversal arithmetic, FEC export, and Sept 2027 Factur-X emission readiness. |
| **D-AUTH-001** | `BLOCKED_DECISION` | Security & Operations Lead (2 Co-founders) | CTO + Head of Finance | FR / EU | `2026-12-18` (`PENDING_APPROVAL`) | `UNFILLED_EVIDENCE_LINK` | Provider-neutral RBAC (`SUPPORT_READ_ONLY`, `KYC_REVIEWER`, `DISPUTE_MEDIATOR`, `FINANCE_OPERATOR`, `FINANCE_APPROVER`, `SECURITY_ADMIN`, `BREAK_GLASS`), WebAuthn/TOTP MFA step-up, and 2-cofounder Maker/Checker dual-control (`makerUserId !== checkerUserId`) enforced in code; live monetary thresholds default to `0` (blocking live money). | Step-up freshness window (`600s` / 10 min matching ADR-0004), self-approval rejection (`maker === checker`), 4-stage dispute escalation, and break-glass audit trail vectors. |
| **D-AI-001** | `BLOCKED_DECISION` | Privacy Officer (DPO) + AI Lead | CEO + DPO | EU (RGPD / CNIL / EU AI Act Art. 4, 50 & Annex III §8(a)) | `2026-12-18` (`PENDING_APPROVAL`) | `UNFILLED_EVIDENCE_LINK` | `AI_ALLOW_REAL_DOCUMENTS=false`, `AI_CONTRACT_RADAR_ENABLED=false`, `AI_COMMUNICATIONS_ENABLED=false`, `AI_SCOPE_TO_SEQUESTRE_BETA=false`, `AI_ACCEPTANCE_DESIGN_BETA=false`. Lean RFC-002 scope locked: Scope-to-Séquestre + 1-vertical Design Acceptance + deterministic templates; dispute AI restricted to L0 clerical packaging only. | EU ZDR DPA + full DPIA, Art. 50 UI + machine-readable metadata, E2 golden sets (100–150 briefs, 60–100 design projects `>= 85%` evidence-bound accuracy), deterministic `€40` + semester ECB MRO `+10 pts` figures (`12,40 %` H2 2026 / `12,90 %` H1 2027), and `> 1,50 €/user/month` cost alert. |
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
