import { NextResponse } from "next/server";
import { getStage2Service } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const stage2 = await getStage2Service();
    const probe = await stage2.checkReadinessProbe();
    return NextResponse.json(
      { ok: probe.ready, ...probe },
      {
        status: probe.ready ? 200 : 503,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        ready: false,
        error: err instanceof Error ? err.message : "Readiness check failed",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
