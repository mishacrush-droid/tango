import { NextResponse } from "next/server";
import { z } from "zod";
import { getComposedRuntime, getStage2Service } from "@/lib/server";

const hostedActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("complete_webkit_3ds"),
    webKitToken: z.string().min(4),
    outcome: z.enum([
      "SUCCESS_FRICTIONLESS",
      "SUCCESS_CHALLENGE_3DS",
      "DECLINED_3DS",
      "CANCELLED",
    ]),
  }),
  z.object({
    action: z.literal("complete_hosted_onboarding"),
    onboardingId: z.string().min(4),
    selectedIbanProfile: z
      .enum(["BNP_FR_0189", "QONTO_FR_4421", "SG_FR_7732"])
      .default("BNP_FR_0189"),
    outcome: z.enum(["VERIFIED", "PENDING", "REJECTED"]).default("VERIFIED"),
  }),
]);

const SYNTHETIC_RIB_PROFILES: Record<
  "BNP_FR_0189" | "QONTO_FR_4421" | "SG_FR_7732",
  { iban: string; bic: string }
> = {
  BNP_FR_0189: {
    iban: "FR7630004000031234567890189",
    bic: "BNPAFRPPXXX",
  },
  QONTO_FR_4421: {
    iban: "FR7616958000018877665544421",
    bic: "QNTOFRP1XXX",
  },
  SG_FR_7732: {
    iban: "FR7630003030009988776657732",
    bic: "SOGEFRPPXXX",
  },
};

async function forwardToEmulator(
  request: Request,
  context: { params: Promise<{ slug: string[] }> }
): Promise<Response> {
  const runtime = await getComposedRuntime();
  if (!runtime.config.LEMONWAY_USE_LOCAL_EMULATOR) {
    return NextResponse.json(
      { error: "Local Lemonway Sandbox emulator is disabled" },
      { status: 404 }
    );
  }

  const { slug } = await context.params;
  const joined = slug.join("/");

  if (joined === "hosted-action" && request.method === "POST") {
    try {
      const json: unknown = await request.json();
      const parsed = hostedActionSchema.parse(json);
      const stage2 = await getStage2Service();

      if (parsed.action === "complete_webkit_3ds") {
        const completed =
          await runtime.lemonwayEmulator.completeWebKit3dsCheckout({
            webKitToken: parsed.webKitToken,
            outcome: parsed.outcome,
            webhookSecret: runtime.config.PSP_WEBHOOK_SECRET,
          });
        await stage2.ingestLemonwaySandboxWebhook({
          rawBody: completed.webhook.rawBody,
          signatureHeader: completed.webhook.signatureHeader,
        });
        return NextResponse.json({
          ok: true,
          status: completed.session.status,
          redirectUrl: completed.redirectUrl,
        });
      }

      const profile = SYNTHETIC_RIB_PROFILES[parsed.selectedIbanProfile];
      const completed =
        await runtime.lemonwayEmulator.completeHostedOnboarding({
          onboardingId: parsed.onboardingId,
          rawTestIban: profile.iban,
          bic: profile.bic,
          outcome: parsed.outcome,
          webhookSecret: runtime.config.PSP_WEBHOOK_SECRET,
        });
      await stage2.ingestLemonwaySandboxWebhook({
        rawBody: completed.webhook.rawBody,
        signatureHeader: completed.webhook.signatureHeader,
      });

      return NextResponse.json({
        ok: true,
        status: completed.onboarding.status,
        maskedIban: completed.maskedIban,
        returnUrl: completed.returnUrl,
      });
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : "Lemonway hosted action failed",
        },
        { status: 400 }
      );
    }
  }

  const method = request.method.toUpperCase();
  const bodyText =
    method === "GET" || method === "HEAD" ? undefined : await request.text();

  return runtime.lemonwayEmulator.handleFetch(request.url, {
    method,
    headers: request.headers,
    body: bodyText,
  });
}

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string[] }> }
) {
  return forwardToEmulator(request, context);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string[] }> }
) {
  return forwardToEmulator(request, context);
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ slug: string[] }> }
) {
  return forwardToEmulator(request, context);
}
