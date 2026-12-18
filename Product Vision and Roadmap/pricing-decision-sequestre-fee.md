# Pricing Decision — Séquestre Fee (`RC-FLAT-490-HT-V1`)

> **Decision locked 2026-12-17.** Supersedes the 2026-09-24 trust-tiered model (`4.9% / 2.9% / 1.9%` capped at `€990`), the `≤ €1,000` free tier, and the `€14–19/month` *Tango Pro* subscription.

## Summary of Launch Business Model

Tango launches as an **escrow-only** B2B platform (**Tango Séquestre** + MVP AI workflow tools included). Budgeting / salary-smoothing (*Tango Salaire*) and recurring subscriptions (*Tango Pro*) are out of scope at launch.

| Parameter | Decision |
| :--- | :--- |
| **Subscription** | **€0 / month** (no subscription; pay only when a milestone runs through Tango). |
| **Free tier** | **Eliminated** (every transaction is priced). |
| **Transaction fee** | **Flat `4.9% HT`** (`490 bps`) **per milestone tranche**, across all clients regardless of relationship history. |
| **Minimum fee** | **`€9.00 HT` per milestone tranche** (applies when tranche principal is below `€183.67`; applied once per milestone, never doubled on partial slices). |
| **Maximum cap** | **None** (uncapped on large deals). |
| **VAT (TVA)** | **`+20%` French standard TVA** (`5.88% TTC`; `€10.80 TTC` minimum). Confirm final VAT qualification (CGI art. 256 vs. 261 C / 260 B) with French tax counsel under `D-FEE-001`. |
| **Fee bearer** | **3-way flexibility per project:** `50/50 Split`, `100% Freelancer`, or `100% Client`. |
| **Charging & recognition** | Charged **pro-rata per milestone tranche**; **earned strictly upon milestone release**. Upfront client fees stay in `DEFERRED_CLIENT_FEE_LIABILITY` until release. |
| **Refund policy** | On a refunded milestone, Tango refunds **100% of its unearned fee minus the actual non-refundable PSP commission** across all fee-bearer modes (disclosed explicitly in the CGU). |
| **AI workflow tools** | **Included** in the `4.9% HT` fee (Scope-to-Séquestre, Acceptance Assistant, deterministic reminders). |
| **Contested dispute mediation** | **Charged separately** — working assumption **`€49.00 HT + 2%`** of the disputed amount, borne by the losing party (to be calibrated precisely prior to go-live). |
| **Selected launch PSP** | **Lemonway** (ACPR-licensed Payment Institution, CIB 16568), paired with REGAFI PSP-agent registration (CMF art. L.523-1). |

## Rationale

1. **Stronger unit economics:** The prior tiered model eroded blended take rate to `~2.6%` (`~1.0%` net after PSP/dispute costs). Flat `4.9% HT` over Lemonway rails preserves `~3.8%–4.5%` gross margin per deal (before fixed fees), easily funding MVP AI costs (`€0.30–0.80/active user/month`) without a SaaS paywall and cutting break-even volume roughly in half.
2. **Simplicity & trust signal:** One transparent rate (`4.9% HT`, min `€9 HT/milestone`, `€0/month`) removes SaaS fatigue and avoids attracting low-intent free-tier abuse.
3. **French B2B VAT hygiene:** Quoting `HT + 20% TVA` preserves the full `4.9%` revenue (vs. `4.08% HT` if VAT were absorbed in `4.9% TTC`), matches French B2B convention (VAT-registered clients and established freelancers reclaim TVA), preserves 100% input VAT recovery for Tango, and avoids the French *taxe sur les salaires* (CGI art. 231, up to `13.6%` of gross payroll) that hits VAT-exempt companies.
4. **Relationship history preserved:** Clean completion counts (`NEW / PROVEN / TRUSTED`) remain stored as non-pricing client history for display and the future payor reliability graph.
