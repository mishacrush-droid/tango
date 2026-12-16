import { NextResponse } from "next/server";
import { getConfig } from "@tango/config";
import { getInitializedService } from "@/lib/server";
import { users } from "@tango/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const cfg = getConfig();
    const service = await getInitializedService();
    const userRows = await service.db.select().from(users);

    return NextResponse.json(
      {
        status: "ok",
        stage: "stage-1-functional-mvp",
        demoMode: cfg.TANGO_DEMO_MODE,
        aiPrivacyGateAllowRealDocuments: cfg.AI_ALLOW_REAL_DOCUMENTS,
        databaseReady: true,
        userCount: userRows.length,
        timestamp: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        status: "error",
        message: err instanceof Error ? err.message : "Health check failed",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
