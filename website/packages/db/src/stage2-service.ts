import crypto from "node:crypto";
import { and, desc, eq, inArray, lte, sql } from "drizzle-orm";
import { EmergencyStopBlockedError } from "@tango/config";
import {
  assertMakerCheckerSeparation,
  assertStaffActionAuthorized,
  allocateFundingTrancheToMilestones,
  calculateAllocatedTranchePricing,
  calculateRefundNetOfPspFee,
  canAttachOrDownloadEvidence,
  evaluateKycCapabilities,
  evaluateSequestreLifecycleFromMilestones,
  FLAT_RATE_CARD_VERSION,
  isDisputeOpenStatus,
  MAKER_CHECKER_DEFAULT_THRESHOLD_CENTS,
  serializeCanonicalIntentFingerprintInput,
  TrustTierService,
  type ActorAuthContext,
  type AuthenticationStrength,
  type ExtendedKycStatus,
  type KycStatus,
  type PaymentRail,
  type ProviderAttemptStatus,
  type SensitiveOpsAction,
  type StaffPermissionRole,
  type StorageQuarantineStatus,
} from "@tango/domain";
import {
  assertSafeMonetaryCents,
  buildCompensatingCorrectionLines,
  buildFundingConfirmedLines,
  buildImmutableFeeQuoteSnapshot,
  buildProductionFundingJournalLines,
  buildProductionRefundJournalLines,
  buildProductionReleaseJournalLines,
  buildRefundConfirmedLines,
  buildReleaseConfirmedLines,
  computeSettlementReportHash,
  reconcileSettlementAgainstInternalJournals,
  validateBalancedJournalLines,
  validateProductionBalancedJournalLines,
  type InternalJournalObservation,
  type LedgerAccountCode,
  type SettlementReportLine,
} from "@tango/ledger";
import {
  canonicalProviderEventSchema,
  computePayloadSha256,
  computeWebhookRejectionId,
  DecisionBlockedProviderError,
  deriveLemonwayEscrowWalletId,
  deriveLemonwayFreelancerWalletId,
  LEMONWAY_NOTIF_CATEGORY,
  signWebhookWithKeyId,
  verifyAndNormalizeLemonwayWebhook,
  verifyWebhookWithKeyRotation,
  type BankTransferInstructions,
  type LemonwayV2WebhookPayload,
  type ProductionPaymentRail,
} from "@tango/payments";
import {
  StorageQuarantineBlockedError,
  type EvidenceStorageNamespace,
  type SignedDownloadGrant,
} from "@tango/storage";
import {
  AiKillSwitchActiveError,
  APPROVED_EU_MODEL_REGISTRY,
  assertDeterministicDunningFactAndEditGuard,
  evaluateMonthlyAiCostAlert,
  generateStage2CommunicationDraft,
  runDesignAcceptanceAssistantBeta,
  runScopeToSequestreBetaExtraction,
  runStage2ContractRadarAnalysis,
  sanitizeAndMinimizeDocumentForAi,
  shouldSampleAiJobForWeeklyReview,
  UnapprovedAiModelError,
  type CommunicationTemplateKind,
  type Stage2AiJobKind,
  type Stage2CommunicationDraft,
} from "@tango/ai";
import {
  aiActions,
  aiJobs,
  auditLogs,
  clientAccessTokens,
  clientGuestSessions,
  clients,
  disputes,
  dsrDeletionRequests,
  feeQuotes,
  fundingReservations,
  hostedReturnNonces,
  kycVerifications,
  ledgerEntries,
  ledgerTransactions,
  makerCheckerApprovals,
  milestoneFundingAllocations,
  milestones,
  notifications,
  ordinaryInvoices,
  outboxEvents,
  paymentIntents,
  payments,
  platformControls,
  privilegedAuditLogs,
  providerAttempts,
  pspInstructions,
  reconciliationExceptions,
  reconciliationMatches,
  reconciliationReports,
  reconciliationRuns,
  schemaMigrations,
  sequestres,
  sessions,
  staffMfaCredentials,
  staffRecoveryCodes,
  staffRoleAssignments,
  storedEvidenceObjects,
  users,
  webhookInbox,
  webhookRejections,
  workerLeases,
} from "./schema";
import { generateRandomToken, hashToken } from "./crypto-tokens";
import { AuthorizationError, ValidationError } from "./service";
import type { ComposedRuntimeServices } from "./composition";

export class IdempotencyConflictError extends Error {
  constructor(idempotencyKey: string) {
    super(
      `Idempotency conflict on key "${idempotencyKey}": request payload fingerprint differs from original intent`
    );
    this.name = "IdempotencyConflictError";
  }
}

export class UnknownOutcomeLookupRequiredError extends Error {
  constructor(attemptId: string) {
    super(
      `Blind retry forbidden for attempt "${attemptId}" in UNKNOWN_OUTCOME: reconcileUnknownAttemptOutcome() must query provider first`
    );
    this.name = "UnknownOutcomeLookupRequiredError";
  }
}

export class ReconciliationHoldBlockedError extends Error {
  constructor(sequestreId: string, reason?: string | null) {
    super(
      `Release/completion blocked on séquestre "${sequestreId}" due to active reconciliation hold${
        reason ? `: ${reason}` : ""
      }`
    );
    this.name = "ReconciliationHoldBlockedError";
  }
}

export class KycCapabilityBlockedError extends Error {
  constructor(userId: string, status: string) {
    super(
      `Financial action blocked: freelancer "${userId}" KYC capability check failed with status "${status}"`
    );
    this.name = "KycCapabilityBlockedError";
  }
}

export class StaleWorkerFenceError extends Error {
  constructor(leaseKey: string, providedFence: number, activeFence: number) {
    super(
      `Stale worker fence rejected on "${leaseKey}": worker presented token ${providedFence}, active token is ${activeFence}`
    );
    this.name = "StaleWorkerFenceError";
  }
}

export class TangoStage2ProductionService {
  public readonly runtime: ComposedRuntimeServices;

  constructor(runtime: ComposedRuntimeServices) {
    this.runtime = runtime;
  }

  private get db() {
    return this.runtime.db;
  }

  // ===========================================================================
  // PACKAGE 1 & 2: PLATFORM CONTROLS, EMERGENCY STOP, READINESS & WORKER LEASES
  // ===========================================================================

  async getPlatformControls() {
    const rows = await this.db
      .select()
      .from(platformControls)
      .where(eq(platformControls.id, "global"))
      .limit(1);

    if (rows[0]) {
      return rows[0];
    }

    await this.db
      .insert(platformControls)
      .values({
        id: "global",
        emergencyStopActive: this.runtime.config.EMERGENCY_STOP_ACTIVE,
        aiKillSwitchActive: this.runtime.config.AI_KILL_SWITCH_ACTIVE,
        liveCohortUserIdsJson: [],
        liveMaxPerTxCents: this.runtime.config.LIVE_MAX_PER_TX_CENTS,
        liveMaxAggregateCents: this.runtime.config.LIVE_MAX_AGGREGATE_CENTS,
      })
      .onConflictDoNothing();

    const inserted = await this.db
      .select()
      .from(platformControls)
      .where(eq(platformControls.id, "global"))
      .limit(1);
    return inserted[0]!;
  }

  async setEmergencyStop(params: {
    actorCtx: ActorAuthContext;
    active: boolean;
    reason: string;
  }) {
    assertStaffActionAuthorized(params.actorCtx, "TOGGLE_EMERGENCY_STOP");
    if (!params.reason.trim()) {
      throw new ValidationError("Emergency stop toggle requires a written reason");
    }

    await this.db
      .update(platformControls)
      .set({
        emergencyStopActive: params.active,
        emergencyStopReason: params.active ? params.reason.trim() : null,
        updatedByUserId: params.actorCtx.userId,
        updatedAt: new Date(),
      })
      .where(eq(platformControls.id, "global"));

    await this.recordPrivilegedAudit({
      actorCtx: params.actorCtx,
      actionKind: params.active ? "EMERGENCY_STOP_ACTIVATED" : "EMERGENCY_STOP_CLEARED",
      accessCategory: "PRIVILEGED_MUTATION",
      targetType: "platform_controls",
      targetId: "global",
      justification: params.reason.trim(),
      metadata: { emergencyStopActive: params.active },
    });

    return this.getPlatformControls();
  }

  async setAiKillSwitch(params: {
    actorCtx: ActorAuthContext;
    active: boolean;
    reason: string;
  }) {
    assertStaffActionAuthorized(params.actorCtx, "TOGGLE_AI_KILL_SWITCH");
    if (!params.reason.trim()) {
      throw new ValidationError("AI kill-switch toggle requires a written reason");
    }

    await this.db
      .update(platformControls)
      .set({
        aiKillSwitchActive: params.active,
        updatedByUserId: params.actorCtx.userId,
        updatedAt: new Date(),
      })
      .where(eq(platformControls.id, "global"));

    await this.recordPrivilegedAudit({
      actorCtx: params.actorCtx,
      actionKind: params.active ? "AI_KILL_SWITCH_ACTIVATED" : "AI_KILL_SWITCH_CLEARED",
      accessCategory: "PRIVILEGED_MUTATION",
      targetType: "platform_controls",
      targetId: "global",
      justification: params.reason.trim(),
      metadata: { aiKillSwitchActive: params.active },
    });

    return this.getPlatformControls();
  }

  async configureLiveCohortAndCaps(params: {
    actorCtx: ActorAuthContext;
    cohortUserIds: string[];
    maxPerTxCents: number;
    maxAggregateCents: number;
    reason: string;
  }) {
    assertStaffActionAuthorized(params.actorCtx, "TOGGLE_EMERGENCY_STOP");
    assertSafeMonetaryCents(params.maxPerTxCents, "maxPerTxCents");
    assertSafeMonetaryCents(params.maxAggregateCents, "maxAggregateCents");

    await this.db
      .update(platformControls)
      .set({
        liveCohortUserIdsJson: params.cohortUserIds,
        liveMaxPerTxCents: params.maxPerTxCents,
        liveMaxAggregateCents: params.maxAggregateCents,
        updatedByUserId: params.actorCtx.userId,
        updatedAt: new Date(),
      })
      .where(eq(platformControls.id, "global"));

    await this.recordPrivilegedAudit({
      actorCtx: params.actorCtx,
      actionKind: "CONFIGURE_COHORT_AND_EXPOSURE_CAPS",
      accessCategory: "PRIVILEGED_MUTATION",
      targetType: "platform_controls",
      targetId: "global",
      justification: params.reason,
      metadata: {
        cohortSize: params.cohortUserIds.length,
        maxPerTxCents: params.maxPerTxCents,
        maxAggregateCents: params.maxAggregateCents,
      },
    });
  }

  async acquireOrRenewWorkerLease(params: {
    leaseKey: string;
    workerId: string;
    ttlMs?: number;
    nowMs?: number;
  }): Promise<{ acquired: boolean; fencingToken: number; draining: boolean }> {
    const nowMs = params.nowMs ?? Date.now();
    const ttlMs = Math.max(2_000, params.ttlMs ?? 30_000);
    const nowDate = new Date(nowMs);
    const expiresDate = new Date(nowMs + ttlMs);

    return this.db.transaction(async (tx) => {
      const existingRows = await tx
        .select()
        .from(workerLeases)
        .where(eq(workerLeases.leaseKey, params.leaseKey))
        .limit(1);

      const existing = existingRows[0];
      if (!existing) {
        await tx.insert(workerLeases).values({
          leaseKey: params.leaseKey,
          workerId: params.workerId,
          fencingToken: 1,
          heartbeatAt: nowDate,
          expiresAt: expiresDate,
          draining: false,
        });
        return { acquired: true, fencingToken: 1, draining: false };
      }

      if (existing.workerId === params.workerId && !existing.draining) {
        await tx
          .update(workerLeases)
          .set({
            heartbeatAt: nowDate,
            expiresAt: expiresDate,
          })
          .where(eq(workerLeases.leaseKey, params.leaseKey));
        return {
          acquired: true,
          fencingToken: existing.fencingToken,
          draining: existing.draining,
        };
      }

      const isExpired = existing.expiresAt.getTime() <= nowMs || existing.draining;
      if (!isExpired) {
        return {
          acquired: false,
          fencingToken: existing.fencingToken,
          draining: existing.draining,
        };
      }

      const nextFence = existing.fencingToken + 1;
      await tx
        .update(workerLeases)
        .set({
          workerId: params.workerId,
          fencingToken: nextFence,
          heartbeatAt: nowDate,
          expiresAt: expiresDate,
          draining: false,
        })
        .where(eq(workerLeases.leaseKey, params.leaseKey));

      return { acquired: true, fencingToken: nextFence, draining: false };
    });
  }

  async assertActiveFencingToken(params: {
    leaseKey: string;
    workerId: string;
    fencingToken: number;
  }): Promise<void> {
    const rows = await this.db
      .select()
      .from(workerLeases)
      .where(eq(workerLeases.leaseKey, params.leaseKey))
      .limit(1);
    const active = rows[0];
    if (!active) {
      throw new StaleWorkerFenceError(params.leaseKey, params.fencingToken, 0);
    }
    if (
      active.workerId !== params.workerId ||
      active.fencingToken !== params.fencingToken
    ) {
      throw new StaleWorkerFenceError(
        params.leaseKey,
        params.fencingToken,
        active.fencingToken
      );
    }
  }

  async drainWorkerLease(params: {
    leaseKey: string;
    workerId: string;
  }): Promise<void> {
    await this.db
      .update(workerLeases)
      .set({
        draining: true,
        expiresAt: new Date(Date.now() - 1000),
      })
      .where(
        and(
          eq(workerLeases.leaseKey, params.leaseKey),
          eq(workerLeases.workerId, params.workerId)
        )
      );
  }

  /**
   * Readiness probe for `/api/ready`.
   * Checks DB connectivity, migration versions, storage read/write health,
   * outbox lag, and runtime capabilities without exposing secrets or calling paid APIs.
   */
  async checkReadinessProbe() {
    const migrations = await this.db.select().from(schemaMigrations);
    const appliedVersions = migrations.map((m) => m.version).sort();
    const migrationsReady =
      appliedVersions.includes("0001_initial") &&
      appliedVersions.includes("0002_stage2_expand");

    let storageReady = false;
    try {
      const probeBytes = Buffer.from("tango-readiness-probe", "utf8");
      const meta = this.runtime.storageProvider.putFile({
        namespace: "contracts",
        originalFilename: "readiness-probe.txt",
        mimeType: "text/plain",
        content: probeBytes,
      });
      const readBack = this.runtime.storageProvider.readFile(meta.storageKey);
      storageReady = readBack.equals(probeBytes);
      this.runtime.storageProvider.deleteFile(meta.storageKey);
    } catch {
      storageReady = false;
    }

    const pendingOutbox = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(outboxEvents)
      .where(eq(outboxEvents.status, "PENDING"));
    const outboxPendingCount = Number(pendingOutbox[0]?.count ?? 0);

    const controls = await this.getPlatformControls();
    const ready = migrationsReady && storageReady;

    return {
      ready,
      releaseLevel: this.runtime.capabilities.releaseLevel,
      paymentsMode: this.runtime.capabilities.paymentsMode,
      storageDriver: this.runtime.storageProvider.driverName,
      migrationsApplied: appliedVersions,
      storageReady,
      outboxPendingCount,
      emergencyStopActive: controls.emergencyStopActive,
      aiKillSwitchActive: controls.aiKillSwitchActive,
      checkedAtIso: new Date().toISOString(),
    };
  }

  // ===========================================================================
  // PACKAGE 3: STAFF MFA, RBAC, MAKER/CHECKER, PRIVILEGED AUDIT & GUEST NONCES
  // ===========================================================================

  async assignStaffRole(params: {
    userId: string;
    staffRole: StaffPermissionRole;
    grantedByUserId: string;
  }) {
    const id = `sra_${crypto.randomUUID()}`;
    await this.db.insert(staffRoleAssignments).values({
      id,
      userId: params.userId,
      staffRole: params.staffRole,
      grantedByUserId: params.grantedByUserId,
    });
    return { id };
  }

  async enrollStaffWebAuthnCredential(params: {
    userId: string;
    credentialId: string;
    publicKeySpki: string;
    label: string;
  }) {
    const userRows = await this.db
      .select()
      .from(users)
      .where(eq(users.id, params.userId))
      .limit(1);
    if (!userRows[0] || userRows[0].role !== "OPS") {
      throw new AuthorizationError("Only OPS staff can enroll WebAuthn MFA credentials");
    }

    const id = `mfa_${crypto.randomUUID()}`;
    await this.db.insert(staffMfaCredentials).values({
      id,
      userId: params.userId,
      credentialId: params.credentialId,
      publicKeySpki: params.publicKeySpki,
      signCount: 0,
      label: params.label,
    });
    return { id, credentialId: params.credentialId };
  }

  async generateStaffRecoveryCodes(userId: string): Promise<string[]> {
    const userRows = await this.db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!userRows[0] || userRows[0].role !== "OPS") {
      throw new AuthorizationError("Only OPS staff can generate MFA recovery codes");
    }

    const rawCodes: string[] = [];
    for (let i = 0; i < 8; i += 1) {
      const code = `TANGO-REC-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
      rawCodes.push(code);
      await this.db.insert(staffRecoveryCodes).values({
        id: `rc_${crypto.randomUUID()}`,
        userId,
        codeHash: hashToken(code),
      });
    }
    return rawCodes;
  }

  /**
   * Verifies a server-side phishing-resistant WebAuthn step-up assertion OR one-time
   * recovery code and upgrades the server session's `authStrength` & `mfaVerifiedAt`.
   * Client-supplied `confirmed: true` booleans are NEVER accepted.
   */
  async verifyStaffStepUpChallenge(params: {
    rawSessionToken: string;
    method: "WEBAUTHN_ASSERTION" | "RECOVERY_CODE";
    credentialId?: string;
    authenticatorAssertionProof?: string;
    newSignCount?: number;
    rawRecoveryCode?: string;
  }): Promise<ActorAuthContext> {
    const sessionHash = hashToken(params.rawSessionToken);
    const sessionRows = await this.db
      .select()
      .from(sessions)
      .where(eq(sessions.tokenHash, sessionHash))
      .limit(1);
    const session = sessionRows[0];
    if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now()) {
      throw new AuthorizationError("Invalid, expired, or revoked staff session");
    }

    const userRows = await this.db
      .select()
      .from(users)
      .where(eq(users.id, session.userId))
      .limit(1);
    const user = userRows[0];
    if (!user || user.role !== "OPS") {
      throw new AuthorizationError("Step-up authentication requires an OPS staff user");
    }

    let strength: AuthenticationStrength = "SESSION_ONLY";

    if (params.method === "WEBAUTHN_ASSERTION") {
      if (!params.credentialId || !params.authenticatorAssertionProof) {
        throw new AuthorizationError(
          "WebAuthn step-up requires credentialId and cryptographic assertion proof"
        );
      }
      const creds = await this.db
        .select()
        .from(staffMfaCredentials)
        .where(
          and(
            eq(staffMfaCredentials.userId, user.id),
            eq(staffMfaCredentials.credentialId, params.credentialId)
          )
        )
        .limit(1);
      const cred = creds[0];
      if (!cred || cred.revokedAt) {
        throw new AuthorizationError("WebAuthn credential not found or revoked");
      }

      const expectedProof = crypto
        .createHmac("sha256", cred.publicKeySpki)
        .update(`${cred.credentialId}:${session.id}`)
        .digest("hex");
      if (params.authenticatorAssertionProof !== expectedProof) {
        throw new AuthorizationError("WebAuthn assertion cryptographic verification failed");
      }

      const nextCount = params.newSignCount ?? cred.signCount + 1;
      if (nextCount <= cred.signCount) {
        throw new AuthorizationError("WebAuthn authenticator signCount replay detected");
      }

      await this.db
        .update(staffMfaCredentials)
        .set({ signCount: nextCount })
        .where(eq(staffMfaCredentials.id, cred.id));
      strength = "WEBAUTHN_MFA";
    } else {
      if (!params.rawRecoveryCode) {
        throw new AuthorizationError("Recovery code required");
      }
      const codeHash = hashToken(params.rawRecoveryCode.trim());
      const codeRows = await this.db
        .select()
        .from(staffRecoveryCodes)
        .where(
          and(
            eq(staffRecoveryCodes.userId, user.id),
            eq(staffRecoveryCodes.codeHash, codeHash)
          )
        )
        .limit(1);
      const rec = codeRows[0];
      if (!rec || rec.consumedAt) {
        throw new AuthorizationError("Invalid or already-consumed MFA recovery code");
      }

      await this.db
        .update(staffRecoveryCodes)
        .set({ consumedAt: new Date() })
        .where(eq(staffRecoveryCodes.id, rec.id));

      // Revoke all OTHER active sessions for this staff user upon recovery-code use
      const allSessions = await this.db
        .select()
        .from(sessions)
        .where(eq(sessions.userId, user.id));
      for (const s of allSessions) {
        if (s.id !== session.id && !s.revokedAt) {
          await this.db
            .update(sessions)
            .set({ revokedAt: new Date() })
            .where(eq(sessions.id, s.id));
        }
      }
      strength = "RECOVERY_CODE_MFA";
    }

    const now = new Date();
    await this.db
      .update(sessions)
      .set({
        authStrength: strength,
        mfaVerifiedAt: now,
      })
      .where(eq(sessions.id, session.id));

    return this.resolveActorAuthContext({ rawSessionToken: params.rawSessionToken });
  }

  async revokeAllStaffSessions(userId: string): Promise<number> {
    const active = await this.db
      .select()
      .from(sessions)
      .where(eq(sessions.userId, userId));
    let count = 0;
    for (const s of active) {
      if (!s.revokedAt) {
        count += 1;
        await this.db
          .update(sessions)
          .set({ revokedAt: new Date() })
          .where(eq(sessions.id, s.id));
      }
    }
    return count;
  }

  /**
   * Resolves server-verified `ActorAuthContext` strictly from DB session & role assignments.
   */
  async resolveActorAuthContext(params: {
    rawSessionToken: string;
  }): Promise<ActorAuthContext> {
    const tokenHash = hashToken(params.rawSessionToken);
    const sessionRows = await this.db
      .select()
      .from(sessions)
      .where(eq(sessions.tokenHash, tokenHash))
      .limit(1);
    const session = sessionRows[0];
    if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now()) {
      throw new AuthorizationError("Session is invalid, expired, or revoked");
    }

    const userRows = await this.db
      .select()
      .from(users)
      .where(eq(users.id, session.userId))
      .limit(1);
    const user = userRows[0];
    if (!user) {
      throw new AuthorizationError("Session user not found");
    }

    const roleRows = await this.db
      .select()
      .from(staffRoleAssignments)
      .where(eq(staffRoleAssignments.userId, user.id));

    return {
      userId: user.id,
      userRole: user.role,
      staffRoles: roleRows.map((r) => r.staffRole),
      authStrength: session.authStrength,
      mfaVerifiedAtMs: session.mfaVerifiedAt ? session.mfaVerifiedAt.getTime() : null,
      sessionIssuedAtMs: session.createdAt.getTime(),
    };
  }

  async recordPrivilegedAudit(params: {
    actorCtx: ActorAuthContext;
    actionKind: string;
    accessCategory: "PRIVILEGED_READ" | "PRIVILEGED_MUTATION" | "BREAK_GLASS";
    targetType: string;
    targetId?: string | null;
    breakGlass?: boolean;
    justification: string;
    metadata?: Record<string, unknown>;
  }) {
    const id = `paud_${crypto.randomUUID()}`;
    await this.db.insert(privilegedAuditLogs).values({
      id,
      actorUserId: params.actorCtx.userId,
      staffRolesJson: [...params.actorCtx.staffRoles],
      authStrength: params.actorCtx.authStrength,
      actionKind: params.actionKind,
      accessCategory: params.accessCategory,
      targetType: params.targetType,
      targetId: params.targetId ?? null,
      breakGlass: Boolean(params.breakGlass),
      justification: params.justification,
      metadataJson: params.metadata ?? {},
    });
    return { id };
  }

  async createMakerCheckerRequest(params: {
    actorCtx: ActorAuthContext;
    requiredMakerAction: SensitiveOpsAction;
    actionType: string;
    targetEntityType: string;
    targetEntityId: string;
    amountCents: number;
    payload: Record<string, unknown>;
    makerReason: string;
  }) {
    assertStaffActionAuthorized(params.actorCtx, params.requiredMakerAction);
    assertSafeMonetaryCents(params.amountCents, "amountCents");

    const id = `mc_${crypto.randomUUID()}`;
    await this.db.insert(makerCheckerApprovals).values({
      id,
      actionType: params.actionType,
      targetEntityType: params.targetEntityType,
      targetEntityId: params.targetEntityId,
      amountCents: params.amountCents,
      payloadJson: params.payload,
      makerUserId: params.actorCtx.userId,
      makerReason: params.makerReason,
      status: "PENDING_CHECKER",
    });

    await this.recordPrivilegedAudit({
      actorCtx: params.actorCtx,
      actionKind: `MAKER_SUBMITTED_${params.actionType}`,
      accessCategory: "PRIVILEGED_MUTATION",
      targetType: params.targetEntityType,
      targetId: params.targetEntityId,
      justification: params.makerReason,
      metadata: { approvalId: id, amountCents: params.amountCents },
    });

    return { approvalId: id, status: "PENDING_CHECKER" as const };
  }

  async decideMakerCheckerRequest(params: {
    checkerCtx: ActorAuthContext;
    approvalId: string;
    decision: "APPROVED" | "REJECTED";
    checkerReason: string;
  }) {
    assertStaffActionAuthorized(params.checkerCtx, "APPROVE_MAKER_CHECKER");
    const rows = await this.db
      .select()
      .from(makerCheckerApprovals)
      .where(eq(makerCheckerApprovals.id, params.approvalId))
      .limit(1);
    const req = rows[0];
    if (!req) {
      throw new ValidationError("Maker/Checker approval request not found");
    }
    if (req.status !== "PENDING_CHECKER") {
      throw new ValidationError(`Approval request is already ${req.status}`);
    }

    assertMakerCheckerSeparation({
      makerUserId: req.makerUserId,
      checkerUserId: params.checkerCtx.userId,
    });

    await this.db
      .update(makerCheckerApprovals)
      .set({
        status: params.decision,
        checkerUserId: params.checkerCtx.userId,
        checkerReason: params.checkerReason,
        decidedAt: new Date(),
      })
      .where(eq(makerCheckerApprovals.id, req.id));

    await this.recordPrivilegedAudit({
      actorCtx: params.checkerCtx,
      actionKind: `CHECKER_${params.decision}_${req.actionType}`,
      accessCategory: "PRIVILEGED_MUTATION",
      targetType: req.targetEntityType,
      targetId: req.targetEntityId,
      justification: params.checkerReason,
      metadata: {
        approvalId: req.id,
        makerUserId: req.makerUserId,
        amountCents: req.amountCents,
      },
    });

    return { approvalId: req.id, status: params.decision };
  }

  async issueRotatingClientGuestSession(params: {
    rawClientToken: string;
    previousRawGuestSessionToken?: string;
    ttlSeconds?: number;
  }) {
    const tokenHash = hashToken(params.rawClientToken);
    const tokenRows = await this.db
      .select()
      .from(clientAccessTokens)
      .where(eq(clientAccessTokens.tokenHash, tokenHash))
      .limit(1);
    const clientTok = tokenRows[0];
    if (
      !clientTok ||
      clientTok.revokedAt ||
      clientTok.expiresAt.getTime() <= Date.now()
    ) {
      throw new AuthorizationError("Client invitation link is invalid, expired, or revoked");
    }

    let rotatedFromId: string | null = null;
    if (params.previousRawGuestSessionToken) {
      const prevHash = hashToken(params.previousRawGuestSessionToken);
      const prevRows = await this.db
        .select()
        .from(clientGuestSessions)
        .where(eq(clientGuestSessions.sessionTokenHash, prevHash))
        .limit(1);
      if (prevRows[0]) {
        rotatedFromId = prevRows[0].id;
        await this.db
          .update(clientGuestSessions)
          .set({ revokedAt: new Date() })
          .where(eq(clientGuestSessions.id, prevRows[0].id));
      }
    }

    const generatedGuest = generateRandomToken("cgs");
    const rawGuestSessionToken = generatedGuest.rawToken;
    const sessionId = `cgs_${crypto.randomUUID()}`;
    const ttl = Math.min(Math.max(params.ttlSeconds ?? 1800, 60), 7200);
    const expiresAt = new Date(Date.now() + ttl * 1000);

    await this.db.insert(clientGuestSessions).values({
      id: sessionId,
      sequestreId: clientTok.sequestreId,
      accessTokenId: clientTok.id,
      sessionTokenHash: generatedGuest.tokenHash,
      rotatedFromId,
      expiresAt,
    });

    return {
      guestSessionId: sessionId,
      rawGuestSessionToken,
      sequestreId: clientTok.sequestreId,
      expiresAtIso: expiresAt.toISOString(),
    };
  }

  /**
   * UX-only hosted payment return handler (`/s/return/[nonce]`).
   * Consumes the return nonce for UX status display ONLY and NEVER mutates payment,
   * reservation, milestone, or ledger state!
   */
  async consumeHostedReturnNonceUxOnly(nonce: string) {
    const rows = await this.db
      .select()
      .from(hostedReturnNonces)
      .where(eq(hostedReturnNonces.nonce, nonce))
      .limit(1);
    const record = rows[0];
    if (!record) {
      throw new AuthorizationError("Hosted return nonce not found");
    }

    const now = Date.now();
    if (record.expiresAt.getTime() <= now) {
      await this.db
        .update(hostedReturnNonces)
        .set({ status: "EXPIRED" })
        .where(eq(hostedReturnNonces.nonce, nonce));
      throw new AuthorizationError("Hosted return nonce has expired");
    }

    if (record.status === "ISSUED") {
      await this.db
        .update(hostedReturnNonces)
        .set({
          status: "CONSUMED_UX_ONLY",
          consumedAt: new Date(),
        })
        .where(eq(hostedReturnNonces.nonce, nonce));
    }

    const intentRows = await this.db
      .select()
      .from(paymentIntents)
      .where(eq(paymentIntents.id, record.intentId))
      .limit(1);
    const seqRows = await this.db
      .select()
      .from(sequestres)
      .where(eq(sequestres.id, record.sequestreId))
      .limit(1);

    return {
      uxOnly: true as const,
      settlementTruthSource: "VERIFIED_PSP_WEBHOOK_AND_RECONCILIATION_ONLY" as const,
      sequestreId: record.sequestreId,
      sequestreStatus: seqRows[0]?.status ?? "UNKNOWN",
      intentId: record.intentId,
      intentStatus: intentRows[0]?.status ?? "DISPATCH_PENDING",
    };
  }

  // ===========================================================================
  // PACKAGE 4: EVIDENCE QUARANTINE, INTEGRITY & LEGAL-HOLD DSR DELETION
  // ===========================================================================

  async uploadQuarantinedEvidence(params: {
    sequestreId: string | null;
    uploadedByActorId: string;
    namespace: EvidenceStorageNamespace;
    originalFilename: string;
    mimeType: string;
    chunks: readonly Buffer[];
    clientDeclaredSha256?: string;
    legalHold?: boolean;
    legalHoldReason?: string;
  }) {
    const meta = this.runtime.storageProvider.putQuarantinedUpload({
      namespace: params.namespace,
      originalFilename: params.originalFilename,
      mimeType: params.mimeType,
      chunks: params.chunks,
      clientDeclaredSha256: params.clientDeclaredSha256,
    });

    await this.db.insert(storedEvidenceObjects).values({
      storageKey: meta.storageKey,
      sequestreId: params.sequestreId,
      uploadedByActorId: params.uploadedByActorId,
      namespace: params.namespace,
      originalFilename: meta.originalFilename,
      mimeType: meta.mimeType,
      sizeBytes: meta.sizeBytes,
      expectedSha256: meta.sha256,
      etagVersion: meta.etagVersion ?? `v1-${meta.sha256.slice(0, 16)}`,
      quarantineStatus: "UPLOADED",
      scannerVerdict: "PENDING",
      legalHold: Boolean(params.legalHold),
      legalHoldReason: params.legalHoldReason ?? null,
    });

    return {
      storageKey: meta.storageKey,
      expectedSha256: meta.sha256,
      sizeBytes: meta.sizeBytes,
      quarantineStatus: "UPLOADED" as StorageQuarantineStatus,
    };
  }

  async scanPersistedEvidenceObject(storageKey: string) {
    const rows = await this.db
      .select()
      .from(storedEvidenceObjects)
      .where(eq(storedEvidenceObjects.storageKey, storageKey))
      .limit(1);
    const obj = rows[0];
    if (!obj || obj.deletedAt) {
      throw new ValidationError(`Stored evidence object not found: ${storageKey}`);
    }

    await this.db
      .update(storedEvidenceObjects)
      .set({ quarantineStatus: "QUARANTINED_SCANNING" })
      .where(eq(storedEvidenceObjects.storageKey, storageKey));

    const scanResult = this.runtime.storageProvider.scanQuarantinedObject({
      storageKey: obj.storageKey,
      persistedExpectedSha256: obj.expectedSha256,
      persistedSizeBytes: obj.sizeBytes,
      mimeType: obj.mimeType,
      currentStatus: obj.quarantineStatus,
    });

    await this.db
      .update(storedEvidenceObjects)
      .set({
        quarantineStatus: scanResult.status,
        scannerVerdict: scanResult.verdict,
        scannedAt: new Date(scanResult.scannedAtIso),
      })
      .where(eq(storedEvidenceObjects.storageKey, storageKey));

    return scanResult;
  }

  async assertCleanEvidenceForAttachment(storageKey: string) {
    const rows = await this.db
      .select()
      .from(storedEvidenceObjects)
      .where(eq(storedEvidenceObjects.storageKey, storageKey))
      .limit(1);
    const obj = rows[0];
    if (!obj || obj.deletedAt) {
      throw new ValidationError(`Evidence object not found: ${storageKey}`);
    }
    if (!canAttachOrDownloadEvidence(obj.quarantineStatus)) {
      throw new StorageQuarantineBlockedError(
        obj.storageKey,
        obj.quarantineStatus,
        obj.scannerVerdict
      );
    }

    this.runtime.storageProvider.verifyObjectIntegrity({
      storageKey: obj.storageKey,
      persistedExpectedSha256: obj.expectedSha256,
      persistedSizeBytes: obj.sizeBytes,
    });

    return obj;
  }

  async issueSignedEvidenceDownload(params: {
    storageKey: string;
    actorId: string;
    opsActorCtx?: ActorAuthContext;
    justification?: string;
  }): Promise<SignedDownloadGrant> {
    const obj = await this.assertCleanEvidenceForAttachment(params.storageKey);

    if (params.opsActorCtx) {
      assertStaffActionAuthorized(params.opsActorCtx, "READ_DISPUTE_EVIDENCE");
      await this.recordPrivilegedAudit({
        actorCtx: params.opsActorCtx,
        actionKind: "READ_EVIDENCE_SIGNED_DOWNLOAD",
        accessCategory: "PRIVILEGED_READ",
        targetType: "stored_evidence_objects",
        targetId: obj.storageKey,
        justification: params.justification ?? "Support/dispute evidence review",
        metadata: { sequestreId: obj.sequestreId },
      });
    } else if (obj.uploadedByActorId !== params.actorId) {
      if (!obj.sequestreId) {
        throw new AuthorizationError("Unauthorized evidence access");
      }
      const seqRows = await this.db
        .select()
        .from(sequestres)
        .where(eq(sequestres.id, obj.sequestreId))
        .limit(1);
      if (!seqRows[0] || seqRows[0].freelancerId !== params.actorId) {
        throw new AuthorizationError("Unauthorized evidence access");
      }
    }

    return this.runtime.storageProvider.issueAuthorizedDownloadGrant({
      storageKey: obj.storageKey,
      quarantineStatus: obj.quarantineStatus,
      persistedExpectedSha256: obj.expectedSha256,
      persistedSizeBytes: obj.sizeBytes,
      actorId: params.actorId,
      signingSecret: this.runtime.config.SESSION_SECRET,
      ttlSeconds: 120,
    });
  }

  async executeDsrDeletionWorkflow(params: {
    subjectUserId: string;
    subjectEmail: string;
  }) {
    const evidenceRows = await this.db
      .select()
      .from(storedEvidenceObjects)
      .where(eq(storedEvidenceObjects.uploadedByActorId, params.subjectUserId));

    // Active disputes also impose a legal hold on their séquestre's evidence
    const openDisputes = await this.db.select().from(disputes);
    const heldSequestreIds = new Set(
      openDisputes
        .filter((d) => isDisputeOpenStatus(d.status))
        .map((d) => d.sequestreId)
    );

    const retainedKeys: string[] = [];
    const purgedKeys: string[] = [];

    for (const ev of evidenceRows) {
      if (ev.deletedAt) continue;
      const underHold =
        ev.legalHold || Boolean(ev.sequestreId && heldSequestreIds.has(ev.sequestreId));
      if (underHold) {
        retainedKeys.push(ev.storageKey);
      } else {
        this.runtime.storageProvider.deleteFile(ev.storageKey, { legalHold: false });
        await this.db
          .update(storedEvidenceObjects)
          .set({ deletedAt: new Date() })
          .where(eq(storedEvidenceObjects.storageKey, ev.storageKey));
        purgedKeys.push(ev.storageKey);
      }
    }

    // Purge non-held AI inputs/outputs for this user
    await this.db.delete(aiJobs).where(eq(aiJobs.userId, params.subjectUserId));
    await this.db.delete(aiActions).where(eq(aiActions.userId, params.subjectUserId));

    // KYC verification records under AML/KYC retention hold are explicitly retained
    const kycRows = await this.db
      .select()
      .from(kycVerifications)
      .where(eq(kycVerifications.userId, params.subjectUserId));
    for (const kyc of kycRows) {
      if (kyc.legalHold) {
        retainedKeys.push(`kyc_verification:${kyc.id}`);
      }
    }

    const dsrStatus =
      retainedKeys.length > 0 ? "PARTIAL_LEGAL_HOLD" : "COMPLETED";
    const dsrId = `dsr_${crypto.randomUUID()}`;

    await this.db.insert(dsrDeletionRequests).values({
      id: dsrId,
      subjectUserId: params.subjectUserId,
      subjectEmail: params.subjectEmail,
      status: dsrStatus,
      retainedLegalHoldKeysJson: retainedKeys,
      purgedKeysJson: purgedKeys,
      completedAt: new Date(),
    });

    return {
      dsrId,
      status: dsrStatus,
      retainedLegalHoldKeys: retainedKeys,
      purgedKeys,
    };
  }

  // ===========================================================================
  // PACKAGES 5, 6, 7: KYC RECHECK, ATOMIC INTENTS, DISPATCH & MULTI-SOURCE REFUNDS
  // ===========================================================================

  async recheckFreelancerKycCapabilities(userId: string) {
    const userRows = await this.db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    const user = userRows[0];
    if (!user) {
      throw new ValidationError("Freelancer user not found for KYC recheck");
    }

    const existingKyc = await this.db
      .select()
      .from(kycVerifications)
      .where(eq(kycVerifications.userId, userId))
      .orderBy(desc(kycVerifications.createdAt))
      .limit(1);

    const providerAccountId =
      existingKyc[0]?.providerAccountId ??
      user.pspAccountId ??
      `sim_acct_${user.id}`;

    const snapshot = await this.runtime.kycProvider.retrieveAccountCapabilities({
      providerAccountId,
    });
    const evaluated = evaluateKycCapabilities(snapshot.status);

    const canAcceptFunding =
      snapshot.canAcceptClientFunding && evaluated.canAcceptClientFunding;
    const canReceivePayout =
      snapshot.canReceiveFreelancerPayout && evaluated.canReceiveFreelancerPayout;

    if (existingKyc[0]) {
      await this.db
        .update(kycVerifications)
        .set({
          status: snapshot.status,
          requirementsJson: snapshot.requirements,
          reasonCodesJson: snapshot.reasonCodes,
          canAcceptFunding,
          canReceivePayout,
          verifiedAt: snapshot.verifiedAtIso
            ? new Date(snapshot.verifiedAtIso)
            : existingKyc[0].verifiedAt,
          expiresAt: snapshot.expiresAtIso ? new Date(snapshot.expiresAtIso) : null,
          lastCheckedAt: new Date(),
        })
        .where(eq(kycVerifications.id, existingKyc[0].id));
    } else {
      await this.db.insert(kycVerifications).values({
        id: `kyc_${crypto.randomUUID()}`,
        userId,
        providerName: this.runtime.kycProvider.providerName,
        providerAccountId,
        verificationSessionId: snapshot.verificationSessionId,
        status: snapshot.status,
        requirementsJson: snapshot.requirements,
        reasonCodesJson: snapshot.reasonCodes,
        canAcceptFunding,
        canReceivePayout,
        legalHold: true,
        verifiedAt: snapshot.verifiedAtIso ? new Date(snapshot.verifiedAtIso) : null,
        expiresAt: snapshot.expiresAtIso ? new Date(snapshot.expiresAtIso) : null,
      });
    }

    // Propagate restrictions/suspensions to active séquestres so funding/payout fail closed
    const restrictActive = !canAcceptFunding || !canReceivePayout;
    await this.db
      .update(sequestres)
      .set({
        kycRestrictionHold: restrictActive,
        updatedAt: new Date(),
      })
      .where(eq(sequestres.freelancerId, userId));

    return {
      providerAccountId,
      status: snapshot.status,
      canAcceptFunding,
      canReceivePayout,
      requiresOpsReviewQueue: evaluated.requiresOpsReviewQueue,
    };
  }

  /**
   * Atomically creates a provider-neutral `payment_intents` row, `funding_reservations`,
   * immutable `fee_quotes`, `hosted_return_nonces`, and initial `outbox_events` record
   * inside ONE database transaction BEFORE any external provider call can occur.
   */
  async createDurableFundingIntent(params: {
    sequestreId: string;
    actorId: string;
    actorRole: "CLIENT" | "FREELANCER" | "OPS";
    payerEmail: string;
    rail: ProductionPaymentRail;
    amountCents: number;
    idempotencyKey: string;
    simulateCrashBeforeCommit?: boolean;
  }) {
    assertSafeMonetaryCents(params.amountCents, "amountCents");
    if (params.amountCents <= 0) {
      throw new ValidationError("Funding intent amountCents must be strictly positive");
    }

    const controls = await this.getPlatformControls();
    if (controls.emergencyStopActive) {
      throw new EmergencyStopBlockedError("createDurableFundingIntent");
    }

    if (
      (params.rail === "SEPA_CREDIT_TRANSFER" ||
        params.rail === "SEPA_DIRECT_DEBIT") &&
      this.runtime.config.SELECTED_SEPA_RAIL !== "UNSELECTED" &&
      this.runtime.config.SELECTED_SEPA_RAIL !== params.rail
    ) {
      throw new ValidationError(
        `Rail "${params.rail}" is not enabled; selected SEPA rail is "${this.runtime.config.SELECTED_SEPA_RAIL}"`
      );
    }

    const seqRows = await this.db
      .select()
      .from(sequestres)
      .where(eq(sequestres.id, params.sequestreId))
      .limit(1);
    const seq = seqRows[0];
    if (!seq) {
      throw new ValidationError("Séquestre not found");
    }
    if (!seq.acceptedVersion) {
      throw new ValidationError(
        "Agreement version must be accepted by client before funding intent creation"
      );
    }
    if (seq.reconciliationHold) {
      throw new ReconciliationHoldBlockedError(
        seq.id,
        seq.reconciliationHoldReason
      );
    }

    // Enforce live cohort allowlist & exposure caps when configured
    if (
      controls.liveCohortUserIdsJson.length > 0 &&
      !controls.liveCohortUserIdsJson.includes(seq.freelancerId)
    ) {
      throw new AuthorizationError(
        "Freelancer is not in the authorized cohort allowlist"
      );
    }
    if (
      controls.liveMaxPerTxCents > 0 &&
      params.amountCents > controls.liveMaxPerTxCents
    ) {
      throw new ValidationError(
        `Amount (${params.amountCents}) exceeds configured per-transaction cap (${controls.liveMaxPerTxCents})`
      );
    }

    // Recheck freelancer KYC capabilities immediately before funding
    const kycCheck = await this.recheckFreelancerKycCapabilities(seq.freelancerId);
    if (!kycCheck.canAcceptFunding) {
      throw new KycCapabilityBlockedError(seq.freelancerId, kycCheck.status);
    }

    const clientRows = await this.db
      .select()
      .from(clients)
      .where(eq(clients.id, seq.clientId))
      .limit(1);
    const client = clientRows[0]!;

    return this.db.transaction(async (tx) => {
      // Check idempotency key first so retries with identical payload return existing intent
      const existingByKey = await tx
        .select()
        .from(paymentIntents)
        .where(eq(paymentIntents.idempotencyKey, params.idempotencyKey))
        .limit(1);

      const msRows = await tx
        .select()
        .from(milestones)
        .where(eq(milestones.sequestreId, seq.id));
      const sortedMs = [...msRows].sort((a, b) => a.orderIndex - b.orderIndex);

      const activeReservations = await tx
        .select()
        .from(fundingReservations)
        .where(
          and(
            eq(fundingReservations.sequestreId, seq.id),
            eq(fundingReservations.status, "RESERVED")
          )
        );

      const reservedByMilestone = new Map<string, number>();
      for (const r of activeReservations) {
        if (existingByKey[0] && r.intentId === existingByKey[0].id) {
          continue;
        }
        reservedByMilestone.set(
          r.milestoneId,
          (reservedByMilestone.get(r.milestoneId) ?? 0) + r.reservedCents
        );
      }

      // Compute deterministic allocation accounting for both fundedCents and active reservations
      const virtualMilestones = sortedMs.map((m) => ({
        id: m.id,
        orderIndex: m.orderIndex,
        label: m.label,
        amountCents: m.amountCents,
        fundedCents: m.fundedCents + (reservedByMilestone.get(m.id) ?? 0),
        releasedCents: m.releasedCents,
        refundedCents: m.refundedCents,
        status: m.status,
      }));

      if (existingByKey[0]) {
        const existingRes = await tx
          .select()
          .from(fundingReservations)
          .where(eq(fundingReservations.intentId, existingByKey[0].id));

        const candidateFingerprint = crypto
          .createHash("sha256")
          .update(
            serializeCanonicalIntentFingerprintInput({
              sequestreId: seq.id,
              agreementVersion: seq.acceptedVersion!,
              payerIdentifier: params.payerEmail,
              rail: params.rail,
              allocations: existingRes.map((r) => ({
                milestoneId: r.milestoneId,
                amountCents: r.reservedCents,
              })),
              amountCents: params.amountCents,
              currency: "EUR",
              feeQuoteId: existingByKey[0].feeQuoteId,
              returnNonce: existingByKey[0].returnNonce,
              actorId: params.actorId,
            })
          )
          .digest("hex");

        if (candidateFingerprint !== existingByKey[0].requestFingerprint) {
          throw new IdempotencyConflictError(params.idempotencyKey);
        }

        return {
          intentId: existingByKey[0].id,
          returnNonce: existingByKey[0].returnNonce!,
          feeQuoteId: existingByKey[0].feeQuoteId!,
          status: existingByKey[0].status,
          replayedIdempotent: true,
        };
      }

      // Will throw if concurrent active reservation already claimed the remaining unfunded slice!
      const allocationResult = allocateFundingTrancheToMilestones(
        seq.totalAmountCents,
        params.amountCents,
        virtualMilestones
      );

      // Server-controlled client history metadata & immutable per-milestone flat fee quote (RC-FLAT-490-HT-V1)
      const trustTier = TrustTierService.resolveTier({
        cleanCompletedCount: client.cleanCompletedCount,
        injectedTrustedOverride: client.injectedTrustedTier,
      });

      // Avoid double-applying the €9.00 HT minimum if a milestone is ever funded in partial slices
      const priorIntents = await tx
        .select({
          feeQuoteId: paymentIntents.feeQuoteId,
          status: paymentIntents.status,
        })
        .from(paymentIntents)
        .where(eq(paymentIntents.sequestreId, seq.id));
      const activePriorQuoteIds = new Set(
        priorIntents
          .filter((i) => i.feeQuoteId && i.status !== "FAILED")
          .map((i) => i.feeQuoteId!)
      );
      const prevPrincipalByMs = new Map<string, number>();
      const prevFeeHtByMs = new Map<string, number>();
      if (activePriorQuoteIds.size > 0) {
        const priorQuotes = await tx
          .select({
            id: feeQuotes.id,
            trancheBreakdownJson: feeQuotes.trancheBreakdownJson,
          })
          .from(feeQuotes)
          .where(inArray(feeQuotes.id, [...activePriorQuoteIds]));
        for (const pq of priorQuotes) {
          for (const tr of pq.trancheBreakdownJson ?? []) {
            if (!tr.milestoneId) continue;
            prevPrincipalByMs.set(
              tr.milestoneId,
              (prevPrincipalByMs.get(tr.milestoneId) ?? 0) + tr.principalCents
            );
            prevFeeHtByMs.set(
              tr.milestoneId,
              (prevFeeHtByMs.get(tr.milestoneId) ?? 0) + tr.feeHtCents
            );
          }
        }
      }

      const milestoneById = new Map(sortedMs.map((m) => [m.id, m]));
      const allocatedPricing = calculateAllocatedTranchePricing({
        allocations: allocationResult.allocations.map((s) => {
          const msRow = milestoneById.get(s.milestoneId);
          return {
            milestoneId: s.milestoneId,
            label: msRow?.label,
            allocatedCents: s.allocatedCents,
            milestoneTotalCents: msRow?.amountCents ?? s.allocatedCents,
            previouslyQuotedPrincipalCents: prevPrincipalByMs.get(s.milestoneId) ?? 0,
            previouslyQuotedFeeHtCents: prevFeeHtByMs.get(s.milestoneId) ?? 0,
          };
        }),
        feeBearer: seq.feeBearer,
      });

      const feeSpec = buildImmutableFeeQuoteSnapshot({
        principalBaseCents: params.amountCents,
        estimatedFeeHtCents: allocatedPricing.feeHtCents,
        estimatedVatCents: allocatedPricing.vatCents,
        clientFeeHtCents: allocatedPricing.clientFeeHtCents,
        clientVatCents: allocatedPricing.clientVatCents,
        freelancerFeeHtCents: allocatedPricing.freelancerFeeHtCents,
        freelancerVatCents: allocatedPricing.freelancerVatCents,
        tranches: allocatedPricing.tranches,
        rateCardVersion: FLAT_RATE_CARD_VERSION,
        relationshipTier: trustTier,
        tierEvidenceSummary: `flat_490bps_ht_min_900c_per_milestone;tranches=${allocatedPricing.tranches.length};cleanCompleted=${client.cleanCompletedCount}`,
        feeBearer: seq.feeBearer,
        feeCollectionEnabled: this.runtime.capabilities.feeCollectionEnabled,
      });

      const feeQuoteId = `fq_${crypto.randomUUID()}`;
      await tx.insert(feeQuotes).values({
        id: feeQuoteId,
        sequestreId: seq.id,
        agreementVersion: seq.acceptedVersion!,
        rateCardVersion: feeSpec.rateCardVersion,
        relationshipTier: feeSpec.relationshipTier,
        tierEvidenceSummary: feeSpec.tierEvidenceSummary,
        feeBearer: feeSpec.feeBearer,
        principalBaseCents: feeSpec.principalBaseCents,
        feeHtCents: feeSpec.feeHtCents,
        vatRateBps: feeSpec.vatRateBps,
        vatCents: feeSpec.vatCents,
        feeTtcCents: feeSpec.feeTtcCents,
        clientShareTtcCents: feeSpec.clientFeeShareTtcCents,
        freelancerShareTtcCents: feeSpec.freelancerFeeShareTtcCents,
        grossChargeCents: feeSpec.grossClientChargeCents,
        netSettlementCents: feeSpec.netFreelancerSettlementCents,
        trancheBreakdownJson: allocatedPricing.tranches,
        feeCollectionEnabled: feeSpec.feeCollectionEnabled,
      });

      const intentId = `pi_${crypto.randomUUID()}`;
      const returnNonce = generateRandomToken("rn").rawToken;
      const requestFingerprint = crypto
        .createHash("sha256")
        .update(
          serializeCanonicalIntentFingerprintInput({
            sequestreId: seq.id,
            agreementVersion: seq.acceptedVersion!,
            payerIdentifier: params.payerEmail,
            rail: params.rail,
            allocations: allocationResult.allocations.map((s) => ({
              milestoneId: s.milestoneId,
              amountCents: s.allocatedCents,
            })),
            amountCents: params.amountCents,
            currency: "EUR",
            feeQuoteId,
            returnNonce,
            actorId: params.actorId,
          })
        )
        .digest("hex");

      await tx.insert(paymentIntents).values({
        id: intentId,
        sequestreId: seq.id,
        agreementVersion: seq.acceptedVersion!,
        actorId: params.actorId,
        actorRole: params.actorRole,
        idempotencyKey: params.idempotencyKey,
        requestFingerprint,
        rail: params.rail,
        amountCents: params.amountCents,
        currency: "EUR",
        feeQuoteId,
        status: "DISPATCH_PENDING",
        returnNonce,
        environmentMode: this.runtime.capabilities.paymentsMode,
      });

      for (const slice of allocationResult.allocations) {
        await tx.insert(fundingReservations).values({
          id: `fres_${crypto.randomUUID()}`,
          intentId,
          sequestreId: seq.id,
          milestoneId: slice.milestoneId,
          reservedCents: slice.allocatedCents,
          status: "RESERVED",
        });
      }

      await tx.insert(hostedReturnNonces).values({
        nonce: returnNonce,
        sequestreId: seq.id,
        intentId,
        status: "ISSUED",
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      });

      await tx.insert(outboxEvents).values({
        id: `obx_${crypto.randomUUID()}`,
        sequestreId: seq.id,
        eventType: "payment_intent.dispatch",
        payloadJson: {
          intentId,
          payerEmail: params.payerEmail,
          payeeProviderAccountId: kycCheck.providerAccountId,
        },
        status: "PENDING",
      });

      if (params.simulateCrashBeforeCommit) {
        throw new Error("SIMULATED_CRASH_BEFORE_DB_COMMIT");
      }

      return {
        intentId,
        returnNonce,
        feeQuoteId,
        status: "DISPATCH_PENDING" as const,
        replayedIdempotent: false,
      };
    });
  }

  /**
   * Dispatches a durable `payment_intents` row to the external `ProviderNeutralPaymentAdapter`
   * OUTSIDE any open database transaction.
   * Forbids blind retries while a previous attempt is in `UNKNOWN_OUTCOME`.
   */
  async dispatchPendingPaymentIntent(params: {
    intentId: string;
    payerEmail?: string;
  }) {
    const intentRows = await this.db
      .select()
      .from(paymentIntents)
      .where(eq(paymentIntents.id, params.intentId))
      .limit(1);
    const intent = intentRows[0];
    if (!intent) {
      throw new ValidationError(`PaymentIntent not found: ${params.intentId}`);
    }

    const priorAttempts = await this.db
      .select()
      .from(providerAttempts)
      .where(eq(providerAttempts.intentId, intent.id))
      .orderBy(desc(providerAttempts.attemptNumber));

    const latestAttempt = priorAttempts[0];
    if (
      latestAttempt &&
      latestAttempt.dispatchStatus === "UNKNOWN_OUTCOME" &&
      !latestAttempt.lookedUpAt
    ) {
      throw new UnknownOutcomeLookupRequiredError(latestAttempt.id);
    }

    const seqRows = await this.db
      .select()
      .from(sequestres)
      .where(eq(sequestres.id, intent.sequestreId))
      .limit(1);
    const seq = seqRows[0]!;
    const freelancerRows = await this.db
      .select()
      .from(users)
      .where(eq(users.id, seq.freelancerId))
      .limit(1);
    const payeeAccountId =
      freelancerRows[0]?.pspAccountId ?? `sim_acct_${seq.freelancerId}`;

    const attemptNumber = (latestAttempt?.attemptNumber ?? 0) + 1;
    const attemptId = `att_${crypto.randomUUID()}`;
    const attemptIdempotencyKey = `${intent.idempotencyKey}:attempt:${attemptNumber}`;

    // Persist durable attempt row BEFORE calling network provider (providerReference is NULL initially!)
    await this.db.insert(providerAttempts).values({
      id: attemptId,
      intentId: intent.id,
      sequestreId: intent.sequestreId,
      attemptNumber,
      idempotencyKey: attemptIdempotencyKey,
      requestFingerprint: intent.requestFingerprint,
      providerReference: null,
      dispatchStatus: "DISPATCH_PENDING",
    });

    // External call executes OUTSIDE any DB transaction
    const outcome = await this.runtime.paymentAdapter.createHostedFundingAttempt({
      intentId: intent.id,
      sequestreId: intent.sequestreId,
      agreementVersion: intent.agreementVersion,
      amountCents: intent.amountCents,
      currency: "EUR",
      rail: intent.rail as ProductionPaymentRail,
      idempotencyKey: attemptIdempotencyKey,
      requestFingerprint: intent.requestFingerprint,
      hostedReturnUrl: `${this.runtime.config.APP_URL}/s/return/${intent.returnNonce ?? "missing"}`,
      hostedCancelUrl: `${this.runtime.config.APP_URL}/s/return/${intent.returnNonce ?? "missing"}?cancelled=1`,
      payerEmail: params.payerEmail ?? "client@example.fr",
      payeeProviderAccountId: payeeAccountId,
    });

    await this.db.transaction(async (tx) => {
      await tx
        .update(providerAttempts)
        .set({
          providerReference: outcome.providerReference,
          dispatchStatus: outcome.attemptStatus,
          failureClassification: outcome.failureClassification,
          failureMessage: outcome.failureMessage,
          updatedAt: new Date(),
        })
        .where(eq(providerAttempts.id, attemptId));

      await tx
        .update(paymentIntents)
        .set({
          status: outcome.attemptStatus,
          hostedRedirectUrl: outcome.hostedRedirectUrl,
          updatedAt: new Date(),
        })
        .where(eq(paymentIntents.id, intent.id));

      if (outcome.providerReference) {
        // Ensure a local `payments` tracking row exists for webhook correlation
        const existingPay = await tx
          .select()
          .from(payments)
          .where(eq(payments.providerReference, outcome.providerReference))
          .limit(1);

        if (!existingPay[0]) {
          await tx.insert(payments).values({
            id: `pay_${crypto.randomUUID()}`,
            sequestreId: intent.sequestreId,
            milestoneId: null,
            fundingType:
              seq.fundingMode === "FULL_AMOUNT" ? "FULL_FUNDING" : "INITIAL_ACOMPTE",
            method: intent.rail === "CARD_CB" ? "CARD" : "SEPA_TRANSFER",
            scenario: "PROVIDER_NEUTRAL",
            amountCents: intent.amountCents,
            currency: "EUR",
            status: outcome.attemptStatus === "FAILED" ? "FAILED" : "PENDING",
            providerReference: outcome.providerReference,
            intentId: intent.id,
            rail: intent.rail,
            failureReason: outcome.failureMessage,
          });
        }
      }

      if (outcome.attemptStatus === "FAILED") {
        await tx
          .update(fundingReservations)
          .set({ status: "RELEASED_RESERVATION" })
          .where(eq(fundingReservations.intentId, intent.id));
      }

      const pendingOutbox = await tx
        .select()
        .from(outboxEvents)
        .where(
          and(
            eq(outboxEvents.sequestreId, intent.sequestreId),
            eq(outboxEvents.eventType, "payment_intent.dispatch"),
            eq(outboxEvents.status, "PENDING")
          )
        );
      for (const ob of pendingOutbox) {
        if ((ob.payloadJson as { intentId?: string }).intentId === intent.id) {
          await tx
            .update(outboxEvents)
            .set({
              status:
                outcome.attemptStatus === "UNKNOWN_OUTCOME" ? "FAILED" : "PROCESSED",
              attempts: ob.attempts + 1,
              lastError: outcome.failureMessage,
              processedAt:
                outcome.attemptStatus === "UNKNOWN_OUTCOME" ? null : new Date(),
            })
            .where(eq(outboxEvents.id, ob.id));
        }
      }
    });

    return {
      attemptId,
      providerReference: outcome.providerReference,
      attemptStatus: outcome.attemptStatus,
      hostedRedirectUrl: outcome.hostedRedirectUrl,
      failureClassification: outcome.failureClassification,
    };
  }

  async reconcileUnknownAttemptOutcome(attemptId: string) {
    const rows = await this.db
      .select()
      .from(providerAttempts)
      .where(eq(providerAttempts.id, attemptId))
      .limit(1);
    const attempt = rows[0];
    if (!attempt) {
      throw new ValidationError(`ProviderAttempt not found: ${attemptId}`);
    }

    const lookedUp = await this.runtime.paymentAdapter.lookupAttemptOutcome({
      idempotencyKey: attempt.idempotencyKey,
      providerReference: attempt.providerReference,
    });

    await this.db.transaction(async (tx) => {
      await tx
        .update(providerAttempts)
        .set({
          providerReference: lookedUp.providerReference ?? attempt.providerReference,
          dispatchStatus: lookedUp.attemptStatus,
          failureClassification: lookedUp.failureClassification,
          failureMessage: lookedUp.failureMessage,
          lookedUpAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(providerAttempts.id, attempt.id));

      if (attempt.intentId) {
        await tx
          .update(paymentIntents)
          .set({
            status: lookedUp.attemptStatus,
            hostedRedirectUrl: lookedUp.hostedRedirectUrl,
            updatedAt: new Date(),
          })
          .where(eq(paymentIntents.id, attempt.intentId));

        if (lookedUp.providerReference) {
          const existingPay = await tx
            .select()
            .from(payments)
            .where(eq(payments.providerReference, lookedUp.providerReference))
            .limit(1);
          if (!existingPay[0]) {
            const intentRows = await tx
              .select()
              .from(paymentIntents)
              .where(eq(paymentIntents.id, attempt.intentId))
              .limit(1);
            const intent = intentRows[0]!;
            await tx.insert(payments).values({
              id: `pay_${crypto.randomUUID()}`,
              sequestreId: attempt.sequestreId,
              milestoneId: null,
              fundingType: "INITIAL_ACOMPTE",
              method: intent.rail === "CARD_CB" ? "CARD" : "SEPA_TRANSFER",
              scenario: "PROVIDER_NEUTRAL",
              amountCents: intent.amountCents,
              currency: "EUR",
              status: lookedUp.attemptStatus === "FAILED" ? "FAILED" : "PENDING",
              providerReference: lookedUp.providerReference,
              intentId: intent.id,
              rail: intent.rail,
            });
          }
        }
      }
    });

    return lookedUp;
  }

  async cancelOrVoidFundingIntent(params: {
    intentId: string;
    reason: string;
  }) {
    const intentRows = await this.db
      .select()
      .from(paymentIntents)
      .where(eq(paymentIntents.id, params.intentId))
      .limit(1);
    const intent = intentRows[0];
    if (!intent) {
      throw new ValidationError(`PaymentIntent not found: ${params.intentId}`);
    }

    const attempts = await this.db
      .select()
      .from(providerAttempts)
      .where(eq(providerAttempts.intentId, intent.id))
      .orderBy(desc(providerAttempts.attemptNumber));
    const providerRef = attempts.find((a) => a.providerReference)?.providerReference;

    if (providerRef) {
      await this.runtime.paymentAdapter.cancelOrVoidFundingAttempt({
        intentId: intent.id,
        providerReference: providerRef,
        idempotencyKey: `cancel:${intent.idempotencyKey}`,
        reason: params.reason,
      });
    }

    await this.db.transaction(async (tx) => {
      await tx
        .update(paymentIntents)
        .set({
          status: "CANCELLED",
          updatedAt: new Date(),
        })
        .where(eq(paymentIntents.id, intent.id));

      await tx
        .update(fundingReservations)
        .set({ status: "RELEASED_RESERVATION" })
        .where(eq(fundingReservations.intentId, intent.id));

      if (providerRef) {
        await tx
          .update(payments)
          .set({
            status: "EXPIRED",
            cancelledAt: new Date(),
            failureReason: params.reason,
            updatedAt: new Date(),
          })
          .where(eq(payments.providerReference, providerRef));
      }
    });

    return { intentId: intent.id, cancelled: true, providerReference: providerRef ?? null };
  }

  async createDurableReleaseInstruction(params: {
    sequestreId: string;
    milestoneId: string;
    amountCents: number;
    idempotencyKey: string;
    disputeId?: string | null;
  }) {
    assertSafeMonetaryCents(params.amountCents, "amountCents");
    const controls = await this.getPlatformControls();
    if (controls.emergencyStopActive) {
      throw new EmergencyStopBlockedError("createDurableReleaseInstruction");
    }

    const seqRows = await this.db
      .select()
      .from(sequestres)
      .where(eq(sequestres.id, params.sequestreId))
      .limit(1);
    const seq = seqRows[0];
    if (!seq) {
      throw new ValidationError("Séquestre not found");
    }
    if (seq.reconciliationHold) {
      throw new ReconciliationHoldBlockedError(
        seq.id,
        seq.reconciliationHoldReason
      );
    }

    // Recheck freelancer KYC payout capability immediately before release!
    const kycCheck = await this.recheckFreelancerKycCapabilities(seq.freelancerId);
    if (!kycCheck.canReceivePayout) {
      throw new KycCapabilityBlockedError(seq.freelancerId, kycCheck.status);
    }

    const msRows = await this.db
      .select()
      .from(milestones)
      .where(eq(milestones.id, params.milestoneId))
      .limit(1);
    const ms = msRows[0];
    if (!ms || ms.sequestreId !== seq.id) {
      throw new ValidationError("Milestone not found");
    }
    const available = ms.fundedCents - ms.releasedCents - ms.refundedCents;
    if (params.amountCents <= 0 || params.amountCents > available) {
      throw new ValidationError(
        `Release amount (${params.amountCents}) exceeds available funded milestone principal (${available})`
      );
    }

    const existing = await this.db
      .select()
      .from(pspInstructions)
      .where(eq(pspInstructions.idempotencyKey, params.idempotencyKey))
      .limit(1);
    if (existing[0]) {
      return {
        instructionId: existing[0].id,
        providerReference: existing[0].providerReference,
        status: existing[0].status,
        replayedIdempotent: true,
      };
    }

    const instructionId = `inst_rel_${crypto.randomUUID()}`;
    const provisionalRef = `pending_rel_${instructionId.slice(0, 18)}`;
    const fingerprint = crypto
      .createHash("sha256")
      .update(`REL|${seq.id}|${ms.id}|${params.amountCents}|${params.disputeId ?? "none"}`)
      .digest("hex");

    // Persist instruction + outbox BEFORE provider call
    await this.db.transaction(async (tx) => {
      await tx.insert(pspInstructions).values({
        id: instructionId,
        sequestreId: seq.id,
        milestoneId: ms.id,
        disputeId: params.disputeId ?? null,
        idempotencyKey: params.idempotencyKey,
        requestFingerprint: fingerprint,
        instructionType: "RELEASE",
        amountCents: params.amountCents,
        providerReference: provisionalRef,
        status: "PENDING",
      });

      await tx.insert(outboxEvents).values({
        id: `obx_${crypto.randomUUID()}`,
        sequestreId: seq.id,
        eventType: "release_instruction.dispatch",
        payloadJson: { instructionId },
        status: "PENDING",
      });
    });

    const outcome = await this.runtime.paymentAdapter.dispatchReleasePayout({
      instructionId,
      sequestreId: seq.id,
      milestoneId: ms.id,
      amountCents: params.amountCents,
      currency: "EUR",
      payeeProviderAccountId: kycCheck.providerAccountId,
      idempotencyKey: params.idempotencyKey,
      requestFingerprint: fingerprint,
    });

    const finalProviderRef = outcome.providerReference ?? provisionalRef;
    await this.db
      .update(pspInstructions)
      .set({
        providerReference: finalProviderRef,
        status: outcome.attemptStatus === "FAILED" ? "FAILED" : "PENDING",
        failureReason: outcome.failureMessage,
        updatedAt: new Date(),
      })
      .where(eq(pspInstructions.id, instructionId));

    return {
      instructionId,
      providerReference: finalProviderRef,
      status: outcome.attemptStatus === "FAILED" ? "FAILED" : "PENDING",
      replayedIdempotent: false,
    };
  }

  /**
   * Creates per-original-payment refund instructions for exact source-payment slices
   * (never collapsing multi-tranche funding into the first payment!).
   * Supervised refunds remain operable during Emergency Stop and Reconciliation Hold.
   */
  async createMultiSourceRefundInstructions(params: {
    sequestreId: string;
    milestoneId: string;
    /** Gross refundable principal (+ optional unearned client fee) before PSP deduction. */
    totalRefundCents: number;
    /** Optional actual non-refundable PSP commission deducted per CGU (defaults to 0). */
    nonRefundablePspFeeCents?: number;
    disputeId?: string | null;
    idempotencyKeyPrefix: string;
  }) {
    assertSafeMonetaryCents(params.totalRefundCents, "totalRefundCents");
    if (params.totalRefundCents <= 0) {
      throw new ValidationError("totalRefundCents must be strictly positive");
    }
    const requestedPspFeeCents = params.nonRefundablePspFeeCents ?? 0;
    assertSafeMonetaryCents(requestedPspFeeCents, "nonRefundablePspFeeCents");
    const refundCalc = calculateRefundNetOfPspFee({
      fundedPrincipalCents: params.totalRefundCents,
      fundedClientFeeTtcCents: 0,
      nonRefundablePspFeeCents: requestedPspFeeCents,
    });

    const succeededPayments = await this.db
      .select()
      .from(payments)
      .where(
        and(
          eq(payments.sequestreId, params.sequestreId),
          eq(payments.status, "SUCCEEDED")
        )
      );
    const orderedSources = [...succeededPayments].sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime()
    );

    // Account for any already-pending refund instructions per source payment
    const existingInstructions = await this.db
      .select()
      .from(pspInstructions)
      .where(
        and(
          eq(pspInstructions.sequestreId, params.sequestreId),
          eq(pspInstructions.instructionType, "REFUND")
        )
      );

    let remainingGross = refundCalc.grossFundedCents;
    let remainingPspFee = refundCalc.nonRefundablePspFeeCents;
    const legsToCreate: Array<{
      sourcePaymentId: string;
      sourceProviderRef: string;
      sliceCents: number;
      nonRefundablePspFeeCents: number;
      legKey: string;
    }> = [];

    for (const pay of orderedSources) {
      if (remainingGross <= 0) break;
      const legKey = `${params.idempotencyKeyPrefix}:src:${pay.id}`;
      const existingForKey = existingInstructions.find(
        (i) => i.idempotencyKey === legKey
      );
      if (existingForKey) {
        if (existingForKey.status !== "FAILED") {
          const existingPspFee = Number(existingForKey.nonRefundablePspFeeCents ?? 0);
          remainingGross -= existingForKey.amountCents + existingPspFee;
          remainingPspFee = Math.max(0, remainingPspFee - existingPspFee);
          continue;
        }
      }

      const pendingOtherCents = existingInstructions
        .filter(
          (i) =>
            i.sourcePaymentId === pay.id &&
            i.status === "PENDING" &&
            i.idempotencyKey !== legKey
        )
        .reduce(
          (acc, i) => acc + i.amountCents + Number(i.nonRefundablePspFeeCents ?? 0),
          0
        );

      const refundableOnPayment = Math.max(
        0,
        pay.amountCents - pay.refundedCents - pendingOtherCents
      );
      if (refundableOnPayment <= 0) continue;

      const grossSliceCents = Math.min(remainingGross, refundableOnPayment);
      const legPspFeeCents = Math.min(remainingPspFee, grossSliceCents);
      const netSliceCents = grossSliceCents - legPspFeeCents;

      legsToCreate.push({
        sourcePaymentId: pay.id,
        sourceProviderRef: pay.providerReference,
        sliceCents: netSliceCents,
        nonRefundablePspFeeCents: legPspFeeCents,
        legKey,
      });
      remainingGross -= grossSliceCents;
      remainingPspFee -= legPspFeeCents;
    }

    if (remainingGross > 0) {
      throw new ValidationError(
        `Insufficient refundable balance across settled source payments: short by ${remainingGross} cents`
      );
    }

    const dispatchedLegs: Array<{
      instructionId: string;
      sourcePaymentId: string;
      amountCents: number;
      nonRefundablePspFeeCents: number;
      providerReference: string;
      status: string;
    }> = [];

    for (const leg of legsToCreate) {
      const instructionId = `inst_ref_${crypto.randomUUID()}`;
      const provisionalRef = `pending_ref_${instructionId.slice(0, 18)}`;
      const fingerprint = crypto
        .createHash("sha256")
        .update(
          `REF|${params.sequestreId}|${leg.sourcePaymentId}|${leg.sliceCents}|psp:${leg.nonRefundablePspFeeCents}`
        )
        .digest("hex");

      await this.db.transaction(async (tx) => {
        await tx.insert(pspInstructions).values({
          id: instructionId,
          sequestreId: params.sequestreId,
          milestoneId: params.milestoneId,
          disputeId: params.disputeId ?? null,
          sourcePaymentId: leg.sourcePaymentId,
          idempotencyKey: leg.legKey,
          requestFingerprint: fingerprint,
          instructionType: "REFUND",
          amountCents: leg.sliceCents,
          nonRefundablePspFeeCents: leg.nonRefundablePspFeeCents,
          providerReference: provisionalRef,
          status: leg.sliceCents === 0 ? "SUCCEEDED" : "PENDING",
        });

        await tx.insert(outboxEvents).values({
          id: `obx_${crypto.randomUUID()}`,
          sequestreId: params.sequestreId,
          eventType: "refund_instruction.dispatch",
          payloadJson: {
            instructionId,
            sourcePaymentId: leg.sourcePaymentId,
            nonRefundablePspFeeCents: leg.nonRefundablePspFeeCents,
          },
          status: leg.sliceCents === 0 ? "PROCESSED" : "PENDING",
        });
      });

      if (leg.sliceCents === 0) {
        dispatchedLegs.push({
          instructionId,
          sourcePaymentId: leg.sourcePaymentId,
          amountCents: 0,
          nonRefundablePspFeeCents: leg.nonRefundablePspFeeCents,
          providerReference: provisionalRef,
          status: "SUCCEEDED",
        });
        continue;
      }

      const outcome = await this.runtime.paymentAdapter.dispatchSourceRefund({
        instructionId,
        sequestreId: params.sequestreId,
        milestoneId: params.milestoneId,
        originalPaymentProviderRef: leg.sourceProviderRef,
        amountCents: leg.sliceCents,
        nonRefundablePspFeeCents: leg.nonRefundablePspFeeCents,
        currency: "EUR",
        idempotencyKey: leg.legKey,
        requestFingerprint: fingerprint,
      });

      const finalProviderRef = outcome.providerReference ?? provisionalRef;
      const status = outcome.attemptStatus === "FAILED" ? "FAILED" : "PENDING";

      await this.db
        .update(pspInstructions)
        .set({
          providerReference: finalProviderRef,
          status,
          failureReason: outcome.failureMessage,
          updatedAt: new Date(),
        })
        .where(eq(pspInstructions.id, instructionId));

      dispatchedLegs.push({
        instructionId,
        sourcePaymentId: leg.sourcePaymentId,
        amountCents: leg.sliceCents,
        nonRefundablePspFeeCents: leg.nonRefundablePspFeeCents,
        providerReference: finalProviderRef,
        status,
      });
    }

    return {
      dispatchedLegs,
      grossRefundCents: refundCalc.grossFundedCents,
      nonRefundablePspFeeCents: refundCalc.nonRefundablePspFeeCents,
      netClientRefundCents: refundCalc.netClientRefundCents,
    };
  }

  // ===========================================================================
  // PACKAGE 8: CANONICAL WEBHOOK PIPELINE (RAW HMAC, NON-POISONING, ATOMIC TX)
  // ===========================================================================

  async ingestAndProcessCanonicalWebhook(params: {
    rawBody: string;
    signatureHeader: string;
    enforceTimestampWindow?: boolean;
    nowSec?: number;
    injectIncompleteJournalFault?: boolean;
  }) {
    // 1. Verify raw-body HMAC across active/previous rotating secrets BEFORE trusting eventId!
    try {
      verifyWebhookWithKeyRotation({
        rawBody: params.rawBody,
        signatureHeader: params.signatureHeader,
        activeSecret: this.runtime.config.PSP_WEBHOOK_SECRET,
        previousSecret: this.runtime.config.PSP_WEBHOOK_PREVIOUS_SECRET || undefined,
        toleranceSeconds: this.runtime.config.PSP_WEBHOOK_TOLERANCE_SECONDS,
        enforceTimestampWindow: params.enforceTimestampWindow ?? true,
        nowSec: params.nowSec,
      });
    } catch (err) {
      let claimedEventId: string | null = null;
      try {
        const parsed = JSON.parse(params.rawBody) as { eventId?: unknown };
        if (typeof parsed.eventId === "string") {
          claimedEventId = parsed.eventId.slice(0, 120);
        }
      } catch {
        claimedEventId = null;
      }

      const rejectionId = computeWebhookRejectionId(
        params.rawBody,
        params.signatureHeader
      );
      await this.db
        .insert(webhookRejections)
        .values({
          id: rejectionId,
          claimedEventId,
          rejectionReason:
            err instanceof Error ? err.message : "Invalid webhook signature",
          payloadSha256: computePayloadSha256(params.rawBody),
        })
        .onConflictDoNothing();

      throw new AuthorizationError(
        err instanceof Error ? err.message : "Invalid webhook signature"
      );
    }

    const event = canonicalProviderEventSchema.parse(JSON.parse(params.rawBody));
    if (event.environment !== this.runtime.capabilities.paymentsMode) {
      throw new AuthorizationError(
        `Webhook environment mismatch: event="${event.environment}" vs runtime="${this.runtime.capabilities.paymentsMode}"`
      );
    }

    // 2. Check idempotent replay in webhook_inbox
    const existingInbox = await this.db
      .select()
      .from(webhookInbox)
      .where(eq(webhookInbox.eventId, event.eventId))
      .limit(1);
    if (existingInbox[0]?.processingStatus === "PROCESSED") {
      return {
        alreadyProcessed: true,
        quarantinedUnmatched: false,
        staleIgnored: false,
        eventId: event.eventId,
      };
    }

    // 3. Match providerReference locally; quarantine if unmatched rather than dropping!
    const matchedPayment = (
      await this.db
        .select()
        .from(payments)
        .where(eq(payments.providerReference, event.providerReference))
        .limit(1)
    )[0];
    const matchedInstruction = (
      await this.db
        .select()
        .from(pspInstructions)
        .where(eq(pspInstructions.providerReference, event.providerReference))
        .limit(1)
    )[0];
    const matchedKyc = event.providerAccountId
      ? (
          await this.db
            .select()
            .from(kycVerifications)
            .where(eq(kycVerifications.providerAccountId, event.providerAccountId))
            .limit(1)
        )[0]
      : undefined;

    if (!matchedPayment && !matchedInstruction && !matchedKyc) {
      const inboxId = existingInbox[0]?.id ?? `whi_${crypto.randomUUID()}`;
      if (!existingInbox[0]) {
        await this.db.insert(webhookInbox).values({
          id: inboxId,
          eventId: event.eventId,
          eventType: event.eventType,
          providerReference: event.providerReference,
          sequestreId: event.sequestreId ?? "unmatched",
          payloadHash: computePayloadSha256(params.rawBody),
          signatureStatus: "VALID",
          processingStatus: "UNMATCHED_QUARANTINED",
          environmentMode: event.environment,
          providerOccurredAt: new Date(event.occurredAtIso),
          settlementValueDate: event.settlementValueDateIso ?? null,
          quarantineReason: `Unmatched providerReference "${event.providerReference}" — queued for worker correlation`,
          attempts: 1,
          rawBody: params.rawBody,
          signatureHeader: params.signatureHeader,
        });
      }
      return {
        alreadyProcessed: false,
        quarantinedUnmatched: true,
        staleIgnored: false,
        eventId: event.eventId,
      };
    }

    const eventOccurredAt = new Date(event.occurredAtIso);

    // 4. Stale/out-of-order callback protection: never regress an already-settled payment!
    if (
      matchedPayment &&
      matchedPayment.status === "SUCCEEDED" &&
      (event.eventType === "payment.pending" ||
        event.eventType === "payment.requires_action" ||
        event.eventType === "payment.authorized" ||
        event.eventType === "payment.failed" ||
        event.eventType === "payment.expired" ||
        event.eventType === "payment.cancelled")
    ) {
      return {
        alreadyProcessed: false,
        quarantinedUnmatched: false,
        staleIgnored: true,
        eventId: event.eventId,
      };
    }

    // 5. Single atomic DB transaction applying domain state + journal + outbox + PROCESSED status
    await this.db.transaction(async (tx) => {
      const resolvedSequestreId =
        matchedPayment?.sequestreId ??
        matchedInstruction?.sequestreId ??
        event.sequestreId ??
        "kyc-global";

      const postAtomicMirrorOrV2Journal = async (journalParams: {
        sequestreId: string;
        milestoneId: string | null;
        transactionType:
          | "FUNDING_CONFIRMED"
          | "MILESTONE_RELEASE_CONFIRMED"
          | "REFUND_CONFIRMED"
          | "COMPENSATING_CORRECTION";
        description: string;
        amountCents: number;
        nonRefundablePspFeeCents?: number;
        refundedClientFeeTtcCents?: number;
      }) => {
        if (params.injectIncompleteJournalFault) {
          // Prove atomic rollback if journal builder fails or returns empty lines!
          validateBalancedJournalLines([]);
        }

        const chartVersion = this.runtime.config.LEDGER_CHART_VERSION;
        const lines =
          chartVersion === "CHART_V2_PRODUCTION_DRAFT"
            ? journalParams.transactionType === "FUNDING_CONFIRMED"
              ? buildProductionFundingJournalLines({
                  securedPrincipalCents: journalParams.amountCents,
                  feeCollectionApproved: this.runtime.capabilities.feeCollectionEnabled,
                })
              : journalParams.transactionType === "MILESTONE_RELEASE_CONFIRMED"
                ? buildProductionReleaseJournalLines({
                    releasedPrincipalCents: journalParams.amountCents,
                    feeCollectionApproved: this.runtime.capabilities.feeCollectionEnabled,
                  })
                : buildProductionRefundJournalLines({
                    refundedPrincipalCents: journalParams.amountCents,
                    refundedClientFeeTtcCents: journalParams.refundedClientFeeTtcCents,
                    nonRefundablePspFeeCents: journalParams.nonRefundablePspFeeCents,
                    feeCollectionApproved: this.runtime.capabilities.feeCollectionEnabled,
                  })
            : journalParams.transactionType === "FUNDING_CONFIRMED"
              ? buildFundingConfirmedLines(journalParams.amountCents)
              : journalParams.transactionType === "MILESTONE_RELEASE_CONFIRMED"
                ? buildReleaseConfirmedLines(journalParams.amountCents)
                : buildRefundConfirmedLines(journalParams.amountCents);

        if (chartVersion === "CHART_V2_PRODUCTION_DRAFT") {
          validateProductionBalancedJournalLines(
            lines as Parameters<typeof validateProductionBalancedJournalLines>[0],
            { feeCollectionApproved: this.runtime.capabilities.feeCollectionEnabled }
          );
        } else {
          validateBalancedJournalLines(
            lines as Parameters<typeof validateBalancedJournalLines>[0]
          );
        }

        const ledgerTxId = `ltx_${crypto.randomUUID()}`;
        await tx.insert(ledgerTransactions).values({
          id: ledgerTxId,
          sequestreId: journalParams.sequestreId,
          milestoneId: journalParams.milestoneId,
          transactionType: journalParams.transactionType,
          originType: "psp_event",
          originId: event.eventId,
          description: journalParams.description,
          currency: "EUR",
          chartVersion,
          isLiveRecord: event.environment === "live",
          metadataJson: {
            providerReference: event.providerReference,
          },
        });

        for (const line of lines) {
          await tx.insert(ledgerEntries).values({
            id: `le_${crypto.randomUUID()}`,
            transactionId: ledgerTxId,
            sequestreId: journalParams.sequestreId,
            milestoneId: journalParams.milestoneId,
            accountCode: line.accountCode as LedgerAccountCode,
            direction: line.direction,
            amountCents: line.amountCents,
            currency: "EUR",
          });
        }
      };

      // Handle Payment Settlement Events
      if (matchedPayment) {
        const wasLocallyCancelledOrExpired =
          matchedPayment.status === "EXPIRED" || Boolean(matchedPayment.cancelledAt);

        if (event.eventType === "payment.succeeded") {
          if (wasLocallyCancelledOrExpired) {
            // Late real settlement after local cancellation/expiry!
            await tx
              .update(payments)
              .set({
                status: "SUCCEEDED",
                settledAt: eventOccurredAt,
                lateSettlementException: true,
                updatedAt: new Date(),
              })
              .where(eq(payments.id, matchedPayment.id));

            await postAtomicMirrorOrV2Journal({
              sequestreId: matchedPayment.sequestreId,
              milestoneId: matchedPayment.milestoneId,
              transactionType: "FUNDING_CONFIRMED",
              description: `Late settlement after local cancellation (${event.providerReference})`,
              amountCents: event.amountCents,
            });

            await tx.insert(reconciliationExceptions).values({
              id: `rex_${crypto.randomUUID()}`,
              sequestreId: matchedPayment.sequestreId,
              exceptionCode: "LATE_SETTLEMENT_AFTER_CANCELLATION",
              matchingKey: `FUNDING:${event.providerReference}`,
              providerReference: event.providerReference,
              expectedAmountCents: 0,
              actualAmountCents: event.amountCents,
              varianceCents: event.amountCents,
              severity: "CRITICAL",
              status: "OPEN",
              ownerRole: "FINANCE_OPERATOR",
              summary:
                "Real payment settled after local intent was cancelled/expired; auto-completion and releases held pending supervised refund or Finance review.",
            });

            await tx
              .update(sequestres)
              .set({
                reconciliationHold: true,
                reconciliationHoldReason:
                  "Late settlement received after local cancellation/expiry",
                updatedAt: new Date(),
              })
              .where(eq(sequestres.id, matchedPayment.sequestreId));
          } else if (matchedPayment.status !== "SUCCEEDED") {
            await tx
              .update(payments)
              .set({
                status: "SUCCEEDED",
                settledAt: eventOccurredAt,
                updatedAt: new Date(),
              })
              .where(eq(payments.id, matchedPayment.id));

            if (matchedPayment.intentId) {
              await tx
                .update(paymentIntents)
                .set({ status: "SUCCEEDED", updatedAt: new Date() })
                .where(eq(paymentIntents.id, matchedPayment.intentId));

              const reservations = await tx
                .select()
                .from(fundingReservations)
                .where(eq(fundingReservations.intentId, matchedPayment.intentId));

              for (const res of reservations) {
                await tx
                  .update(fundingReservations)
                  .set({ status: "CONFIRMED" })
                  .where(eq(fundingReservations.id, res.id));

                await tx.insert(milestoneFundingAllocations).values({
                  id: `mfa_${crypto.randomUUID()}`,
                  sequestreId: matchedPayment.sequestreId,
                  milestoneId: res.milestoneId,
                  paymentId: matchedPayment.id,
                  allocatedCents: res.reservedCents,
                });

                const msRow = (
                  await tx
                    .select()
                    .from(milestones)
                    .where(eq(milestones.id, res.milestoneId))
                    .limit(1)
                )[0]!;
                const newFunded = msRow.fundedCents + res.reservedCents;
                const nextStatus =
                  newFunded >= msRow.amountCents && msRow.status === "PENDING_FUNDING"
                    ? "FUNDED"
                    : msRow.status;

                await tx
                  .update(milestones)
                  .set({
                    fundedCents: newFunded,
                    status: nextStatus,
                    updatedAt: new Date(),
                  })
                  .where(eq(milestones.id, msRow.id));
              }
            } else {
              // Allocate deterministically across ordered milestones when payment has no intent reservation
              const seqForAlloc = (
                await tx
                  .select()
                  .from(sequestres)
                  .where(eq(sequestres.id, matchedPayment.sequestreId))
                  .limit(1)
              )[0]!;
              const msRows = await tx
                .select()
                .from(milestones)
                .where(eq(milestones.sequestreId, matchedPayment.sequestreId));
              const sortedMs = [...msRows].sort((a, b) => a.orderIndex - b.orderIndex);
              const allocRes = allocateFundingTrancheToMilestones(
                seqForAlloc.totalAmountCents,
                event.amountCents,
                sortedMs.map((m) => ({
                  id: m.id,
                  orderIndex: m.orderIndex,
                  label: m.label,
                  amountCents: m.amountCents,
                  fundedCents: m.fundedCents,
                  releasedCents: m.releasedCents,
                  refundedCents: m.refundedCents,
                  status: m.status,
                }))
              );

              for (const slice of allocRes.allocations) {
                await tx.insert(milestoneFundingAllocations).values({
                  id: `mfa_${crypto.randomUUID()}`,
                  sequestreId: matchedPayment.sequestreId,
                  milestoneId: slice.milestoneId,
                  paymentId: matchedPayment.id,
                  allocatedCents: slice.allocatedCents,
                });

                const msRow = sortedMs.find((m) => m.id === slice.milestoneId)!;
                const newFunded = msRow.fundedCents + slice.allocatedCents;
                const nextStatus =
                  newFunded >= msRow.amountCents && msRow.status === "PENDING_FUNDING"
                    ? "FUNDED"
                    : msRow.status;

                await tx
                  .update(milestones)
                  .set({
                    fundedCents: newFunded,
                    status: nextStatus,
                    updatedAt: new Date(),
                  })
                  .where(eq(milestones.id, msRow.id));
              }
            }

            await postAtomicMirrorOrV2Journal({
              sequestreId: matchedPayment.sequestreId,
              milestoneId: matchedPayment.milestoneId,
              transactionType: "FUNDING_CONFIRMED",
              description: `Canonical funding settlement (${event.providerReference})`,
              amountCents: event.amountCents,
            });

            const seqRow = (
              await tx
                .select()
                .from(sequestres)
                .where(eq(sequestres.id, matchedPayment.sequestreId))
                .limit(1)
            )[0]!;
            await tx
              .update(sequestres)
              .set({
                status: "ACTIVE",
                firstFundedAt: seqRow.firstFundedAt ?? new Date(),
                updatedAt: new Date(),
              })
              .where(eq(sequestres.id, seqRow.id));
          }
        } else if (
          event.eventType === "payment.failed" ||
          event.eventType === "payment.expired" ||
          event.eventType === "payment.cancelled"
        ) {
          await tx
            .update(payments)
            .set({
              status: event.eventType === "payment.failed" ? "FAILED" : "EXPIRED",
              failureReason: event.failureReason ?? "Provider failure/expiry",
              updatedAt: new Date(),
            })
            .where(eq(payments.id, matchedPayment.id));

          if (matchedPayment.intentId) {
            await tx
              .update(fundingReservations)
              .set({ status: "RELEASED_RESERVATION" })
              .where(eq(fundingReservations.intentId, matchedPayment.intentId));
          }
        } else if (
          event.eventType === "payment.chargeback" ||
          event.eventType === "payment.sepa_return"
        ) {
          await tx.insert(reconciliationExceptions).values({
            id: `rex_${crypto.randomUUID()}`,
            sequestreId: matchedPayment.sequestreId,
            exceptionCode: "UNEXPECTED_CHARGEBACK_OR_RETURN",
            matchingKey: `${event.eventType}:${event.providerReference}`,
            providerReference: event.providerReference,
            expectedAmountCents: matchedPayment.amountCents,
            actualAmountCents: 0,
            varianceCents: -event.amountCents,
            severity: "CRITICAL",
            status: "OPEN",
            ownerRole: "FINANCE_OPERATOR",
            summary: `Provider emitted ${event.eventType} (${event.amountCents} cents) on settled payment ${event.providerReference}`,
          });

          await tx
            .update(sequestres)
            .set({
              reconciliationHold: true,
              reconciliationHoldReason: `Active ${event.eventType} exception`,
              updatedAt: new Date(),
            })
            .where(eq(sequestres.id, matchedPayment.sequestreId));
        }
      }

      // Handle Release / Refund Instructions
      if (matchedInstruction) {
        if (event.eventType === "release.succeeded") {
          await tx
            .update(pspInstructions)
            .set({ status: "SUCCEEDED", updatedAt: new Date() })
            .where(eq(pspInstructions.id, matchedInstruction.id));

          const ms = (
            await tx
              .select()
              .from(milestones)
              .where(eq(milestones.id, matchedInstruction.milestoneId))
              .limit(1)
          )[0]!;
          const newReleased = ms.releasedCents + matchedInstruction.amountCents;
          const allSettled =
            newReleased + ms.refundedCents >= ms.fundedCents && ms.fundedCents > 0;

          await tx
            .update(milestones)
            .set({
              releasedCents: newReleased,
              status: allSettled ? "RELEASED" : ms.status,
              releasedAt: allSettled ? new Date() : ms.releasedAt,
              updatedAt: new Date(),
            })
            .where(eq(milestones.id, ms.id));

          await postAtomicMirrorOrV2Journal({
            sequestreId: matchedInstruction.sequestreId,
            milestoneId: matchedInstruction.milestoneId,
            transactionType: "MILESTONE_RELEASE_CONFIRMED",
            description: `Canonical release payout confirmed (${event.providerReference})`,
            amountCents: matchedInstruction.amountCents,
          });

          const seqRow = (
            await tx
              .select()
              .from(sequestres)
              .where(eq(sequestres.id, matchedInstruction.sequestreId))
              .limit(1)
          )[0]!;
          if (!seqRow.reconciliationHold) {
            const allMs = await tx
              .select()
              .from(milestones)
              .where(eq(milestones.sequestreId, seqRow.id));
            const openDisp = (
              await tx
                .select()
                .from(disputes)
                .where(eq(disputes.sequestreId, seqRow.id))
            ).some((d) => isDisputeOpenStatus(d.status));
            const nextSeqStatus = evaluateSequestreLifecycleFromMilestones({
              currentStatus: seqRow.status,
              hasOpenDispute: openDisp,
              milestones: allMs,
            });
            if (nextSeqStatus !== seqRow.status) {
              await tx
                .update(sequestres)
                .set({
                  status: nextSeqStatus,
                  completedAt:
                    nextSeqStatus === "COMPLETED" ? new Date() : seqRow.completedAt,
                  updatedAt: new Date(),
                })
                .where(eq(sequestres.id, seqRow.id));
            }
          }
        } else if (event.eventType === "refund.succeeded") {
          await tx
            .update(pspInstructions)
            .set({ status: "SUCCEEDED", updatedAt: new Date() })
            .where(eq(pspInstructions.id, matchedInstruction.id));

          const legPspFeeCents = Number(matchedInstruction.nonRefundablePspFeeCents ?? 0);
          const grossRetiredCents = matchedInstruction.amountCents + legPspFeeCents;

          if (matchedInstruction.sourcePaymentId) {
            const srcPay = (
              await tx
                .select()
                .from(payments)
                .where(eq(payments.id, matchedInstruction.sourcePaymentId))
                .limit(1)
            )[0];
            if (srcPay) {
              await tx
                .update(payments)
                .set({
                  refundedCents: srcPay.refundedCents + grossRetiredCents,
                  updatedAt: new Date(),
                })
                .where(eq(payments.id, srcPay.id));
            }
          }

          const ms = (
            await tx
              .select()
              .from(milestones)
              .where(eq(milestones.id, matchedInstruction.milestoneId))
              .limit(1)
          )[0]!;
          const newRefunded = Math.min(
            ms.fundedCents - ms.releasedCents,
            ms.refundedCents + grossRetiredCents
          );
          const fullyRefunded = newRefunded >= ms.fundedCents && ms.releasedCents === 0;
          await tx
            .update(milestones)
            .set({
              refundedCents: newRefunded,
              status: fullyRefunded ? "REFUNDED" : ms.status,
              refundedAt: fullyRefunded ? new Date() : ms.refundedAt,
              updatedAt: new Date(),
            })
            .where(eq(milestones.id, ms.id));

          await postAtomicMirrorOrV2Journal({
            sequestreId: matchedInstruction.sequestreId,
            milestoneId: matchedInstruction.milestoneId,
            transactionType: "REFUND_CONFIRMED",
            description:
              legPspFeeCents > 0
                ? `Canonical source refund confirmed (${event.providerReference}; net ${matchedInstruction.amountCents}c after ${legPspFeeCents}c non-refundable PSP fee)`
                : `Canonical source refund confirmed (${event.providerReference})`,
            amountCents:
              this.runtime.config.LEDGER_CHART_VERSION === "CHART_V2_PRODUCTION_DRAFT"
                ? grossRetiredCents
                : matchedInstruction.amountCents,
            nonRefundablePspFeeCents: legPspFeeCents,
          });
        } else if (
          event.eventType === "release.failed" ||
          event.eventType === "refund.failed"
        ) {
          await tx
            .update(pspInstructions)
            .set({
              status: "FAILED",
              failureReason: event.failureReason ?? "Provider instruction failed",
              updatedAt: new Date(),
            })
            .where(eq(pspInstructions.id, matchedInstruction.id));
        }
      }

      // Handle KYC Capability Webhook
      if (matchedKyc && event.eventType === "kyc.capabilities_updated" && event.kycStatus) {
        const cap = evaluateKycCapabilities(event.kycStatus as ExtendedKycStatus);
        await tx
          .update(kycVerifications)
          .set({
            status: event.kycStatus as ExtendedKycStatus,
            requirementsJson: event.kycRequirements ?? [],
            canAcceptFunding: cap.canAcceptClientFunding,
            canReceivePayout: cap.canReceiveFreelancerPayout,
            lastCheckedAt: new Date(),
          })
          .where(eq(kycVerifications.id, matchedKyc.id));

        await tx
          .update(sequestres)
          .set({
            kycRestrictionHold:
              !cap.canAcceptClientFunding || !cap.canReceiveFreelancerPayout,
            updatedAt: new Date(),
          })
          .where(eq(sequestres.freelancerId, matchedKyc.userId));
      }

      await tx.insert(outboxEvents).values({
        id: `obx_${crypto.randomUUID()}`,
        sequestreId: resolvedSequestreId,
        eventType: `webhook.processed.${event.eventType}`,
        payloadJson: {
          eventId: event.eventId,
          providerReference: event.providerReference,
        },
        status: "PROCESSED",
        processedAt: new Date(),
      });

      await tx.insert(auditLogs).values({
        id: `aud_${crypto.randomUUID()}`,
        sequestreId: resolvedSequestreId,
        actorRole: "PSP_WEBHOOK",
        actorId: event.eventId,
        actorLabel: "Canonical PSP Webhook",
        action: event.eventType,
        summaryFr: `Événement PSP vérifié appliqué : ${event.eventType}`,
        summaryEn: `Verified PSP event applied: ${event.eventType}`,
        metadataJson: {
          providerReference: event.providerReference,
          amountCents: event.amountCents,
        },
      });

      if (existingInbox[0]) {
        await tx
          .update(webhookInbox)
          .set({
            processingStatus: "PROCESSED",
            quarantineReason: null,
            processedAt: new Date(),
          })
          .where(eq(webhookInbox.id, existingInbox[0].id));
      } else {
        await tx.insert(webhookInbox).values({
          id: `whi_${crypto.randomUUID()}`,
          eventId: event.eventId,
          eventType: event.eventType,
          providerReference: event.providerReference,
          sequestreId: resolvedSequestreId,
          payloadHash: computePayloadSha256(params.rawBody),
          signatureStatus: "VALID",
          processingStatus: "PROCESSED",
          environmentMode: event.environment,
          providerOccurredAt: eventOccurredAt,
          settlementValueDate: event.settlementValueDateIso ?? null,
          attempts: 1,
          rawBody: params.rawBody,
          signatureHeader: params.signatureHeader,
          processedAt: new Date(),
        });
      }
    });

    return {
      alreadyProcessed: false,
      quarantinedUnmatched: false,
      staleIgnored: false,
      eventId: event.eventId,
    };
  }

  /**
   * Resolves quarantined unmatched webhooks once their corresponding local payment
   * or instruction record has been persisted.
   */
  async replayQuarantinedUnmatchedWebhooks() {
    const quarantined = await this.db
      .select()
      .from(webhookInbox)
      .where(eq(webhookInbox.processingStatus, "UNMATCHED_QUARANTINED"));

    let resolvedCount = 0;
    for (const item of quarantined) {
      const res = await this.ingestAndProcessCanonicalWebhook({
        rawBody: item.rawBody,
        signatureHeader: item.signatureHeader,
        enforceTimestampWindow: false,
      });
      if (!res.quarantinedUnmatched) {
        resolvedCount += 1;
      }
    }
    return { scanned: quarantined.length, resolvedCount };
  }

  // ===========================================================================
  // PACKAGE 9: SQL-AGGREGATED LEDGER INVARIANTS & RECONCILIATION ENGINE
  // ===========================================================================

  async getSqlAggregatedLedgerSummary(sequestreId: string) {
    const aggResult = await this.db.execute(sql`
      SELECT
        COALESCE(SUM(CASE WHEN direction = 'DEBIT' THEN amount_cents ELSE 0 END), 0) AS total_debits,
        COALESCE(SUM(CASE WHEN direction = 'CREDIT' THEN amount_cents ELSE 0 END), 0) AS total_credits,
        COALESCE(SUM(CASE
          WHEN account_code IN ('PSP_SAFEGUARDED_FUNDS_CONTROL', 'PSP_SAFEGUARDED_PRINCIPAL_HOLD') AND direction = 'DEBIT' THEN amount_cents
          WHEN account_code IN ('PSP_SAFEGUARDED_FUNDS_CONTROL', 'PSP_SAFEGUARDED_PRINCIPAL_HOLD') AND direction = 'CREDIT' THEN -amount_cents
          ELSE 0 END), 0) AS safeguarded_hold_cents,
        COALESCE(SUM(CASE
          WHEN account_code IN ('SEQUESTRE_PRINCIPAL_OBLIGATION', 'SEQUESTRE_PRINCIPAL_LIABILITY') AND direction = 'CREDIT' THEN amount_cents
          WHEN account_code IN ('SEQUESTRE_PRINCIPAL_OBLIGATION', 'SEQUESTRE_PRINCIPAL_LIABILITY') AND direction = 'DEBIT' THEN -amount_cents
          ELSE 0 END), 0) AS principal_liability_cents
      FROM ledger_entries
      WHERE sequestre_id = ${sequestreId}
    `);

    const rows = Array.isArray(aggResult)
      ? (aggResult as Array<Record<string, unknown>>)
      : ((aggResult as { rows?: Array<Record<string, unknown>> }).rows ?? []);
    const row = rows[0] ?? {};
    const totalDebitsCents = Number(row.total_debits ?? 0);
    const totalCreditsCents = Number(row.total_credits ?? 0);
    const safeguardedHoldCents = Number(row.safeguarded_hold_cents ?? 0);
    const principalLiabilityCents = Number(row.principal_liability_cents ?? 0);

    return {
      sequestreId,
      totalDebitsCents,
      totalCreditsCents,
      safeguardedHoldCents,
      principalLiabilityCents,
      isBalanced:
        totalDebitsCents === totalCreditsCents &&
        safeguardedHoldCents >= 0 &&
        principalLiabilityCents >= 0,
    };
  }

  async runGlobalLedgerInvariantAudit() {
    const aggResult = await this.db.execute(sql`
      SELECT
        sequestre_id,
        COALESCE(SUM(CASE WHEN direction = 'DEBIT' THEN amount_cents ELSE 0 END), 0) AS total_debits,
        COALESCE(SUM(CASE WHEN direction = 'CREDIT' THEN amount_cents ELSE 0 END), 0) AS total_credits
      FROM ledger_entries
      GROUP BY sequestre_id
    `);
    const rows = Array.isArray(aggResult)
      ? (aggResult as Array<Record<string, unknown>>)
      : ((aggResult as { rows?: Array<Record<string, unknown>> }).rows ?? []);

    const violations = rows.filter(
      (r) => Number(r.total_debits ?? 0) !== Number(r.total_credits ?? 0)
    );

    return {
      auditedSequestreCount: rows.length,
      violationCount: violations.length,
      healthy: violations.length === 0,
      checkedAtIso: new Date().toISOString(),
    };
  }

  async importSettlementReportAndReconcile(params: {
    actorCtx: ActorAuthContext;
    sourceProvider: string;
    periodStartIso: string;
    periodEndIso: string;
    reportLines: readonly SettlementReportLine[];
    scopedSequestreIds?: readonly string[];
  }) {
    assertStaffActionAuthorized(params.actorCtx, "RUN_RECONCILIATION");
    const reportSha256 = computeSettlementReportHash(params.reportLines);
    const reportId = `rep_${crypto.randomUUID()}`;

    await this.db.insert(reconciliationReports).values({
      id: reportId,
      sourceProvider: params.sourceProvider,
      periodStartIso: params.periodStartIso,
      periodEndIso: params.periodEndIso,
      reportSha256,
      linesJson: [...params.reportLines],
      importedByUserId: params.actorCtx.userId,
    });

    // Gather internal immutable ledger journals for comparison
    const txRows = params.scopedSequestreIds?.length
      ? await this.db
          .select()
          .from(ledgerTransactions)
          .where(inArray(ledgerTransactions.sequestreId, [...params.scopedSequestreIds]))
      : await this.db.select().from(ledgerTransactions);

    const entryRows = params.scopedSequestreIds?.length
      ? await this.db
          .select()
          .from(ledgerEntries)
          .where(inArray(ledgerEntries.sequestreId, [...params.scopedSequestreIds]))
      : await this.db.select().from(ledgerEntries);

    const debitSumByTx = new Map<string, number>();
    for (const e of entryRows) {
      if (e.direction === "DEBIT") {
        debitSumByTx.set(e.transactionId, (debitSumByTx.get(e.transactionId) ?? 0) + e.amountCents);
      }
    }

    const internalJournals: InternalJournalObservation[] = [];
    for (const tx of txRows) {
      if (tx.transactionType === "COMPENSATING_CORRECTION") continue;
      const providerRef = tx.metadataJson?.providerReference;
      if (!providerRef) continue;

      const movementType: "FUNDING" | "PAYOUT" | "REFUND" =
        tx.transactionType === "FUNDING_CONFIRMED"
          ? "FUNDING"
          : tx.transactionType === "MILESTONE_RELEASE_CONFIRMED"
            ? "PAYOUT"
            : "REFUND";

      internalJournals.push({
        transactionId: tx.id,
        sequestreId: tx.sequestreId,
        providerReference: providerRef,
        movementType,
        principalAmountCents: debitSumByTx.get(tx.id) ?? 0,
      });
    }

    const result = reconcileSettlementAgainstInternalJournals({
      reportLines: params.reportLines,
      internalJournals,
    });

    const runId = `rrun_${crypto.randomUUID()}`;
    await this.db.transaction(async (tx) => {
      await tx.insert(reconciliationRuns).values({
        id: runId,
        reportId,
        matchedCount: result.matches.length,
        exceptionCount: result.exceptions.length,
        status: result.exceptions.length === 0 ? "CLEAN" : "VARIANCE_DETECTED",
        executedByUserId: params.actorCtx.userId,
      });

      for (const m of result.matches) {
        await tx.insert(reconciliationMatches).values({
          id: `rmat_${crypto.randomUUID()}`,
          runId,
          matchKey: m.matchKey,
          providerReference: m.providerReference,
          sequestreId: m.sequestreId,
          movementType: m.movementType,
          matchedAmountCents: m.matchedAmountCents,
          internalTransactionId: m.internalTransactionId,
        });
      }

      for (const ex of result.exceptions) {
        await tx.insert(reconciliationExceptions).values({
          id: `rex_${crypto.randomUUID()}`,
          runId,
          sequestreId: ex.sequestreId,
          exceptionCode: ex.exceptionCode,
          matchingKey: ex.matchingKey,
          providerReference: ex.providerReference,
          expectedAmountCents: ex.expectedAmountCents,
          actualAmountCents: ex.actualAmountCents,
          varianceCents: ex.varianceCents,
          severity: ex.severity,
          status: "OPEN",
          ownerRole: "FINANCE_OPERATOR",
          summary: ex.summary,
        });
      }

      for (const seqId of result.blockedSequestreIds) {
        await tx
          .update(sequestres)
          .set({
            reconciliationHold: true,
            reconciliationHoldReason: `Settlement reconciliation variance in run ${runId}`,
            updatedAt: new Date(),
          })
          .where(eq(sequestres.id, seqId));
      }
    });

    await this.recordPrivilegedAudit({
      actorCtx: params.actorCtx,
      actionKind: "SETTLEMENT_RECONCILIATION_RUN",
      accessCategory: "PRIVILEGED_MUTATION",
      targetType: "reconciliation_runs",
      targetId: runId,
      justification: `Settlement report ${params.periodStartIso}..${params.periodEndIso}`,
      metadata: {
        matchedCount: result.matches.length,
        exceptionCount: result.exceptions.length,
        blockedSequestreIds: result.blockedSequestreIds,
      },
    });

    return {
      reportId,
      runId,
      matchedCount: result.matches.length,
      exceptionCount: result.exceptions.length,
      blockedSequestreIds: result.blockedSequestreIds,
    };
  }

  async resolveReconciliationExceptionWithCompensatingJournal(params: {
    actorCtx: ActorAuthContext;
    exceptionId: string;
    makerCheckerApprovalId: string;
    originalTransactionId?: string;
    reason: string;
  }) {
    assertStaffActionAuthorized(params.actorCtx, "POST_COMPENSATING_JOURNAL");

    const exRows = await this.db
      .select()
      .from(reconciliationExceptions)
      .where(eq(reconciliationExceptions.id, params.exceptionId))
      .limit(1);
    const ex = exRows[0];
    if (!ex) {
      throw new ValidationError("Reconciliation exception not found");
    }

    const mcRows = await this.db
      .select()
      .from(makerCheckerApprovals)
      .where(eq(makerCheckerApprovals.id, params.makerCheckerApprovalId))
      .limit(1);
    const mc = mcRows[0];
    if (!mc || mc.status !== "APPROVED") {
      throw new ValidationError(
        "Compensating journal resolution requires an APPROVED Maker/Checker dual-control record"
      );
    }

    const compTxId = `ltx_comp_${crypto.randomUUID()}`;

    await this.db.transaction(async (tx) => {
      if (params.originalTransactionId) {
        const origEntries = await tx
          .select()
          .from(ledgerEntries)
          .where(eq(ledgerEntries.transactionId, params.originalTransactionId));
        const reversalLines = buildCompensatingCorrectionLines(origEntries);
        validateBalancedJournalLines(reversalLines);

        await tx.insert(ledgerTransactions).values({
          id: compTxId,
          sequestreId: ex.sequestreId!,
          milestoneId: null,
          transactionType: "COMPENSATING_CORRECTION",
          originType: "reconciliation_resolution",
          originId: ex.id,
          description: params.reason,
          currency: "EUR",
          reversesTransactionId: params.originalTransactionId,
          chartVersion: "CHART_V1_STAGE1_MIRROR",
          isLiveRecord: false,
          metadataJson: {
            correctionReason: params.reason,
            providerReference: ex.providerReference,
          },
        });

        for (const l of reversalLines) {
          await tx.insert(ledgerEntries).values({
            id: `le_${crypto.randomUUID()}`,
            transactionId: compTxId,
            sequestreId: ex.sequestreId!,
            milestoneId: null,
            accountCode: l.accountCode,
            direction: l.direction,
            amountCents: l.amountCents,
            currency: "EUR",
          });
        }
      } else if (ex.sequestreId && Math.abs(ex.varianceCents) > 0) {
        const absAmount = Math.abs(ex.varianceCents);
        const lines = buildFundingConfirmedLines(absAmount);
        validateBalancedJournalLines(lines);

        await tx.insert(ledgerTransactions).values({
          id: compTxId,
          sequestreId: ex.sequestreId,
          milestoneId: null,
          transactionType: "COMPENSATING_CORRECTION",
          originType: "reconciliation_resolution",
          originId: ex.id,
          description: params.reason,
          currency: "EUR",
          chartVersion: "CHART_V1_STAGE1_MIRROR",
          isLiveRecord: false,
          metadataJson: {
            correctionReason: params.reason,
            providerReference: ex.providerReference,
          },
        });

        for (const l of lines) {
          await tx.insert(ledgerEntries).values({
            id: `le_${crypto.randomUUID()}`,
            transactionId: compTxId,
            sequestreId: ex.sequestreId,
            milestoneId: null,
            accountCode: l.accountCode,
            direction: l.direction,
            amountCents: l.amountCents,
            currency: "EUR",
          });
        }
      }

      await tx
        .update(reconciliationExceptions)
        .set({
          status: "RESOLVED_BY_COMPENSATING_ENTRY",
          compensatingTransactionId: compTxId,
          resolvedByUserId: params.actorCtx.userId,
          resolvedAt: new Date(),
        })
        .where(eq(reconciliationExceptions.id, ex.id));

      if (ex.sequestreId) {
        const remainingOpen = await tx
          .select()
          .from(reconciliationExceptions)
          .where(
            and(
              eq(reconciliationExceptions.sequestreId, ex.sequestreId),
              eq(reconciliationExceptions.status, "OPEN")
            )
          );
        if (remainingOpen.length === 0) {
          await tx
            .update(sequestres)
            .set({
              reconciliationHold: false,
              reconciliationHoldReason: null,
              updatedAt: new Date(),
            })
            .where(eq(sequestres.id, ex.sequestreId));
        }
      }
    });

    return { exceptionId: ex.id, compensatingTransactionId: compTxId };
  }

  // ===========================================================================
  // PACKAGE 10: ORDINARY INVOICES & CREDIT NOTES (D-INV-001 GATED)
  // ===========================================================================

  async issueOrdinaryInvoiceOrCreditNote(params: {
    sequestreId: string;
    freelancerId: string;
    documentKind: "INVOICE" | "CREDIT_NOTE";
    amountHtCents: number;
    vatCents: number;
    reversesInvoiceId?: string;
    requestFinalNonDraft?: boolean;
  }) {
    assertSafeMonetaryCents(params.amountHtCents, "amountHtCents");
    assertSafeMonetaryCents(params.vatCents, "vatCents");

    if (
      params.requestFinalNonDraft &&
      !this.runtime.capabilities.ordinaryInvoiceIssuanceEnabled
    ) {
      throw new DecisionBlockedProviderError(
        "D-INV-001",
        "issueFinalOrdinaryInvoice"
      );
    }

    const userRows = await this.db
      .select()
      .from(users)
      .where(eq(users.id, params.freelancerId))
      .limit(1);
    const freelancer = userRows[0];
    if (!freelancer) {
      throw new ValidationError("Freelancer not found");
    }

    const isDraft = !this.runtime.capabilities.ordinaryInvoiceIssuanceEnabled;
    const id = `oinv_${crypto.randomUUID()}`;
    const prefix = isDraft ? "DRAFT-" : "FAC-";
    const kindTag = params.documentKind === "CREDIT_NOTE" ? "AVOIR-" : "";
    const documentNumber = `${prefix}${kindTag}${Date.now()}-${id.slice(-4).toUpperCase()}`;

    await this.db.insert(ordinaryInvoices).values({
      id,
      sequestreId: params.sequestreId,
      freelancerId: params.freelancerId,
      documentKind: params.documentKind,
      documentNumber,
      reversesInvoiceId: params.reversesInvoiceId ?? null,
      isDraft,
      amountHtCents: params.amountHtCents,
      vatCents: params.vatCents,
      amountTtcCents: params.amountHtCents + params.vatCents,
      partyTaxSnapshotJson: {
        freelancerBusinessName: freelancer.businessName,
        freelancerSiret: freelancer.siret,
        watermark: isDraft
          ? "DRAFT — Stage 1/R0 non-certified ordinary invoice preview (D-INV-001 pending)"
          : null,
      },
    });

    return {
      id,
      documentNumber,
      isDraft,
      documentKind: params.documentKind,
    };
  }

  // ===========================================================================
  // PACKAGE 12: LEASED WORKER AI JOBS, COST ALERT & WEEKLY SAMPLING GOVERNANCE
  // ===========================================================================

  async enqueueStage2AiJob(params: {
    userId: string;
    sequestreId?: string | null;
    jobKind: Stage2AiJobKind;
    payload: Record<string, unknown>;
    provider?: "mock" | "mistral" | "anthropic";
    modelId?: string;
  }) {
    const controls = await this.getPlatformControls();
    if (controls.aiKillSwitchActive || this.runtime.config.AI_KILL_SWITCH_ACTIVE) {
      throw new AiKillSwitchActiveError();
    }

    const provider = params.provider ?? "mock";
    const modelId = params.modelId ?? "mock-deterministic-stage2-v1";
    const approvedEntry = APPROVED_EU_MODEL_REGISTRY.find(
      (m) => m.provider === provider && m.modelId === modelId
    );
    if (
      !approvedEntry ||
      (provider !== "mock" && approvedEntry.dpiaStatus !== "APPROVED_OFFLINE_TEST")
    ) {
      throw new UnapprovedAiModelError(provider, modelId);
    }

    const rawSerialized = JSON.stringify(params.payload);
    const { sanitizedText } = sanitizeAndMinimizeDocumentForAi(rawSerialized);
    const inputHash = crypto
      .createHash("sha256")
      .update(sanitizedText, "utf8")
      .digest("hex");

    const id = `aijob_${crypto.randomUUID()}`;
    await this.db.insert(aiJobs).values({
      id,
      userId: params.userId,
      sequestreId: params.sequestreId ?? null,
      jobKind: params.jobKind,
      status: "QUEUED",
      attempts: 0,
      maxAttempts: 3,
      nextAttemptAt: new Date(),
      inputHash,
      sanitizedInputJson: JSON.parse(sanitizedText) as Record<string, unknown>,
      provider,
      model: modelId,
      promptVersion: `${params.jobKind.toLowerCase()}.stage2.v1`,
    });

    return { jobId: id, status: "QUEUED" as const };
  }

  async claimAndExecuteAiJobsBatch(params: {
    leaseKey: string;
    workerId: string;
    fencingToken: number;
    maxBatchSize?: number;
  }) {
    const controls = await this.getPlatformControls();
    if (controls.aiKillSwitchActive || this.runtime.config.AI_KILL_SWITCH_ACTIVE) {
      throw new AiKillSwitchActiveError();
    }

    await this.assertActiveFencingToken({
      leaseKey: params.leaseKey,
      workerId: params.workerId,
      fencingToken: params.fencingToken,
    });

    const dueJobs = await this.db
      .select()
      .from(aiJobs)
      .where(
        and(
          inArray(aiJobs.status, ["QUEUED", "FAILED"]),
          lte(aiJobs.nextAttemptAt, new Date())
        )
      )
      .limit(params.maxBatchSize ?? 10);

    const processedIds: string[] = [];

    for (const job of dueJobs) {
      const attemptNum = job.attempts + 1;
      await this.db
        .update(aiJobs)
        .set({
          status: "RUNNING",
          leaseWorkerId: params.workerId,
          fencingToken: params.fencingToken,
          leaseExpiresAt: new Date(Date.now() + 30_000),
          attempts: attemptNum,
        })
        .where(eq(aiJobs.id, job.id));

      try {
        const input = job.sanitizedInputJson;
        let output: unknown;
        let targetStatus: "COMPLETED_ADVISORY" | "NEEDS_REVIEW" =
          "COMPLETED_ADVISORY";

        if (job.jobKind === "CONTRACT_RADAR") {
          output = runStage2ContractRadarAnalysis({
            databaseJobId: job.id,
            contractText: String(input.contractText ?? ""),
            killSwitchActive: controls.aiKillSwitchActive,
          });
          targetStatus = "COMPLETED_ADVISORY";
        } else if (job.jobKind === "COMMUNICATIONS_ENGINE") {
          output = generateStage2CommunicationDraft({
            databaseJobId: job.id,
            templateKind: (input.templateKind as CommunicationTemplateKind) ?? "RELANCE_AMIABLE",
            freelancerName: String(input.freelancerName ?? "Freelance"),
            clientName: String(input.clientName ?? "Client"),
            clientCompany: String(input.clientCompany ?? "Entreprise"),
            projectTitle: String(input.projectTitle ?? "Projet"),
            milestoneLabel: String(input.milestoneLabel ?? "Jalon 1"),
            principalDueCents: Number(input.principalDueCents ?? 100_000),
            dueDateIso: String(input.dueDateIso ?? "2026-10-01"),
            calculationDateIso: String(input.calculationDateIso ?? "2026-11-12"),
            locale: (input.locale as "fr" | "en") ?? "fr",
            killSwitchActive: controls.aiKillSwitchActive,
          });
          targetStatus = "NEEDS_REVIEW";
        } else if (job.jobKind === "SCOPE_TO_SEQUESTRE_BETA") {
          output = runScopeToSequestreBetaExtraction({
            databaseJobId: job.id,
            briefText: String(input.briefText ?? ""),
            fallbackBudgetCents: Number(input.fallbackBudgetCents ?? 600_000),
            killSwitchActive: controls.aiKillSwitchActive,
          });
          targetStatus = "NEEDS_REVIEW";
        } else if (job.jobKind === "ACCEPTANCE_ASSISTANT_DESIGN_BETA") {
          output = runDesignAcceptanceAssistantBeta({
            databaseJobId: job.id,
            vertical: String(input.vertical ?? "DESIGN"),
            milestoneCriteria: Array.isArray(input.milestoneCriteria)
              ? (input.milestoneCriteria as string[])
              : [],
            deliverableSummary: String(input.deliverableSummary ?? ""),
            submittedFilenames: Array.isArray(input.submittedFilenames)
              ? (input.submittedFilenames as string[])
              : [],
            externalUrls: Array.isArray(input.externalUrls)
              ? (input.externalUrls as string[])
              : [],
            killSwitchActive: controls.aiKillSwitchActive,
          });
          targetStatus = "NEEDS_REVIEW";
        } else {
          throw new Error(`Unsupported Stage 2 AI jobKind: ${job.jobKind}`);
        }

        // Verify fencing token is STILL active before committing output!
        await this.assertActiveFencingToken({
          leaseKey: params.leaseKey,
          workerId: params.workerId,
          fencingToken: params.fencingToken,
        });

        const sampled = await shouldSampleAiJobForWeeklyReview(job.id, 5);
        await this.db
          .update(aiJobs)
          .set({
            status: targetStatus,
            outputJson: output,
            tokensIn: 320,
            tokensOut: 240,
            costEuroCents: Number(input.simulatedCostEuroCents ?? 0),
            sampledForWeeklyReview: sampled,
            completedAt: new Date(),
            lastError: null,
          })
          .where(eq(aiJobs.id, job.id));

        processedIds.push(job.id);
      } catch (err) {
        if (err instanceof StaleWorkerFenceError) {
          throw err;
        }
        const exhausted = attemptNum >= job.maxAttempts;
        const backoffMs = Math.min(60_000, 1000 * 2 ** attemptNum);
        await this.db
          .update(aiJobs)
          .set({
            status: exhausted ? "DEAD_LETTER" : "FAILED",
            nextAttemptAt: new Date(Date.now() + backoffMs),
            lastError: err instanceof Error ? err.message : "AI execution failed",
          })
          .where(eq(aiJobs.id, job.id));
      }
    }

    return { processedCount: processedIds.length, processedIds };
  }

  async decideAiCommunicationJobAndDispatch(params: {
    jobId: string;
    freelancerUserId: string;
    recipientEmail: string;
    decision: "APPROVED" | "EDITED" | "REJECTED";
    editedSubject?: string;
    editedBodyText?: string;
  }) {
    const rows = await this.db
      .select()
      .from(aiJobs)
      .where(eq(aiJobs.id, params.jobId))
      .limit(1);
    const job = rows[0];
    if (!job || job.userId !== params.freelancerUserId) {
      throw new AuthorizationError("AI job not found or unauthorized");
    }
    if (job.status === "APPROVED" || job.status === "EDITED") {
      throw new ValidationError(
        "Duplicate send prevented: communication draft has already been approved and dispatched"
      );
    }
    if (job.status !== "NEEDS_REVIEW") {
      throw new ValidationError(
        `AI communication job must be in NEEDS_REVIEW state; current state is ${job.status}`
      );
    }

    if (params.decision === "REJECTED") {
      await this.db
        .update(aiJobs)
        .set({
          status: "REJECTED",
          humanDecision: "REJECTED",
        })
        .where(eq(aiJobs.id, job.id));
      return { status: "REJECTED" as const, emailDispatched: false };
    }

    const originalDraft = job.outputJson as Stage2CommunicationDraft;
    const finalSubject =
      params.decision === "EDITED" && params.editedSubject
        ? params.editedSubject
        : originalDraft.subject;
    const finalBody =
      params.decision === "EDITED" && params.editedBodyText
        ? params.editedBodyText
        : originalDraft.bodyText;

    // Unified deterministic fact & coercion guard enforced on EVERY approval/edit!
    assertDeterministicDunningFactAndEditGuard({
      subject: finalSubject,
      bodyText: finalBody,
      expectedPrincipalFormatted: originalDraft.deterministicFacts.principalFormatted,
      expectedDueDateIso: originalDraft.deterministicFacts.dueDateIso,
      templateKind: originalDraft.templateKind,
    });

    const receipt = await this.runtime.transactionalEmail.dispatchTransactionalEmail({
      toEmail: params.recipientEmail,
      subject: finalSubject,
      bodyText: finalBody,
      category: "DUNNING_REMINDER",
      approvedByUserId: params.freelancerUserId,
    });

    await this.db.transaction(async (tx) => {
      await tx
        .update(aiJobs)
        .set({
          status: params.decision,
          humanDecision: params.decision,
          editedOutputJson:
            params.decision === "EDITED"
              ? { subject: finalSubject, bodyText: finalBody }
              : null,
        })
        .where(eq(aiJobs.id, job.id));

      await tx.insert(notifications).values({
        id: `ntf_${crypto.randomUUID()}`,
        userId: params.freelancerUserId,
        sequestreId: job.sequestreId,
        recipientEmail: params.recipientEmail,
        category: "DUNNING_REMINDER",
        titleFr: finalSubject,
        titleEn: finalSubject,
        bodyFr: finalBody,
        bodyEn: finalBody,
        emailDeliveryStatus:
          receipt.deliveryState === "DELIVERED" ? "DELIVERED_LOCAL" : "FAILED",
      });
    });

    return {
      status: params.decision,
      emailDispatched: receipt.deliveryState === "DELIVERED",
      deliveryState: receipt.deliveryState,
    };
  }

  async evaluateCurrentMonthlyAiCost() {
    const allJobs = await this.db.select().from(aiJobs);
    const totalCostEuroCents = allJobs.reduce((acc, j) => acc + j.costEuroCents, 0);
    const distinctUsers = new Set(allJobs.map((j) => j.userId));
    return evaluateMonthlyAiCostAlert({
      totalCostEuroCents,
      activeUserCount: Math.max(1, distinctUsers.size),
      thresholdCentsPerActiveUser:
        this.runtime.config.AI_MONTHLY_COST_ALERT_CENTS_PER_USER,
    });
  }

  // ===========================================================================
  // PACKAGE 11: PAGINATED, FILTERED, ROLE-GATED STAGE 2 `/ops` OVERVIEW
  // ===========================================================================

  async getPaginatedStage2OpsQueues(params?: {
    limit?: number;
    offset?: number;
    reconciliationStatusFilter?: string;
  }) {
    const limit = Math.min(Math.max(params?.limit ?? 25, 1), 100);
    const offset = Math.max(params?.offset ?? 0, 0);
    const controls = await this.getPlatformControls();
    const ledgerAudit = await this.runGlobalLedgerInvariantAudit();
    const aiCostSummary = await this.evaluateCurrentMonthlyAiCost();

    const kycQueue = await this.db
      .select()
      .from(kycVerifications)
      .orderBy(desc(kycVerifications.lastCheckedAt))
      .limit(limit)
      .offset(offset);

    const intentsQueue = await this.db
      .select()
      .from(paymentIntents)
      .orderBy(desc(paymentIntents.createdAt))
      .limit(limit)
      .offset(offset);

    const attemptsQueue = await this.db
      .select()
      .from(providerAttempts)
      .orderBy(desc(providerAttempts.createdAt))
      .limit(limit)
      .offset(offset);

    const unmatchedWebhooks = await this.db
      .select()
      .from(webhookInbox)
      .where(eq(webhookInbox.processingStatus, "UNMATCHED_QUARANTINED"))
      .orderBy(desc(webhookInbox.createdAt))
      .limit(limit);

    const rejectedWebhooks = await this.db
      .select()
      .from(webhookRejections)
      .orderBy(desc(webhookRejections.createdAt))
      .limit(limit);

    const reconRuns = await this.db
      .select()
      .from(reconciliationRuns)
      .orderBy(desc(reconciliationRuns.createdAt))
      .limit(limit);

    const reconExceptionsAll = await this.db
      .select()
      .from(reconciliationExceptions)
      .orderBy(desc(reconciliationExceptions.createdAt))
      .limit(limit)
      .offset(offset);

    const reconExceptions = params?.reconciliationStatusFilter
      ? reconExceptionsAll.filter(
          (e) => e.status === params.reconciliationStatusFilter
        )
      : reconExceptionsAll;

    const makerCheckerQueue = await this.db
      .select()
      .from(makerCheckerApprovals)
      .orderBy(desc(makerCheckerApprovals.createdAt))
      .limit(limit);

    const quarantineObjects = await this.db
      .select()
      .from(storedEvidenceObjects)
      .orderBy(desc(storedEvidenceObjects.createdAt))
      .limit(limit);

    const aiJobsQueue = await this.db
      .select()
      .from(aiJobs)
      .orderBy(desc(aiJobs.createdAt))
      .limit(limit);

    const privilegedAudits = await this.db
      .select()
      .from(privilegedAuditLogs)
      .orderBy(desc(privilegedAuditLogs.createdAt))
      .limit(limit);

    return {
      pagination: { limit, offset },
      capabilities: this.runtime.capabilities,
      platformControls: controls,
      makerCheckerThresholdCents: MAKER_CHECKER_DEFAULT_THRESHOLD_CENTS,
      ledgerInvariantAudit: ledgerAudit,
      kycQueue,
      intentsQueue,
      attemptsQueue,
      unmatchedWebhooks,
      rejectedWebhooks,
      reconciliationRuns: reconRuns,
      reconciliationExceptions: reconExceptions,
      makerCheckerQueue,
      quarantineObjects,
      emailSuppressions: this.runtime.transactionalEmail.getSuppressions(),
      aiGovernance: {
        costSummary: aiCostSummary,
        jobs: aiJobsQueue,
        sampledCount: aiJobsQueue.filter((j) => j.sampledForWeeklyReview).length,
      },
      privilegedAudits,
    };
  }

  // ===========================================================================
  // LEMONWAY REST API V2 SANDBOX & HYBRID DEMO ORCHESTRATION (R1)
  // ===========================================================================

  private mapExtendedKycToBasicStatus(status: ExtendedKycStatus): KycStatus {
    if (status === "VERIFIED") return "VERIFIED";
    if (status === "REJECTED" || status === "SUSPENDED") return "REJECTED";
    if (status === "NOT_STARTED") return "NOT_STARTED";
    return "PENDING";
  }

  async startFreelancerLemonwayOnboarding(params: {
    userId: string;
    returnUrl?: string;
  }) {
    const userRows = await this.db
      .select()
      .from(users)
      .where(eq(users.id, params.userId))
      .limit(1);
    const user = userRows[0];
    if (!user) {
      throw new ValidationError("Freelancer user not found");
    }

    const defaultReturnUrl = this.runtime.config.LEMONWAY_USE_LOCAL_EMULATOR
      ? "/app/onboarding"
      : `${this.runtime.config.APP_URL}/app/onboarding`;

    const session =
      await this.runtime.lemonwayKycProvider.createHostedOnboardingSession({
        userId: user.id,
        businessSiret: user.siret || "89241130200018",
        returnUrl: params.returnUrl ?? defaultReturnUrl,
        email: user.email,
        displayName: user.displayName,
        companyName: user.businessName || user.displayName,
        legalForm: user.legalForm ?? "SOCIETE",
      });

    const existingKyc = await this.db
      .select()
      .from(kycVerifications)
      .where(eq(kycVerifications.userId, user.id))
      .orderBy(desc(kycVerifications.createdAt))
      .limit(1);

    if (existingKyc[0]) {
      await this.db
        .update(kycVerifications)
        .set({
          providerName: "lemonway-kyc-v2",
          providerAccountId: session.providerAccountId,
          verificationSessionId: session.verificationSessionId,
          status: session.status,
          lastCheckedAt: new Date(),
        })
        .where(eq(kycVerifications.id, existingKyc[0].id));
    } else {
      await this.db.insert(kycVerifications).values({
        id: `kyc_${crypto.randomUUID()}`,
        userId: user.id,
        providerName: "lemonway-kyc-v2",
        providerAccountId: session.providerAccountId,
        verificationSessionId: session.verificationSessionId,
        status: session.status,
        requirementsJson: [
          "KBIS_OR_INSEE_EXTRACT",
          "BENEFICIAL_OWNER_ID",
          "RIB_SEPA_PAYOUT_IBAN",
        ],
        reasonCodesJson: [],
        canAcceptFunding: false,
        canReceivePayout: false,
        legalHold: false,
      });
    }

    await this.db
      .update(users)
      .set({
        pspAccountId: session.providerAccountId,
        pspOnboardingId: session.verificationSessionId,
        pspOnboardingUrl: session.hostedOnboardingUrl,
        kycStatus: "PENDING",
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));

    await this.db.insert(auditLogs).values({
      id: `aud_${crypto.randomUUID()}`,
      actorRole: "FREELANCER",
      actorId: user.id,
      actorLabel: user.displayName,
      action: "lemonway.kyc_onboarding_started",
      summaryFr: `Parcours d'onboarding hébergé Lemonway Sandbox initié (${session.providerAccountId}).`,
      summaryEn: `Lemonway Sandbox hosted onboarding session started (${session.providerAccountId}).`,
      metadataJson: {
        providerAccountId: session.providerAccountId,
        onboardingId: session.verificationSessionId,
      },
    });

    return {
      providerAccountId: session.providerAccountId,
      onboardingId: session.verificationSessionId,
      hostedOnboardingUrl: session.hostedOnboardingUrl,
      status: session.status,
    };
  }

  async syncFreelancerLemonwayKyc(params: { userId: string }) {
    const userRows = await this.db
      .select()
      .from(users)
      .where(eq(users.id, params.userId))
      .limit(1);
    const user = userRows[0];
    if (!user) {
      throw new ValidationError("Freelancer user not found");
    }

    const providerAccountId = user.pspAccountId?.startsWith("LW_")
      ? user.pspAccountId
      : deriveLemonwayFreelancerWalletId(user.id);

    const snapshot =
      await this.runtime.lemonwayKycProvider.retrieveAccountCapabilities({
        providerAccountId,
      });
    const basicStatus = this.mapExtendedKycToBasicStatus(snapshot.status);

    const existingKyc = await this.db
      .select()
      .from(kycVerifications)
      .where(eq(kycVerifications.userId, user.id))
      .orderBy(desc(kycVerifications.createdAt))
      .limit(1);

    if (existingKyc[0]) {
      await this.db
        .update(kycVerifications)
        .set({
          providerName: "lemonway-kyc-v2",
          providerAccountId,
          status: snapshot.status,
          requirementsJson: snapshot.requirements,
          reasonCodesJson: snapshot.reasonCodes,
          canAcceptFunding: snapshot.canAcceptClientFunding,
          canReceivePayout: snapshot.canReceiveFreelancerPayout,
          verifiedAt: snapshot.verifiedAtIso
            ? new Date(snapshot.verifiedAtIso)
            : existingKyc[0].verifiedAt,
          lastCheckedAt: new Date(),
        })
        .where(eq(kycVerifications.id, existingKyc[0].id));
    } else {
      await this.db.insert(kycVerifications).values({
        id: `kyc_${crypto.randomUUID()}`,
        userId: user.id,
        providerName: "lemonway-kyc-v2",
        providerAccountId,
        status: snapshot.status,
        requirementsJson: snapshot.requirements,
        reasonCodesJson: snapshot.reasonCodes,
        canAcceptFunding: snapshot.canAcceptClientFunding,
        canReceivePayout: snapshot.canReceiveFreelancerPayout,
        legalHold: false,
        verifiedAt: snapshot.verifiedAtIso
          ? new Date(snapshot.verifiedAtIso)
          : null,
      });
    }

    await this.db
      .update(users)
      .set({
        pspAccountId: providerAccountId,
        kycStatus: basicStatus,
        pspPayoutIbanId:
          snapshot.activeIbanId !== null ? String(snapshot.activeIbanId) : null,
        pspPayoutIbanMasked: snapshot.maskedIban,
        pspPayoutIbanStatus: snapshot.ibanStatus,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));

    return {
      providerAccountId,
      extendedStatus: snapshot.status,
      kycStatus: basicStatus,
      canAcceptClientFunding: snapshot.canAcceptClientFunding,
      canReceiveFreelancerPayout: snapshot.canReceiveFreelancerPayout,
      maskedIban: snapshot.maskedIban,
      ibanStatus: snapshot.ibanStatus,
      requirements: snapshot.requirements,
    };
  }

  async ensureSandboxFreelancerLemonwayReady(freelancerId: string) {
    const userRows = await this.db
      .select()
      .from(users)
      .where(eq(users.id, freelancerId))
      .limit(1);
    const freelancer = userRows[0];
    if (!freelancer) {
      throw new ValidationError("Freelancer not found");
    }

    const walletId = freelancer.pspAccountId?.startsWith("LW_")
      ? freelancer.pspAccountId
      : deriveLemonwayFreelancerWalletId(freelancer.id);

    // If freelancer was pre-verified in Sandbox/demo mode before opening Hosted KYC,
    // provision their Lemonway Sandbox beneficiary wallet & Status-5 masked RIB seamlessly.
    if (
      this.runtime.config.LEMONWAY_USE_LOCAL_EMULATOR &&
      freelancer.kycStatus === "VERIFIED"
    ) {
      const currentSnap =
        await this.runtime.lemonwayKycProvider.retrieveAccountCapabilities({
          providerAccountId: walletId,
        });
      if (!currentSnap.canReceiveFreelancerPayout) {
        await this.runtime.lemonwayEmulator.ensureVerifiedBeneficiaryWithPayoutIban(
          {
            accountId: walletId,
            email: freelancer.email,
            companyName: freelancer.businessName || freelancer.displayName,
            siret: freelancer.siret || "89241130200018",
          }
        );
      }
    }

    return this.syncFreelancerLemonwayKyc({ userId: freelancer.id });
  }

  async initiateLemonwayClientFunding(params: {
    sequestreId: string;
    payerEmail: string;
    rail: "CARD_CB" | "SEPA_CREDIT_TRANSFER";
    principalAmountCents?: number;
    rawClientToken?: string;
    idempotencyKey?: string;
    locale?: "fr" | "en";
    psuIp?: string;
    psuUserAgent?: string;
  }): Promise<{
    intentId: string;
    returnNonce: string;
    escrowWalletId: string;
    principalAmountCents: number;
    clientFeeShareTtcCents: number;
    grossChargeCents: number;
    providerReference: string | null;
    status: ProviderAttemptStatus;
    hostedRedirectUrl: string | null;
    bankTransferInstructions: BankTransferInstructions | null;
  }> {
    const controls = await this.getPlatformControls();
    if (controls.emergencyStopActive) {
      throw new EmergencyStopBlockedError("initiateLemonwayClientFunding");
    }

    const seqRows = await this.db
      .select()
      .from(sequestres)
      .where(eq(sequestres.id, params.sequestreId))
      .limit(1);
    const seq = seqRows[0];
    if (!seq) {
      throw new ValidationError("Séquestre introuvable");
    }
    if (!seq.acceptedVersion) {
      throw new ValidationError(
        "L'accord doit être accepté avant tout dépôt de fonds sur Lemonway"
      );
    }

    const kycState = await this.ensureSandboxFreelancerLemonwayReady(
      seq.freelancerId
    );
    if (!kycState.canAcceptClientFunding) {
      throw new KycCapabilityBlockedError(
        seq.freelancerId,
        kycState.extendedStatus
      );
    }

    const clientRows = await this.db
      .select()
      .from(clients)
      .where(eq(clients.id, seq.clientId))
      .limit(1);
    const client = clientRows[0]!;

    const msRows = await this.db
      .select()
      .from(milestones)
      .where(eq(milestones.sequestreId, seq.id));
    const sortedMs = [...msRows].sort((a, b) => a.orderIndex - b.orderIndex);

    const totalFundedSoFar = sortedMs.reduce((acc, m) => acc + m.fundedCents, 0);
    const remainingTotalUnfunded = Math.max(
      0,
      seq.totalAmountCents - totalFundedSoFar
    );
    if (remainingTotalUnfunded <= 0) {
      throw new ValidationError("Tous les jalons de cet accord sont déjà financés");
    }

    let computedPrincipal = params.principalAmountCents;
    if (!computedPrincipal) {
      if (seq.fundingMode === "FULL_AMOUNT") {
        computedPrincipal = remainingTotalUnfunded;
      } else if (totalFundedSoFar === 0) {
        computedPrincipal = Math.min(
          remainingTotalUnfunded,
          Math.round((seq.totalAmountCents * seq.depositBps) / 10_000)
        );
      } else {
        const nextUnfunded = sortedMs.find((m) => m.fundedCents < m.amountCents);
        computedPrincipal = nextUnfunded
          ? nextUnfunded.amountCents - nextUnfunded.fundedCents
          : remainingTotalUnfunded;
      }
    }
    assertSafeMonetaryCents(computedPrincipal, "principalAmountCents");

    const escrowWalletId =
      seq.escrowWalletId ?? deriveLemonwayEscrowWalletId(seq.id);
    const idempotencyKey =
      params.idempotencyKey ?? `lw_fund_${seq.id}_${params.rail}_${crypto.randomUUID()}`;

    const created = await this.db.transaction(async (tx) => {
      // Release any previous unsettled reservations when the client switches rail or retries checkout
      const openIntents = await tx
        .select()
        .from(paymentIntents)
        .where(eq(paymentIntents.sequestreId, seq.id));
      for (const prev of openIntents) {
        if (
          prev.idempotencyKey !== idempotencyKey &&
          (prev.status === "REQUIRES_ACTION" ||
            prev.status === "PROCESSING" ||
            prev.status === "DISPATCH_PENDING")
        ) {
          await tx
            .update(fundingReservations)
            .set({ status: "RELEASED_RESERVATION" })
            .where(
              and(
                eq(fundingReservations.intentId, prev.id),
                eq(fundingReservations.status, "RESERVED")
              )
            );
          await tx
            .update(paymentIntents)
            .set({ status: "CANCELLED", updatedAt: new Date() })
            .where(eq(paymentIntents.id, prev.id));
        }
      }

      const allocationResult = allocateFundingTrancheToMilestones(
        seq.totalAmountCents,
        computedPrincipal!,
        sortedMs.map((m) => ({
          id: m.id,
          orderIndex: m.orderIndex,
          label: m.label,
          amountCents: m.amountCents,
          fundedCents: m.fundedCents,
          releasedCents: m.releasedCents,
          refundedCents: m.refundedCents,
          status: m.status,
        }))
      );

      const trustTier = TrustTierService.resolveTier({
        cleanCompletedCount: client.cleanCompletedCount,
        injectedTrustedOverride: client.injectedTrustedTier,
      });

      const milestoneById = new Map(sortedMs.map((m) => [m.id, m]));
      const allocatedPricing = calculateAllocatedTranchePricing({
        allocations: allocationResult.allocations.map((s) => {
          const msRow = milestoneById.get(s.milestoneId);
          return {
            milestoneId: s.milestoneId,
            label: msRow?.label,
            allocatedCents: s.allocatedCents,
            milestoneTotalCents: msRow?.amountCents ?? s.allocatedCents,
            previouslyQuotedPrincipalCents: msRow?.fundedCents ?? 0,
            previouslyQuotedFeeHtCents: 0,
          };
        }),
        feeBearer: seq.feeBearer,
      });

      const feeSpec = buildImmutableFeeQuoteSnapshot({
        principalBaseCents: computedPrincipal!,
        estimatedFeeHtCents: allocatedPricing.feeHtCents,
        estimatedVatCents: allocatedPricing.vatCents,
        clientFeeHtCents: allocatedPricing.clientFeeHtCents,
        clientVatCents: allocatedPricing.clientVatCents,
        freelancerFeeHtCents: allocatedPricing.freelancerFeeHtCents,
        freelancerVatCents: allocatedPricing.freelancerVatCents,
        tranches: allocatedPricing.tranches,
        rateCardVersion: FLAT_RATE_CARD_VERSION,
        relationshipTier: trustTier,
        tierEvidenceSummary: `lemonway_sandbox_v2;flat_490bps_ht_min_900c;tranches=${allocatedPricing.tranches.length}`,
        feeBearer: seq.feeBearer,
        feeCollectionEnabled: true,
      });

      const cardMaxCents = this.runtime.config.CARD_MAX_PER_INTENT_CENTS;
      if (
        params.rail === "CARD_CB" &&
        feeSpec.grossClientChargeCents > cardMaxCents
      ) {
        throw new ValidationError(
          `Le paiement par carte bancaire est plafonné à ${(
            cardMaxCents / 100
          ).toFixed(2)} € par opération (montant demandé : ${(
            feeSpec.grossClientChargeCents / 100
          ).toFixed(
            2
          )} € TTC). Utilisez le virement SEPA via IBAN virtuel dédié Lemonway.`
        );
      }

      const feeQuoteId = `fq_${crypto.randomUUID()}`;
      await tx.insert(feeQuotes).values({
        id: feeQuoteId,
        sequestreId: seq.id,
        agreementVersion: seq.acceptedVersion!,
        rateCardVersion: feeSpec.rateCardVersion,
        relationshipTier: feeSpec.relationshipTier,
        tierEvidenceSummary: feeSpec.tierEvidenceSummary,
        feeBearer: feeSpec.feeBearer,
        principalBaseCents: feeSpec.principalBaseCents,
        feeHtCents: feeSpec.feeHtCents,
        vatRateBps: feeSpec.vatRateBps,
        vatCents: feeSpec.vatCents,
        feeTtcCents: feeSpec.feeTtcCents,
        clientShareTtcCents: feeSpec.clientFeeShareTtcCents,
        freelancerShareTtcCents: feeSpec.freelancerFeeShareTtcCents,
        grossChargeCents: feeSpec.grossClientChargeCents,
        netSettlementCents: feeSpec.netFreelancerSettlementCents,
        trancheBreakdownJson: allocatedPricing.tranches,
        feeCollectionEnabled: true,
      });

      const intentId = `pi_${crypto.randomUUID()}`;
      const returnNonce = generateRandomToken("rn").rawToken;
      const requestFingerprint = crypto
        .createHash("sha256")
        .update(
          serializeCanonicalIntentFingerprintInput({
            sequestreId: seq.id,
            agreementVersion: seq.acceptedVersion!,
            payerIdentifier: params.payerEmail,
            rail: params.rail,
            allocations: allocationResult.allocations.map((s) => ({
              milestoneId: s.milestoneId,
              amountCents: s.allocatedCents,
            })),
            amountCents: computedPrincipal!,
            currency: "EUR",
            feeQuoteId,
            returnNonce,
            actorId: params.payerEmail,
          })
        )
        .digest("hex");

      await tx.insert(paymentIntents).values({
        id: intentId,
        sequestreId: seq.id,
        agreementVersion: seq.acceptedVersion!,
        actorId: params.payerEmail,
        actorRole: "CLIENT",
        idempotencyKey,
        requestFingerprint,
        rail: params.rail,
        amountCents: computedPrincipal!,
        grossChargeCents: feeSpec.grossClientChargeCents,
        currency: "EUR",
        feeQuoteId,
        status: "DISPATCH_PENDING",
        returnNonce,
        environmentMode: "sandbox",
      });

      for (const slice of allocationResult.allocations) {
        await tx.insert(fundingReservations).values({
          id: `fres_${crypto.randomUUID()}`,
          intentId,
          sequestreId: seq.id,
          milestoneId: slice.milestoneId,
          reservedCents: slice.allocatedCents,
          status: "RESERVED",
        });
      }

      await tx.insert(hostedReturnNonces).values({
        nonce: returnNonce,
        sequestreId: seq.id,
        intentId,
        status: "ISSUED",
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      });

      await tx
        .update(sequestres)
        .set({
          escrowWalletId,
          feeQuoteId,
          environmentMode: "sandbox",
          updatedAt: new Date(),
        })
        .where(eq(sequestres.id, seq.id));

      const attemptId = `att_${crypto.randomUUID()}`;
      const attemptIdempotencyKey = `${idempotencyKey}:attempt:1`;
      await tx.insert(providerAttempts).values({
        id: attemptId,
        intentId,
        sequestreId: seq.id,
        attemptNumber: 1,
        idempotencyKey: attemptIdempotencyKey,
        requestFingerprint,
        providerReference: null,
        dispatchStatus: "DISPATCH_PENDING",
      });

      await tx.insert(outboxEvents).values({
        id: `obx_${crypto.randomUUID()}`,
        sequestreId: seq.id,
        eventType: "lemonway_payment_intent.dispatch",
        payloadJson: {
          intentId,
          escrowWalletId,
          grossChargeCents: feeSpec.grossClientChargeCents,
        },
        status: "PENDING",
      });

      return {
        intentId,
        returnNonce,
        requestFingerprint,
        attemptId,
        attemptIdempotencyKey,
        feeSpec,
      };
    });

    const tokenQs = params.rawClientToken
      ? `token=${encodeURIComponent(params.rawClientToken)}`
      : "";
    const langQs = params.locale === "en" ? "lang=en" : "lang=fr";
    const returnSuffix = [tokenQs, langQs].filter(Boolean).join("&");

    const returnOrigin = this.runtime.config.LEMONWAY_USE_LOCAL_EMULATOR
      ? ""
      : this.runtime.config.APP_URL;

    const outcome =
      await this.runtime.lemonwaySandboxAdapter.createHostedFundingAttempt({
        intentId: created.intentId,
        sequestreId: seq.id,
        agreementVersion: seq.acceptedVersion!,
        amountCents: created.feeSpec.grossClientChargeCents,
        clientFeeTtcCents: created.feeSpec.clientFeeShareTtcCents,
        escrowWalletId,
        currency: "EUR",
        rail: params.rail,
        idempotencyKey: created.attemptIdempotencyKey,
        requestFingerprint: created.requestFingerprint,
        hostedReturnUrl: `${returnOrigin}/s/return/${created.returnNonce}${
          returnSuffix ? `?${returnSuffix}` : ""
        }`,
        hostedCancelUrl: `${returnOrigin}/s/return/${created.returnNonce}?cancelled=1${
          returnSuffix ? `&${returnSuffix}` : ""
        }`,
        payerEmail: params.payerEmail,
        payeeProviderAccountId: kycState.providerAccountId,
        psuIp: params.psuIp,
        psuUserAgent: params.psuUserAgent,
      });

    await this.db.transaction(async (tx) => {
      await tx
        .update(providerAttempts)
        .set({
          providerReference: outcome.providerReference,
          dispatchStatus: outcome.attemptStatus,
          failureClassification: outcome.failureClassification,
          failureMessage: outcome.failureMessage,
          updatedAt: new Date(),
        })
        .where(eq(providerAttempts.id, created.attemptId));

      await tx
        .update(paymentIntents)
        .set({
          status: outcome.attemptStatus,
          hostedRedirectUrl: outcome.hostedRedirectUrl,
          bankTransferInstructionsJson: outcome.bankTransferInstructions ?? null,
          updatedAt: new Date(),
        })
        .where(eq(paymentIntents.id, created.intentId));

      if (outcome.providerReference) {
        await tx.insert(payments).values({
          id: `pay_${crypto.randomUUID()}`,
          sequestreId: seq.id,
          milestoneId: null,
          fundingType:
            seq.fundingMode === "FULL_AMOUNT"
              ? "FULL_FUNDING"
              : totalFundedSoFar === 0
                ? "INITIAL_ACOMPTE"
                : "MILESTONE_TOP_UP",
          method: params.rail === "CARD_CB" ? "CARD" : "SEPA_TRANSFER",
          scenario: "LEMONWAY_SANDBOX_V2",
          amountCents: created.feeSpec.grossClientChargeCents,
          currency: "EUR",
          status: outcome.attemptStatus === "FAILED" ? "FAILED" : "PENDING",
          providerReference: outcome.providerReference,
          intentId: created.intentId,
          rail: params.rail,
          failureReason: outcome.failureMessage,
        });
      }

      if (outcome.attemptStatus === "FAILED") {
        await tx
          .update(fundingReservations)
          .set({ status: "RELEASED_RESERVATION" })
          .where(eq(fundingReservations.intentId, created.intentId));
      }
    });

    await this.db.insert(auditLogs).values({
      id: `aud_${crypto.randomUUID()}`,
      sequestreId: seq.id,
      actorRole: "CLIENT",
      actorLabel: client.companyName,
      action:
        params.rail === "CARD_CB"
          ? "lemonway.card_webkit_initialized"
          : "lemonway.virtual_iban_issued",
      summaryFr:
        params.rail === "CARD_CB"
          ? `Session Lemonway WebKit 3DS v2 initialisée (${(
              created.feeSpec.grossClientChargeCents / 100
            ).toFixed(2)} € TTC sur portefeuille cantonné ${escrowWalletId}).`
          : `IBAN virtuel dédié Lemonway émis (${
              outcome.bankTransferInstructions?.iban ?? escrowWalletId
            }) pour ${(created.feeSpec.grossClientChargeCents / 100).toFixed(
              2
            )} € TTC.`,
      summaryEn:
        params.rail === "CARD_CB"
          ? `Lemonway WebKit 3DS v2 checkout initialized (€${(
              created.feeSpec.grossClientChargeCents / 100
            ).toFixed(2)} gross on segregated wallet ${escrowWalletId}).`
          : `Dedicated Lemonway Virtual IBAN issued (${
              outcome.bankTransferInstructions?.iban ?? escrowWalletId
            }) for €${(created.feeSpec.grossClientChargeCents / 100).toFixed(2)}.`,
      metadataJson: {
        intentId: created.intentId,
        escrowWalletId,
        providerReference: outcome.providerReference,
        principalCents: created.feeSpec.principalBaseCents,
        clientFeeShareTtcCents: created.feeSpec.clientFeeShareTtcCents,
        grossChargeCents: created.feeSpec.grossClientChargeCents,
      },
    });

    return {
      intentId: created.intentId,
      returnNonce: created.returnNonce,
      escrowWalletId,
      principalAmountCents: created.feeSpec.principalBaseCents,
      clientFeeShareTtcCents: created.feeSpec.clientFeeShareTtcCents,
      grossChargeCents: created.feeSpec.grossClientChargeCents,
      providerReference: outcome.providerReference,
      status: outcome.attemptStatus,
      hostedRedirectUrl: outcome.hostedRedirectUrl,
      bankTransferInstructions: outcome.bankTransferInstructions ?? null,
    };
  }

  async simulateLemonwayVirtualIbanArrival(params: { intentId: string }) {
    if (!this.runtime.config.LEMONWAY_USE_LOCAL_EMULATOR) {
      throw new ValidationError(
        "Simulated wire arrival is only available when LEMONWAY_USE_LOCAL_EMULATOR=true"
      );
    }

    const intentRows = await this.db
      .select()
      .from(paymentIntents)
      .where(eq(paymentIntents.id, params.intentId))
      .limit(1);
    const intent = intentRows[0];
    if (!intent) {
      throw new ValidationError(`PaymentIntent not found: ${params.intentId}`);
    }
    const seqRows = await this.db
      .select()
      .from(sequestres)
      .where(eq(sequestres.id, intent.sequestreId))
      .limit(1);
    const seq = seqRows[0]!;
    const escrowWalletId =
      seq.escrowWalletId ?? deriveLemonwayEscrowWalletId(seq.id);
    const grossCents = intent.grossChargeCents ?? intent.amountCents;

    const attempts = await this.db
      .select()
      .from(providerAttempts)
      .where(eq(providerAttempts.intentId, intent.id))
      .orderBy(desc(providerAttempts.attemptNumber));
    const idempKey = attempts[0]?.idempotencyKey ?? intent.idempotencyKey;

    const comment = `TANGO|INTENT:${intent.id}|IDEMP:${idempKey}|SEQ:${seq.id}`;
    const wire =
      await this.runtime.lemonwayEmulator.simulateIncomingVirtualIbanWire({
        accountId: escrowWalletId,
        amountCents: grossCents,
        comment,
        webhookSecret: this.runtime.config.PSP_WEBHOOK_SECRET,
      });

    const wireProviderRef = `LW_MIN_${wire.transaction.id}`;
    const existingPayment = await this.db
      .select()
      .from(payments)
      .where(eq(payments.intentId, intent.id))
      .limit(1);

    if (existingPayment[0]) {
      await this.db
        .update(payments)
        .set({
          providerReference: wireProviderRef,
          updatedAt: new Date(),
        })
        .where(eq(payments.id, existingPayment[0].id));
    } else {
      await this.db.insert(payments).values({
        id: `pay_${crypto.randomUUID()}`,
        sequestreId: seq.id,
        milestoneId: null,
        fundingType: "INITIAL_ACOMPTE",
        method: "SEPA_TRANSFER",
        scenario: "LEMONWAY_SANDBOX_V2",
        amountCents: grossCents,
        currency: "EUR",
        status: "PENDING",
        providerReference: wireProviderRef,
        intentId: intent.id,
        rail: "SEPA_CREDIT_TRANSFER",
      });
    }

    if (attempts[0]) {
      await this.db
        .update(providerAttempts)
        .set({
          providerReference: wireProviderRef,
          updatedAt: new Date(),
        })
        .where(eq(providerAttempts.id, attempts[0].id));
    }

    return this.ingestLemonwaySandboxWebhook({
      rawBody: wire.webhook.rawBody,
      signatureHeader: wire.webhook.signatureHeader,
    });
  }

  async syncLemonwayFundingIntent(params: { intentId: string }) {
    const intentRows = await this.db
      .select()
      .from(paymentIntents)
      .where(eq(paymentIntents.id, params.intentId))
      .limit(1);
    const intent = intentRows[0];
    if (!intent) {
      throw new ValidationError(`PaymentIntent not found: ${params.intentId}`);
    }
    if (intent.status === "SUCCEEDED") {
      return { status: intent.status, settled: true };
    }

    const attempts = await this.db
      .select()
      .from(providerAttempts)
      .where(eq(providerAttempts.intentId, intent.id))
      .orderBy(desc(providerAttempts.attemptNumber));
    const latest = attempts[0];
    if (!latest) {
      return { status: intent.status, settled: false };
    }

    const lookedUp =
      await this.runtime.lemonwaySandboxAdapter.lookupAttemptOutcome({
        idempotencyKey: latest.idempotencyKey,
        providerReference: latest.providerReference,
      });

    if (
      (lookedUp.attemptStatus === "SUCCEEDED" ||
        lookedUp.attemptStatus === "FAILED") &&
      lookedUp.providerReference?.startsWith("LW_MIN_")
    ) {
      const numericTxId = Number.parseInt(
        lookedUp.providerReference.replace("LW_MIN_", ""),
        10
      );
      if (Number.isFinite(numericTxId)) {
        const synthNotif: LemonwayV2WebhookPayload = {
          EventId: `lw_sync_min_${numericTxId}_${lookedUp.attemptStatus.toLowerCase()}`,
          NotifCategory:
            intent.rail === "SEPA_CREDIT_TRANSFER"
              ? LEMONWAY_NOTIF_CATEGORY.MONEYIN_BANKWIRE
              : LEMONWAY_NOTIF_CATEGORY.MONEYIN_CARD,
          IdTransaction: numericTxId,
          Status: lookedUp.attemptStatus === "SUCCEEDED" ? 0 : 6,
          Date: Math.floor(Date.now() / 1000),
        };
        const rawBody = JSON.stringify(synthNotif);
        const signatureHeader = signWebhookWithKeyId({
          rawBody,
          secret: this.runtime.config.PSP_WEBHOOK_SECRET,
          keyId: "lw-verify-by-fetch",
        });
        await this.ingestLemonwaySandboxWebhook({ rawBody, signatureHeader });
      }
    }

    const refreshed = (
      await this.db
        .select()
        .from(paymentIntents)
        .where(eq(paymentIntents.id, intent.id))
        .limit(1)
    )[0]!;
    return {
      status: refreshed.status,
      settled: refreshed.status === "SUCCEEDED",
    };
  }

  async approveMilestoneViaLemonway(params: {
    sequestreId: string;
    milestoneId: string;
    approvedByLabel?: string;
    disputeId?: string | null;
  }) {
    const controls = await this.getPlatformControls();
    if (controls.emergencyStopActive) {
      throw new EmergencyStopBlockedError("approveMilestoneViaLemonway");
    }

    const seqRows = await this.db
      .select()
      .from(sequestres)
      .where(eq(sequestres.id, params.sequestreId))
      .limit(1);
    const seq = seqRows[0];
    if (!seq) {
      throw new ValidationError("Séquestre introuvable");
    }
    if (seq.reconciliationHold) {
      throw new ReconciliationHoldBlockedError(
        seq.id,
        seq.reconciliationHoldReason
      );
    }

    const msRows = await this.db
      .select()
      .from(milestones)
      .where(eq(milestones.id, params.milestoneId))
      .limit(1);
    const ms = msRows[0];
    if (!ms || ms.sequestreId !== seq.id) {
      throw new ValidationError("Jalon introuvable");
    }
    if (ms.status === "RELEASED") {
      return { alreadyReleased: true, milestoneId: ms.id };
    }
    if (
      ms.status !== "SUBMITTED" &&
      ms.status !== "APPROVED" &&
      ms.status !== "RELEASE_PENDING"
    ) {
      throw new ValidationError(
        `Le jalon doit être soumis avant approbation et libération (statut actuel : ${ms.status})`
      );
    }

    const openDisputes = (
      await this.db
        .select()
        .from(disputes)
        .where(eq(disputes.milestoneId, ms.id))
    ).some((d) => isDisputeOpenStatus(d.status) && d.id !== params.disputeId);
    if (openDisputes) {
      throw new ValidationError(
        "Libération bloquée : un litige ouvert existe sur ce jalon"
      );
    }

    const kycState = await this.ensureSandboxFreelancerLemonwayReady(
      seq.freelancerId
    );
    if (!kycState.canReceiveFreelancerPayout) {
      throw new KycCapabilityBlockedError(
        seq.freelancerId,
        kycState.extendedStatus
      );
    }

    const principalToRelease = ms.fundedCents - ms.releasedCents - ms.refundedCents;
    if (principalToRelease <= 0) {
      throw new ValidationError("Aucun principal sécurisé disponible à libérer");
    }

    const allocatedPricing = calculateAllocatedTranchePricing({
      allocations: [
        {
          milestoneId: ms.id,
          label: ms.label,
          allocatedCents: principalToRelease,
          milestoneTotalCents: ms.amountCents,
        },
      ],
      feeBearer: seq.feeBearer,
    });
    const platformFeeTtcCents = allocatedPricing.feeTtcCents;
    const freelancerFeeTtcCents =
      allocatedPricing.freelancerFeeHtCents +
      allocatedPricing.freelancerVatCents;
    const netFreelancerPayoutCents = principalToRelease - freelancerFeeTtcCents;

    const escrowWalletId =
      seq.escrowWalletId ?? deriveLemonwayEscrowWalletId(seq.id);
    const idempotencyKey = `lw_rel_${seq.id}_${ms.id}_${principalToRelease}`;
    const requestFingerprint = crypto
      .createHash("sha256")
      .update(`LW_REL|${seq.id}|${ms.id}|${principalToRelease}|${platformFeeTtcCents}`)
      .digest("hex");

    // Idempotency & crash-recovery resume: reuse existing instructionId so
    // `psp_instruction_legs` skips any P2P / Money-Out legs already executed.
    const existingInstruction = (
      await this.db
        .select()
        .from(pspInstructions)
        .where(eq(pspInstructions.idempotencyKey, idempotencyKey))
        .limit(1)
    )[0];

    if (existingInstruction?.status === "SUCCEEDED") {
      return {
        alreadyReleased: true,
        instructionId: existingInstruction.id,
        providerReference: existingInstruction.providerReference,
        principalReleasedCents: principalToRelease,
        netFreelancerPayoutCents,
        platformFeeTtcCents,
        feeHtCents: allocatedPricing.feeHtCents,
        vatCents: allocatedPricing.vatCents,
      };
    }

    const instructionId =
      existingInstruction?.id ?? `inst_lw_rel_${crypto.randomUUID()}`;
    const provisionalRef =
      existingInstruction?.providerReference ??
      `pending_lw_rel_${instructionId.slice(0, 18)}`;

    if (!existingInstruction) {
      await this.db.transaction(async (tx) => {
        await tx
          .update(milestones)
          .set({
            status: "RELEASE_PENDING",
            approvedAt: ms.approvedAt ?? new Date(),
            updatedAt: new Date(),
          })
          .where(eq(milestones.id, ms.id));

        await tx.insert(pspInstructions).values({
          id: instructionId,
          sequestreId: seq.id,
          milestoneId: ms.id,
          disputeId: params.disputeId ?? null,
          idempotencyKey,
          requestFingerprint,
          instructionType: "RELEASE",
          amountCents: principalToRelease,
          platformFeeTtcCents,
          providerReference: provisionalRef,
          status: "PENDING",
        });

        await tx.insert(outboxEvents).values({
          id: `obx_${crypto.randomUUID()}`,
          sequestreId: seq.id,
          eventType: "lemonway_release.dispatch",
          payloadJson: {
            instructionId,
            principalToRelease,
            netFreelancerPayoutCents,
            platformFeeTtcCents,
          },
          status: "PENDING",
        });
      });
    }

    const outcome =
      await this.runtime.lemonwaySandboxAdapter.dispatchReleasePayout({
        instructionId,
        sequestreId: seq.id,
        milestoneId: ms.id,
        amountCents: netFreelancerPayoutCents,
        platformFeeCents: platformFeeTtcCents,
        escrowWalletId,
        feeWalletId: this.runtime.config.LEMONWAY_MERCHANT_SC_ACCOUNT_ID,
        payeeProviderAccountId: kycState.providerAccountId,
        currency: "EUR",
        idempotencyKey,
        requestFingerprint,
      });

    const finalProviderRef = outcome.providerReference ?? provisionalRef;
    await this.db
      .update(pspInstructions)
      .set({
        providerReference: finalProviderRef,
        secondaryProviderReference:
          outcome.secondaryProviderReference ??
          existingInstruction?.secondaryProviderReference ??
          null,
        status: outcome.attemptStatus === "FAILED" ? "FAILED" : "PENDING",
        failureReason: outcome.failureMessage,
        updatedAt: new Date(),
      })
      .where(eq(pspInstructions.id, instructionId));

    if (outcome.attemptStatus === "FAILED") {
      throw new ValidationError(
        outcome.failureMessage ?? "Échec du virement de libération Lemonway"
      );
    }

    if (outcome.attemptStatus === "UNKNOWN_OUTCOME") {
      return {
        alreadyReleased: false,
        instructionId,
        providerReference: finalProviderRef,
        attemptStatus: "UNKNOWN_OUTCOME" as const,
        principalReleasedCents: principalToRelease,
        netFreelancerPayoutCents,
        platformFeeTtcCents,
        feeHtCents: allocatedPricing.feeHtCents,
        vatCents: allocatedPricing.vatCents,
      };
    }

    if (
      outcome.attemptStatus === "SUCCEEDED" &&
      finalProviderRef.startsWith("LW_MOUT_")
    ) {
      const moneyOutId = Number.parseInt(
        finalProviderRef.replace("LW_MOUT_", ""),
        10
      );
      const notif: LemonwayV2WebhookPayload = {
        EventId: `lw_wh_mout_${moneyOutId}_settled`,
        NotifCategory: LEMONWAY_NOTIF_CATEGORY.MONEYOUT_STATUS,
        IdTransaction: moneyOutId,
        AccountId: kycState.providerAccountId,
        Status: 0,
        Amount: (netFreelancerPayoutCents / 100).toFixed(2),
        Comment: `TANGO|PAYOUT:${instructionId}`,
        Date: Math.floor(Date.now() / 1000),
      };
      const rawBody = JSON.stringify(notif);
      const signatureHeader = signWebhookWithKeyId({
        rawBody,
        secret: this.runtime.config.PSP_WEBHOOK_SECRET,
        keyId: "lw-mout-confirm",
      });
      await this.ingestLemonwaySandboxWebhook({ rawBody, signatureHeader });
    }

    return {
      alreadyReleased: false,
      instructionId,
      providerReference: finalProviderRef,
      principalReleasedCents: principalToRelease,
      netFreelancerPayoutCents,
      platformFeeTtcCents,
      feeHtCents: allocatedPricing.feeHtCents,
      vatCents: allocatedPricing.vatCents,
    };
  }

  async refundMilestoneViaLemonway(params: {
    sequestreId: string;
    milestoneId: string;
    nonRefundablePspFeeCents?: number;
    disputeId?: string | null;
    reason?: string;
  }) {
    const seqRows = await this.db
      .select()
      .from(sequestres)
      .where(eq(sequestres.id, params.sequestreId))
      .limit(1);
    const seq = seqRows[0];
    if (!seq) {
      throw new ValidationError("Séquestre introuvable");
    }

    const msRows = await this.db
      .select()
      .from(milestones)
      .where(eq(milestones.id, params.milestoneId))
      .limit(1);
    const ms = msRows[0];
    if (!ms || ms.sequestreId !== seq.id) {
      throw new ValidationError("Jalon introuvable");
    }

    const refundablePrincipal = ms.fundedCents - ms.releasedCents - ms.refundedCents;
    if (refundablePrincipal <= 0) {
      throw new ValidationError(
        "Aucun principal sécurisé disponible à rembourser sur ce jalon"
      );
    }

    const allocatedPricing = calculateAllocatedTranchePricing({
      allocations: [
        {
          milestoneId: ms.id,
          label: ms.label,
          allocatedCents: refundablePrincipal,
          milestoneTotalCents: ms.amountCents,
        },
      ],
      feeBearer: seq.feeBearer,
    });
    const unearnedClientFeeTtc =
      allocatedPricing.clientFeeHtCents + allocatedPricing.clientVatCents;

    const settledPayments = (
      await this.db
        .select()
        .from(payments)
        .where(
          and(
            eq(payments.sequestreId, seq.id),
            eq(payments.status, "SUCCEEDED")
          )
        )
    )
      .filter((p) => p.providerReference.startsWith("LW_MIN_"))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const sourcePay = settledPayments[0];
    if (!sourcePay) {
      throw new ValidationError(
        "Aucune transaction Money-In Lemonway réglée trouvée pour ce remboursement"
      );
    }

    const pspFeeCents = params.nonRefundablePspFeeCents ?? 0;
    const refundCalc = calculateRefundNetOfPspFee({
      fundedPrincipalCents: refundablePrincipal,
      fundedClientFeeTtcCents: unearnedClientFeeTtc,
      nonRefundablePspFeeCents: pspFeeCents,
    });

    const idempotencyKey = `lw_ref_${seq.id}_${ms.id}_${refundablePrincipal}`;
    const requestFingerprint = crypto
      .createHash("sha256")
      .update(
        `LW_REF|${seq.id}|${ms.id}|${refundCalc.netClientRefundCents}|psp:${pspFeeCents}`
      )
      .digest("hex");
    const escrowWalletId =
      seq.escrowWalletId ?? deriveLemonwayEscrowWalletId(seq.id);

    const existingInstruction = (
      await this.db
        .select()
        .from(pspInstructions)
        .where(eq(pspInstructions.idempotencyKey, idempotencyKey))
        .limit(1)
    )[0];

    if (existingInstruction?.status === "SUCCEEDED") {
      return {
        instructionId: existingInstruction.id,
        providerReference: existingInstruction.providerReference,
        refundedPrincipalCents: refundablePrincipal,
        refundedClientFeeTtcCents: unearnedClientFeeTtc,
        nonRefundablePspFeeCents: pspFeeCents,
        netClientRefundCents: refundCalc.netClientRefundCents,
      };
    }

    const instructionId =
      existingInstruction?.id ?? `inst_lw_ref_${crypto.randomUUID()}`;
    const provisionalRef =
      existingInstruction?.providerReference ??
      `pending_lw_ref_${instructionId.slice(0, 18)}`;

    if (!existingInstruction) {
      await this.db.insert(pspInstructions).values({
        id: instructionId,
        sequestreId: seq.id,
        milestoneId: ms.id,
        disputeId: params.disputeId ?? null,
        sourcePaymentId: sourcePay.id,
        idempotencyKey,
        requestFingerprint,
        instructionType: "REFUND",
        amountCents: refundCalc.netClientRefundCents,
        nonRefundablePspFeeCents: pspFeeCents,
        providerReference: provisionalRef,
        status: "PENDING",
      });
    }

    const outcome =
      await this.runtime.lemonwaySandboxAdapter.dispatchSourceRefund({
        instructionId,
        sequestreId: seq.id,
        milestoneId: ms.id,
        originalPaymentProviderRef: sourcePay.providerReference,
        amountCents: refundCalc.netClientRefundCents,
        nonRefundablePspFeeCents: pspFeeCents,
        escrowWalletId,
        feeWalletId: this.runtime.config.LEMONWAY_MERCHANT_SC_ACCOUNT_ID,
        currency: "EUR",
        idempotencyKey,
        requestFingerprint,
      });

    const finalProviderRef = outcome.providerReference ?? provisionalRef;
    await this.db
      .update(pspInstructions)
      .set({
        providerReference: finalProviderRef,
        secondaryProviderReference:
          outcome.secondaryProviderReference ??
          existingInstruction?.secondaryProviderReference ??
          null,
        status: outcome.attemptStatus === "FAILED" ? "FAILED" : "PENDING",
        failureReason: outcome.failureMessage,
        updatedAt: new Date(),
      })
      .where(eq(pspInstructions.id, instructionId));

    if (outcome.attemptStatus === "FAILED") {
      throw new ValidationError(
        outcome.failureMessage ?? "Échec du remboursement Lemonway"
      );
    }

    if (outcome.attemptStatus === "UNKNOWN_OUTCOME") {
      return {
        instructionId,
        providerReference: finalProviderRef,
        attemptStatus: "UNKNOWN_OUTCOME" as const,
        refundedPrincipalCents: refundablePrincipal,
        refundedClientFeeTtcCents: unearnedClientFeeTtc,
        nonRefundablePspFeeCents: pspFeeCents,
        netClientRefundCents: refundCalc.netClientRefundCents,
      };
    }

    if (
      outcome.attemptStatus === "SUCCEEDED" &&
      finalProviderRef.startsWith("LW_REF_")
    ) {
      const refundId = Number.parseInt(
        finalProviderRef.replace("LW_REF_", ""),
        10
      );
      const notif: LemonwayV2WebhookPayload = {
        EventId: `lw_wh_ref_${refundId}_settled`,
        NotifCategory: LEMONWAY_NOTIF_CATEGORY.MONEYIN_REFUND,
        IdTransaction: refundId,
        AccountId: seq.escrowWalletId ?? undefined,
        Status: 0,
        Amount: (refundCalc.netClientRefundCents / 100).toFixed(2),
        Comment: `TANGO|REFUND:${instructionId}`,
        Date: Math.floor(Date.now() / 1000),
      };
      const rawBody = JSON.stringify(notif);
      const signatureHeader = signWebhookWithKeyId({
        rawBody,
        secret: this.runtime.config.PSP_WEBHOOK_SECRET,
        keyId: "lw-ref-confirm",
      });
      await this.ingestLemonwaySandboxWebhook({ rawBody, signatureHeader });
    }

    return {
      instructionId,
      providerReference: finalProviderRef,
      refundedPrincipalCents: refundablePrincipal,
      refundedClientFeeTtcCents: unearnedClientFeeTtc,
      nonRefundablePspFeeCents: pspFeeCents,
      netClientRefundCents: refundCalc.netClientRefundCents,
    };
  }

  /**
   * Verifies inbound Lemonway webhook authentication (HMAC header OR native secret URL
   * token + IP allowlist), executes mandatory server-to-server Verify-by-Fetch against
   * DirectKit REST v2 for every event category, correlates Dedicated Virtual IBAN wires
   * without relying on client bank memos, handles chargebacks/SEPA recalls, and
   * atomically applies CHART_V2_PRODUCTION_DRAFT multi-line journals.
   */
  async ingestLemonwaySandboxWebhook(params: {
    rawBody: string;
    signatureHeader?: string;
    webhookToken?: string;
    sourceIp?: string;
  }) {
    const allowedIps = this.runtime.config.LEMONWAY_ALLOWED_IPS
      ? this.runtime.config.LEMONWAY_ALLOWED_IPS.split(",")
          .map((ip) => ip.trim())
          .filter(Boolean)
      : [];
    const lwEnv =
      this.runtime.capabilities.paymentsMode === "live" ? "live" : "sandbox";

    let verified;
    try {
      verified = await verifyAndNormalizeLemonwayWebhook({
        rawBody: params.rawBody,
        signatureHeader: params.signatureHeader,
        webhookToken: params.webhookToken,
        expectedWebhookToken: this.runtime.config.LEMONWAY_WEBHOOK_TOKEN,
        sourceIp: params.sourceIp,
        allowedIps,
        activeSecret: this.runtime.config.PSP_WEBHOOK_SECRET,
        previousSecret:
          this.runtime.config.PSP_WEBHOOK_PREVIOUS_SECRET || undefined,
        client: this.runtime.lemonwayClient,
        environment: lwEnv,
      });
    } catch (err) {
      const rejectionId = computeWebhookRejectionId(
        params.rawBody,
        params.signatureHeader || params.webhookToken || "no-auth"
      );
      await this.db
        .insert(webhookRejections)
        .values({
          id: rejectionId,
          claimedEventId: null,
          rejectionReason:
            err instanceof Error
              ? err.message
              : "Lemonway webhook verification failed",
          payloadSha256: computePayloadSha256(params.rawBody),
        })
        .onConflictDoNothing();
      throw new AuthorizationError(
        err instanceof Error
          ? err.message
          : "Lemonway webhook verification failed"
      );
    }

    const event = verified.canonicalEvent;

    const existingInbox = await this.db
      .select()
      .from(webhookInbox)
      .where(eq(webhookInbox.eventId, event.eventId))
      .limit(1);
    if (existingInbox[0]?.processingStatus === "PROCESSED") {
      return {
        alreadyProcessed: true,
        eventId: event.eventId,
        eventType: event.eventType,
      };
    }

    let matchedPayment = (
      await this.db
        .select()
        .from(payments)
        .where(eq(payments.providerReference, event.providerReference))
        .limit(1)
    )[0];
    let vibanReboundFromRef: string | null = null;
    let vibanAmountMismatch: {
      sequestreId: string;
      expectedAmountCents: number;
      actualAmountCents: number;
    } | null = null;

    // Real Dedicated Virtual IBAN wires arrive with a new `LW_MIN_*` transaction ID and
    // arbitrary client bank memos (no `TANGO|SEQ:` tag). Correlate via `escrowWalletId`.
    if (
      !matchedPayment &&
      event.eventType === "payment.succeeded" &&
      event.rail === "SEPA_CREDIT_TRANSFER" &&
      event.providerAccountId
    ) {
      const seqByWallet = (
        await this.db
          .select()
          .from(sequestres)
          .where(eq(sequestres.escrowWalletId, event.providerAccountId))
          .limit(1)
      )[0];
      if (seqByWallet) {
        const pendingVibanPayments = (
          await this.db
            .select()
            .from(payments)
            .where(
              and(
                eq(payments.sequestreId, seqByWallet.id),
                eq(payments.rail, "SEPA_CREDIT_TRANSFER"),
                eq(payments.status, "PENDING")
              )
            )
            .orderBy(desc(payments.createdAt))
        ).filter((p) => p.providerReference.startsWith("LW_VIBAN_"));

        const exactMatch = pendingVibanPayments.find(
          (p) => p.amountCents === event.amountCents
        );
        if (exactMatch) {
          matchedPayment = exactMatch;
          vibanReboundFromRef = exactMatch.providerReference;
        } else if (pendingVibanPayments[0]) {
          vibanAmountMismatch = {
            sequestreId: seqByWallet.id,
            expectedAmountCents: pendingVibanPayments[0].amountCents,
            actualAmountCents: event.amountCents,
          };
        }
      }
    }
    const matchedInstruction = event.instructionId
      ? (
          await this.db
            .select()
            .from(pspInstructions)
            .where(eq(pspInstructions.id, event.instructionId))
            .limit(1)
        )[0]
      : (
          await this.db
            .select()
            .from(pspInstructions)
            .where(eq(pspInstructions.providerReference, event.providerReference))
            .limit(1)
        )[0];
    const matchedKyc = event.providerAccountId
      ? (
          await this.db
            .select()
            .from(kycVerifications)
            .where(
              eq(kycVerifications.providerAccountId, event.providerAccountId)
            )
            .limit(1)
        )[0]
      : undefined;

    const kycSnap =
      matchedKyc && event.eventType === "kyc.capabilities_updated"
        ? await this.runtime.lemonwayKycProvider.retrieveAccountCapabilities({
            providerAccountId: matchedKyc.providerAccountId,
          })
        : null;

    await this.db.transaction(async (tx) => {
      let resolvedSequestreId =
        matchedPayment?.sequestreId ??
        vibanAmountMismatch?.sequestreId ??
        matchedInstruction?.sequestreId ??
        event.sequestreId ??
        "lemonway-kyc";

      if (vibanAmountMismatch) {
        const varianceCents =
          vibanAmountMismatch.actualAmountCents -
          vibanAmountMismatch.expectedAmountCents;
        await tx.insert(reconciliationExceptions).values({
          id: `rex_${crypto.randomUUID()}`,
          sequestreId: vibanAmountMismatch.sequestreId,
          exceptionCode: "SEPA_AMOUNT_MISMATCH",
          matchingKey: `viban_mismatch:${event.providerReference}`,
          providerReference: event.providerReference,
          expectedAmountCents: vibanAmountMismatch.expectedAmountCents,
          actualAmountCents: vibanAmountMismatch.actualAmountCents,
          varianceCents,
          severity: "HIGH",
          status: "OPEN",
          ownerRole: "FINANCE_OPERATOR",
          summary: `Incoming SEPA Virtual IBAN wire (${event.providerReference}) amount (${vibanAmountMismatch.actualAmountCents}c) differs from expected intent (${vibanAmountMismatch.expectedAmountCents}c)`,
        });
        await tx
          .update(sequestres)
          .set({
            reconciliationHold: true,
            reconciliationHoldReason: `SEPA Virtual IBAN amount mismatch (${event.providerReference})`,
            updatedAt: new Date(),
          })
          .where(eq(sequestres.id, vibanAmountMismatch.sequestreId));
      }

      if (matchedPayment) {
        if (event.eventType === "payment.succeeded" && matchedPayment.status !== "SUCCEEDED") {
          await tx
            .update(payments)
            .set({
              providerReference: vibanReboundFromRef
                ? event.providerReference
                : matchedPayment.providerReference,
              status: "SUCCEEDED",
              settledAt: new Date(event.occurredAtIso),
              failureReason: null,
              updatedAt: new Date(),
            })
            .where(eq(payments.id, matchedPayment.id));

          if (vibanReboundFromRef && matchedPayment.intentId) {
            await tx
              .update(providerAttempts)
              .set({
                providerReference: event.providerReference,
                dispatchStatus: "SUCCEEDED",
                updatedAt: new Date(),
              })
              .where(
                and(
                  eq(providerAttempts.intentId, matchedPayment.intentId),
                  eq(providerAttempts.providerReference, vibanReboundFromRef)
                )
              );
          }

          let principalCents = matchedPayment.amountCents;
          let clientFeeTtcCents = 0;

          if (matchedPayment.intentId) {
            const intentRow = (
              await tx
                .select()
                .from(paymentIntents)
                .where(eq(paymentIntents.id, matchedPayment.intentId))
                .limit(1)
            )[0];
            if (intentRow) {
              principalCents = intentRow.amountCents;
              await tx
                .update(paymentIntents)
                .set({ status: "SUCCEEDED", updatedAt: new Date() })
                .where(eq(paymentIntents.id, intentRow.id));

              if (intentRow.feeQuoteId) {
                const quoteRow = (
                  await tx
                    .select()
                    .from(feeQuotes)
                    .where(eq(feeQuotes.id, intentRow.feeQuoteId))
                    .limit(1)
                )[0];
                if (quoteRow?.feeCollectionEnabled) {
                  clientFeeTtcCents = quoteRow.clientShareTtcCents;
                }
              }
            }

            const reservations = await tx
              .select()
              .from(fundingReservations)
              .where(eq(fundingReservations.intentId, matchedPayment.intentId));

            for (const res of reservations) {
              if (res.status !== "RESERVED") continue;
              await tx
                .update(fundingReservations)
                .set({ status: "CONFIRMED" })
                .where(eq(fundingReservations.id, res.id));

              await tx.insert(milestoneFundingAllocations).values({
                id: `mfa_${crypto.randomUUID()}`,
                sequestreId: matchedPayment.sequestreId,
                milestoneId: res.milestoneId,
                paymentId: matchedPayment.id,
                allocatedCents: res.reservedCents,
              });

              const msRow = (
                await tx
                  .select()
                  .from(milestones)
                  .where(eq(milestones.id, res.milestoneId))
                  .limit(1)
              )[0]!;
              const newFunded = msRow.fundedCents + res.reservedCents;
              const nextStatus =
                newFunded >= msRow.amountCents &&
                (msRow.status === "PENDING_FUNDING" ||
                  msRow.status === "PARTIALLY_FUNDED")
                  ? "FUNDED"
                  : newFunded > 0 && msRow.status === "PENDING_FUNDING"
                    ? "PARTIALLY_FUNDED"
                    : msRow.status;

              await tx
                .update(milestones)
                .set({
                  fundedCents: newFunded,
                  status: nextStatus,
                  updatedAt: new Date(),
                })
                .where(eq(milestones.id, msRow.id));
            }
          }

          const lines = buildProductionFundingJournalLines({
            securedPrincipalCents: principalCents,
            clientFeeTtcCents,
            feeCollectionApproved: true,
          });
          const ledgerTxId = `ltx_${crypto.randomUUID()}`;
          await tx.insert(ledgerTransactions).values({
            id: ledgerTxId,
            sequestreId: matchedPayment.sequestreId,
            milestoneId: matchedPayment.milestoneId,
            transactionType: "FUNDING_CONFIRMED",
            originType: "lemonway_v2_event",
            originId: event.eventId,
            description: `Cantonnement Lemonway confirmé (${event.providerReference} — Principal ${(
              principalCents / 100
            ).toFixed(2)} €${
              clientFeeTtcCents > 0
                ? ` + Commission client différée ${(clientFeeTtcCents / 100).toFixed(2)} € TTC`
                : ""
            })`,
            currency: "EUR",
            chartVersion: "CHART_V2_PRODUCTION_DRAFT",
            isLiveRecord: false,
            metadataJson: {
              providerEventId: event.eventId,
              providerReference: event.providerReference,
              paymentId: matchedPayment.id,
            },
          });

          for (const line of lines) {
            await tx.insert(ledgerEntries).values({
              id: `le_${crypto.randomUUID()}`,
              transactionId: ledgerTxId,
              sequestreId: matchedPayment.sequestreId,
              milestoneId: matchedPayment.milestoneId,
              accountCode: line.accountCode as LedgerAccountCode,
              direction: line.direction,
              amountCents: line.amountCents,
              currency: "EUR",
            });
          }

          const seqRow = (
            await tx
              .select()
              .from(sequestres)
              .where(eq(sequestres.id, matchedPayment.sequestreId))
              .limit(1)
          )[0]!;
          await tx
            .update(sequestres)
            .set({
              status: "ACTIVE",
              firstFundedAt: seqRow.firstFundedAt ?? new Date(),
              updatedAt: new Date(),
            })
            .where(eq(sequestres.id, seqRow.id));

          await tx.insert(auditLogs).values({
            id: `aud_${crypto.randomUUID()}`,
            sequestreId: seqRow.id,
            actorRole: "PSP_WEBHOOK",
            actorLabel: "Lemonway Sandbox (Verify-by-Fetch)",
            action: "lemonway.payment_succeeded",
            summaryFr: `Fonds cantonnés confirmés sur Lemonway (${(
              (principalCents + clientFeeTtcCents) /
              100
            ).toFixed(2)} € réglés, dont ${(principalCents / 100).toFixed(
              2
            )} € de principal sécurisé).`,
            summaryEn: `Safeguarded funds confirmed on Lemonway (€${(
              (principalCents + clientFeeTtcCents) /
              100
            ).toFixed(2)} settled, including €${(principalCents / 100).toFixed(
              2
            )} secured principal).`,
            metadataJson: {
              eventId: event.eventId,
              providerReference: event.providerReference,
              principalCents,
              clientFeeTtcCents,
            },
          });
        } else if (event.eventType === "payment.failed") {
          await tx
            .update(payments)
            .set({
              status: "FAILED",
              failureReason:
                event.failureReason ?? "Paiement refusé sur Lemonway WebKit 3DS",
              updatedAt: new Date(),
            })
            .where(eq(payments.id, matchedPayment.id));

          if (matchedPayment.intentId) {
            await tx
              .update(paymentIntents)
              .set({ status: "FAILED", updatedAt: new Date() })
              .where(eq(paymentIntents.id, matchedPayment.intentId));
            await tx
              .update(fundingReservations)
              .set({ status: "RELEASED_RESERVATION" })
              .where(eq(fundingReservations.intentId, matchedPayment.intentId));
          }

          await tx.insert(auditLogs).values({
            id: `aud_${crypto.randomUUID()}`,
            sequestreId: matchedPayment.sequestreId,
            actorRole: "PSP_WEBHOOK",
            actorLabel: "Lemonway Sandbox (Verify-by-Fetch)",
            action: "lemonway.payment_failed",
            summaryFr: `Paiement Lemonway refusé ou annulé (${
              event.failureReason ?? "3DS"
            }). Aucune écriture comptable enregistrée.`,
            summaryEn: `Lemonway payment declined or cancelled (${
              event.failureReason ?? "3DS"
            }). No ledger posting.`,
            metadataJson: {
              eventId: event.eventId,
              providerReference: event.providerReference,
            },
          });
        } else if (
          event.eventType === "payment.chargeback" ||
          event.eventType === "payment.sepa_return"
        ) {
          await tx.insert(reconciliationExceptions).values({
            id: `rex_${crypto.randomUUID()}`,
            sequestreId: matchedPayment.sequestreId,
            exceptionCode: "UNEXPECTED_CHARGEBACK_OR_RETURN",
            matchingKey: `${event.eventType}:${event.providerReference}`,
            providerReference: event.providerReference,
            expectedAmountCents: matchedPayment.amountCents,
            actualAmountCents: 0,
            varianceCents: -event.amountCents,
            severity: "CRITICAL",
            status: "OPEN",
            ownerRole: "FINANCE_OPERATOR",
            summary: `Lemonway emitted ${event.eventType} (${event.amountCents} cents) on settled payment ${event.providerReference}`,
          });

          await tx
            .update(sequestres)
            .set({
              reconciliationHold: true,
              reconciliationHoldReason: `Active ${event.eventType} exception (${event.providerReference})`,
              updatedAt: new Date(),
            })
            .where(eq(sequestres.id, matchedPayment.sequestreId));

          if (event.amountCents > 0) {
            const cbLines = [
              {
                accountCode: "DISPUTE_CHARGEBACK_RETURN_SUSPENSE" as const,
                direction: "DEBIT" as const,
                amountCents: event.amountCents,
              },
              {
                accountCode: "PSP_SETTLEMENT_CLEARING" as const,
                direction: "CREDIT" as const,
                amountCents: event.amountCents,
              },
            ];
            validateProductionBalancedJournalLines(cbLines);
            const ledgerTxId = `ltx_${crypto.randomUUID()}`;
            await tx.insert(ledgerTransactions).values({
              id: ledgerTxId,
              sequestreId: matchedPayment.sequestreId,
              milestoneId: matchedPayment.milestoneId,
              transactionType: "COMPENSATING_CORRECTION",
              originType: "lemonway_v2_event",
              originId: event.eventId,
              description: `Contestation bancaire / ${event.eventType} Lemonway (${event.providerReference})`,
              currency: "EUR",
              chartVersion: "CHART_V2_PRODUCTION_DRAFT",
              isLiveRecord: lwEnv === "live",
              metadataJson: {
                providerEventId: event.eventId,
                providerReference: event.providerReference,
                paymentId: matchedPayment.id,
              },
            });
            for (const line of cbLines) {
              await tx.insert(ledgerEntries).values({
                id: `le_${crypto.randomUUID()}`,
                transactionId: ledgerTxId,
                sequestreId: matchedPayment.sequestreId,
                milestoneId: matchedPayment.milestoneId,
                accountCode: line.accountCode as LedgerAccountCode,
                direction: line.direction,
                amountCents: line.amountCents,
                currency: "EUR",
              });
            }
          }

          await tx.insert(auditLogs).values({
            id: `aud_${crypto.randomUUID()}`,
            sequestreId: matchedPayment.sequestreId,
            actorRole: "PSP_WEBHOOK",
            actorLabel: "Lemonway (Verify-by-Fetch)",
            action:
              event.eventType === "payment.chargeback"
                ? "lemonway.chargeback_opened"
                : "lemonway.sepa_recall_opened",
            summaryFr: `Alerte critique : ${
              event.eventType === "payment.chargeback"
                ? "chargeback carte"
                : "rappel SEPA"
            } reçu sur ${event.providerReference} (${(
              event.amountCents / 100
            ).toFixed(2)} €). Libérations gelées en attente de réconciliation.`,
            summaryEn: `Critical alert: ${
              event.eventType === "payment.chargeback"
                ? "card chargeback"
                : "SEPA recall"
            } received on ${event.providerReference} (€${(
              event.amountCents / 100
            ).toFixed(2)}). Payouts frozen under reconciliation hold.`,
            metadataJson: {
              eventId: event.eventId,
              providerReference: event.providerReference,
              amountCents: event.amountCents,
            },
          });
        }
      }

      if (matchedInstruction) {
        resolvedSequestreId = matchedInstruction.sequestreId;
        const seqRow = (
          await tx
            .select()
            .from(sequestres)
            .where(eq(sequestres.id, matchedInstruction.sequestreId))
            .limit(1)
        )[0]!;
        const ms = (
          await tx
            .select()
            .from(milestones)
            .where(eq(milestones.id, matchedInstruction.milestoneId))
            .limit(1)
        )[0]!;

        if (event.eventType === "release.succeeded") {
          await tx
            .update(pspInstructions)
            .set({ status: "SUCCEEDED", updatedAt: new Date() })
            .where(eq(pspInstructions.id, matchedInstruction.id));

          const releasedPrincipal = matchedInstruction.amountCents;
          const newReleased = ms.releasedCents + releasedPrincipal;
          const allSettled =
            newReleased + ms.refundedCents >= ms.fundedCents &&
            ms.fundedCents > 0;

          await tx
            .update(milestones)
            .set({
              releasedCents: newReleased,
              status: allSettled ? "RELEASED" : ms.status,
              releasedAt: allSettled ? new Date() : ms.releasedAt,
              updatedAt: new Date(),
            })
            .where(eq(milestones.id, ms.id));

          const pricing = calculateAllocatedTranchePricing({
            allocations: [
              {
                milestoneId: ms.id,
                label: ms.label,
                allocatedCents: releasedPrincipal,
                milestoneTotalCents: ms.amountCents,
              },
            ],
            feeBearer: seqRow.feeBearer,
          });

          const lines = buildProductionReleaseJournalLines({
            releasedPrincipalCents: releasedPrincipal,
            clientFeeHtCents: pricing.clientFeeHtCents,
            clientVatCents: pricing.clientVatCents,
            freelancerFeeHtCents: pricing.freelancerFeeHtCents,
            freelancerVatCents: pricing.freelancerVatCents,
            feeCollectionApproved: true,
          });

          const ledgerTxId = `ltx_${crypto.randomUUID()}`;
          await tx.insert(ledgerTransactions).values({
            id: ledgerTxId,
            sequestreId: seqRow.id,
            milestoneId: ms.id,
            transactionType: "MILESTONE_RELEASE_CONFIRMED",
            originType: "lemonway_v2_event",
            originId: event.eventId,
            description: `Libération Lemonway P2P + Money-Out confirmée — ${ms.label} (${event.providerReference})`,
            currency: "EUR",
            chartVersion: "CHART_V2_PRODUCTION_DRAFT",
            isLiveRecord: false,
            metadataJson: {
              providerEventId: event.eventId,
              providerReference: event.providerReference,
              milestoneId: ms.id,
            },
          });

          for (const line of lines) {
            await tx.insert(ledgerEntries).values({
              id: `le_${crypto.randomUUID()}`,
              transactionId: ledgerTxId,
              sequestreId: seqRow.id,
              milestoneId: ms.id,
              accountCode: line.accountCode as LedgerAccountCode,
              direction: line.direction,
              amountCents: line.amountCents,
              currency: "EUR",
            });
          }

          const allMs = await tx
            .select()
            .from(milestones)
            .where(eq(milestones.sequestreId, seqRow.id));
          const openDisp = (
            await tx
              .select()
              .from(disputes)
              .where(eq(disputes.sequestreId, seqRow.id))
          ).some((d) => isDisputeOpenStatus(d.status));
          const nextSeqStatus = evaluateSequestreLifecycleFromMilestones({
            currentStatus: seqRow.status,
            hasOpenDispute: openDisp,
            milestones: allMs,
          });
          if (nextSeqStatus !== seqRow.status) {
            await tx
              .update(sequestres)
              .set({
                status: nextSeqStatus,
                completedAt:
                  nextSeqStatus === "COMPLETED" ? new Date() : seqRow.completedAt,
                updatedAt: new Date(),
              })
              .where(eq(sequestres.id, seqRow.id));
          }

          const netPayout =
            releasedPrincipal -
            (pricing.freelancerFeeHtCents + pricing.freelancerVatCents);
          await tx.insert(auditLogs).values({
            id: `aud_${crypto.randomUUID()}`,
            sequestreId: seqRow.id,
            actorRole: "PSP_WEBHOOK",
            actorLabel: "Lemonway Sandbox (P2P + Money-Out)",
            action: "lemonway.release_succeeded",
            summaryFr: `Jalon « ${ms.label} » libéré via Lemonway : ${(
              netPayout / 100
            ).toFixed(2)} € virés au prestataire et ${(
              pricing.feeTtcCents / 100
            ).toFixed(2)} € TTC (${(pricing.feeHtCents / 100).toFixed(
              2
            )} € HT + ${(pricing.vatCents / 100).toFixed(
              2
            )} € TVA) transférés vers le portefeuille SC.`,
            summaryEn: `Milestone "${ms.label}" released via Lemonway: €${(
              netPayout / 100
            ).toFixed(2)} paid out to freelancer and €${(
              pricing.feeTtcCents / 100
            ).toFixed(2)} incl. VAT transferred to SC commission wallet.`,
            metadataJson: {
              eventId: event.eventId,
              providerReference: event.providerReference,
              releasedPrincipalCents: releasedPrincipal,
              netPayoutCents: netPayout,
              feeHtCents: pricing.feeHtCents,
              vatCents: pricing.vatCents,
            },
          });
        } else if (event.eventType === "refund.succeeded") {
          await tx
            .update(pspInstructions)
            .set({ status: "SUCCEEDED", updatedAt: new Date() })
            .where(eq(pspInstructions.id, matchedInstruction.id));

          const pspFeeCents = Number(
            matchedInstruction.nonRefundablePspFeeCents ?? 0
          );
          const grossRetiredCents =
            matchedInstruction.amountCents + pspFeeCents;
          const refundedPrincipal = Math.min(
            ms.fundedCents - ms.releasedCents - ms.refundedCents,
            grossRetiredCents
          );
          const refundedClientFeeTtc = Math.max(
            0,
            grossRetiredCents - refundedPrincipal
          );

          if (matchedInstruction.sourcePaymentId) {
            const srcPay = (
              await tx
                .select()
                .from(payments)
                .where(eq(payments.id, matchedInstruction.sourcePaymentId))
                .limit(1)
            )[0];
            if (srcPay) {
              await tx
                .update(payments)
                .set({
                  refundedCents: srcPay.refundedCents + grossRetiredCents,
                  updatedAt: new Date(),
                })
                .where(eq(payments.id, srcPay.id));
            }
          }

          const newRefunded = ms.refundedCents + refundedPrincipal;
          const fullyRefunded =
            newRefunded >= ms.fundedCents && ms.releasedCents === 0;

          await tx
            .update(milestones)
            .set({
              refundedCents: newRefunded,
              status: fullyRefunded ? "REFUNDED" : "PARTIALLY_REFUNDED",
              refundedAt: new Date(),
              updatedAt: new Date(),
            })
            .where(eq(milestones.id, ms.id));

          const lines = buildProductionRefundJournalLines({
            refundedPrincipalCents: refundedPrincipal,
            refundedClientFeeTtcCents: refundedClientFeeTtc,
            nonRefundablePspFeeCents: pspFeeCents,
            feeCollectionApproved: true,
          });

          const ledgerTxId = `ltx_${crypto.randomUUID()}`;
          await tx.insert(ledgerTransactions).values({
            id: ledgerTxId,
            sequestreId: seqRow.id,
            milestoneId: ms.id,
            transactionType: "REFUND_CONFIRMED",
            originType: "lemonway_v2_event",
            originId: event.eventId,
            description: `Remboursement Lemonway confirmé — ${ms.label} (${event.providerReference})`,
            currency: "EUR",
            chartVersion: "CHART_V2_PRODUCTION_DRAFT",
            isLiveRecord: false,
            metadataJson: {
              providerEventId: event.eventId,
              providerReference: event.providerReference,
              milestoneId: ms.id,
            },
          });

          for (const line of lines) {
            await tx.insert(ledgerEntries).values({
              id: `le_${crypto.randomUUID()}`,
              transactionId: ledgerTxId,
              sequestreId: seqRow.id,
              milestoneId: ms.id,
              accountCode: line.accountCode as LedgerAccountCode,
              direction: line.direction,
              amountCents: line.amountCents,
              currency: "EUR",
            });
          }

          const allMs = await tx
            .select()
            .from(milestones)
            .where(eq(milestones.sequestreId, seqRow.id));
          const openDisp = (
            await tx
              .select()
              .from(disputes)
              .where(eq(disputes.sequestreId, seqRow.id))
          ).some((d) => isDisputeOpenStatus(d.status));
          const nextSeqStatus = evaluateSequestreLifecycleFromMilestones({
            currentStatus: seqRow.status,
            hasOpenDispute: openDisp,
            milestones: allMs,
          });
          if (nextSeqStatus !== seqRow.status) {
            await tx
              .update(sequestres)
              .set({
                status: nextSeqStatus,
                updatedAt: new Date(),
              })
              .where(eq(sequestres.id, seqRow.id));
          }
        }
      }

      if (matchedKyc && kycSnap && event.eventType === "kyc.capabilities_updated") {
        const snap = kycSnap;
        const basicStatus = this.mapExtendedKycToBasicStatus(snap.status);
        await tx
          .update(kycVerifications)
          .set({
            status: snap.status,
            requirementsJson: snap.requirements,
            reasonCodesJson: snap.reasonCodes,
            canAcceptFunding: snap.canAcceptClientFunding,
            canReceivePayout: snap.canReceiveFreelancerPayout,
            verifiedAt:
              snap.status === "VERIFIED" ? new Date() : matchedKyc.verifiedAt,
            lastCheckedAt: new Date(),
          })
          .where(eq(kycVerifications.id, matchedKyc.id));

        await tx
          .update(users)
          .set({
            kycStatus: basicStatus,
            pspAccountId: matchedKyc.providerAccountId,
            pspPayoutIbanId:
              snap.activeIbanId !== null ? String(snap.activeIbanId) : null,
            pspPayoutIbanMasked: snap.maskedIban,
            pspPayoutIbanStatus: snap.ibanStatus,
            updatedAt: new Date(),
          })
          .where(eq(users.id, matchedKyc.userId));
      }

      const inboxId = existingInbox[0]?.id ?? `whi_${crypto.randomUUID()}`;
      if (existingInbox[0]) {
        await tx
          .update(webhookInbox)
          .set({
            processingStatus: "PROCESSED",
            attempts: existingInbox[0].attempts + 1,
            processedAt: new Date(),
          })
          .where(eq(webhookInbox.id, inboxId));
      } else {
        await tx.insert(webhookInbox).values({
          id: inboxId,
          eventId: event.eventId,
          eventType: event.eventType,
          providerReference: event.providerReference,
          sequestreId: resolvedSequestreId,
          payloadHash: computePayloadSha256(params.rawBody),
          signatureStatus: "VALID",
          processingStatus: "PROCESSED",
          environmentMode: "sandbox",
          providerOccurredAt: new Date(event.occurredAtIso),
          settlementValueDate: event.settlementValueDateIso ?? null,
          attempts: 1,
          rawBody: params.rawBody,
          signatureHeader:
            params.signatureHeader || `token:${verified.authMethod}`,
          processedAt: new Date(),
        });
      }
    });

    return {
      alreadyProcessed: false,
      eventId: event.eventId,
      eventType: event.eventType,
    };
  }

  /**
   * Independent wallet-vs-ledger conservation check for a Lemonway-funded séquestre:
   * verifies that Lemonway's segregated escrow wallet balance matches the net
   * `SEQUESTRE_PRINCIPAL_OBLIGATION + DEFERRED_CLIENT_FEE_LIABILITY` in `CHART_V2`.
   */
  async auditLemonwayEscrowWalletInvariant(sequestreId: string): Promise<{
    sequestreId: string;
    escrowWalletId: string;
    walletBalanceCents: number;
    ledgerPrincipalObligationCents: number;
    ledgerDeferredClientFeeCents: number;
    ledgerHeldTotalCents: number;
    varianceCents: number;
    balanced: boolean;
  }> {
    const seq = (
      await this.db
        .select()
        .from(sequestres)
        .where(eq(sequestres.id, sequestreId))
        .limit(1)
    )[0];
    if (!seq) {
      throw new ValidationError(`Séquestre introuvable : ${sequestreId}`);
    }
    const escrowWalletId =
      seq.escrowWalletId ?? deriveLemonwayEscrowWalletId(seq.id);
    const lwAccount = await this.runtime.lemonwayClient.getAccount(escrowWalletId);
    const walletBalanceCents = lwAccount?.balance ?? 0;

    const entries = await this.db
      .select()
      .from(ledgerEntries)
      .where(eq(ledgerEntries.sequestreId, seq.id));

    const netCreditBalance = (code: string) =>
      entries
        .filter((e) => (e.accountCode as string) === code)
        .reduce(
          (acc, e) =>
            acc + (e.direction === "CREDIT" ? e.amountCents : -e.amountCents),
          0
        );

    const ledgerPrincipalObligationCents =
      netCreditBalance("SEQUESTRE_PRINCIPAL_LIABILITY") +
      netCreditBalance("SEQUESTRE_PRINCIPAL_OBLIGATION");
    const ledgerDeferredClientFeeCents = netCreditBalance(
      "DEFERRED_CLIENT_FEE_LIABILITY"
    );
    const ledgerHeldTotalCents =
      ledgerPrincipalObligationCents + ledgerDeferredClientFeeCents;
    const varianceCents = walletBalanceCents - ledgerHeldTotalCents;

    return {
      sequestreId: seq.id,
      escrowWalletId,
      walletBalanceCents,
      ledgerPrincipalObligationCents,
      ledgerDeferredClientFeeCents,
      ledgerHeldTotalCents,
      varianceCents,
      balanced: varianceCents === 0,
    };
  }
}
