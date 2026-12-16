# RGPD Data Map, DPIA Summary, Legal-Hold Retention & AI Governance

## 1. Processing Register & Data Map

| Data Category | Tables / Storage | Legal Basis (RGPD) | Encryption & Redaction | Retention & DSR Disposition |
|---|---|---|---|---|
| Freelancer Account & KYB Identity | `users`, `kyc_verifications` | Art. 6(1)(b) Contract & Art. 6(1)(c) AML/KYC | TLS in transit; PSP-hosted KYC tokens; SIRET/address scoped | Retained under statutory 5-year AML/KYC legal hold (`PARTIAL_LEGAL_HOLD`) |
| Client Guest Contact & Acceptance Evidence | `clients`, `agreement_acceptances`, `client_guest_sessions` | Art. 6(1)(b) Contract & Art. 6(1)(f) Evidentiary proof | Hashed bearer/session tokens (`SHA-256` + pepper); IP/UA recorded on acceptance | 10-year commercial contract accounting/evidentiary archive (Code de commerce L. 123-22) |
| Payment Intents, Ledger & Invoices | `payment_intents`, `fee_quotes`, `ledger_transactions`, `ledger_entries`, `ordinary_invoices` | Art. 6(1)(c) Statutory accounting/tax | DB immutability triggers; PAN/IBAN never stored in logs (`redactSensitiveFields`) | 10-year mandatory statutory retention (`is_live_record` protected from deletion) |
| Uploaded Deliverables & Dispute Evidence | `stored_evidence_objects` + private bucket | Art. 6(1)(b) Contract / Dispute proof | Quarantined scan (`CLEAN` gate), SHA-256 tamper verification, short-lived signed download grants | Purged on DSR **unless** `legal_hold = true` or linked to an open `disputes` record |
| Copilot AI Inputs & Outputs | `ai_jobs`, `ai_actions` | Art. 6(1)(b)/(f) User-initiated assistance | `sanitizeAndMinimizeDocumentForAi` strips IBANs/PANs/tokens & neutralizes prompt injection before inference | Purged immediately on DSR (`executeDsrDeletionWorkflow`) |

---

## 2. DPIA Summary & External AI Gate (`D-AI-001`)

- **Default Posture (`R0`)**: `AI_PROVIDER=mock`, `AI_ALLOW_REAL_DOCUMENTS=false`, `D-AI-001 = BLOCKED_DECISION`. Real customer documents are never transmitted to external LLM APIs until DPO approves signed EU-hosted zero-retention / no-training DPAs.
- **EU Model Allowlist (`APPROVED_EU_MODEL_REGISTRY`)**: Enforced at job enqueue (`UnapprovedAiModelError`).
- **Mandatory Human Authority**:
  1. **Contract Radar**: Advisory risk flags (`>= 90%` precision on 108-contract golden corpus) citing only curated `SAMPLE_LEGAL_SOURCE_REGISTRY` entries.
  2. **Communications Engine**: Deterministic statutory math (`40 €` + `BCE + 10 pts`, Art. L. 441-10 C. com.); `assertDeterministicDunningFactAndEditGuard` blocks altered figures or coercive threats; explicit freelancer approval required (`autoSendAllowed: false`).
  3. **Scope-to-Séquestre Beta**: Candidate spans + deterministic `30/40/30` domain math + edit-distance ratio telemetry.
  4. **Acceptance Assistant Beta**: Restricted strictly to `DESIGN` vertical (`>= 85%` rubric accuracy on 25-case golden set); both freelancer pre-packet review and human client milestone approval remain mandatory.
- **Continuous Governance**: Deterministic `5%` weekly output review sampling (`sampled_for_weekly_review`) + `/ops` budget alert if monthly AI cost exceeds `1,50 €` (`150` cents) per active freelancer + instant `AI_KILL_SWITCH_ACTIVE` toggle.
