# ADR 0001 — Provider-Neutral Payment Execution & Separate KYC Boundary

- **Status**: Accepted (`R0` Disabled Foundation; **selected launch PSP: Lemonway (ACPR CIB 16568)**; live/sandbox execution remains gated on `D-PSP-001` pending signed contract, REGAFI agent registration, and credentials)
- **Date**: 2026-11-12
- **Deciders**: Payments Architecture, Security Engineering, Regulatory Counsel

## Context

In Stage 1, payment orchestration coupled simulation-specific fields (`scenario`) directly into the payment contract and executed simulated callbacks inline. For Stage 2 Commercial Séquestre, Tango requires a real-money-ready execution boundary supporting Card/CB and the selected SEPA rail without holding funds on Tango's own balance sheet, while keeping vendor selection (`D-PSP-001`) strictly human-governed.

## Decision

1. **Provider-Neutral Payment Contract (`ProviderNeutralPaymentAdapter`)**:
   - Located in `packages/payments/src/stage2-contracts.ts` (`SELECTED_LAUNCH_PSP_PROVIDER = "lemonway"`).
   - Zero simulation `scenario` parameters exist on the production contract.
   - Supports `CARD_CB` and `SEPA_CREDIT_TRANSFER` (plus Virtual IBAN wire instructions via `bankTransferInstructions`). `SEPA_DIRECT_DEBIT` Core is **not** recommended for escrow due to the 8-week unconditional refund right.
   - Includes wallet-based escrow fields (`payerProviderAccountId`, `escrowWalletId`, `clientFeeTtcCents`, `platformFeeCents`, `feeWalletId`, `nonRefundablePspFeeCents`) to execute Lemonway's 2-step release (P2P split to freelancer wallet + Tango fee wallet, then SEPA Money-Out) and net-of-PSP-fee refunds.
2. **Separate Onboarding/KYC Contract (`KycProvider`)**:
   - Freelancer KYC/KYB/AML onboarding and capability retrieval (`retrieveAccountCapabilities`) are isolated from payment collection so KYC restrictions (`RESTRICTED`, `PAYOUT_DISABLED`, `SUSPENDED`) fail closed before funding or payout.
3. **Durable Intent Before Network Call**:
   - `TangoStage2ProductionService.createDurableFundingIntent` commits `payment_intents`, `funding_reservations`, `fee_quotes`, `hosted_return_nonces`, and `outbox_events` in a single PostgreSQL transaction before any provider call can occur.
   - `dispatchPendingPaymentIntent` executes outside open DB transactions and records `UNKNOWN_OUTCOME` on network timeouts, blocking blind retries until `reconcileUnknownAttemptOutcome()` queries the provider.
4. **UX-Only Hosted Return & Multi-Source Refunds**:
   - `/s/return/[nonce]` is strictly UX-only (`uxOnly: true`) and never credits funds.
   - `createMultiSourceRefundInstructions` slices refunds across original settled `payments` in chronological order rather than collapsing multi-tranche funding into a single source payment.

## Consequences

- **Positive**: Crash-safe idempotency, zero orphan provider charges, clean separation between Stage 1 simulator (`PAYMENTS_MODE=simulated`) and gated `sandbox`/`live` adapters (`GatedBlockedPaymentAdapter` until `D-PSP-001` is approved).
- **Trade-off**: Requires asynchronous worker dispatch and webhook correlation for every state transition.
