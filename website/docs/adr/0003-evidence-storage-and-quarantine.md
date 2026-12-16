# ADR 0003 — Quarantined Evidence Storage, Content Integrity & Legal-Hold DSR

- **Status**: Accepted (`R0` Disabled Foundation; live object storage gated on `D-INFRA-001`)
- **Date**: 2026-11-12
- **Deciders**: Security Engineering, DPO / Privacy Counsel

## Context

Deliverables, contracts, and dispute evidence uploaded by untrusted actors can carry malware, embedded scripts (SVG/PDF), or suffer silent storage corruption. Additionally, RGPD deletion requests (DSR) must purge personal data without destroying evidence held under active dispute or statutory AML/accounting retention.

## Decision

1. **Upload Quarantine Lifecycle (`UPLOADED -> QUARANTINED_SCANNING -> CLEAN | REJECTED`)**:
   - Implemented in `packages/storage/src/index.ts` and `TangoStage2ProductionService`.
   - Strict MIME/extension allowlist and `10 MB` cap; chunked streaming upload computes SHA-256 and verifies optional client-declared SHA-256.
   - `assertCleanEvidenceForAttachment` and `issueSignedEvidenceDownload` block attachment or download (`StorageQuarantineBlockedError`) unless `quarantine_status === 'CLEAN'`.
2. **Malware/Script Inspection & Read-Time SHA-256 Verification**:
   - `inspectBytesForMalwareAndCdr` rejects EICAR signatures, PE/ELF executables, and active `<script>`/`/JS` payloads in SVG/PDF files.
   - Every attachment/download re-verifies object size and SHA-256 against the database's persisted `expected_sha256` (`StorageIntegrityTamperError` on mismatch).
   - Document text extraction (`safeExtractDocumentText`) is fault-isolated and bounded so malformed files never crash worker or web processes.
3. **Legal-Hold-Aware DSR Deletion**:
   - `executeDsrDeletionWorkflow` purges non-held evidence files and `ai_jobs`/`ai_actions` rows while retaining objects under explicit `legal_hold`, open `disputes`, or AML/KYC `kyc_verifications` holds (`PARTIAL_LEGAL_HOLD`).

## Consequences

- **Positive**: Zero unverified binary serving; cryptographic tamper detection; compliant RGPD Art. 17(3)(e) legal-hold retention.
