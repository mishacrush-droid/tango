import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { getConfig } from "@tango/config";
import {
  buildApiErrorResponse,
  enforceRateLimit,
  getInitializedService,
  SESSION_COOKIE_NAME,
} from "@/lib/server";

const authActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("magic_link"),
    email: z.string().email(),
    displayName: z.string().optional(),
    locale: z.enum(["fr", "en"]).optional(),
  }),
  z.object({
    action: z.literal("verify_magic_link"),
    rawToken: z.string().min(8),
  }),
  z.object({
    action: z.literal("start_sandbox"),
    locale: z.enum(["fr", "en"]).optional(),
  }),
  z.object({
    action: z.literal("logout"),
  }),
]);

export async function POST(request: Request) {
  try {
    enforceRateLimit("auth-endpoint", 50, 60_000);
    const body: unknown = await request.json();
    const parsed = authActionSchema.parse(body);
    const service = await getInitializedService();
    const cfg = getConfig();
    const cookieStore = await cookies();

    if (parsed.action === "magic_link") {
      const res = await service.requestMagicLink({
        email: parsed.email,
        displayName: parsed.displayName,
        enforceInviteAllowlist: cfg.PILOT_INVITE_ONLY_AUTH,
        locale: parsed.locale,
      });

      const isLocalE2eHarness =
        cfg.NODE_ENV !== "production" &&
        cfg.EMAIL_PROVIDER === "local_catcher" &&
        request.headers.get("x-tango-test-harness") === "1";

      return NextResponse.json({
        ok: true,
        invited: res.invited,
        ...(isLocalE2eHarness && res.invited
          ? {
              testVerifyPath: `/auth/verify?token=${encodeURIComponent(
                res.rawToken
              )}`,
            }
          : {}),
      });
    }

    if (parsed.action === "verify_magic_link") {
      const { rawSessionToken, user } =
        await service.consumeMagicLinkAndCreateSession(parsed.rawToken);

      cookieStore.set(SESSION_COOKIE_NAME, rawSessionToken, {
        httpOnly: true,
        sameSite: "lax",
        secure: cfg.NODE_ENV === "production",
        path: "/",
        maxAge: 7 * 24 * 60 * 60,
      });

      return NextResponse.json({
        ok: true,
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
          displayName: user.displayName,
          isSandbox: user.isSandbox,
        },
        redirectTo: user.role === "OPS" ? "/ops" : "/app",
      });
    }

    if (parsed.action === "start_sandbox") {
      const provisioned = await service.provisionIsolatedSandboxWorkspace({
        locale: parsed.locale ?? "fr",
      });

      cookieStore.set(SESSION_COOKIE_NAME, provisioned.rawSessionToken, {
        httpOnly: true,
        sameSite: "lax",
        secure: cfg.NODE_ENV === "production",
        path: "/",
        maxAge: cfg.SANDBOX_TTL_HOURS * 60 * 60,
      });

      return NextResponse.json({
        ok: true,
        user: {
          id: provisioned.user.id,
          displayName: provisioned.user.displayName,
          businessName: provisioned.user.businessName,
          isSandbox: true,
          sandboxExpiresAt: provisioned.user.sandboxExpiresAt,
        },
        flagshipSequestreId: provisioned.flagshipSequestreId,
        redirectTo: "/app",
      });
    }

    if (parsed.action === "logout") {
      const existing = cookieStore.get(SESSION_COOKIE_NAME)?.value;
      if (existing) {
        await service.revokeSession(existing);
      }
      cookieStore.delete(SESSION_COOKIE_NAME);
      return NextResponse.json({ ok: true, redirectTo: "/login" });
    }

    return NextResponse.json(
      { ok: false, error: "Unsupported action" },
      { status: 400 }
    );
  } catch (err) {
    return buildApiErrorResponse(err, "Authentication failed");
  }
}
