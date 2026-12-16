# Tango Stage 2 — Package 0 Baseline Verification Record

**Date Recorded:** 2026-11-12
**Workspace:** `website/` (Tango TypeScript Monorepo)
**VCS State:** Workspace directory is an uninitialized file tree (`git rev-parse HEAD` reported no `.git` repository; file tree treated as the frozen Stage 1 baseline snapshot).
**Release Target:** `R0 — Disabled foundation complete` (all vendor/legal/finance/ops gates in [`stage-2-release-manifest.md`](./stage-2-release-manifest.md) currently `BLOCKED_DECISION`).

---

## 1. Baseline Configuration Shape (Secret-Free)

| Key | Default / Shape | Notes |
|---|---|---|
| `NODE_ENV` | `development \| test \| production` | Defaults to `development` |
| `APP_URL` | `http://localhost:3000` | Public web origin |
| `TANGO_DEMO_MODE` | `true` (Stage 1 demo) | Enables demo persona shortcuts & non-live banner |
| `DATABASE_URL` | `pglite://.data/pglite` or `postgresql://...` | Disposable `pglite://memory` / `.data/pglite-e2e` used in tests |
| `SESSION_SECRET` | `<REDACTED_MIN_16_CHARS>` | Server-side session signing secret |
| `CLIENT_TOKEN_PEPPER` | `<REDACTED_MIN_16_CHARS>` | Pepper for SHA-256 guest token hashing |
| `PSP_WEBHOOK_SECRET` | `<REDACTED_MIN_16_CHARS>` | Simulated PSP HMAC webhook secret |
| `STORAGE_LOCAL_DIR` | `.data/storage` | Disposable `.data/storage-e2e` used in E2E |
| `AI_PROVIDER` | `mock \| anthropic \| mistral` | Defaults to `mock` |
| `AI_ALLOW_REAL_DOCUMENTS` | `false` | Privacy gate blocks non-bundled documents on external LLMs |

---

## 2. Baseline Database Migrations

- `packages/db/src/migrations/0001_initial.sql` (24 PostgreSQL tables: `users`, `sessions`, `magic_link_tokens`, `clients`, `sequestres`, `agreement_versions`, `client_access_tokens`, `milestones`, `milestone_funding_allocations`, `deliverables`, `payments`, `psp_instructions`, `disputes`, `ledger_accounts`, `ledger_transactions`, `ledger_entries`, `webhook_inbox`, `outbox_events`, `draft_invoices`, `ai_actions`, `notifications`, `audit_logs`, `pilot_signups`, `analytics_events`).

---

## 3. Baseline Fixes Applied Before Stage 2 Work

Per Package 0 ("Fix baseline failures before adding Stage 2 behavior. Do not weaken assertions or delete tests to obtain a green run"):

1. **`apps/web/src/app/app/sequestres/[id]/page.tsx`**: Verified deterministic demo client token active existence before pre-populating `demoClientToken` so newly created `DRAFT` séquestres only display a guest link after `send_to_client` persists a valid hashed token.
2. **`apps/web/src/app/api/client/[token]/route.ts`**: Included `duplicateIgnored: replay.alreadyProcessed` in `replay_last_webhook` response to match `ClientGuestWorkspace` idempotency banner expectations.
3. **`apps/web/src/components/OpsConsoleClient.tsx`**: Aligned default split-resolution input values (`1500` € + `1500` €) with the seeded €3,000 disputed milestone's secured unreleased principal invariant.
4. **`playwright.config.ts` & `tests/e2e/stage1-journeys.spec.ts`**: Configured disposable E2E database (`pglite://.data/pglite-e2e`) and storage (`.data/storage-e2e`) across all 12 numbered Stage 1 journeys (`Journey 01` – `Journey 12`).

---

## 4. Verified Baseline Test & Build Results

| Verification Step | Command | Result |
|---|---|---|
| Lint & Architectural Boundaries | `npm run lint` | **PASS** — 79 TypeScript files checked, 0 issues (`no-any`, `@tango/ai` isolated from `@tango/ledger`) |
| Strict TypeScript Build | `npm run typecheck` | **PASS** — `tsc --build tsconfig.json` (0 errors) |
| Unit + 6 Isolated PostgreSQL DB Suites | `npm test` | **PASS** — 15/15 Vitest tests passed (3 unit suites + 6 isolated PGlite PostgreSQL DB suites in 2.64s) |
| Production Web Build | `npm run build` | **PASS** — Next.js 15.5.29 production build compiled all 33 routes cleanly |
| 12 Numbered Browser Journeys | `npx playwright test` | **PASS** — 12/12 Chromium journeys passed in 28.5s on disposable DB & storage |

---

## 5. Pre-Existing Stage 1 Boundaries (Targeted by Stage 2 Packages 1–12)

1. **Simulated-only providers**: `SimulatedPspProvider`, `LocalPrivateStorageProvider`, `LocalMailCatcherProvider`, and synchronous `MockAiProvider` constructed independently without a unified web/worker capability & composition module.
2. **Test-only 2-account mirror ledger**: `PSP_SAFEGUARDED_FUNDS_CONTROL` and `SEQUESTRE_PRINCIPAL_OBLIGATION` only; no production chart of accounts, fee quotes, or independent PSP settlement reconciliation engine.
3. **Worker build & leasing**: `apps/worker` invoked via `tsx` without compiled production artifact, worker lease/fencing tokens, or async `ai_jobs` execution.
4. **Root CI discovery**: Only nested workflow existed; root `.github/workflows/ci.yml` with `working-directory: website` needed.
5. **Operations security & storage**: No WebAuthn MFA, step-up freshness, granular staff RBAC, maker/checker dual control, distributed DB rate limits, or `UPLOADED → QUARANTINED_SCANNING → CLEAN | REJECTED` storage quarantine pipeline.
