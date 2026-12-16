# Tango Website — Stage 1 MVP & Stage 2 Commercial Séquestre (`R0` Substrate)

> **Current Release Level: `R0 — Disabled foundation complete` (No live money enabled).**  
> By default (`PAYMENTS_MODE=simulated`, `TANGO_DEMO_MODE=true`), the application runs deterministic local simulators for KYC, PSP accounts, card/SEPA funding, milestone releases, and refunds while enforcing fail-closed startup guards (`assertSafeRuntimeStartup`) on all vendor/policy-gated commercial capabilities (`D-PSP-001` through `D-OPS-001`).

Tango is the financial operating system for independent workers in France and Europe. Its wedge is **Tango Séquestre**: milestone-based payment protection built around the French *acompte*.

---

## 1. Monorepo Architecture (`website/`)

```text
website/
  apps/
    web/                 # Next.js 15 App Router PWA (Public FR/EN, Freelancer /app, Guest Client /s/[token], UX Return /s/return/[nonce], Readiness /api/ready, Staff /ops)
    worker/              # Compiled Node ESM worker (dist/index.mjs) with DB leases, fencing tokens, outbox dispatch, unmatched webhook replay & leased ai_jobs
  packages/
    config/              # Zod env schema, fail-closed startup capability matrix, PII/PAN/IBAN log redaction, curated legal source registry
    domain/              # Pricing engine, state machines, 7-role Staff RBAC, 10-min MFA step-up freshness, Maker/Checker dual control, statutory €40 + BCE+10pt calculator
    ledger/              # Stage 1 mirror chart (CHART_V1) + 11-account production chart (CHART_V2), immutable fee quotes & independent settlement reconciliation
    payments/            # Stage 1 SimulatedPspProvider + Stage 2 ProviderNeutralPaymentAdapter, separate KycProvider, key-rotating HMAC & non-poisoning webhook IDs
    storage/             # Unified StorageProvider (local + S3-compatible), upload quarantine, EICAR/script scanner, SHA-256 tamper verification & fault-isolated parser
    ai/                  # Isolated Copilot package (Contract Radar + 108-case golden set, Communications Engine, Scope-to-Séquestre Beta, Design Acceptance Beta + 25-case golden set)
    notifications/       # Local mail catcher + production-shaped TransactionalEmailService (bounce/complaint suppression) + gated ESignatureProvider
    db/                  # PostgreSQL / PGlite + Drizzle ORM, expand-backfill migrations (0001 + 0002 + PG immutability triggers), TangoApplicationService & TangoStage2ProductionService
    ui/                  # Accessible Warm Editorial Ledger design system primitives
    testing/             # Isolated PostgreSQL test harnesses for Stage 1 and Stage 2
  docs/
    architecture.md      # System boundaries, invariants, security model & Stage 2 architecture
    transitions.md       # Entity state transition reference
    adr/                 # ADRs 0001–0005 (Payments, Ledger/Reconciliation, Storage Quarantine, Staff MFA/Authority, Copilot Jobs)
    finance/             # CHART_V2 account catalog, cent vectors & Mermaid safeguarding/authority diagrams
    payments/            # Canonical provider events, key rotation & webhook pipeline
    privacy/             # RGPD data map, DPIA summary, legal-hold DSR retention & AI governance
    runbooks/            # Incident, reconciliation, emergency stop, backup/restore, dispute & Sept 2027 PA discovery runbooks
    release/             # Decision manifest, baseline, C0–C4 canary plan/templates & R0 certification report
```

---

## 2. Quickstart & Verification Commands

```bash
cd website
cp .env.example .env

# 1. Lint & package isolation check (verifies 0 `: any` and 0 ledger/payment/node imports in packages/ai)
npm run lint

# 2. Strict TypeScript check across all workspace packages and apps
npm run typecheck

# 3. Run all Stage 1 + Stage 2 unit, PostgreSQL DB, security & AI golden evaluation suites
npm test

# 4. Build production Next.js web app AND deterministic compiled worker (apps/worker/dist/index.mjs)
npm run build

# 5. Run compiled production worker one-shot cycle (zero tsx runtime dependency)
node ./apps/worker/dist/index.mjs --once

# 6. Run all 15 Playwright E2E browser journeys (12 Stage 1 journeys + 3 Stage 2 UAT journeys)
npm run test:e2e
```
