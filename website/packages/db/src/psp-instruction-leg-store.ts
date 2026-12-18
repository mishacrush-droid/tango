import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import type {
  LemonwayInstructionLegKind,
  LemonwayInstructionLegRecord,
  LemonwayInstructionLegStatus,
  LemonwayInstructionLegStore,
} from "@tango/payments";
import type { TangoDb } from "./client";
import { pspInstructionLegs } from "./stage2-schema";

/**
 * Durable PostgreSQL / PGlite implementation of `LemonwayInstructionLegStore`.
 * Persists every individual Lemonway release or refund leg (`P2P_NET_PRINCIPAL`,
 * `P2P_PLATFORM_FEE`, `MONEY_OUT_PAYOUT`, `REFUND_SOURCE`, `P2P_PSP_FEE_RECOVERY`)
 * so partial failures or 5xx timeouts can be resumed safely without double-transferring
 * funds out of a shared segregated escrow wallet.
 */
export class DrizzlePspInstructionLegStore
  implements LemonwayInstructionLegStore
{
  constructor(private readonly db: TangoDb) {}

  async getLeg(
    instructionId: string,
    legKind: LemonwayInstructionLegKind
  ): Promise<LemonwayInstructionLegRecord | null> {
    const rows = await this.db
      .select()
      .from(pspInstructionLegs)
      .where(
        and(
          eq(pspInstructionLegs.instructionId, instructionId),
          eq(pspInstructionLegs.legKind, legKind)
        )
      )
      .limit(1);
    const row = rows[0];
    if (!row) return null;
    return {
      id: row.id,
      instructionId: row.instructionId,
      sequestreId: row.sequestreId,
      legKind: row.legKind,
      idempotencyKey: row.idempotencyKey,
      amountCents: Number(row.amountCents),
      sourceAccountId: row.sourceAccountId ?? null,
      destinationAccountId: row.destinationAccountId ?? null,
      providerLegRef: row.providerLegRef ?? null,
      status: row.status,
      failureMessage: row.failureMessage ?? null,
    };
  }

  async upsertLeg(leg: {
    instructionId: string;
    sequestreId: string;
    legKind: LemonwayInstructionLegKind;
    idempotencyKey: string;
    amountCents: number;
    sourceAccountId?: string | null;
    destinationAccountId?: string | null;
    providerLegRef?: string | null;
    status: LemonwayInstructionLegStatus;
    failureMessage?: string | null;
  }): Promise<LemonwayInstructionLegRecord> {
    const existing = await this.getLeg(leg.instructionId, leg.legKind);
    const now = new Date();
    if (existing) {
      await this.db
        .update(pspInstructionLegs)
        .set({
          amountCents: leg.amountCents,
          sourceAccountId: leg.sourceAccountId ?? existing.sourceAccountId,
          destinationAccountId:
            leg.destinationAccountId ?? existing.destinationAccountId,
          providerLegRef: leg.providerLegRef ?? existing.providerLegRef,
          status: leg.status,
          failureMessage: leg.failureMessage ?? null,
          updatedAt: now,
        })
        .where(eq(pspInstructionLegs.id, existing.id));
      return {
        ...existing,
        amountCents: leg.amountCents,
        sourceAccountId: leg.sourceAccountId ?? existing.sourceAccountId,
        destinationAccountId:
          leg.destinationAccountId ?? existing.destinationAccountId,
        providerLegRef: leg.providerLegRef ?? existing.providerLegRef,
        status: leg.status,
        failureMessage: leg.failureMessage ?? null,
      };
    }

    const id = `leg_${crypto.randomUUID()}`;
    await this.db.insert(pspInstructionLegs).values({
      id,
      instructionId: leg.instructionId,
      sequestreId: leg.sequestreId,
      legKind: leg.legKind,
      idempotencyKey: leg.idempotencyKey,
      amountCents: leg.amountCents,
      sourceAccountId: leg.sourceAccountId ?? null,
      destinationAccountId: leg.destinationAccountId ?? null,
      providerLegRef: leg.providerLegRef ?? null,
      status: leg.status,
      failureMessage: leg.failureMessage ?? null,
      createdAt: now,
      updatedAt: now,
    });

    return {
      id,
      instructionId: leg.instructionId,
      sequestreId: leg.sequestreId,
      legKind: leg.legKind,
      idempotencyKey: leg.idempotencyKey,
      amountCents: leg.amountCents,
      sourceAccountId: leg.sourceAccountId ?? null,
      destinationAccountId: leg.destinationAccountId ?? null,
      providerLegRef: leg.providerLegRef ?? null,
      status: leg.status,
      failureMessage: leg.failureMessage ?? null,
    };
  }
}
