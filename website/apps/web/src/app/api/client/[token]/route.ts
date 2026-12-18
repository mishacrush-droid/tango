import { NextResponse } from "next/server";
import { z } from "zod";
import { desc, eq } from "drizzle-orm";
import { EmergencyStopBlockedError } from "@tango/config";
import { webhookInbox } from "@tango/db";
import {
  buildApiErrorResponse,
  enforceRateLimit,
  extractTrustedClientIp,
  getInitializedService,
  getStage2Service,
  persistAndScanUploadedFiles,
} from "@/lib/server";

export const dynamic = "force-dynamic";

const clientActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("accept_agreement"),
    versionNumber: z.number().int().positive(),
    acceptedByName: z.string().min(2),
    acceptedByEmail: z.string().email(),
    explicitConsentChecked: z.boolean(),
    locale: z.enum(["fr", "en"]).default("fr"),
  }),
  z.object({
    action: z.literal("simulate_funding"),
    scenario: z.enum([
      "CARD_SUCCESS",
      "CARD_FAILURE",
      "SEPA_PENDING",
      "SEPA_PENDING_THEN_SUCCESS",
      "SEPA_FAILURE",
      "EXPIRED_SESSION",
    ]),
  }),
  z.object({
    action: z.literal("create_lemonway_funding"),
    rail: z.enum(["CARD_CB", "SEPA_CREDIT_TRANSFER"]),
    locale: z.enum(["fr", "en"]).default("fr"),
  }),
  z.object({
    action: z.literal("simulate_lemonway_wire_arrival"),
    intentId: z.string().min(1),
  }),
  z.object({
    action: z.literal("sync_lemonway_funding"),
    intentId: z.string().min(1),
  }),
  z.object({
    action: z.literal("replay_last_webhook"),
  }),
  z.object({
    action: z.literal("approve_milestone"),
    milestoneId: z.string().min(1),
  }),
  z.object({
    action: z.literal("request_changes"),
    milestoneId: z.string().min(1),
    reason: z.string().min(3),
  }),
  z.object({
    action: z.literal("open_dispute"),
    milestoneId: z.string().min(1),
    openedByName: z.string().min(2),
    reason: z.string().min(5),
    uploadedFiles: z
      .array(
        z.object({
          filename: z.string().min(1),
          mimeType: z.string().min(1),
          contentBase64: z.string().min(1),
        })
      )
      .max(10)
      .optional()
      .default([]),
  }),
]);

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const service = await getInitializedService();
    const detail = await service.getSequestreDetailForClientToken(token);

    const snapshotExport = {
      exportedAtIso: new Date().toISOString(),
      environment:
        detail.sequestre.environmentMode === "live"
          ? "Tango Séquestre"
          : "Tango Sandbox (Mode Test)",
      sequestreId: detail.sequestre.id,
      title: detail.sequestre.title,
      status: detail.sequestre.status,
      fundingProjection: detail.fundingProjection,
      acceptedVersion: detail.sequestre.acceptedVersion,
      versions: detail.versions,
      milestones: detail.milestones.map((m) => ({
        orderIndex: m.orderIndex,
        label: m.label,
        amountCents: m.amountCents,
        fundedCents: m.fundedCents,
        releasedCents: m.releasedCents,
        refundedCents: m.refundedCents,
        status: m.status,
      })),
      balances: detail.balances,
      eventSummary: detail.auditLogs.map((a) => ({
        occurredAt: a.createdAt,
        actorRole: a.actorRole,
        action: a.action,
        summaryFr: a.summaryFr,
        summaryEn: a.summaryEn,
      })),
    };

    return new NextResponse(JSON.stringify(snapshotExport, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="tango-agreement-snapshot-${detail.sequestre.id}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return buildApiErrorResponse(err, "Snapshot export failed");
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    enforceRateLimit("client-token-endpoint", 60, 60_000);
    const { token } = await context.params;
    const body: unknown = await request.json();
    const parsed = clientActionSchema.parse(body);

    const service = await getInitializedService();

    if (parsed.action === "accept_agreement") {
      const res = await service.acceptAgreementByClient({
        rawClientToken: token,
        versionNumber: parsed.versionNumber,
        acceptedByName: parsed.acceptedByName,
        acceptedByEmail: parsed.acceptedByEmail,
        explicitConsentChecked: parsed.explicitConsentChecked,
        locale: parsed.locale,
      });
      return NextResponse.json({ ok: true, ...res });
    }

    if (parsed.action === "simulate_funding") {
      const stage2 = await getStage2Service();
      const controls = await stage2.getPlatformControls();
      if (
        controls.emergencyStopActive ||
        stage2.runtime.config.EMERGENCY_STOP_ACTIVE
      ) {
        throw new EmergencyStopBlockedError("simulate_funding");
      }
      const res = await service.initiateClientFunding({
        rawClientToken: token,
        scenario: parsed.scenario,
      });
      return NextResponse.json({
        ok: true,
        paymentId: res.paymentId,
        providerReference: res.providerReference,
        amountCents: res.amountCents,
        fundingType: res.fundingType,
      });
    }

    if (parsed.action === "create_lemonway_funding") {
      const stage2 = await getStage2Service();
      const { sequestre, tokenRecord } = await service.verifyClientToken(token);
      const res = await stage2.initiateLemonwayClientFunding({
        sequestreId: sequestre.id,
        payerEmail: tokenRecord.scopedEmail,
        rail: parsed.rail,
        rawClientToken: token,
        locale: parsed.locale,
        psuIp: extractTrustedClientIp(request),
        psuUserAgent: request.headers.get("user-agent") ?? undefined,
      });
      return NextResponse.json({
        ok: true,
        ...res,
      });
    }

    if (parsed.action === "simulate_lemonway_wire_arrival") {
      const stage2 = await getStage2Service();
      await service.verifyClientToken(token);
      const res = await stage2.simulateLemonwayVirtualIbanArrival({
        intentId: parsed.intentId,
      });
      return NextResponse.json({
        ok: true,
        ...res,
      });
    }

    if (parsed.action === "sync_lemonway_funding") {
      const stage2 = await getStage2Service();
      await service.verifyClientToken(token);
      const res = await stage2.syncLemonwayFundingIntent({
        intentId: parsed.intentId,
      });
      return NextResponse.json({
        ok: true,
        ...res,
      });
    }

    if (parsed.action === "replay_last_webhook") {
      const { sequestre } = await service.verifyClientToken(token);
      const [lastWebhook] = await service.db
        .select()
        .from(webhookInbox)
        .where(eq(webhookInbox.sequestreId, sequestre.id))
        .orderBy(desc(webhookInbox.createdAt));

      if (!lastWebhook) {
        return NextResponse.json(
          { ok: false, error: "Aucun webhook précédent à rejouer" },
          { status: 400 }
        );
      }

      const replay = await service.processSignedPspWebhook({
        rawBody: lastWebhook.rawBody,
        signatureHeader: lastWebhook.signatureHeader,
      });
      return NextResponse.json({
        ok: true,
        duplicateIgnored: replay.alreadyProcessed,
        ...replay,
      });
    }

    if (parsed.action === "approve_milestone") {
      const stage2 = await getStage2Service();
      const controls = await stage2.getPlatformControls();
      if (
        controls.emergencyStopActive ||
        stage2.runtime.config.EMERGENCY_STOP_ACTIVE
      ) {
        throw new EmergencyStopBlockedError("approve_milestone");
      }
      const { sequestre } = await service.verifyClientToken(token);
      if (sequestre.escrowWalletId) {
        const lwRes = await stage2.approveMilestoneViaLemonway({
          sequestreId: sequestre.id,
          milestoneId: parsed.milestoneId,
        });
        return NextResponse.json({
          ok: true,
          instructionId: lwRes.instructionId,
          providerReference: lwRes.providerReference,
          lemonwayReleased: true,
          netFreelancerPayoutCents: lwRes.netFreelancerPayoutCents,
          platformFeeTtcCents: lwRes.platformFeeTtcCents,
        });
      }
      const res = await service.approveMilestoneByClient({
        rawClientToken: token,
        milestoneId: parsed.milestoneId,
      });
      return NextResponse.json({
        ok: true,
        instructionId: res.instructionId,
        providerReference: res.providerReference,
      });
    }

    if (parsed.action === "request_changes") {
      await service.requestMilestoneChangesByClient({
        rawClientToken: token,
        milestoneId: parsed.milestoneId,
        reason: parsed.reason,
      });
      return NextResponse.json({ ok: true });
    }

    if (parsed.action === "open_dispute") {
      const { sequestre, tokenRecord } = await service.verifyClientToken(token);
      const storedFiles = await persistAndScanUploadedFiles({
        namespace: "disputes",
        sequestreId: sequestre.id,
        uploadedByActorId: `client:${tokenRecord.id}`,
        uploadedFiles: parsed.uploadedFiles,
      });

      const res = await service.openDispute({
        sequestreId: sequestre.id,
        milestoneId: parsed.milestoneId,
        openedByRole: "CLIENT",
        openedByName: parsed.openedByName,
        reason: parsed.reason,
        evidenceFiles: storedFiles,
      });
      return NextResponse.json({ ok: true, ...res });
    }

    return NextResponse.json({ ok: false, error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    return buildApiErrorResponse(err, "Client action failed");
  }
}
