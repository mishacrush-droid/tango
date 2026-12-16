# ADR 0005 — Isolated Copilot AI Package, Leased Worker Jobs & Deterministic Fact Guards

- **Status**: Accepted (`R0` Disabled Foundation; external real-document LLM gated on `D-AI-001`)
- **Date**: 2026-11-12
- **Deciders**: AI Architecture Lead, Legal & DPO

## Context

Per `docs/rfc-001-ai-architecture.md`, Tango Copilot assists with contract review, communications drafting, scope structuring, and design-vertical pre-flight checks, but must never hold financial authority, invent statutory penalty figures, or send unapproved messages.

## Decision

1. **Compile-Time & Lint-Time Package Isolation**:
   - `packages/ai` is forbidden by `scripts/lint.mjs` from importing `@tango/ledger`, `@tango/payments`, or `node:*` modules.
2. **Leased Worker Orchestration (`ai_jobs`) with Fencing Tokens**:
   - Jobs run asynchronously via `worker_leases` and monotonic `fencing_token` verification (`assertActiveFencingToken` before and after execution) with bounded retries, exponential backoff, and `DEAD_LETTER` isolation.
3. **EU Model Allowlist, PII Minimization & Governance**:
   - `APPROVED_EU_MODEL_REGISTRY` blocks external providers (`UnapprovedAiModelError`) until `D-AI-001` zero-retention/no-training DPA evidence is approved.
   - `sanitizeAndMinimizeDocumentForAi` neutralizes prompt-injection directives and redacts IBANs/PANs/tokens prior to inference.
   - Deterministic `5%` weekly review sampling (`sampled_for_weekly_review`) and monthly budget alerting (`> €1.50` per active user) surface in `/ops`.
4. **Deterministic Legal & Arithmetic Guards**:
   - Late-payment figures (`€40` fixed indemnity + `BCE + 10 pts` under Art. L. 441-10 C. com.) and milestone allocations (`30/40/30`) are computed exclusively in `@tango/domain`; `assertDeterministicDunningFactAndEditGuard` blocks edits that alter amounts/dates or introduce coercive threats.
   - Acceptance Assistant Beta rejects non-`DESIGN` verticals (`UnsupportedAcceptanceVerticalError`).

## Consequences

- **Positive**: Zero AI path can move money, adjudicate disputes, fabricate legal citations outside `SAMPLE_LEGAL_SOURCE_REGISTRY`, or silently auto-send communications.
