import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildApiErrorResponse,
  getCurrentUser,
  getInitializedService,
} from "@/lib/server";

const clientInputSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2),
  companyName: z.string().trim().min(2),
  email: z.string().trim().email(),
  notes: z.string().optional(),
  cleanCompletedCount: z.number().int().nonnegative().optional(),
  injectedTrustedTier: z.boolean().optional(),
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
    const parsed = clientInputSchema.parse(body);

    const service = await getInitializedService();
    const client = await service.createOrUpdateClient({
      ...parsed,
      freelancerId: user.id,
    });

    return NextResponse.json({
      ok: true,
      client,
    });
  } catch (err) {
    return buildApiErrorResponse(err, "Failed to save client");
  }
}
