# Tango Stage 2 Commercial Séquestre — Certification Report (`R0`)

- **Achieved Release Level**: **`R0 — Disabled foundation complete`**
- **Certification Date**: `2026-11-12`
- **Live Money Statement**: **No live money was enabled or moved by the coding agent.** `PAYMENTS_MODE=simulated`, `FEE_COLLECTION_ENABLED=false`, `ESIGNATURE_ENABLED=false`, `ORDINARY_INVOICE_ISSUANCE_ENABLED=false`, and `AI_ALLOW_REAL_DOCUMENTS=false` remain enforced by fail-closed startup guards (`assertSafeRuntimeStartup`).

---

## 1. Automated Verification Summary

| Verification Gate | Command | Result |
|---|---|---|
| **Static Lint & Package Isolation** | `npm run lint` (`scripts/lint.mjs`) | **PASS** — Zero `: any` / `as any`; `packages/ai` isolated from `@tango/ledger`, `@tango/payments`, and `node:*` |
| **Strict TypeScript Build** | `npm run typecheck` (`tsc --build`) | **PASS** — `0` errors across all packages, `apps/web`, and `apps/worker` |
| **Stage 1 Unit & 6 Isolated DB Suites** | `vitest run tests/unit-and-integration.test.ts` | **PASS** — `15/15` tests green (zero regression) |
| **Stage 2 Foundation & Security Suites** | `vitest run tests/stage2-foundation.test.ts` | **PASS** — `8/8` suites green (startup matrix, durable intents, crash safety, `UNKNOWN_OUTCOME` lookup, UX-only return nonces, late settlement after cancel, multi-source refunds, non-poisoning webhooks, key rotation, PG immutability triggers, `CHART_V2` cent vectors, Maker/Checker reconciliation, WebAuthn MFA + recovery-code session revocation, malware quarantine, SHA-256 tamper detection, legal-hold DSR, worker fencing, distributed rate limits, `D-INV-001` gate) |
| **Stage 2 Copilot AI Golden Evaluations** | `vitest run tests/stage2-ai-evaluation.test.ts` | **PASS** — `3/3` suites green (`108`-contract Radar corpus `>= 90%` precision + `100%` adversarial injection immunity; `25`-case Design Acceptance Beta `>= 85%` accuracy + non-design rejection; deterministic `40 €` + `BCE+10pt` dunning guard, duplicate-send prevention, bounce suppression, `5%` weekly sampling & `1,50 €/user` monthly cost alert) |
| **Compiled Production Builds** | `npm run build` (`next build` + `scripts/build-worker.mjs`) | **PASS** — Next.js App Router (`33` routes) + deterministic `apps/worker/dist/index.mjs` (`--once` verified without `tsx`) |
| **Playwright Browser Journeys** | `npm run test:e2e` | **15 journeys** (`12` Stage 1 journeys + `3` Stage 2 UAT journeys on `/api/ready`, `/s/return/[nonce]`, and `/ops`) |

---

## 2. Human-Owned Gates Required Before `R1`–`R5`

| Decision ID | Accountable Owner | Required Artifact Before Flipping Config | Target Level |
|---|---|---|---|
| **`D-PSP-001`** | Head of Payments + Regulatory Counsel | Signed licensed PSP contract, ACPR safeguarding opinion, selected SEPA rail (`SCT` vs `SDD`), sandbox credentials | `R1` (Sandbox) -> `R2` (`C1` Canary) |
| **`D-FEE-001`** | VP Finance + CFO + Tax Counsel | Approved rate card, fee-bearer rules, `20%` French VAT invoicing mapping (`CHART_V2`) | `R2` |
| **`D-LEGAL-001`** | General Counsel | Counsel-approved French/English commercial Séquestre terms & optional e-signature provider contract | `R2` |
| **`D-INV-001`** | Tax Counsel + Product | Approved ordinary sequential invoice/credit-note numbering & VAT wording (prior to Sept 2027 PA mandate) | `R2` |
| **`D-AI-001`** | DPO + AI Lead | Signed EU-hosted zero-retention / no-training LLM DPA & completed DPIA sign-off | `R2` |
| **`D-INFRA-001`** | Infrastructure & Security Lead | Production PostgreSQL PITR, KMS-encrypted S3-compatible private bucket, WAF/TLS, secret manager | `R2` |
| **`D-AUTH-001`** | Security Lead | Production WebAuthn RP ID binding & hardware key enrollment for all staff operators | `R2` |
| **`D-OPS-001`** | Head of Operations | Staffed Maker/Checker finance roster, daily settlement reconciliation sign-off cadence, mediation partner | `R2`–`R5` |
