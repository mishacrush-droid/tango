import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildApiErrorResponse,
  enforceRateLimit,
  getInitializedService,
} from "@/lib/server";

const pilotSchema = z.object({
  fullName: z.string().trim().min(2),
  email: z.string().trim().email(),
  activitySector: z.string().trim().min(2),
  annualBillingBand: z.string().trim().min(2),
  intendedProjectSummary: z.string().trim().min(5),
  consentGiven: z.boolean(),
  acquisitionSource: z.string().trim().default("direct"),
  locale: z.enum(["fr", "en"]).default("fr"),
});

export async function POST(request: Request) {
  try {
    enforceRateLimit("pilot-signup", 25, 60_000);
    const body: unknown = await request.json();
    const parsed = pilotSchema.parse(body);

    const service = await getInitializedService();
    const result = await service.createPilotSignup(parsed);

    return NextResponse.json({
      ok: true,
      signupId: result.signupId,
    });
  } catch (err) {
    return buildApiErrorResponse(err, "Invalid pilot request");
  }
}
