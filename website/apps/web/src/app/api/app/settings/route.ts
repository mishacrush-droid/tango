import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import {
  buildApiErrorResponse,
  getCurrentUser,
  getInitializedService,
  SESSION_COOKIE_NAME,
} from "@/lib/server";

export const dynamic = "force-dynamic";

const settingsActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("reset_demo"),
  }),
  z.object({
    action: z.literal("reset_sandbox"),
  }),
  z.object({
    action: z.literal("delete_account"),
  }),
]);

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { ok: false, error: "Non authentifié / Unauthorized" },
        { status: 401 }
      );
    }

    const service = await getInitializedService();
    const payload = await service.exportUserDataJson(user.id);

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="tango-data-export-${user.id}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return buildApiErrorResponse(err, "Failed to export user data");
  }
}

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
    const parsed = settingsActionSchema.parse(body);
    const service = await getInitializedService();

    if (parsed.action === "reset_demo" || parsed.action === "reset_sandbox") {
      if (!user.isSandbox) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "La réinitialisation est réservée aux espaces Sandbox Mode Test isolés.",
          },
          { status: 403 }
        );
      }

      const resetResult = await service.resetIsolatedSandboxWorkspace(user.id);
      return NextResponse.json({
        ok: true,
        resetResult,
      });
    }

    if (parsed.action === "delete_account") {
      await service.deleteUserAccountAndPropagate(user.id);
      const cookieStore = await cookies();
      cookieStore.delete(SESSION_COOKIE_NAME);
      return NextResponse.json({ ok: true, redirectTo: "/" });
    }

    return NextResponse.json(
      { ok: false, error: "Unsupported action" },
      { status: 400 }
    );
  } catch (err) {
    return buildApiErrorResponse(err, "Settings action failed");
  }
}
