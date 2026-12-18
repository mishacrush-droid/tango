import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildApiErrorResponse,
  getCurrentUser,
  getInitializedService,
  getStage2Service,
} from "@/lib/server";

const lemonwayActionSchema = z.object({
  action: z.enum(["start_lemonway_onboarding", "sync_lemonway_kyc"]),
  displayName: z.string().trim().min(2).optional(),
  businessName: z.string().optional(),
  siret: z.string().optional(),
  address: z.string().optional(),
});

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
    const lwParsed = lemonwayActionSchema.safeParse(body);
    if (lwParsed.success) {
      const service = await getInitializedService();
      const stage2 = await getStage2Service();

      if (lwParsed.data.displayName) {
        await service.updateFreelancerProfileAndKyc({
          userId: user.id,
          displayName: lwParsed.data.displayName,
          businessName: lwParsed.data.businessName ?? user.businessName,
          siret: lwParsed.data.siret ?? user.siret,
          address: lwParsed.data.address ?? user.address,
        });
      }

      if (lwParsed.data.action === "start_lemonway_onboarding") {
        const started = await stage2.startFreelancerLemonwayOnboarding({
          userId: user.id,
        });
        return NextResponse.json({
          ok: true,
          ...started,
        });
      }

      const synced = await stage2.syncFreelancerLemonwayKyc({
        userId: user.id,
      });
      return NextResponse.json({
        ok: true,
        ...synced,
      });
    }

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
