import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import {
  hashToken,
  outboxEvents,
  sessions,
  staffMfaCredentials,
  webhookInbox,
} from "@tango/db";
import {
  buildApiErrorResponse,
  getCurrentUser,
  getInitializedService,
  getRawSessionToken,
  getStage2Service,
} from "@/lib/server";

export const dynamic = "force-dynamic";

const opsActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("resolve_dispute"),
    disputeId: z.string().min(1),
    outcome: z.enum([
      "RESUME_DELIVERY",
      "RELEASE_PRINCIPAL",
      "REFUND_ALL",
      "SPLIT_REFUND_RELEASE",
      "CLOSE_WITHOUT_MOVEMENT",
    ]),
    explanation: z.string().min(5),
    releaseAmountCents: z.number().int().nonnegative().optional(),
    refundAmountCents: z.number().int().nonnegative().optional(),
    moveToChangesRequested: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("update_dispute_note"),
    disputeId: z.string().min(1),
    nextStatus: z
      .enum(["OPENED", "UNDER_REVIEW", "AWAITING_INFO", "RESOLVED", "CLOSED"])
      .optional(),
    internalNote: z.string().optional(),
  }),
  z.object({
    action: z.literal("retry_instruction"),
    instructionId: z.string().min(1),
  }),
  z.object({
    action: z.literal("replay_webhook_inbox"),
    inboxId: z.string().min(1),
  }),
  z.object({
    action: z.literal("retry_outbox_event"),
    outboxId: z.string().min(1),
  }),
  // Stage 2 Commercial Operations Actions
  z.object({
    action: z.literal("step_up_webauthn_demo"),
  }),
  z.object({
    action: z.literal("toggle_emergency_stop"),
    active: z.boolean(),
    reason: z.string().min(5),
    confirmed: z.boolean().optional(), // Ignored — server verifies MFA step-up freshness!
  }),
  z.object({
    action: z.literal("toggle_ai_kill_switch"),
    active: z.boolean(),
    reason: z.string().min(5),
  }),
  z.object({
    action: z.literal("run_demo_settlement_reconciliation"),
    injectVariance: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("recheck_freelancer_kyc"),
    userId: z.string().min(1),
  }),
  z.object({
    action: z.literal("replay_unmatched_webhooks"),
  }),
]);

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "OPS" || user.isSandbox) {
      return NextResponse.json(
        { ok: false, error: "Staff OPS authentication required" },
        { status: 403 }
      );
    }
    const url = new URL(request.url);
    const parsedLimit = Number.parseInt(url.searchParams.get("limit") ?? "25", 10);
    const parsedOffset = Number.parseInt(url.searchParams.get("offset") ?? "0", 10);
    const limit = Number.isFinite(parsedLimit)
      ? Math.min(100, Math.max(1, parsedLimit))
      : 25;
    const offset = Number.isFinite(parsedOffset) ? Math.max(0, parsedOffset) : 0;
    const stage2 = await getStage2Service();
    const queues = await stage2.getPaginatedStage2OpsQueues({ limit, offset });
    return NextResponse.json(
      { ok: true, ...queues },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return buildApiErrorResponse(err, "Failed to load ops queues");
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "OPS" || user.isSandbox) {
      return NextResponse.json(
        { ok: false, error: "Accès réservé à l'équipe Opérations / Staff only" },
        { status: 403 }
      );
    }

    const body: unknown = await request.json();
    const parsed = opsActionSchema.parse(body);
    const service = await getInitializedService();
    const stage2 = await getStage2Service();
    const rawSessionToken = await getRawSessionToken();

    if (parsed.action === "resolve_dispute") {
      const res = await service.resolveDisputeByOps({
        opsUserId: user.id,
        disputeId: parsed.disputeId,
        outcome: parsed.outcome,
        explanation: parsed.explanation,
        releaseAmountCents: parsed.releaseAmountCents,
        refundAmountCents: parsed.refundAmountCents,
        moveToChangesRequested: parsed.moveToChangesRequested,
      });
      return NextResponse.json({ ok: true, ...res });
    }

    if (parsed.action === "update_dispute_note") {
      await service.addOpsDisputeNoteOrStatusTransition({
        opsUserId: user.id,
        disputeId: parsed.disputeId,
        nextStatus: parsed.nextStatus,
        internalNote: parsed.internalNote,
      });
      return NextResponse.json({ ok: true });
    }

    if (parsed.action === "retry_instruction") {
      await service.retryPspInstructionByOps({
        opsUserId: user.id,
        instructionId: parsed.instructionId,
      });
      return NextResponse.json({ ok: true });
    }

    if (parsed.action === "replay_webhook_inbox") {
      const [inbox] = await service.db
        .select()
        .from(webhookInbox)
        .where(eq(webhookInbox.id, parsed.inboxId));
      if (!inbox) {
        return NextResponse.json(
          { ok: false, error: "Entrée webhook introuvable" },
          { status: 404 }
        );
      }
      const res = await service.processSignedPspWebhook({
        rawBody: inbox.rawBody,
        signatureHeader: inbox.signatureHeader,
      });
      return NextResponse.json({ ok: true, ...res });
    }

    if (parsed.action === "retry_outbox_event") {
      const [evt] = await service.db
        .select()
        .from(outboxEvents)
        .where(eq(outboxEvents.id, parsed.outboxId));
      if (!evt) {
        return NextResponse.json(
          { ok: false, error: "Événement outbox introuvable" },
          { status: 404 }
        );
      }
      if (evt.eventType.startsWith("psp_webhook.")) {
        await service.processSignedPspWebhook({
          rawBody: String(evt.payloadJson.rawBody ?? ""),
          signatureHeader: String(evt.payloadJson.signatureHeader ?? ""),
        });
      } else if (evt.eventType === "payment_intent.dispatch") {
        const intentId = String(evt.payloadJson.intentId ?? "");
        const payerEmail = String(
          evt.payloadJson.payerEmail ?? "client@example.fr"
        );
        if (intentId) {
          await stage2.dispatchPendingPaymentIntent({ intentId, payerEmail });
          return NextResponse.json({ ok: true });
        }
      }
      await service.db
        .update(outboxEvents)
        .set({
          status: "PROCESSED",
          attempts: evt.attempts + 1,
          processedAt: new Date(),
          lastError: null,
        })
        .where(eq(outboxEvents.id, evt.id));

      return NextResponse.json({ ok: true });
    }

    if (!rawSessionToken) {
      return NextResponse.json(
        { ok: false, error: "Missing staff session cookie" },
        { status: 403 }
      );
    }

    if (parsed.action === "step_up_webauthn_demo") {
      if (stage2.runtime.capabilities.paymentsMode !== "simulated") {
        return NextResponse.json(
          { ok: false, error: "Demo WebAuthn helper is disabled outside simulated mode" },
          { status: 403 }
        );
      }
      const credId = `webauthn_passkey_${user.id}`;
      const pubKey = `spki_demo_passkey_key_${user.id}`;
      const existingCred = await service.db
        .select()
        .from(staffMfaCredentials)
        .where(eq(staffMfaCredentials.credentialId, credId))
        .limit(1);
      if (!existingCred[0]) {
        await stage2.enrollStaffWebAuthnCredential({
          userId: user.id,
          credentialId: credId,
          publicKeySpki: pubKey,
          label: "YubiKey / Passkey Staff Démo",
        });
      }
      const sessRows = await service.db
        .select()
        .from(sessions)
        .where(eq(sessions.tokenHash, hashToken(rawSessionToken)))
        .limit(1);
      const sess = sessRows[0];
      if (!sess) {
        return NextResponse.json(
          { ok: false, error: "Invalid or expired staff session" },
          { status: 403 }
        );
      }
      const proof = crypto
        .createHmac("sha256", pubKey)
        .update(`${credId}:${sess.id}`)
        .digest("hex");

      const upgradedCtx = await stage2.verifyStaffStepUpChallenge({
        rawSessionToken,
        method: "WEBAUTHN_ASSERTION",
        credentialId: credId,
        authenticatorAssertionProof: proof,
      });

      return NextResponse.json({
        ok: true,
        authStrength: upgradedCtx.authStrength,
        mfaVerifiedAtMs: upgradedCtx.mfaVerifiedAtMs,
      });
    }

    const actorCtx = await stage2.resolveActorAuthContext({ rawSessionToken });

    if (parsed.action === "toggle_emergency_stop") {
      const updated = await stage2.setEmergencyStop({
        actorCtx,
        active: parsed.active,
        reason: parsed.reason,
      });
      return NextResponse.json({
        ok: true,
        emergencyStopActive: updated.emergencyStopActive,
      });
    }

    if (parsed.action === "toggle_ai_kill_switch") {
      const updated = await stage2.setAiKillSwitch({
        actorCtx,
        active: parsed.active,
        reason: parsed.reason,
      });
      return NextResponse.json({
        ok: true,
        aiKillSwitchActive: updated.aiKillSwitchActive,
      });
    }

    if (parsed.action === "run_demo_settlement_reconciliation") {
      const lines = parsed.injectVariance
        ? [
            {
              lineId: `line_var_${Date.now()}`,
              providerReference: "sim_unmatched_settlement_ref",
              sequestreId: null,
              movementType: "FUNDING" as const,
              grossAmountCents: 125_000,
              pspFeeCents: 0,
              netAmountCents: 125_000,
              currency: "EUR" as const,
              valueDateIso: new Date().toISOString().slice(0, 10),
            },
          ]
        : [];
      const run = await stage2.importSettlementReportAndReconcile({
        actorCtx,
        sourceProvider: "simulated-settlement-statement",
        periodStartIso: "2026-11-01",
        periodEndIso: "2026-11-12",
        reportLines: lines,
        scopedSequestreIds: ["non-existent-empty-scope"],
      });
      return NextResponse.json({ ok: true, ...run });
    }

    if (parsed.action === "recheck_freelancer_kyc") {
      const kyc = await stage2.recheckFreelancerKycCapabilities(parsed.userId);
      return NextResponse.json({ ok: true, ...kyc });
    }

    if (parsed.action === "replay_unmatched_webhooks") {
      const res = await stage2.replayQuarantinedUnmatchedWebhooks();
      return NextResponse.json({ ok: true, ...res });
    }

    return NextResponse.json({ ok: false, error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    return buildApiErrorResponse(err, "Operations action failed");
  }
}
