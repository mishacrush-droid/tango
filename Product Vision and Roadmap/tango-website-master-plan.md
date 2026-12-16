# Tango Website Master Plan

**Status:** Proposed CTO baseline  
**Date:** 2026-11-10  
**Planning horizon:** Months 0–24 from the actual start of Stage 1; progression is gate-driven, not date-driven  
**Product scope:** Public website, freelancer web application, client payment/acceptance experience, and internal operations console  
**Companion build brief:** `stage-1-kimi-code-prompt.md`

---

## 1. Executive decision

Tango should not be built as a marketing website with a dashboard attached. It is one product with four connected surfaces:

1. **Public acquisition site** — explains the problem, converts freelancers into pilots/customers, supports French SEO, and establishes trust.
2. **Freelancer application** — the main workspace for Séquestre, Copilot, Salaire, invoicing, settings, and eventually agency collaboration.
3. **Client experience** — a low-friction, secure, guest-first flow for reviewing scope, accepting terms, funding, approving milestones, and opening disputes.
4. **Operations console** — KYC exceptions, payment reconciliation, disputes, support, audit history, AI review, and service health.

The build sequence is deliberately risk-ordered:

- **Stage 1 proves the complete product journey with test money.**
- **Stage 2 makes Séquestre safe and legally ready for real money.**
- **Stage 3 turns payment events into recurring Salaire/Pro value.**
- **Stage 4 completes the platform vision and expansion.**
- **Stage 5 makes the whole product world-class in usability, reliability, security, and operability.**

A beautiful interface is not sufficient evidence of progress. Every stage must end with a deployable, working website and a measurable release gate.
