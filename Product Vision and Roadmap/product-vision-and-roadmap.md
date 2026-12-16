# Tango — Product Vision & Roadmap

> Recovered from the founding conversation of 2026-09-24. This is the canonical product specification for the business plan.

## The core insight: these aren't two products, they're one loop

The two founding ideas are the same coin, two sides:

- **Idea 1 (escrow)** solves money *arriving* — the trust problem at the moment of the transaction.
- **Idea 2 (income planning)** solves money *lasting* — the volatility problem after the transaction.

The merge is almost mechanical: **the account where payment gets secured is the account that should plan your life.** Escrow gives us real-time, verified income data before anyone else sees it — no bank sync lag, no guessing. Planning gives us retention between projects, where pure escrow tools die. Escrow without planning is a feature (Tripartie does it); planning without transaction control is a budgeting app (a crowded graveyard). Together: **the financial operating system for independent workers.**

**Vision statement:** *Tango makes freelance income feel like a salary — secured before the work starts, smoothed after it lands.*

The name earns itself: trust takes two. Every transaction on Tango is a dance between freelancer and client, and we're the floor they dance on.

## The product: three pillars, one account

**1. Tango Séquestre (the wedge).** Milestone-based escrow, productized around the French *acompte*. The freelancer sends a proposal; the client funds a 30% deposit (or full amount) into a segregated account held by our licensed PSP partner; funds release per validated milestone. Both sides protected — the client gets a refund path if delivery fails, which is what makes *them* accept funding upfront. We never touch funds ourselves: third-party collection is criminally sanctioned in France without ACPR status, so we operate as a registered agent of a licensed PSP (Lemonway, Mangopay, or Stripe Connect under CMF L.523-1).

**2. Tango Salaire (the retention engine).** The moment a milestone releases, Tango splits it automatically: URSSAF cotisations provisioned (~21–22% for services), TVA set aside if applicable, savings swept based on your 90-day income average — and the rest paid to you as a steady *monthly amount you chose*. Low-revenue months are flagged 60–90 days before they bite, using your pipeline (signed séquestres, recurring clients, seasonality). Open Banking aggregation (DSP2, via Powens or Budget Insight) folds in income earned outside Tango so the forecast is complete, not partial.

**3. Tango Copilot (the AI layer, woven through both).**
- **Contract & devis scanner:** upload any client contract, get flagged on risky payment clauses, IP traps, abusive revision terms — before you sign.
- **Smart milestones:** AI proposes milestone splits and deposit % based on project type and amount.
- **Relance automation with teeth:** escalating dunning sequences that cite the law correctly — the €40 fixed recovery indemnity, penalties at BCE rate +10 points, and the new no-judge recovery procedure for commercial claims.
- **Cash-flow forecasting:** the 90-day average is v1; the copilot learns seasonality per freelancer and per sector.

## Why France, why now

Three converging facts make this a France-first product, not a France-only product:

**The pain is structural.** 82% of French businesses suffer late payments, and TPEs/freelancers are hit hardest — 70% saw delays lengthen, with average delays of 42 days for the smallest structures; half say the impact on cash flow is "critical". 53% of French freelancers report difficulty getting paid quickly (Malt/BCG). Late payments are linked to roughly 25% of business failures.

**The market is big and growing.** ~1.3M freelancers in France, projected past 1.5M by 2030; 3.19M registered micro-entrepreneurs with ~1.6M economically active; 758,600 new micro-enterprises created in 2025 alone (65% of all new businesses).

**The timing hook is regulatory, and it's a gift.** On 1 September 2026 every French business must be able to receive electronic invoices via a government-approved *plateforme agréée*; emission becomes mandatory for micro-enterprises and SMEs in the second wave (currently 1 September 2027). Every freelancer in France is being forced to pick an invoicing rail in the next 12 months. If Tango is that rail — with escrow built into the invoice itself — we ride a mandatory national migration instead of fighting for attention.

## Competitive landscape — and the gap

| Player | What they do | What they miss |
|---|---|---|
| Indy, Abby, Shine, Tiime, Freebe | Invoicing, URSSAF declarations, banking, admin | Payment **security** — they track money, they don't protect it. Abby is now an approved e-invoicing platform with 100k+ users, which proves the rail, not the trust layer. |
| Tripartie | French escrow for marketplaces/C2C (Freebe partner) | Generic dispute-resolution focus; no freelancer workflow, no income layer, no invoicing |
| Malt, Upwork | Platform-internal escrow | Only works for on-platform clients. The entire direct-client market — where the real money and the real impayés live — is unprotected |
| YNAB / Copilot / Bankin' | Budgeting | Assume salaried income; no tax provisioning, no transaction control |

**The gap:** nobody owns the *moment of payment* for off-platform independent work. That's Tango.

## Business model

- **Séquestre fee:** tiered by relationship trust — 4.9% new client / 2.9% proven / 1.9% trusted (see pricing decision note). Payable by either party or split — freelancer typically passes it as "paiement sécurisé" on the devis. Free tier: escrow up to €1,000/project to seed habit.
- **Tango Pro:** €14–19/month — Copilot, forecasting, salary smoothing, unlimited relances, e-invoicing compliance.
- **Phase 3 revenue:** margin on instant advances against escrowed milestones (our data makes us the only sane underwriter), float yield via PSP, FX on EU cross-border.

## Roadmap

**Phase 0 — Validation (Months 0–3, ~€50K)**
30–40 structured interviews with French freelancers billing €30K+ (creative, dev, consulting). Landing page + waitlist with fake-door pricing on the séquestre fee. Select PSP partner (Lemonway/Mangopay vs Stripe Connect — escrow-style holds favor the French two), register as agent, retain counsel on ACPR posture. **Gate:** 40%+ of interviewees commit to piloting; <15% client-side rejection rate in simulated pitch.

**Phase 1 — MVP: Tango Séquestre (Months 3–9)**
Freelancer onboarding + KYC via PSP, acompte-based milestone contracts (French-law-compliant templates), client funding page (CB + SEPA), release/dispute flows, automated relances, compliant invoicing, Copilot v1 (contract scanner + dunning writer). Web app only, mobile-responsive. **Gate:** 150 active freelancers, €3M+ annualized secured volume, dispute rate <5%, client-side funding conversion >60%.

**Phase 2 — Tango Salaire (Months 9–15)**
Automatic splits at release (cotisations/TVA/savings), simulated monthly salary, 90-day forecasting with low-month alerts, DSP2 aggregation for external income, Copilot forecasting. **Gate:** 50%+ of séquestre users activate Salaire; planning NPS >45; MRR covers burn on core team.

**Phase 3 — Platform & expansion (Months 15–24)**
E-invoicing-native via plateforme agréée partnership (or our own immatriculation if volume justifies it) ahead of the 2027 emission deadline; instant advances on escrowed milestones with a lending partner; agency tier (multi-freelancer projects); Belgium/Spain/Germany via EU passporting through our PSP. **Gate:** e-invoice attached séquestres >30% of volume; advance product NPL <2%.

**Tech foundation:** TypeScript monorepo, Next.js PWA, Postgres double-entry ledger with PSP webhooks as the source of truth (never trust our own DB over the PSP), event-driven architecture, LLM copilot on Claude, RGPD-by-design with EU hosting. The ledger is the product — everything else is a view.

## The moat

Every séquestre teaches us who pays, who delays, who disputes — per company, per sector, per region. That **payor reliability graph** doesn't exist anywhere in France (Malt's is locked to its marketplace). In Phase 3 it underwrites advances, prices risk, and becomes a B2B credit-scoring asset. Combined with the switching cost of "my taxes and salary smoothing live here," we get a data moat *and* a behavior moat.

## Biggest risks, honestly

1. **Client-side friction** — the client must agree to fund escrow. Mitigation: partial acompte escrow (30% is already French commercial custom, we're just productizing it), and genuine two-sided value (delivery guarantee + refund path).
2. **Dispute economics** — human arbitration destroys margins. Mitigation: evidence-based auto-resolution for clear cases, mediation partner for the rest, dispute fee on the losing side.
3. **Regulatory drift** — the e-invoicing calendar has slipped twice already. We build for the direction, not the dates.
4. **Malt builds this.** Possible. But their incentive is keeping transactions on-platform; the direct-relationship market is structurally out of their lane.
