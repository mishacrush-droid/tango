import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { z } from "zod";
import { EmergencyStopBlockedError, getConfig } from "@tango/config";
import { AiKillSwitchActiveError, PrivacyGateBlockedError } from "@tango/ai";
import { StepUpAuthenticationRequiredError } from "@tango/domain";
import { DecisionBlockedProviderError } from "@tango/payments";
import {
  inspectBytesForMalwareAndCdr,
  StorageQuarantineBlockedError,
  type EvidenceStorageNamespace,
  type StoredFileMetadata,
} from "@tango/storage";
import {
  AuthorizationError,
  composeRuntimeServices,
  getDb,
  resetAndSeedDemoDatabase,
  storedEvidenceObjects,
  TangoApplicationService,
  TangoStage2ProductionService,
  users,
  type ComposedRuntimeServices,
} from "@tango/db";

export const SESSION_COOKIE_NAME = "tango_session";

export class RateLimitExceededError extends Error {
  constructor(
    message = "Trop de requêtes, veuillez patienter / Too many requests"
  ) {
    super(message);
    this.name = "RateLimitExceededError";
  }
}

declare global {
  // eslint-disable-next-line no-var
  var __tangoInitialSeedDone: boolean | undefined;
  // eslint-disable-next-line no-var
  var __tangoSeedPromise: Promise<void> | undefined;
  // eslint-disable-next-line no-var
  var __tangoRuntimeInstance: ComposedRuntimeServices | undefined;
  // eslint-disable-next-line no-var
  var __tangoRateLimitBuckets: Map<string, { count: number; resetAt: number }> | undefined;
}

export async function getComposedRuntime(): Promise<ComposedRuntimeServices> {
  if (!globalThis.__tangoRuntimeInstance) {
    const db = await getDb();
    globalThis.__tangoRuntimeInstance = await composeRuntimeServices({ db });
  }
  return globalThis.__tangoRuntimeInstance;
}

export async function getInitializedService(): Promise<TangoApplicationService> {
  const runtime = await getComposedRuntime();
  const db = runtime.db;
  const cfg = getConfig();

  if (cfg.TANGO_DEMO_MODE && !globalThis.__tangoInitialSeedDone) {
    if (!globalThis.__tangoSeedPromise) {
      globalThis.__tangoSeedPromise = (async () => {
        const existingUsers = await db.select().from(users);
        if (existingUsers.length === 0) {
          await resetAndSeedDemoDatabase(db);
        }
        globalThis.__tangoInitialSeedDone = true;
      })().catch((err) => {
        globalThis.__tangoSeedPromise = undefined;
        throw err;
      });
    }
    await globalThis.__tangoSeedPromise;
  }

  return new TangoApplicationService(db);
}

export async function getStage2Service(): Promise<TangoStage2ProductionService> {
  await getInitializedService();
  const runtime = await getComposedRuntime();
  return new TangoStage2ProductionService(runtime);
}

export async function getRawSessionToken(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
}

export async function getCurrentUser() {
  const rawToken = await getRawSessionToken();
  if (!rawToken) return null;
  const service = await getInitializedService();
  return service.getUserBySessionToken(rawToken);
}

export async function requireFreelancerUser() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

export async function requireOpsUser() {
  const user = await getCurrentUser();
  if (!user || user.role !== "OPS" || user.isSandbox) {
    redirect("/login?ops=1");
  }
  return user;
}

export const getDomainService = getInitializedService;
export const requireCurrentUser = requireFreelancerUser;

/**
 * Extracts client IP respecting `TRUSTED_PROXY_COUNT` so untrusted spoofed
 * `X-Forwarded-For` headers are ignored when `TRUSTED_PROXY_COUNT === 0`.
 */
export function extractTrustedClientIp(request: Request): string {
  const cfg = getConfig();
  if (cfg.TRUSTED_PROXY_COUNT <= 0) {
    return "direct-unproxied";
  }
  const forwarded = request.headers.get("x-forwarded-for");
  if (!forwarded) {
    return "direct-unproxied";
  }
  const hops = forwarded
    .split(",")
    .map((ip) => ip.trim())
    .filter(Boolean);
  if (hops.length === 0) {
    return "direct-unproxied";
  }
  const trustedIndex = Math.max(0, hops.length - cfg.TRUSTED_PROXY_COUNT);
  return hops[trustedIndex] ?? "direct-unproxied";
}

export async function enforceDistributedRateLimit(
  bucketKey: string,
  maxRequests = 40,
  windowMs = 60_000
): Promise<void> {
  const runtime = await getComposedRuntime();
  const res = await runtime.rateLimiter.consume({
    bucketKey,
    maxRequests,
    windowMs,
  });
  if (!res.allowed) {
    throw new RateLimitExceededError();
  }
}

export function enforceRateLimit(
  bucketKey: string,
  maxRequests = 40,
  windowMs = 60_000
): void {
  if (!globalThis.__tangoRateLimitBuckets) {
    globalThis.__tangoRateLimitBuckets = new Map();
  }
  const now = Date.now();
  const entry = globalThis.__tangoRateLimitBuckets.get(bucketKey);
  if (!entry || entry.resetAt <= now) {
    globalThis.__tangoRateLimitBuckets.set(bucketKey, {
      count: 1,
      resetAt: now + windowMs,
    });
    return;
  }
  entry.count += 1;
  if (entry.count > maxRequests) {
    throw new RateLimitExceededError();
  }
}

export function formatApiErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof z.ZodError) {
    const details = err.issues
      .map((issue) =>
        issue.path.length > 0
          ? `${issue.path.join(".")}: ${issue.message}`
          : issue.message
      )
      .join(" · ");
    return details
      ? `Données invalides / Validation failed (${details})`
      : fallback;
  }
  if (err instanceof SyntaxError) {
    return "Corps de requête JSON invalide / Invalid JSON request body";
  }
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }
  return fallback;
}

export function resolveApiErrorStatus(
  err: unknown,
  defaultStatus = 400
): number {
  if (err instanceof RateLimitExceededError) {
    return 429;
  }
  if (
    err instanceof AuthorizationError ||
    err instanceof StepUpAuthenticationRequiredError ||
    err instanceof EmergencyStopBlockedError ||
    err instanceof AiKillSwitchActiveError ||
    err instanceof PrivacyGateBlockedError ||
    err instanceof DecisionBlockedProviderError ||
    err instanceof StorageQuarantineBlockedError
  ) {
    return 403;
  }
  return defaultStatus;
}

export function buildApiErrorResponse(
  err: unknown,
  fallbackMessage: string,
  defaultStatus = 400
): NextResponse {
  const status = resolveApiErrorStatus(err, defaultStatus);
  const error = formatApiErrorMessage(err, fallbackMessage);
  return NextResponse.json(
    { ok: false, error },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        ...(status === 429 ? { "Retry-After": "60" } : {}),
      },
    }
  );
}

/**
 * Validates, scans for malware/CDR, persists to configured private storage,
 * and records clean Stage 2 `stored_evidence_objects` audit entries.
 */
export async function persistAndScanUploadedFiles(params: {
  namespace: EvidenceStorageNamespace;
  sequestreId: string;
  uploadedByActorId: string;
  uploadedFiles: ReadonlyArray<{
    filename: string;
    mimeType: string;
    contentBase64: string;
  }>;
}): Promise<StoredFileMetadata[]> {
  if (params.uploadedFiles.length === 0) {
    return [];
  }
  const runtime = await getComposedRuntime();
  const stored: StoredFileMetadata[] = [];

  for (const f of params.uploadedFiles) {
    const cleanedBase64 = f.contentBase64.replace(/^data:[^;]+;base64,/, "").trim();
    const content = Buffer.from(cleanedBase64, "base64");
    const scan = inspectBytesForMalwareAndCdr(content, f.mimeType);
    if (scan.status !== "CLEAN") {
      throw new StorageQuarantineBlockedError(
        f.filename,
        "REJECTED",
        scan.verdict
      );
    }

    const meta = runtime.storageProvider.putFile({
      namespace: params.namespace,
      originalFilename: f.filename,
      mimeType: f.mimeType,
      content,
    });

    await runtime.db
      .insert(storedEvidenceObjects)
      .values({
        storageKey: meta.storageKey,
        sequestreId: params.sequestreId,
        uploadedByActorId: params.uploadedByActorId,
        namespace: params.namespace,
        originalFilename: meta.originalFilename,
        mimeType: meta.mimeType,
        sizeBytes: meta.sizeBytes,
        expectedSha256: meta.sha256,
        etagVersion: meta.etagVersion ?? `v1-${meta.sha256.slice(0, 16)}`,
        quarantineStatus: "CLEAN",
        scannerVerdict: scan.verdict,
        legalHold: false,
        scannedAt: new Date(scan.scannedAtIso),
      })
      .onConflictDoNothing();

    stored.push({
      ...meta,
      quarantineStatus: "CLEAN",
      scannerVerdict: scan.verdict,
    });
  }

  return stored;
}
