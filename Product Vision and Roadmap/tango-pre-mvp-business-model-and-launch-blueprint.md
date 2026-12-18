# Tango Séquestre — Pre-MVP Business Model & Launch Blueprint

- **Document Version:** `v2.0 — Locked Escrow-Only Launch Model`
- **Date:** December 18, 2026
- **Company:** Tango (French SAS — in incorporation; 2 co-founders, Paris)
- **Audience:** Co-founders, French Legal & Tax Counsel, Lemonway Onboarding & Compliance, External Mediation Partner, and Pre-Seed / Seed Investors

> [!NOTE]
> Regulatory, legal, and tax sections below reflect verified French and EU rules as of **December 2026** for strategic, product, and vendor planning. They constitute structured business preparation — **not** formal legal or tax advice. Every regulated workstream remains gated on written sign-off from qualified French counsel (*avocat*), DPO, and *expert-comptable* prior to live launch.

---

## 1. Executive Summary & Locked Launch Model

Tango launches in France with a **focused, escrow-only B2B product (*Tango Séquestre*)** — securing direct-client freelance engagements from proposal to milestone release, with workflow AI bundled inside a single transparent transaction fee. Budgeting and salary-smoothing features (*Tango Salaire*) and recurring SaaS subscriptions (*Tango Pro*) are **removed from launch scope** so capital, regulatory effort, and go-to-market execution concentrate 100% on owning the moment of payment.

### Locked Business-Model Decisions (December 2026)

| Dimension | Locked Decision | Strategic Rationale |
| :--- | :--- | :--- |
| **Product Scope at Launch** | **Escrow-only (*Tango Séquestre*)** + bundled lean AI workflow tools (Scope-to-Séquestre & 1-vertical Design Acceptance Assistant). Zero budgeting, zero open banking, zero subscription. | Cuts build complexity and regulatory surface in half; eliminates non-core engineering ahead of validation; focuses acquisition squarely on French B2B late-payment pain. |
| **Pricing (`RC-FLAT-490-HT-V1`)** | **Flat `4.9% HT`** per milestone tranche; **`€9.00 HT` minimum** per milestone (applies below `€183.67`); **no free tier**; **no maximum cap**; **`+20% TVA`** (`5.88% TTC`, `€10.80 TTC` min). | Radically simple to explain on a *devis*; triples net take vs. decaying tiers (`~3.4%` vs. `~1.0%`), pulling EBITDA break-even forward from Year 3 to **Year 2** (`~€23M` GMV at Y2 OpEx). |
| **Fee Bearer Flexibility** | **3-way choice per project:** `50/50 Split`, `100% Freelancer`, or `100% Client`. Identical flat rate across all clients (relationship history retained as trust metadata only, not a fee discount). | Lets freelancers pass `2.45% HT` (or `4.9% HT`) onto the *devis* as *paiement sécurisé* or absorb it selectively on strategic accounts. |
| **Revenue Recognition** | Charged **pro-rata per milestone tranche**; **earned strictly upon milestone release** (zero revenue or VAT at funding — upfront client fee share held in deferred liability). | Aligns Tango's revenue 100% with successful delivery and avoids VAT/revenue reversals on cancelled or refunded milestones. |
| **Refund Policy** | On a refunded milestone, Tango refunds **100% of principal + unearned client fee minus actual non-refundable PSP processing commission** across **all 3 fee-bearer modes** (explicitly disclosed in CGU). | Protects Tango's gross margin against zero-revenue PSP fee leakage while keeping client refunds fair and transparent. |
| **Launch PSP** | **Lemonway** (ACPR-licensed Payment Institution, Paris, CIB 16568) + **ACPR REGAFI PSP-agent registration** (CMF art. L.523-1). | Native segregated wallet/escrow architecture, direct ACPR REGAFI sponsorship, French B2B SEPA economics (`0.30% + €0.40`), and Dedicated Virtual IBANs. |
| **Payment Rails & Risk Cap** | **Dedicated vIBAN (`SEPA_CREDIT_TRANSFER`)** enabled immediately (`+€250/mo + €0.15/tx`); **`CARD_CB` (3DS2) capped at `€3,000` per deposit**; `SEPA_DIRECT_DEBIT` permanently blocked. | Delivers frictionless SEPA matching (`~93%` gross margin), caps post-release card chargeback tail risk, and blocks 8-week unconditional SEPA Direct Debit reversals. |
| **Legal & E-Signature (`C1/C2`)** | **Fixed French-lawyer-drafted modular templates** (AI never writes legal clauses); **Simple Electronic Signature** (SHA-256 + email OTP + RFC 3161 qualified timestamp, `≤ €10K`), upgrading to Yousign/Universign AES in `C3` or `> €10K`. | Complies strictly with French *consultation juridique* monopoly (Loi n° 71-1130 art. 54) while keeping pilot checkout friction and per-contract cost near zero. |
| **Dispute Moderation** | **4-stage escalation ladder** partnering with an **external accredited French mediator** (e.g., CMAP / Medicys / CNPM); working contested fee assumption **`€49.00 HT + 2%`** (to calibrate post-pilot). | Respects Code civil art. 1956–1960 (*séquestre* neutrality) and keeps Tango outside EU AI Act Annex III §8(a) High-Risk ADR rules (deadline Dec 2, 2027). |
| **Invoicing & Governance** | **Tango SAS fee invoices only** in `C1/C2` (freelancer invoices stay `DRAFT` helpers until *mandat de facturation* / Sept 2027); SAS registers with a **Plateforme Agréée (PA)** on day 1; **2 co-founders** enforce maker/checker dual control. | Meets France's live Sept 1, 2026 mandatory e-invoice reception rule without prematurely assuming freelancer tax-invoicing liability. |

---

## 2. Pillar 1 — PSP Implementation & Regulatory Onboarding (Lemonway & REGAFI)

The single longest wall-clock item before live launch is **not** engineering — it is **SAS incorporation → Lemonway contract & KYB → ACPR REGAFI agent registration (~8–10 weeks total)**.

### 2.1 Step-by-Step Onboarding Sequence

| Step | Timing | Key Actions & Deliverables | Blocking Dependency / Legal Rule |
| :--- | :--- | :--- | :--- |
| **1. Incorporate Tango SAS** | Weeks 1–2 | Draft *statuts* (include PSP-agent & SaaS/escrow-workflow corporate purpose), deposit share capital, obtain **KBIS, SIREN, RCS Paris, UBO declaration**, and open corporate bank account for `SC` commission payouts. | Lemonway cannot sign a live contract or file an ACPR dossier without an incorporated legal entity (`KBIS`). |
| **2. Provision Static EU Egress IP** | Week 2 | Provision a dedicated French/EU static outbound NAT IP (Scaleway `fr-par` or AWS `eu-west-3` Paris) to whitelist in Lemonway's dashboard (*Security > Whitelisting an IP address*). | Lemonway DirectKit REST v2 requires IP whitelisting for live and external sandbox API calls. |
| **3. Negotiate & Sign Lemonway Starter Pack** | Weeks 2–3 | Execute Lemonway Starter Pack (`€5,490` setup, `€840/mo` support, `+€250/mo + €0.15/tx` Dedicated vIBAN) and obtain **written confirmation** on 7 contractual points below. | Unlocks external `sandbox-api.lemonway.fr` credentials and begins compliance onboarding. |
| **4. File ACPR / REGAFI Agent Dossier** | Weeks 3–10 | Submit complete agent dossier through Lemonway under **CMF art. L.523-1 & R.523-1**: both co-founders' CVs, *casier judiciaire* (B3), *honorabilité & compétence* attestations, LCB-FT internal control & escalation manual, org chart, draft Tango CGU bundling Lemonway's *Contrat-Cadre PSP*, and IT security summary. | **Absolute legal rule:** Up to **~2 months** ACPR instruction once complete. **Zero live payment operations** may run until Tango appears on the public **REGAFI** register (`regafi.fr`). |
| **5. Real Sandbox Conformance (`R1`)** | Weeks 4–6 | Execute live network tests against `sandbox-api.lemonway.fr`: EI & *société* KYC + IBAN Status 5, `CARD_CB` 3DS2 success/decline (`≤ €3,000`), Dedicated vIBAN SEPA wire, 3-leg release (`P2P net` + `P2P SC fee` + `Money-Out`), partial & full net-of-PSP refund + `SC` fee sweep, chargeback webhook, and daily statement reconciliation (`0.00 €` variance). | Runs in parallel with ACPR instruction; produces signed `R1` certification evidence. |
| **6. Internal Canary (`R2 / C1`) → Design Pilot (`R3 / C2`)** | Weeks 11–13 | Go live with `C1` (co-founders' test entities, `€500/tx` cap, `€2,000` aggregate, 7 clean days, `0` reconciliation exceptions) → unlock `C2` (`≤ 15` invited French design freelancers, `€3,000/tx` cap, `€30,000` aggregate, 14 clean days). | Requires REGAFI listing, all `D-*` preflight gates approved, and active *RC Pro* insurance. |

### 2.2 Seven Contractual Confirmations Required from Lemonway Before Signing

1. **Card Surcharges:** Exact interchange/blended pricing for **EEA corporate/commercial cards**, Amex, and non-EEA cards beyond the `1.10% + €0.25` EEA consumer card headline.
2. **Wallet Topology & Payer KYC/KYB:** Written compliance approval for **one segregated escrow wallet per séquestre** (vs. one payer wallet per client) and the exact transaction thresholds at which a **B2B paying client** must submit ID/KBIS (so `€5K–€50K` clients are never surprised mid-checkout).
3. ***Micro-Entrepreneur* (EI) Onboarding:** Confirmation of the exact hosted onboarding flow (`/onboardings/individual` + *avis de situation SIRENE* + ID + RIB) for French sole proprietors without a KBIS.
4. **SEPA Wire Refund Path:** Eligibility and pricing for automated bankwire refunds (`PUT /v2/refundcreate/{transactionId}`, 365-day window, debtor IBAN/BIC/name) vs. manual Money-Out fallback.
5. **`SC` Merchant Wallet Fee Settlement:** Whether Lemonway deducts its own processing fees per transaction from Tango's `SC` account or via monthly invoice (governs how retained non-refundable PSP fees on refunds are swept to `SC`).
6. **Daily Reconciliation & *Loi Eckert*:** Format/delivery of daily settlement and wallet-balance statements (API or SFTP/CSV) and division of responsibility for inactive-wallet notices and *Caisse des Dépôts* consignment under *Loi Eckert*.
7. **Prohibited/Restricted Sectors & Insurance Minimums:** Full excluded-industry list (crypto, gambling, adult, unlicensed financial intermediation, etc.) and Lemonway's contractual minimum *RC Pro* coverage for PSP agents.

### 2.3 Fund-Flow & Operational Controls Architecture

```mermaid
sequenceDiagram
  autonumber
  participant C as "Client (B2B Payer)"
  participant T as "Tango Platform & Ledger"
  participant E as "Lemonway Escrow Wallet"
  participant F as "Lemonway Freelancer Wallet (KYC-2)"
  participant SC as "Lemonway Tango SC Wallet"
  participant B as "Freelancer Bank (IBAN Status 5)"

  Note over C,E: "1. Funding (Gross = Principal + Client Fee Share TTC)"
  C->>T: "Select Card (<= 3,000 EUR, 3DS2) or Dedicated vIBAN SEPA"
  T->>E: "Initialize WebKit 3DS2 or issue Dedicated French vIBAN"
  C->>E: "Transfer gross funds"
  E-->>T: "Webhook + Mandatory GET Verify-by-Fetch (stores actual PSP fee)"
  T->>T: "Ledger: DR Safeguarded Hold / CR Principal Liability + CR Deferred Client Fee"

  Note over E,B: "2. Milestone Release (Per-Leg Idempotent 3-Leg Saga)"
  C->>T: "Approve deliverable (or signed settlement / approved deadline)"
  T->>E: "Leg 1: P2P Net Principal -> Freelancer Wallet"
  T->>E: "Leg 2: P2P Earned Fee TTC -> Tango SC Wallet"
  T->>F: "Leg 3: SEPA Money-Out -> Verified Bank IBAN (Status 5)"
  F-->>T: "Webhook + Mandatory GET Verify-by-Fetch -> Recognize Revenue HT + 20% VAT + Issue Fee Invoice"

  Note over E,SC: "3. Milestone Refund (Net of Non-Refundable PSP Fee)"
  T->>E: "Leg R1: Refund (Gross Funded - Actual PSP Fee) -> Client Original Rail"
  T->>E: "Leg R2: P2P Retained PSP Fee -> Tango SC Wallet (Escrow Wallet = 0.00 EUR)"
  E-->>T: "Webhook + Mandatory GET Verify-by-Fetch -> Ledger Reversal (Zero Tango Revenue/VAT)"
```

**Mandatory PSP Security & Accounting Invariants:**
- **Webhook Security:** Because Lemonway DirectKit does not append standard HMAC-SHA256 signatures by default, every inbound webhook is gated by a **secret URL token + Lemonway IP allowlist + mandatory server-to-server `GET` Verify-by-Fetch** for all event types (KYC, Money-In, Money-Out, Refund, Chargeback/Recall).
- **Zero Double-Transfer Risk:** Each of the 3 release legs and 2 refund legs is persisted with a unique idempotency key (`psp_instruction_legs`) so a timeout on Leg 3 resumes cleanly without repeating Leg 1 or Leg 2.
- **PSD3 / PSR & Verification of Payee (VoP):** PSD3 and the Payment Services Regulation (PSR) were formally adopted in late 2026 (21-month application window). Tango displays the exact Lemonway beneficiary holder name on SEPA instructions so paying clients pass their bank's IBAN-name VoP check, and enforces exact legal-name matching on freelancer payout IBANs.
- **Daily Conservation Audit:** Automated daily check verifying `Sum(Lemonway Escrow Wallets) === SEQUESTRE_PRINCIPAL_LIABILITY + DEFERRED_CLIENT_FEE_LIABILITY` (`0.00 €` tolerance).

---

## 3. Pillar 2 — AI Integration & Regulation for Contracts & Acceptance

AI in Tango is **workflow plumbing embedded on artifacts** — never a general-purpose chatbot, never an autonomous legal drafter, and never a decision-maker over money or disputes.

### 3.1 Regulatory Compliance Matrix (France & EU — December 2026)

| Regulatory Framework | Legal Rule & Current Status (Dec 2026) | Risk if Mishandled | Tango's Mandatory Architectural Control |
| :--- | :--- | :--- | :--- |
| **French Legal Advice Monopoly** *(Loi n° 71-1130, art. 54, 59, 60, 66-1, 72 & CNB doctrine)* | Habitually and for remuneration (**including AI bundled inside a paid `4.9% HT` fee**), giving *personalized* legal advice or drafting bespoke private contracts (*actes sous seing privé*) for others is restricted to *avocats*. The CNB removed the word *"intellectuelle"* from *consultation juridique* specifically to bring generative AI outputs inside art. 54. | Criminal penalties (art. 72), injunctions, and bar association unfair-competition claims. | **Hard separation between Legal Skeleton and Commercial Scope:**<br>1. Legal terms come **exclusively** from fixed, **French-lawyer-drafted modular templates** (bounded dropdowns/checkboxes — zero LLM clause authoring).<br>2. AI (**Scope-to-Séquestre**) only extracts and structures the freelancer's own brief into editable milestone titles, amounts (computed deterministically), and observable criteria (*annexe technique*).<br>3. **Defer *Contract Radar* legal redlining** post-`C2` (if added later, restrict to impersonal documentary comparison or partner-*avocat* delivery). |
| **EU AI Act — Art. 4 (AI Literacy)** *(In force Feb 2, 2025; obligation of means via Digital Omnibus Reg. (EU) 2026/1744)* | Providers and deployers must take supportive measures for staff and users interacting with AI systems. | Regulatory non-compliance; enterprise client friction. | Brief both co-founders/ops on AI limits; publish a concise 1-page **"How Tango AI works & its boundaries"** notice linked in the wizard and CGU. |
| **EU AI Act — Art. 50 (Transparency)** *(In force Aug 2, 2026; machine-readable marking transition ended Dec 2, 2026)* | Direct AI interfaces (50(1)) and AI-generated content (50(2)) must disclose AI origin clearly to humans **and** carry machine-readable provenance marking. **Already enforceable today.** | Immediate administrative penalties. | Visible UI label (`"Brouillon généré par IA — vérifiez avant envoi"`) on every AI draft/packet + machine-readable JSON/PDF XMP metadata (`ai_generated: true`, `provider`, `model_id`, `prompt_version`, `generated_at`). |
| **EU AI Act — Annex III §8(a) (High-Risk ADR)** *(Application postponed to Dec 2, 2027 by Digital Omnibus Reg. (EU) 2026/1744)* | AI systems used to **assist in researching/interpreting facts and law or applying law to facts in Alternative Dispute Resolution (ADR)** are classified **High-Risk** (requiring conformity assessment, QMS, risk management, Art. 14 oversight, EU registry). | Severe compliance overhead if Tango AI proposes dispute splits or verdicts. | **Freeze dispute AI strictly at L0 clerical packaging** (chronological timeline + SHA-256 document manifest + missing-file index; **zero** split recommendations, **zero** legal interpretation). Document the **Art. 6(3)** preparatory-task derogation assessment before Dec 2027. |
| **GDPR & CNIL GenAI Recommendations (2025–2026)** | CNIL strictly separates **"no training"** from **"Zero Data Retention (ZDR)"** (default LLM APIs log prompts for ~30 days for abuse monitoring). **Art. 22** prohibits solely automated decisions with legal/financial effect. | CNIL enforcement; enterprise NDA breaches; invalidation of automated releases. | 1. **EU-only hosting + contractual ZDR DPA** (Mistral EU native or Anthropic via AWS Bedrock `eu-west-3` Paris).<br>2. **Full DPIA (AIPD)** signed before enabling `AI_ALLOW_REAL_DOCUMENTS=true`.<br>3. **Per-project `aiOptOut` toggle** (manual-only bypass for strict client NDAs).<br>4. **No silent training:** operational `ai_actions` are purged on DSR and never reused for model training without separate legal basis & PII scrubbing.<br>5. **Zero Art. 22 authority:** AI can never approve milestones, move funds, or issue verdicts. |

### 3.2 Lean MVP AI Scope & Quality Gates (RFC-002 Locked)

- **Ship in MVP (behind `D-AI-001`):**
  1. **Scope-to-Séquestre v1:** Converts a pasted brief/email into editable milestones + structured `criteria[]` (`verificationMethod: deterministic | ai_assisted | human_only`, literal `source_spans`, `required_evidence`, `acceptance_test`). Subjective criteria (*"design moderne"*, *"client satisfait"*) are automatically flagged `human_only` with observable alternatives. **100% of amounts, dates, fees, and VAT are computed deterministically outside the LLM.**
  2. **Design Acceptance Assistant v1 (1 narrow design vertical — Brand Identity or UI/UX):** Runs **deterministic file checks first** (MIME, count, PDF pages, pixel dimensions, clean malware scan), then runs a vision-capable EU LLM to return `met | unmet | insufficient_evidence` with page/region pointers. Report is **strictly private to the freelancer** pre-submission; `insufficient_evidence` never counts as approval.
  3. **Deterministic Notification Templates:** Structured reminder emails (funding, due date, review window) use deterministic rules — **no LLM auto-send**.
- **Explicitly Deferred Post-`C2`:** *Contract Radar* legal RAG, open-ended AI dunning, dev/content Acceptance packs, *Income Intelligence*, and **€0 GPU / fine-tuning spend** (revisit LoRA on Mistral open weights only after `≥ 10,000` rights-cleared reviewed examples and `≥ 50%` unit-cost reduction).
- **Mandatory Quality & Cost Gates:**
  - Frozen, project-separated E2 holdout sets: **100–150 briefs** (Scope) and **60–100 design projects / ≥ 300 criteria** (Acceptance, **≥ 85% evidence-bound accuracy**, false-`met` reported separately).
  - Pass/fail safety suite (prompt injection, fabricated spans, cross-tenant isolation, stale-version invalidation, kill switch).
  - **5% weekly human sampling** of live outputs + hard cost alert above **`€1.50 / AI-active user / month`** (expected blended cost: `€0.30–0.80/user/month`).
  - **Honest fallback:** If `D-AI-001` or E2 evals slip, `C1/C2` launches on schedule with the **manual structured editor + deterministic checks**.

---

## 4. Pillar 3 — Monitoring Milestone Execution & Escrow Fund Release

Tango avoids becoming a heavy project-management tool while giving both parties **auditable, objective closure** at every milestone.

### 4.1 Execution Monitoring Controls

1. **Funded-Before-Work Lock:** Unfunded milestones display a prominent lock warning (*"En attente de financement — ne démarrez pas avant confirmation"*) and block deliverable submission until Lemonway confirms `100%` of the milestone's principal + client fee share.
2. **Deliverable-to-Criterion Tagging & Immutable Seal:** Freelancers upload clean deliverables (raising file cap to `100 MB` + supporting Figma/GitHub links paired with a timestamped export snapshot) and tag each deliverable to the agreement's `criterion_id`s. Submission seals a **frozen delivery manifest (`SHA-256`)** tied to the exact accepted `agreementVersion` and starts the review clock.
3. **Revision-Round Guardrail:** Each milestone carries an agreed `maxRevisionRounds` (default `2`, configurable `0–10`). Each client change request must cite specific unmet criteria and increments `revisionCount`. Once included rounds are exhausted, additional work requires either a **versioned change order (*avenant*)** or entering dispute Stage 1 — eliminating scope creep.
4. **Mid-Flight Change Orders (*Avenants*):** Allows updating scope, due date, or price on a funded project via `agreementVersion + 1` requiring **dual acceptance**. Price increases trigger a targeted top-up payment intent; price reductions unlock only the surplus for refund (net of pro-rata PSP fee) upon dual sign-off.
5. **Deterministic Reminder Ladder (Delivery-Verified):**
   - *Unfunded:* `T+2d`, `T+5d`, `T+10d` (quote expiry notice at `T+14d`).
   - *In progress:* `T-3d` before due date, `T+1d` overdue (prompts delivery or revised-date proposal).
   - *Delivered (Review Window):* `D+0` submission receipt, `D+3` business days, `48h` warning, and `24h` final notice — **gated on persisted email delivery receipts** (never silently advancing a deadline if a client email `HARD_BOUNCED`).

### 4.2 Three Deterministic Release Paths (Zero AI Authority)

| Release Path | Trigger & Evidence Required | Launch Status | Safeguards |
| :--- | :--- | :--- | :--- |
| **1. Explicit Client Approval *(Primary)*** | Client reviews tagged manifest on scoped `/s/[token]` workspace, confirms criteria, and signs off. | **Active (`C1+`)** | Email OTP step-up for releases `≥ €2,500` or new IP/device; verifies zero open dispute, chargeback, or reconciliation hold. |
| **2. Mutually Signed Settlement** | Both parties accept an exact `releaseCents + refundCents === availablePrincipal` proposal in Dispute Stage 1 or Stage 2. | **Active (`C1+`)** | Satisfies Code civil art. 1960 unanimous consent; Maker/Checker dual control for Stage 2/3 ops execution. |
| **3. Deemed Acceptance on Client Silence** | Client takes zero action for `reviewWindowBusinessDays` (default `7` French business days, configurable `5–15`, with 1-click `+5 business days` extension button). | **Disabled (`false`) in `C1/C2`; `C3+` only after `D-LEGAL-001` approval** | All 6 guards required: counsel-approved clause in agreement, `now > reviewDeadlineAt`, delivery + 48h warning confirmed `DELIVERED`, zero open dispute/chargeback/hold, verified freelancer KYC + Status 5 IBAN, milestone in `DELIVERED` state. |

**Accounting Rule:** Tango's `4.9% HT` revenue, `20%` French VAT, Tango fee invoice issuance, and client completion counter fire **exclusively** after Lemonway confirms `release.succeeded` via Verify-by-Fetch.

---

## 5. Pillar 4 — French & EU Legal Framework

### 5.1 Three-Document Contractual Architecture

| Document | Parties | Mandatory Clauses for French Counsel to Draft / Validate | Acceptance Proof |
| :--- | :--- | :--- | :--- |
| **A. Tango CGU / CGV** | Tango SAS ↔ Freelancer & Client | • **Strictly B2B** (explicit exclusion of *Code de la consommation* & 14-day withdrawal; SIREN + *"agissant à titre professionnel"* attestation).<br>• Role as **Lemonway PSP agent** (CMF L.523-1, REGAFI link); never holds funds.<br>• `4.9% HT` (min `€9 HT`, uncapped) `+ 20% TVA`, 3-way bearer, earned on release.<br>• **Refund minus actual non-refundable PSP commission across all 3 fee bearers** (explicitly noting that under `100% Freelancer` fee bearer, the client's recourse for any withheld PSP fee lies against the freelancer under Document C).<br>• AI transparency (Art. 50), non-legal-advice disclaimer (Loi 71-1130), and `aiOptOut`.<br>• Liability cap (fees paid in last 12 months, preserving essential obligation under art. 1170 C. civ.), prohibited sectors, *Loi Eckert*, 15-day update notice, *convention sur la preuve* (art. 1368 C. civ.), Paris *Tribunal des activités économiques*. | Versioned checkbox + SHA-256 + timestamp + IP/UA. |
| **B. Lemonway CGU (*Contrat-Cadre PSP*)** | Lemonway SA ↔ Freelancer & Client | Lemonway's verbatim approved framework payment-services agreement (live PDF link + version ID). | Separate unchecked-by-default explicit checkbox for **both** freelancer and client. |
| **C. Modular *Contrat de Prestation + Convention de Séquestre*** | Freelancer ↔ Client *(Tango named strictly as technical/mandated agent)* | • Fixed lawyer-drafted skeleton + bounded options + structured scope/criteria annex.<br>• **Code civil art. 1956–1960 (*séquestre conventionnel*):** funds released solely on unanimous consent, approved objective condition, signed settlement, arbitral award, or final judgment.<br>• **Code de commerce art. L.441-10:** payment terms `≤ 60d` / `45d EOM`, `€40` recovery indemnity, statutory ECB MRO `+ 10 pts` (`12.40%` H2 2026 / `12.90%` H1 2027).<br>• **IP Transfer (CPI art. L.131-3):** *critical in France* — blanket "all IP transferred" clauses are **void**. Template must enumerate each ceded right, scope, destination, territory, and duration, conditional on **full effective release**.<br>• Included revision rounds, confidentiality, URSSAF vigilance reminder (`≥ €5,000 HT`), and dispute clause (*médiation préalable obligatoire* + optional *clause compromissoire* `≤ €10K` under art. 2061 C. civ.). | **`C1/C2` (`≤ €10K`):** Simple Electronic Signature (*convention sur la preuve* + SHA-256 + email OTP + RFC 3161 qualified timestamp + 10-yr immutable PDF archive).<br>**`C3+` or `> €10K`:** Certified Yousign / Universign AES. |

### 5.2 Regulatory Perimeter & Risk Boundaries

- **No *Recouvrement Amiable* Licensing Trap (CPCE art. R.124-1):** Tango never collects unpaid external invoices in its own name; any *mise en demeure* helper is sent strictly by the freelancer in their own name.
- **B2B *Obligation de Vigilance* (Code du travail art. L.8222-1):** For B2B engagements `≥ €5,000 HT` (project or 12-month aggregate), the **client** is legally required to collect the freelancer's **URSSAF *attestation de vigilance*** + KBIS every 6 months. Tango surfaces a reminder banner and optional PDF vault slot on `≥ €5,000 HT` projects (explicitly clarifying the statutory duty remains on the client).
- **DAC7 Exclusion (Directive 2021/514):** Confirm with tax counsel that Tango qualifies for the **payment-only exclusion** because freelancers bring their own clients (*BYO client*, no marketplace matching/discovery). Keep GTM strictly BYO-client so Tango does not inadvertently trigger DAC7 reporting.
- **P2B (Reg. (EU) 2019/1150) & DSA (Reg. (EU) 2022/2065):** Confirm minimal applicability for BYO-client B2B tooling; naming 2 independent mediators and giving 15-day CGU change notice costs nothing and future-proofs compliance.
- **LCEN & RGPD:** Populate full SAS identity (`SIREN`, `RCS`, share capital, address, EU host) on `/mentions-legales` before `C1`; maintain cookieless analytics (Plausible) so no advertising consent banner is needed; enforce 5-year AML retention, 10-year accounting retention (art. L.123-22 C. com.), and immediate AI DSR deletion.
- **Mandatory Insurance Before `C2`:** *RC Pro* covering SaaS/tech + PSP-agent activity (verify Lemonway minimum, typically `€1–2M`), *RCMS* (D&O), and *Cyber* insurance.

---

## 6. Pillar 5 — Moderation of Disagreements & Chargeback Protection

### 6.1 Core Legal Principle: Tango Is Not a Judge

Under **Code civil art. 1960**, a *séquestre* cannot unilaterally release contested funds over a party's objection without unanimous consent or a judicial/arbitral order. Replacing unilateral staff adjudication with a **4-stage escalation ladder** protects Tango legally, keeps ops costs bounded, and builds two-sided trust.

```mermaid
flowchart TD
  S0["Stage 0: Prevention\nBinary criteria + Pre-flight +\nRevision cap + 1-click +5d extension"] --> D["Dispute Opened\n(Freezes ONLY contested milestone)"]
  D --> S1["Stage 1: Structured Negotiation\nDays 0-5 | 0 EUR fee | Max 2 rounds each\nTarget: 60-70% self-resolved"]
  S1 -- "Both accept proposal" --> EX["Deterministic Execution\n(Release / Refund / Split / Resume)"]
  S1 -- "No agreement by Day 5" --> S2["Stage 2: External Accredited Mediation\nDays 5-15 | CMAP / Medicys / CNPM\nAI = L0 chronological dossier ONLY"]
  S2 -- "Both sign protocole transactionnel\n(Code civil art. 2044)" --> EX
  S2 -- "Either party rejects" --> S3{"Amount & Clause?"}
  S3 -- "<= 10k EUR + arbitration clause" --> ARB["Stage 3A: Fast-Track Online Arbitration\n(e.g. CMAP / FastArbitre / eJust)"]
  S3 -- "> 10k EUR or no clause" --> CRT["Stage 3B: French State Court\n(Tribunal des activites economiques)"]
  ARB --> EX2["Execute Binding Award / Judgment\n(2-Cofounder Maker/Checker + MFA)"]
  CRT --> EX2
```

### 6.2 Operational Mechanics, Fees & SLAs

- **Stage 1 — Structured Self-Service Negotiation (`Days 0–5`, `€0`):** Opening a dispute freezes **only the affected milestone** (other approved/unrelated milestones remain unblocked). Opener chooses a structured reason code (`MISSING_DELIVERABLE`, `SPEC_MISMATCH`, `LATE_DELIVERY`, `SUBJECTIVE_QUALITY`, `NON_RESPONSIVE`, `SCOPE_CREEP`) and makes a concrete opening proposal (`RESUME_DELIVERY`, `RELEASE_PRINCIPAL`, `REFUND_ALL`, or `SPLIT`). Counterparty has 72h to accept or counter (max 2 rounds each). Mutual acceptance executes deterministically at `€0` mediation fee.
- **Stage 2 — External Accredited French Mediator (`Days 5–15`):** Tango partners with an independent accredited French mediation center (e.g., **CMAP**, **Medicys**, or **CNPM**) on a fixed per-case SLA. Tango AI generates strictly an **L0 chronological dossier** (agreement hash, tagged deliverables, revision log, timestamps — zero verdict/split suggestions). Mediation ends in a signed *protocole d'accord transactionnel* (Code civil art. 2044), satisfying art. 1960 unanimous consent.
- **Stage 3 — Impasse (`Day 15+`):** If mediation fails, funds stay safeguarded in Lemonway for a **60-day filing window** for a party to file proof of fast-track arbitration (`≤ €10K` under B2B *clause compromissoire*, art. 2061 C. civ.) or court *assignation*. Tango never confiscates or arbitrarily releases deadlocked funds; long-term unclaimed balances follow Lemonway's *Loi Eckert* / *Caisse des Dépôts* consignment procedure.
- **Mediation Fee (`€49 HT + 2%` Working Assumption) & Split-Dispute `4.9%` Math:**
  - *Collection safeguard:* Because mediation ends in negotiated splits (and a losing party receiving `€0` has nothing to deduct from), evaluate requiring a **refundable 50/50 upfront mediation deposit** (`€24.50 HT + 1%` + TVA each) to enter Stage 2 — refunded to a 100% prevailing party or shared on compromise. Finalize exact tariff once the partner mediator's per-case rate is contracted and calibrate after the first 20–30 cases.
  - *Split-dispute `4.9% HT` rule:* On a `€1,000` milestone split `€600` release / `€400` refund, Tango earns `4.9% HT` on the **released `€600`** (`€29.40 HT`, min `€9 HT` if released `> 0`) and refunds `€400` + unearned client fee minus pro-rata non-refundable PSP commission.
- **Target SLAs:** Instant milestone freeze on filing; `< 1` business day Stage 2 handoff; `10` business days mediation target; `100%` 2-cofounder Maker/Checker + WebAuthn step-up verification on every Stage 2/3 money movement in `C1/C2`.

### 6.3 Card Chargebacks & SEPA Recalls (Separate from Tango Disputes)

- **Structural Prevention:** **`€3,000` `CARD_CB` cap** + mandatory **3DS2 SCA** (issuer liability shift on fraud) + **`SEPA_DIRECT_DEBIT` permanently disabled** + steering larger tickets to Dedicated vIBAN SEPA.
- **Response Protocol:** Incoming chargeback/recall webhook sets `reconciliationHold = true`, freezes all unreleased balances on the project, posts balanced `DISPUTE_CHARGEBACK_RETURN_SUSPENSE` entries, alerts ops (`< 4h` P1 SLA), and exports a complete **representment bundle** (signed agreement SHA-256, 3DS2 reference, client approval IP/OTP/timestamp, delivery manifest SHA-256, audit log) at least 48h before scheme deadline.

---

## 7. Pillar 6 — Tax, E-Invoicing, Unit Economics, Infra & Go-To-Market

### 7.1 Tax, VAT & French E-Invoicing Reform (Live Sept 1, 2026)

1. **VAT Qualification & *Taxe sur les Salaires* Protection (`D-FEE-001`):** Obtain a written French tax-counsel memo confirming `4.9% HT + 20% TVA` (either taxable composite tech/escrow service under CGI art. 256, or explicit VAT option under **CGI art. 260 B**). **Opt in to VAT from Day 1** (do not remain under the `€37,500 HT` *franchise en base de TVA*) to preserve 100% input VAT recovery and avoid the **`4.25%–13.60%` *taxe sur les salaires*** (CGI art. 231, which would otherwise add `~€31K/yr` on a 5-person `€280K` payroll and `~€96K/yr` at 14 staff).
2. **Freelancer *Encaissement* VAT Timing:** Confirm with French tax counsel whether depositing funds into a Lemonway escrow wallet triggers service VAT *encaissement* for the freelancer, or only milestone release when the freelancer gains free disposal of funds.
3. **Plateforme Agréée (PA) & Mandatory Mentions:**
   - **Immediately upon SAS incorporation:** Register Tango SAS with a **Plateforme Agréée (PA)** (e.g., Pennylane or Qonto) to comply with France's mandatory **e-invoice reception** (live since **1 Sept 2026**).
   - **Data model ready now:** Capture the 4 mandatory Sept 2026 invoice mentions — **client SIREN**, billing/delivery address, **operation category (`PS` = *Prestation de services*)**, and freelancer VAT-on-debits / `art. 293 B` exemption flag.
   - **Emission phasing:** In `C1/C2`, Tango emits sequential ordinary PDF invoices for **Tango's own `4.9% HT` fee only** (separate invoice to freelancer and client under `50/50 Split`); freelancer→client invoices remain `DRAFT` helpers. Connect PA API for **Factur-X emission + *e-reporting*** by **Q2 2027** ahead of the **1 Sept 2027** mandatory SME/micro-enterprise deadline (with optional *mandat de facturation*, CGI art. 289 I-2).
4. **Geography Lock (`C1/C2`) & Monthly FEC:** Restrict `C1/C2` strictly to **France-to-France B2B** (both French SIRENs) to defer cross-border EU VIES/reverse-charge (*autoliquidation*, CGI art. 259-1) until `C3+`. Export monthly French **FEC** (*Fichier des Écritures Comptables*, LPF art. A.47 A-1) from `CHART_V2` for Tango's *expert-comptable*.

### 7.2 Reconciled Unit Economics & 3-Year Financial Model (`4.9% HT` Escrow-Only)

#### Per-Milestone Gross Margin Stress Test (Lemonway Starter Pack)

| Milestone Scenario | Tango Fee HT | Lemonway Cost *(est., incl. €0.50 payout)* | Gross Margin (€ / %) |
| :--- | :--- | :--- | :--- |
| **`€100` (min floor) — SEPA vIBAN** | `€9.00` | `€1.20` (`0.30% + €0.40 + €0.50`) | **`€7.80` (`86.7%`)** |
| **`€100` (min floor) — EEA Consumer Card** | `€9.00` | `€1.85` (`1.10% + €0.25 + €0.50`) | **`€7.15` (`79.4%`)** |
| **`€2,000` — EEA Consumer Card** | `€98.00` | `€22.75` | **`€75.25` (`76.8%`)** |
| **`€2,000` — EEA Corp Card *(if ~2.8%)*** | `€98.00` | `€56.75` *(confirm surcharge with Lemonway)* | **`€41.25` (`42.1%`)** |
| **`€5,000` — SEPA vIBAN *(card capped €3K)*** | `€245.00` | `€15.90` | **`€229.10` (`93.5%`)** |
| **`€25,000` — SEPA vIBAN (uncapped)** | `€1,225.00` | `€75.90` | **`€1,149.10` (`93.8%`)** |

- **Fixed Monthly Platform Floor (excl. salaries):** Lemonway `€840` + vIBAN `€250` + EU cloud/DB/S3/email/monitoring `~€350` + insurance `~€200` + PA/AI `~€100` ≈ **`€1,740–1,900/month`** → covered at **`~€45K/month` GMV** (~18 milestones/month).

#### 3-Year P&L Summary — Base Case (HT, Conservative Adoption, Zero Subscription)

| Driver / Line | Year 1 (2027) | Year 2 (2028) | Year 3 (2029) |
| :--- | :---: | :---: | :---: |
| Average active freelancers *(end of year)* | `150` *(400)* | `1,700` *(3,000)* | `5,000` *(7,000)* |
| Annual secured volume per active user | `€18,000` | `€20,000` | `€22,000` |
| **Annual secured volume (GMV)** | **`€2.7M`** | **`€34.0M`** | **`€110.0M`** |
| Flat séquestre take rate (HT) | `4.9%` | `4.9%` | `4.9%` |
| **Gross revenue (HT — 100% Séquestre)** | **`€132K`** | **`€1.67M`** | **`€5.39M`** |
| Lemonway PSP & payment costs (`1.5% → 1.2%`) | `(€41K)` | `(€442K)` | `(€1,320K)` |
| External mediation, AI API & variable ops | `(€5K)` | `(€61K)` | `(€195K)` |
| **Net revenue (Gross margin)** | **`€86K`** *(65%)* | **`€1.16M`** *(70%)* | **`€3.88M`** *(72%)* |
| Total operating costs *(same team/opex envelope)* | `(€330K)` | `(€800K)` | `(€1,600K)` |
| **EBITDA (Pre-tax)** | **`(€244K)`** | **`+€363K`** | **`+€2.28M`** *(42%)* |
| End-of-year cash *(€80K founder + €1.0M Seed M6–9, pre-tax)* | `€836K` | `€1.20M` | `€3.47M` *(~€2.88M post-IS)* |

- **Scenario Stress-Test (Year-3 EBITDA):** **Conservative** (`60%` GMV = `€66M`, `1.5%` PSP, `0.25%` ops, `−10%` OpEx) = **`+€639K`** *(profitable even in downside!)* | **Base** = **`+€2.28M`** *(break-even in Year 2 at `~€23M` GMV)* | **Upside** (`135%` GMV = `€148.5M`, `1.0%` PSP, `+10%` OpEx) = **`+€3.81M`**.
- **Unit Economics (Year 3 Base):** Net revenue/active freelancer = **`~€775/year`** → **`~€1,938` LTV** (conservative 2.5-yr lifetime) against **`€46–70`** blended community/SEO CAC = **`~28×` LTV/CAC** (`~8×` even at `€250` paid CAC).
- **Market Sizing (France, Flat `4.9% HT` Escrow-Only):** **TAM = `€1.47B/yr`** (`2.0M` B2B independents × `€15K` × `4.9%`); **SAM = `€441M/yr`** (`450K` freelancers billing `€30K+` × `€20K` × `4.9%`); **SOM Y3 = `€5.39M`** (`~1.6%` of SAM).

### 7.3 EU Infrastructure, Security & Pilot Go-To-Market

- **EU Production Stack (`D-INFRA-001`):** French/EU compute + static egress IP (Scaleway `fr-par` or AWS `eu-west-3`), managed EU PostgreSQL with PITR & tested restore drill, real EU S3 + KMS + Object Lock (WORM 10-yr legal-hold archive) + ClamAV upload scanner, persisted transactional email receipts/suppressions with SPF/DKIM/DMARC on `usetango.fr` (Brevo Paris or Resend EU), Sentry EU + P1 operational alerts, 2-cofounder WebAuthn hardware MFA (`D-AUTH-001`), and focused external pentest prior to `C3`.
- **Pilot Playbook (`C2` — 15 Design Freelancers):** Provide a 1-page FR/EN **"How to pitch Tango to your client"** sheet framing `2.45% HT` (50/50 split) as a two-sided delivery guarantee + refund path + clear acceptance checklist. Regenerate the 3 promo videos to match flat `4.9% HT` escrow-only messaging before `C3`.
- **North-Star KPIs (`R5` Commercial Gate):** `> 60%` client funding conversion within 72h, `< 5%` dispute rate (target `2–3%` with AI pre-flight), `> 60%` Stage 1 self-resolution rate, `< 1.2%` blended PSP cost, `< €1.50/user/mo` AI cost, `0.00 €` reconciliation variance, `150` active freelancers & `€3M+` annualized GMV in Phase 1.

---

## 8. 14-Week Master Pre-MVP Execution Calendar & Phase 0 Budget

### Critical-Path Timeline

| Window | Corporate, Legal & PSP Track *(Critical Path)* | Product, AI & Operations Readiness Track | Exit Milestone |
| :--- | :--- | :--- | :--- |
| **Weeks 1–2** | Incorporate Tango SAS (`KBIS`, `SIREN`, corporate bank); register with PA for e-invoice reception; engage French commercial/fintech & tax counsel; provision static EU egress IP. | Lock 1 design vertical (Brand Identity vs. UI/UX); finalize external mediator shortlist (CMAP / Medicys / CNPM); freeze pilot cohort recruitment list. | SAS live; Lemonway Starter Pack negotiations underway. |
| **Weeks 2–4** | Sign Lemonway Starter Pack; confirm 7 contractual points; receive `sandbox-api.lemonway.fr` credentials; receive tax-counsel VAT memo (`D-FEE-001`). | Complete `R1` real-sandbox conformance testing (Card `≤ €3K`, Dedicated vIBAN, 3-leg release, net-of-PSP refund, chargeback, daily reconciliation). | **`R1` Certified** on real Lemonway sandbox. |
| **Weeks 3–10** | Submit ACPR **REGAFI PSP-agent dossier** via Lemonway (~2-month instruction); counsel delivers final Documents A/C (CGU, modular contract + CPI L.131-3 IP clause), DPIA & ZDR DPA review. | Build Agreement v2 + milestone monitoring + Stage 1/2 dispute ladder + real EU S3/KMS/ClamAV + persisted email webhooks; run AI E2 golden-set bake-off (Mistral EU vs. Anthropic Bedrock `eu-west-3`, optional behind `D-AI-001`). | Counsel sign-offs (`D-LEGAL-001`, `D-INV-001`, `D-INFRA-001`); AI E2 report ready. |
| **Weeks 8–10** | Bind *RC Pro* (PSP-agent) + D&O + Cyber insurance; sign external accredited mediator agreement; enroll both co-founders on WebAuthn hardware keys (`D-AUTH-001`). | Execute PITR DB restore drill, DSR legal-hold drill, emergency-stop drill, and SPF/DKIM/DMARC verification (`D-OPS-001`). | **ACPR REGAFI listing published**; Go/No-Go sign-off across `D-PSP`..`D-OPS`. |
| **Week 11** | **`R2 / C1` Internal Live Canary:** Co-founders run real-money capped transactions (`≤ €500/tx`, `≤ €2,000` aggregate) for 7 clean days. | Verify `100%` webhook verification, `0` reconciliation exceptions, `0.00 €` wallet/ledger variance, sequential Tango fee invoice + FEC export. | **`C1` Gate Passed.** |
| **Weeks 12–13** | **`R3 / C2` External Design Pilot:** Onboard `≤ 15` invited French design freelancers (`≤ €3,000/tx`, `≤ €30,000` aggregate, France-to-France B2B, 14 clean days). | Weekly 5% AI review (if `D-AI-001` approved), founder-led pilot support, measure funding conversion (`> 60%`) and client feedback; schedule pre-`C3` pentest. | **`C2` Gate Passed** → ready for **`R4 / C3`** (`≤ 100` users) & Seed round. |

### Indicative Phase 0 Capital Envelope *(Excl. Founder Salaries & VAT — Fits Inside `~€80K` Bootstrapped Capital)*

| Budget Line | Indicative Cost Range | Notes |
| :--- | :---: | :--- |
| SAS incorporation, *expert-comptable* setup & PA registration | `€1,000 – €2,000` | Plus `~€50/mo` PA subscription (mandatory reception live Sept 2026) |
| Lemonway Starter Pack setup + 3 months support & Dedicated vIBAN | `€8,760` | `€5,490` one-off setup + `3 × (€840 + €250)` |
| French legal counsel (CGU, modular contract + CPI L.131-3, REGAFI, DPIA/AI) | `€8,000 – €15,000` | Fixed-fee startup pack recommended |
| French tax counsel memo (VAT `256`/`260 B`, *taxe sur les salaires*, *encaissement*, DAC7) | `€2,500 – €4,500` | Required to unlock `D-FEE-001` |
| Insurance (*RC Pro* PSP-agent + D&O + Cyber, Year 1 annual) | `€2,500 – €5,000` | Required before `C2` external pilot |
| EU production infra (Postgres PITR, S3/KMS, static IP, ClamAV, email, Sentry, 3 mo) | `€900 – €1,500` | Scaleway `fr-par` or AWS `eu-west-3` |
| AI E2 dataset annotation & API bake-off (0 GPU spend) | `€1,500 – €3,500` | Optional for `C1/C2` if launching manual-first |
| External mediator onboarding / fixed-fee framework | `€0 – €1,000` | Pay-per-case preferred (CMAP / Medicys / CNPM) |
| External web/API security review / pentest *(ahead of `C3`)* | `€4,000 – €8,000` | Focused on guest tokens, webhooks, upload quarantine, MFA |
| **Total Indicative Phase 0 Outlay** | **`€29,160 – €49,260`** | **Leaves `~€31K–€51K` cash buffer inside `~€80K` founder capital** |
