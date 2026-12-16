# RFC-001 — Tango AI Architecture

| <br />         | <br />                |
| -------------- | --------------------- |
| **Status**     | Approved in principle |
| **Date**       | 2026-09-25            |
| **Authors**    | CPO/CTO (Kimi), CEO   |
| **Reviewers**  | CEO                   |
| **Supersedes** | —                     |

***

## 1. Purpose

This RFC defines how AI is built into Tango as integral plumbing — not a standalone feature. It records the CEO-approved strategy decisions, specifies the five AI jobs end-to-end, defines the system architecture, evaluation infrastructure, provider strategy, compliance posture, cost model, and the 12-week build plan for Phase 1 (MVP Séquestre).

## 2. Approved decisions (locked 2026-09-25)

1. **Two-provider strategy:** Anthropic (primary, quality tier) + Mistral (secondary, EU residency tier). OpenAI retained as volume-tier option. All access through a provider-abstraction layer.
2. **No-chatbot philosophy:** Tango ships no general-purpose AI chat surface. AI lives inside workflow moments and acts on artifacts (devis, contracts, deliverables, invoices, messages).
3. **Acceptance Assistant green-lit** as the hardest and most differentiating AI investment.

## 3. Design principles

* **P1 — AI acts on artifacts, not conversations.** Inputs are workflow objects; outputs are drafts, flags, and packets inside the workflow.

* **P2 — AI proposes, humans approve.** No AI-originated action leaves the system without an approve/edit/reject gate. Autonomy is earned per user (auto-send unlocks after N consecutive clean approvals, default N=10), never assumed.

* **P3 — Every AI action feeds the moat.** Contract flags, acceptance outcomes, dunning response rates, and dispute resolutions are logged as structured data and compound into the payor reliability graph.

* **P4 — The LLM never invents a number.** All figures (forecasts, penalties, tax rates, balances) come from deterministic engines or the ledger; the model narrates, it does not calculate.

## 4. The five AI jobs

### JOB-1 — Scope-to-Séquestre

| Field          | Value                                                                                                          |
| -------------- | -------------------------------------------------------------------------------------------------------------- |
| Trigger        | `client_thread.forwarded` (email forward / brief upload)                                                       |
| Input          | Client thread text, freelancer profile (rates, sector, legal form), historical séquestres                      |
| Output         | Draft séquestre proposal: scope, milestone split, amounts, acompte %, payment terms with French legal mentions |
| Model tier     | Quality (Sonnet 5)                                                                                             |
| UX surface     | Review screen: "Your proposal is ready — 3 min instead of 30"                                                  |
| Approval gate  | Freelancer edits/approves before anything reaches the client                                                   |
| Success metric | Time-to-first-séquestre; proposal edit distance (lower = better drafts)                                        |
| Difficulty     | Low–medium                                                                                                     |
| Phase          | 1 (MVP)                                                                                                        |

Output schema (abridged):

```json
{
  "title": "string",
  "milestones": [{"label": "string", "amount_eur": 0, "due_rule": "string"}],
  "acompte_pct": 30,
  "payment_terms_days": 30,
  "legal_mentions": ["string"],
  "assumptions": ["string"]
}
```

### JOB-2 — Contract Radar

| Field          | Value                                                                        |
| -------------- | ---------------------------------------------------------------------------- |
| Trigger        | `contract.uploaded`                                                          |
| Input          | Contract/PO document (PDF/docx/text)                                         |
| Output         | Risk flags with clause citations, plain-language summary, suggested redlines |
| Model tier     | Quality (Sonnet 5) + RAG legal corpus                                        |
| UX surface     | Flag list on the séquestre detail page; severity-coded                       |
| Approval gate  | None (advisory only); disclaimer "triage, not legal advice"                  |
| Success metric | Flag precision/recall on golden set; % flags marked useful                   |
| Difficulty     | Medium (legal nuance; requires curated corpus)                               |
| Phase          | 1 (MVP)                                                                      |

Flag taxonomy v1: IP assignment overreach; unlimited revisions; payment terms > legal cap (L441-10: 60 days invoice / 45 days end of month); missing late-penalty clause; unilateral termination; non-compete scope; jurisdiction.

### JOB-3 — Communications Engine

| Field          | Value                                                                                                                                                                             |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Trigger        | `milestone.due_soon`, `funding.requested`, `invoice.overdue` (D+1, D+7, D+15)                                                                                                     |
| Input          | Context object (séquestre state, amounts, counterpart, history), tone profile                                                                                                     |
| Output         | Draft message per ladder step: funding request → relance amiable → firm reminder → mise en demeure (with €40 forfaitaire + BCE+10pt penalty computation from deterministic rules) |
| Model tier     | Volume tier for nudges (Haiku/Small/Luna); Quality tier for mise en demeure                                                                                                       |
| UX surface     | Notification with preview → approve/edit/send                                                                                                                                     |
| Approval gate  | Every send, until per-user auto-send unlocks (P2)                                                                                                                                 |
| Success metric | Response time to funded/approved; dunning recovery rate; unsubscribe/complaint rate ≈ 0                                                                                           |
| Difficulty     | Low–medium                                                                                                                                                                        |
| Phase          | 1 (MVP)                                                                                                                                                                           |

### JOB-4 — Acceptance Assistant (flagship)

| Field          | Value                                                                                                                      |
| -------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Trigger        | `deliverable.submitted`                                                                                                    |
| Input          | Milestone spec (from séquestre), deliverable artifacts (files, links, repo diff, images)                                   |
| Output         | Acceptance packet: spec checklist ✓/✗ with evidence pointers, gap list, draft client message; on dispute: evidence dossier |
| Model tier     | Quality (Sonnet 5), vision-capable; escalation tier (Opus 5.5) for dispute dossiers                                        |
| UX surface     | Freelancer: pre-flight gap report before client sees anything. Client: structured review page → one-tap approve            |
| Approval gate  | Freelancer approves packet release; client approval releases funds (existing escrow flow)                                  |
| Success metric | Dispute rate (target 5% → 2–3%); time-to-approval; % gaps fixed pre-submission                                             |
| Difficulty     | **High** — per-vertical packs                                                                                              |
| Phase          | 1 pilot: design vertical only; Phase 2: dev + content                                                                      |

Vertical packs v1: design (deliverables vs brief: formats, counts, variants); dev (repo diff vs spec items); content (word count, tone, checklist items). Each pack is a curated rubric + extraction prompts + golden set.

### JOB-5 — Income Intelligence

| Field          | Value                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------- |
| Trigger        | Weekly cron + `release.completed` + `séquestre.signed`                                                              |
| Input          | Ledger history, pipeline (signed séquestres), seasonality per sector                                                |
| Output         | Deterministic forecast (time-series model); LLM narrates in plain French/English; low-month alerts 60–90 days ahead |
| Model tier     | Forecast: gradient boosting / Prophet-class model (not LLM). Narration: Volume tier                                 |
| UX surface     | Salaire dashboard card + alert notifications                                                                        |
| Approval gate  | None (informational); P4 applies — numbers from engine only                                                         |
| Success metric | Forecast MAPE; weekly active rate of Salaire dashboard                                                              |
| Difficulty     | Medium (data quality, not model quality)                                                                            |
| Phase          | 2                                                                                                                   |

## 5. System architecture

### 5.1 Pipeline pattern

Every AI capability is a typed job off the ledger event bus:

```
domain event → input schema (validated) → model call (routed)
  → structured JSON output (schema-validated) → proposed domain action
  → human approval gate → commit to domain state → audit log
```

Hard constraints: AI never writes money state directly; the PSP ledger remains source of truth; unparseable or schema-invalid output = automatic retry once, then graceful degradation (feature shows "unavailable", never wrong output).

### 5.2 Provider abstraction layer

Thin internal router (~200 lines) with per-job config: `{primary_model, fallback_model, max_tokens, temperature, cache_policy}`. No model names in feature code. Enables: A/B eval on model swaps, instant fallback on provider outage, cost routing.

### 5.3 Model routing table (as of 2026-09, \$/MTok in/out)

| Tier       | Work                                                  | Models                                            | Price                                   |
| ---------- | ----------------------------------------------------- | ------------------------------------------------- | --------------------------------------- |
| Volume     | extraction, classification, nudges, narration         | Claude Haiku 4.5 / Mistral Small 4 / GPT-5.6 Luna | \$1/\$5 · \$0.15/\$0.60 · \$0.20/\$1.20 |
| Quality    | proposals, contract scan, acceptance, mise en demeure | Claude Sonnet 5 (primary)                         | \$2/\$10                                |
| Escalation | dispute dossiers                                      | Claude Opus 5.5                                   | \$4/\$20                                |

Levers applied by default: prompt caching (system prompts + legal corpus cached; \~90% off cached reads), Batch API (−50%) for non-interactive jobs (weekly forecasts, corpus re-indexing).

### 5.4 RAG legal corpus

Curated, versioned corpus: Code de commerce payment articles, URSSAF cotisation rates, TVA franchise thresholds, e-invoicing (plateforme agréée) specs. Embeddings in **pgvector** inside Postgres (no separate vector DB at our scale). Every AI answer touching law cites its source in the UI. Corpus changes are pull requests with review.

### 5.5 Audit log (mandatory, money domain)

Table `ai_actions`: `id, job_type, input_hash, model, prompt_version, tokens_in/out, cost_eur, output_json, human_decision (approved/edited/rejected), decided_by, created_at`. Basis for evals, cost dashboards, dispute evidence, and future AI Act documentation.

### 5.6 Prompt & version management

Prompts are code: versioned in repo, reviewed in PRs, deployed with feature flags, rolled back independently. Prompt changes require eval-suite pass (see §6).

## 6. Evaluation infrastructure

* Golden sets per job: JOB-1 (50 threads → expected structures), JOB-2 (100+ annotated contracts), JOB-3 (tone + legal-correctness checks), JOB-4 (per-vertical rubric cases).

* Eval gate in CI: prompt/model change merges only if thresholds hold (JOB-2 flag precision ≥ 90%; JOB-4 checklist item accuracy ≥ 85% v1 target).

* Production sampling: 5% of live outputs human-reviewed weekly; drift dashboard per job.

* Cost dashboard: per job, per user, per model; alert if blended cost/active user > €1.50/month.

## 7. Data protection & compliance

* **EU processing:** Anthropic via AWS Bedrock eu-west-3 (Paris) or Mistral native EU. DPA + zero-retention terms with both providers.

* **RGPD:** DPIA before Phase 1 launch; PII minimization in prompts (strip to necessary fields); no training on user data (API terms); data-subject deletion propagates to ai\_actions (hash inputs).

* **EU AI Act:** Jobs 1–5 are limited-risk → Article 50 transparency duties (in force since 2026-08-02): UI labels "AI-generated draft", marked AI content. **Phase-3 advances/credit scoring = Annex III high-risk, obligations from 2027-12-02** (Digital Omnibus): risk management, data governance, logging, human oversight, conformity assessment. We design logging/oversight from day 1 so conformity is a byproduct.

* **No autonomous money movement** — also enforced by PSP agent model (PSD2).

## 8. Cost model

Per-job budgets (Sonnet 5 rates, before caching/batch discounts):

| Job                | Tokens in/out | Cost/run | Freq/mo | Monthly |
| ------------------ | ------------- | -------- | ------- | ------- |
| JOB-1              | 8K / 2K       | \$0.04   | 3       | \$0.11  |
| JOB-2              | 20K / 1.5K    | \$0.05   | 2       | \$0.11  |
| JOB-3              | 3K / 0.8K     | \$0.01   | 4       | \$0.06  |
| JOB-4              | 30K / 3K      | \$0.09   | 2       | \$0.18  |
| JOB-5              | 5K / 1K       | \$0.02   | 8       | \$0.16  |
| Routing/extraction | —             | \~\$0.02 | —       | \$0.02  |

**Blended: €0.30–0.80 / active user / month** (light users €0.10–0.20).

| Scale            | API spend/mo | Context                                 |
| ---------------- | ------------ | --------------------------------------- |
| 100 active users | \~€50        | pilot                                   |
| 1,000            | \~€500       | vs €14–19K Pro MRR → AI = 3–5% of price |
| 10,000           | \~€5K        | caching/batch push this down \~30%      |

Build cost: 2 senior engineers × 10–12 weeks for Jobs 1–4 v1. Infra at pilot: €500–1,500/month (API + pgvector + eval harness).

## 9. Provider strategy

* **Primary: Anthropic** — quality tier (Sonnet 5), escalation (Opus 5.5).

* **Secondary: Mistral** — EU residency tier, French ecosystem credibility, aggressive pricing (Large 3 \$0.50/\$1.50), open-weights hedge.

* **Volume option: OpenAI** (GPT-5.6 Luna \$0.20/\$1.20) for high-frequency low-stakes tasks if evals pass.

* **No foundation model training.** Revisit only at sustained >10M tokens/day — and then via Mistral open weights (Apache 2.0) self-hosted, not from-scratch training.

* **Year-2 decision gate:** LoRA adapters on open weights for highest-volume narrow tasks (contract clause extraction, dispute classification), triggered when we hold ≥10K labeled examples and the latency/cost/quality curve justifies it.

## 10. Build plan (12 weeks, Phase 1)

| Weeks   | Deliverable                                                        |
| ------- | ------------------------------------------------------------------ |
| 1–2     | Provider abstraction layer, ai\_actions log, eval harness skeleton |
| 3–5     | JOB-1 Scope-to-Séquestre (incl. email-forward intake)              |
| 4–6     | JOB-3 Communications Engine (nudges + dunning ladder v1)           |
| 6–8     | JOB-2 Contract Radar (+ legal corpus v1, pgvector)                 |
| 8–12    | JOB-4 Acceptance Assistant, design vertical pilot                  |
| ongoing | Golden sets, weekly production sampling, cost dashboard            |

Phase 2 adds JOB-5 (forecast engine + narration) and extends JOB-4 to dev/content verticals.

## 11. Risks and mitigations

| Risk                                                | Mitigation                                                                                                               |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Legal nuance errors in JOB-2                        | Curated corpus + citations + "triage, not advice" disclaimer + 90% precision gate                                        |
| Acceptance Assistant false ✓/✗ erodes trust         | Pre-flight positioning (helps freelancer first), per-vertical rollout, client sees packet only after freelancer approval |
| Tone misfires in dunning damage client relationship | Tone profiles, approval gate, auto-send only after N clean approvals                                                     |
| Provider outage/deprecation                         | Abstraction layer + fallback model per job + eval-gated swaps                                                            |
| Cost creep at scale                                 | Volume-tier routing, caching, batch, per-user cost alerts                                                                |
| AI Act scope creep                                  | Artifact-based design keeps Jobs 1–5 limited-risk; Phase-3 high-risk program starts mid-2027                             |

## 12. Open questions

1. Email-forward intake: unique per-user inbound address vs. Chrome extension — decide at Week 3.
2. Auto-send unlock threshold N: start 10, tune with complaint data.
3. Dispute dossier escalation to Opus 5.5: measure whether quality delta justifies 2× price vs Sonnet 5.
4. Vision packs for design vertical: Sonnet 5 vision vs Ministral 14B for budget image checks — eval in Week 9.
