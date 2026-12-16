import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildApiErrorResponse,
  getCurrentUser,
  getInitializedService,
} from "@/lib/server";

const milestoneInputSchema = z.object({
  label: z.string().min(2),
  description: z.string().min(2),
  amountCents: z.number().int().positive(),
  dueRule: z.string().min(1),
  dueDate: z.string().nullable().optional().default(null),
  acceptanceCriteria: z.array(z.string().min(1)).min(1),
});

const createOrReviseSequestreSchema = z.object({
  sequestreId: z.string().optional(),
  clientId: z.string().min(1),
  title: z.string().min(3),
  description: z.string().min(3),
  deliverableScope: z.string().min(3),
  totalAmountCents: z.number().int().positive(),
  fundingMode: z.enum(["ACOMPTE_30", "FULL_AMOUNT"]),
  depositBps: z.number().int().min(100).max(10000).optional(),
  feeBearer: z.enum(["FREELANCER", "CLIENT", "SPLIT_50_50"]),
  milestones: z.array(milestoneInputSchema).min(1),
});

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { ok: false, error: "Non authentifié / Unauthorized" },
        { status: 401 }
      );
    }

    const body: unknown = await request.json();
    const parsed = createOrReviseSequestreSchema.parse(body);
    const service = await getInitializedService();

    if (parsed.sequestreId) {
      const revised = await service.reviseSequestreAgreement({
        sequestreId: parsed.sequestreId,
        freelancerId: user.id,
        title: parsed.title,
        description: parsed.description,
        deliverableScope: parsed.deliverableScope,
        totalAmountCents: parsed.totalAmountCents,
        fundingMode: parsed.fundingMode,
        depositBps: parsed.depositBps,
        feeBearer: parsed.feeBearer,
        milestones: parsed.milestones,
      });

      return NextResponse.json({
        ok: true,
        sequestreId: parsed.sequestreId,
        ...revised,
      });
    }

    const created = await service.createSequestre({
      freelancerId: user.id,
      clientId: parsed.clientId,
      title: parsed.title,
      description: parsed.description,
      deliverableScope: parsed.deliverableScope,
      totalAmountCents: parsed.totalAmountCents,
      fundingMode: parsed.fundingMode,
      depositBps: parsed.depositBps,
      feeBearer: parsed.feeBearer,
      milestones: parsed.milestones,
    });

    return NextResponse.json({
      ok: true,
      ...created,
    });
  } catch (err) {
    return buildApiErrorResponse(err, "Failed to save séquestre");
  }
}
