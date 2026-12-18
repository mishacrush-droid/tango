import { NextResponse } from "next/server";
import { AuthorizationError } from "@tango/db";
import {
  enforceDistributedRateLimit,
  extractTrustedClientIp,
  getStage2Service,
  RateLimitExceededError,
} from "@/lib/server";

export async function POST(request: Request) {
  try {
    const clientIp = extractTrustedClientIp(request);
    await enforceDistributedRateLimit(`webhook_lemonway:${clientIp}`, 120, 60_000);

    const rawBody = await request.text();
    const signatureHeader =
      request.headers.get("x-lemonway-signature") ??
      request.headers.get("x-tango-psp-signature") ??
      "";
    const url = new URL(request.url);
    const webhookToken =
      url.searchParams.get("token") ??
      request.headers.get("x-lemonway-webhook-token") ??
      "";

    if (!signatureHeader && !webhookToken) {
      return NextResponse.json(
        {
          error:
            "Missing Lemonway webhook authentication (x-lemonway-signature header or ?token= parameter)",
        },
        { status: 401 }
      );
    }

    const stage2 = await getStage2Service();
    const result = await stage2.ingestLemonwaySandboxWebhook({
      rawBody,
      signatureHeader,
      webhookToken,
      sourceIp: clientIp,
    });

    return NextResponse.json({
      received: true,
      ...result,
    });
  } catch (err) {
    if (err instanceof RateLimitExceededError) {
      return NextResponse.json({ error: err.message }, { status: 429 });
    }
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Lemonway webhook processing error",
      },
      { status: 400 }
    );
  }
}
