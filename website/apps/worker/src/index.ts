import crypto from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { and, eq, inArray, lte } from "drizzle-orm";
import {
  composeRuntimeServices,
  getDb,
  outboxEvents,
  TangoApplicationService,
  TangoStage2ProductionService,
  type ComposedRuntimeServices,
  type TangoDb,
} from "@tango/db";

export const MAX_OUTBOX_ATTEMPTS = 3;
export const PRIMARY_WORKER_LEASE_KEY = "tango-primary-worker";

/**
 * Preserved Stage 1 + Stage 2 outbox processor.
 * Handles Stage 1 `psp_webhook.*` events and Stage 2 `payment_intent.dispatch` events
 * with bounded exponential backoff and dead-letter transition.
 */
export async function processPendingOutboxBatch(
  customDb?: TangoDb,
  stage2Service?: TangoStage2ProductionService
): Promise<{
  processedCount: number;
  failedCount: number;
  deadLetterCount: number;
}> {
  const db = customDb ?? stage2Service?.runtime.db ?? (await getDb());
  const service = new TangoApplicationService(db);

  const pending = await db
    .select()
    .from(outboxEvents)
    .where(
      and(
        inArray(outboxEvents.status, ["PENDING", "FAILED"]),
        lte(outboxEvents.nextAttemptAt, new Date())
      )
    );

  let processedCount = 0;
  let failedCount = 0;
  let deadLetterCount = 0;

  for (const evt of pending) {
    const nextAttempts = evt.attempts + 1;
    try {
      if (evt.eventType.startsWith("psp_webhook.")) {
        const rawBody = String(evt.payloadJson.rawBody ?? "");
        const signatureHeader = String(evt.payloadJson.signatureHeader ?? "");
        await service.processSignedPspWebhook({ rawBody, signatureHeader });
      } else if (evt.eventType === "payment_intent.dispatch" && stage2Service) {
        const intentId = String(evt.payloadJson.intentId ?? "");
        const payerEmail = String(evt.payloadJson.payerEmail ?? "client@example.fr");
        if (intentId) {
          await stage2Service.dispatchPendingPaymentIntent({
            intentId,
            payerEmail,
          });
          // dispatchPendingPaymentIntent updates outbox status directly
          processedCount += 1;
          continue;
        }
      }

      await db
        .update(outboxEvents)
        .set({
          status: "PROCESSED",
          attempts: nextAttempts,
          processedAt: new Date(),
          lastError: null,
        })
        .where(eq(outboxEvents.id, evt.id));

      processedCount += 1;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unknown worker error";
      const isDeadLetter = nextAttempts >= MAX_OUTBOX_ATTEMPTS;
      const backoffMs = Math.pow(2, nextAttempts) * 1000;

      await db
        .update(outboxEvents)
        .set({
          status: isDeadLetter ? "DEAD_LETTER" : "FAILED",
          attempts: nextAttempts,
          nextAttemptAt: new Date(Date.now() + backoffMs),
          lastError: msg,
        })
        .where(eq(outboxEvents.id, evt.id));

      if (isDeadLetter) {
        deadLetterCount += 1;
      } else {
        failedCount += 1;
      }
    }
  }

  return { processedCount, failedCount, deadLetterCount };
}

export async function runLeasedStage2WorkerCycle(params?: {
  runtime?: ComposedRuntimeServices;
  workerId?: string;
  leaseKey?: string;
}) {
  const runtime = params?.runtime ?? (await composeRuntimeServices());
  const stage2 = new TangoStage2ProductionService(runtime);
  const workerId = params?.workerId ?? `worker-${process.pid}`;
  const leaseKey = params?.leaseKey ?? PRIMARY_WORKER_LEASE_KEY;

  const lease = await stage2.acquireOrRenewWorkerLease({
    leaseKey,
    workerId,
    ttlMs: 30_000,
  });

  if (!lease.acquired) {
    runtime.observability.log({
      severity: "INFO",
      service: "worker",
      event: "worker.lease.standby",
      attributes: { leaseKey, workerId },
    });
    return {
      acquiredLease: false,
      fencingToken: lease.fencingToken,
      outbox: { processedCount: 0, failedCount: 0, deadLetterCount: 0 },
      unmatchedResolved: 0,
      aiJobsProcessed: 0,
      ledgerHealthy: true,
    };
  }

  await stage2.assertActiveFencingToken({
    leaseKey,
    workerId,
    fencingToken: lease.fencingToken,
  });

  const outbox = await processPendingOutboxBatch(runtime.db, stage2);
  const unmatched = await stage2.replayQuarantinedUnmatchedWebhooks();

  let aiJobsProcessed = 0;
  const controls = await stage2.getPlatformControls();
  if (!controls.aiKillSwitchActive && !runtime.config.AI_KILL_SWITCH_ACTIVE) {
    const aiBatch = await stage2.claimAndExecuteAiJobsBatch({
      leaseKey,
      workerId,
      fencingToken: lease.fencingToken,
    });
    aiJobsProcessed = aiBatch.processedCount;
  }

  const ledgerAudit = await stage2.runGlobalLedgerInvariantAudit();

  runtime.observability.log({
    severity: ledgerAudit.healthy ? "INFO" : "CRITICAL",
    service: "worker",
    event: "worker.cycle.completed",
    attributes: {
      workerId,
      fencingToken: lease.fencingToken,
      outboxProcessed: outbox.processedCount,
      outboxDeadLetter: outbox.deadLetterCount,
      unmatchedResolved: unmatched.resolvedCount,
      aiJobsProcessed,
      ledgerHealthy: ledgerAudit.healthy,
    },
  });

  return {
    acquiredLease: true,
    fencingToken: lease.fencingToken,
    outbox,
    unmatchedResolved: unmatched.resolvedCount,
    aiJobsProcessed,
    ledgerHealthy: ledgerAudit.healthy,
  };
}

async function runCli() {
  const runOnce = process.argv.includes("--once") || !process.argv.includes("--daemon");
  const workerId = `worker-${process.pid}-${crypto.randomUUID().slice(0, 8)}`;
  const runtime = await composeRuntimeServices();
  const stage2 = new TangoStage2ProductionService(runtime);

  let shuttingDown = false;
  const handleShutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    runtime.observability.log({
      severity: "INFO",
      service: "worker",
      event: "worker.draining",
      attributes: { signal, workerId },
    });
    await stage2.drainWorkerLease({
      leaseKey: PRIMARY_WORKER_LEASE_KEY,
      workerId,
    });
  };

  process.on("SIGTERM", () => {
    void handleShutdown("SIGTERM");
  });
  process.on("SIGINT", () => {
    void handleShutdown("SIGINT");
  });

  if (runOnce) {
    const cycle = await runLeasedStage2WorkerCycle({ runtime, workerId });
    await stage2.drainWorkerLease({
      leaseKey: PRIMARY_WORKER_LEASE_KEY,
      workerId,
    });
    console.log(
      `[tango-worker] Lease=${String(cycle.acquiredLease)} Fence=${cycle.fencingToken} Outbox=${cycle.outbox.processedCount} UnmatchedResolved=${cycle.unmatchedResolved} AiJobs=${cycle.aiJobsProcessed} LedgerHealthy=${String(cycle.ledgerHealthy)}`
    );
    return;
  }

  while (!shuttingDown) {
    await runLeasedStage2WorkerCycle({ runtime, workerId });
    await new Promise((resolve) => setTimeout(resolve, 5_000));
  }
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
const isDirectCliExecution =
  Boolean(invokedPath) &&
  (import.meta.url === pathToFileURL(invokedPath).href ||
    invokedPath.endsWith("apps/worker/src/index.ts") ||
    invokedPath.endsWith("apps\\worker\\src\\index.ts") ||
    invokedPath.endsWith("apps/worker/dist/index.mjs") ||
    invokedPath.endsWith("apps\\worker\\dist\\index.mjs"));

if (isDirectCliExecution) {
  runCli().catch((err) => {
    console.error("[tango-worker] Fatal error:", err);
    process.exit(1);
  });
}
