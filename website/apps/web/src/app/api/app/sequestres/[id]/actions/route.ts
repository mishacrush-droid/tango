import { NextResponse } from "next/server";
import { z } from "zod";
import { AiKillSwitchActiveError } from "@tango/ai";
import {
  buildApiErrorResponse,
  enforceRateLimit,
  getCurrentUser,
  getInitializedService,
  getStage2Service,
  persistAndScanUploadedFiles,
} from "@/lib/server";

const sequestreActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("send_to_client"),
  }),
  z.object({
    action: z.literal("submit_deliverable"),
    milestoneId: z.string().min(1),
    message: z.string().min(2),
    isDraft: z.boolean().optional().default(false),
    checklistEvidence: z.array(
      z.object({
        criterion: z.string(),
        met: z.boolean(),
        evidenceNote: z.string(),
      })
    ),
    externalLinks: z
      .array(
        z.object({
          label: z.string().min(1),
          url: z.string().url(),
        })
      )
      .max(20)
      .optional()
      .default([]),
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
  z.object({
    action: z.literal("create_draft_invoice"),
    milestoneId: z.string().nullable().optional(),
    notes: z.string().optional(),
  }),
  z.object({
    action: z.literal("open_dispute"),
    milestoneId: z.string().min(1),
    reason: z.string().min(5),
  }),
  z.object({
    action: z.literal("run_contract_radar"),
    contractText: z.string().min(10),
    isBundledSample: z.boolean().default(true),
  }),
  z.object({
    action: z.literal("contract_radar_feedback"),
    aiActionId: z.string().min(1),
    feedback: z.enum(["USEFUL", "NOT_USEFUL", "DISMISSED"]),
  }),
  z.object({
    action: z.literal("generate_dunning_draft"),
    milestoneId: z.string().nullable().optional(),
    milestoneLabel: z.string().min(1),
    amountCents: z.number().int().positive(),
    dueDateIso: z.string().nullable().optional(),
    reminderStep: z.enum(["FUNDING_NUDGE", "RELANCE_AMIABLE", "RAPPEL_FERME"]),
    tone: z.enum(["WARM", "CALM_PROFESSIONAL", "FIRM"]),
    locale: z.enum(["fr", "en"]).default("fr"),
  }),
  z.object({
    action: z.literal("decide_dunning_draft"),
    aiActionId: z.string().min(1),
    decision: z.enum(["APPROVED", "EDITED", "REJECTED"]),
    editedSubject: z.string().optional(),
    editedBodyText: z.string().optional(),
  }),
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    enforceRateLimit("sequestre-actions", 60, 60_000);
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { ok: false, error: "Non authentifié / Unauthorized" },
        { status: 401 }
      );
    }

    const { id: sequestreId } = await context.params;
    const body: unknown = await request.json();
    const parsed = sequestreActionSchema.parse(body);

    const service = await getInitializedService();
    // Enforce object-level authorization first
    const detail = await service.getSequestreDetailForFreelancer({
      sequestreId,
      freelancerId: user.id,
    });

    if (parsed.action === "send_to_client") {
      const res = await service.sendSequestreToClient({
        sequestreId,
        freelancerId: user.id,
      });
      return NextResponse.json({
        ok: true,
        clientLinkPath: `/s/${res.rawClientToken}`,
        rawClientToken: res.rawClientToken,
        expiresAt: res.expiresAt.toISOString(),
      });
    }

    if (parsed.action === "submit_deliverable") {
      const storedFiles = await persistAndScanUploadedFiles({
        namespace: "deliverables",
        sequestreId,
        uploadedByActorId: user.id,
        uploadedFiles: parsed.uploadedFiles,
      });

      const res = await service.submitDeliverable({
        sequestreId,
        milestoneId: parsed.milestoneId,
        freelancerId: user.id,
        message: parsed.message,
        isDraft: parsed.isDraft,
        checklistEvidence: parsed.checklistEvidence,
        externalLinks: parsed.externalLinks,
        files: storedFiles,
      });

      return NextResponse.json({
        ok: true,
        ...res,
      });
    }

    if (parsed.action === "create_draft_invoice") {
      const invoice = await service.createDraftInvoice({
        freelancerId: user.id,
        sequestreId,
        milestoneId: parsed.milestoneId ?? null,
        notes: parsed.notes,
      });
      return NextResponse.json({
        ok: true,
        invoice,
      });
    }

    if (parsed.action === "open_dispute") {
      const disp = await service.openDispute({
        sequestreId,
        milestoneId: parsed.milestoneId,
        openedByRole: "FREELANCER",
        openedByName: user.displayName,
        reason: parsed.reason,
      });
      return NextResponse.json({
        ok: true,
        ...disp,
      });
    }

    if (parsed.action === "run_contract_radar") {
      const stage2 = await getStage2Service();
      const controls = await stage2.getPlatformControls();
      if (controls.aiKillSwitchActive || stage2.runtime.config.AI_KILL_SWITCH_ACTIVE) {
        throw new AiKillSwitchActiveError();
      }
      const radar = await service.runContractRadarJob({
        userId: user.id,
        sequestreId,
        contractText: parsed.contractText,
        isBundledSample: parsed.isBundledSample,
      });
      return NextResponse.json({
        ok: true,
        ...radar,
      });
    }

    if (parsed.action === "contract_radar_feedback") {
      await service.recordContractRadarFeedback({
        userId: user.id,
        aiActionId: parsed.aiActionId,
        feedback: parsed.feedback,
      });
      return NextResponse.json({ ok: true });
    }

    if (parsed.action === "generate_dunning_draft") {
      const stage2 = await getStage2Service();
      const controls = await stage2.getPlatformControls();
      if (controls.aiKillSwitchActive || stage2.runtime.config.AI_KILL_SWITCH_ACTIVE) {
        throw new AiKillSwitchActiveError();
      }
      const draft = await service.createDunningDraftJob({
        userId: user.id,
        sequestreId,
        milestoneId: parsed.milestoneId ?? null,
        freelancerName: user.displayName,
        clientName: detail.client?.name ?? "Client",
        clientCompany: detail.client?.companyName ?? "Société",
        projectTitle: detail.sequestre.title,
        milestoneLabel: parsed.milestoneLabel,
        amountCents: parsed.amountCents,
        currency: "EUR",
        dueDateIso: parsed.dueDateIso ?? null,
        reminderStep: parsed.reminderStep,
        tone: parsed.tone,
        locale: parsed.locale,
      });
      return NextResponse.json({
        ok: true,
        ...draft,
      });
    }

    if (parsed.action === "decide_dunning_draft") {
      const res = await service.decideAndSendDunningReminder({
        userId: user.id,
        aiActionId: parsed.aiActionId,
        decision: parsed.decision,
        editedSubject: parsed.editedSubject,
        editedBodyText: parsed.editedBodyText,
      });
      return NextResponse.json({
        ok: true,
        ...res,
      });
    }

    return NextResponse.json({ ok: false, error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    return buildApiErrorResponse(err, "Action failed");
  }
}
