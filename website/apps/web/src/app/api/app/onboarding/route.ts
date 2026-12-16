import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildApiErrorResponse,
  getCurrentUser,
  getInitializedService,
} from "@/lib/server";

const onboardingSchema = z
  .object({
    displayName: z.string().trim().min(2),
    businessName: z.string().optional(),
    siret: z.string().optional(),
    address: z.string().optional(),
    locale: z.enum(["fr", "en"]).optional(),
    emailNotificationsEnabled: z.boolean().optional(),
    simulateKycStatus: z
      .enum(["NOT_STARTED", "PENDING", "VERIFIED", "REJECTED"])
      .optional(),
  })
  .superRefine((val, ctx) => {
    if (val.simulateKycStatus !== undefined) {
      if ((val.businessName ?? "").trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["businessName"],
          message: "Raison sociale requise (min. 2 caractères)",
        });
      }
      if ((val.siret ?? "").trim().length < 5) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["siret"],
          message: "SIRET requis (min. 5 caractères)",
        });
      }
      if ((val.address ?? "").trim().length < 5) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["address"],
          message: "Adresse professionnelle requise (min. 5 caractères)",
        });
      }
    }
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
    const parsed = onboardingSchema.parse(body);

    const service = await getInitializedService();
    const updated = await service.updateFreelancerProfileAndKyc({
      userId: user.id,
      displayName: parsed.displayName,
      businessName: parsed.businessName ?? user.businessName,
      siret: parsed.siret ?? user.siret,
      address: parsed.address ?? user.address,
      locale: parsed.locale,
      emailNotificationsEnabled: parsed.emailNotificationsEnabled,
      simulateKycStatus: parsed.simulateKycStatus,
    });

    return NextResponse.json({
      ok: true,
      user: updated,
    });
  } catch (err) {
    return buildApiErrorResponse(err, "Failed to update profile");
  }
}
