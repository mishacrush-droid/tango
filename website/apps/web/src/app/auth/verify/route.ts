import { NextResponse } from "next/server";
import { getConfig } from "@tango/config";
import { getInitializedService, SESSION_COOKIE_NAME } from "@/lib/server";

export const dynamic = "force-dynamic";

function resolveRequestOrigin(request: Request, parsedUrl: URL): string {
  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const host = forwardedHost || request.headers.get("host")?.trim();
  if (host) {
    const proto =
      forwardedProto || parsedUrl.protocol.replace(/:$/, "") || "http";
    return `${proto}://${host}`;
  }
  return parsedUrl.origin;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = resolveRequestOrigin(request, url);
  const rawToken = url.searchParams.get("token")?.trim() ?? "";
  const locale = url.searchParams.get("lang") === "en" ? "en" : "fr";
  const loginFallback =
    locale === "en"
      ? "/en/login?error=expired_link"
      : "/login?error=expired_link";

  if (!rawToken || rawToken.length < 8) {
    return NextResponse.redirect(new URL(loginFallback, origin), 303);
  }

  try {
    const service = await getInitializedService();
    const cfg = getConfig();
    const { rawSessionToken, user } =
      await service.consumeMagicLinkAndCreateSession(rawToken);

    const destination = user.role === "OPS" ? "/ops" : "/app";
    const response = NextResponse.redirect(new URL(destination, origin), 303);
    response.cookies.set(SESSION_COOKIE_NAME, rawSessionToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: cfg.NODE_ENV === "production",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });
    return response;
  } catch {
    return NextResponse.redirect(new URL(loginFallback, origin), 303);
  }
}
