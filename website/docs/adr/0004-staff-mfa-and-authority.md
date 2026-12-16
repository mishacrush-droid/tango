# ADR 0004 — Phishing-Resistant Staff MFA, RBAC, Maker/Checker & Privileged Audit

- **Status**: Accepted (`R0` Disabled Foundation)
- **Date**: 2026-11-12
- **Deciders**: Security Engineering, Payments Operations Lead

## Context

Stage 1 used a single `OPS` role without multi-factor step-up or dual control. In Commercial Séquestre, internal staff actions (emergency stop, reconciliation adjustments, dispute money movements, webhook/outbox retries, break-glass overrides) carry direct financial and compliance risk.

## Decision

1. **7-Role Granular Staff RBAC (`StaffPermissionRole`)**:
   - `SUPPORT_READ_ONLY`, `KYC_REVIEWER`, `DISPUTE_MEDIATOR`, `FINANCE_OPERATOR`, `FINANCE_APPROVER`, `SECURITY_ADMIN`, `BREAK_GLASS` stored in `staff_role_assignments`.
   - `SUPPORT_READ_ONLY` cannot execute any state or financial mutation.
2. **Server-Verified Phishing-Resistant MFA & 10-Minute Step-Up Freshness**:
   - Staff enroll WebAuthn passkeys/security keys (`staff_mfa_credentials` with monotonic `sign_count` anti-replay) and hashed one-time recovery codes (`staff_recovery_codes`).
   - Consuming a recovery code automatically revokes all other active sessions for that staff user.
   - `assertStaffActionAuthorized` enforces a strict 10-minute server-side freshness window (`STEP_UP_FRESHNESS_WINDOW_MS`) from `sessions.mfa_verified_at`; client-supplied `confirmed: true` flags are ignored.
3. **Maker/Checker Dual Control & Privileged Audit Trail**:
   - High-impact actions (`maker_checker_approvals`) enforce `makerUserId !== checkerUserId` (`DualControlMakerCheckerError`).
   - All privileged reads (signed evidence downloads) and mutations write append-only `privileged_audit_logs` records with justification and auth strength.

## Consequences

- **Positive**: Compromised session cookies or single-operator mistakes cannot unilaterally post compensating journals or toggle platform-wide financial controls.
