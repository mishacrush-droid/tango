import { eq } from "drizzle-orm";
import type { LemonwayEmulatorStorage } from "@tango/payments";
import type { TangoDb } from "./client";
import { lemonwayEmulatorRecords } from "./stage2-schema";

export class DrizzleLemonwayEmulatorStorage implements LemonwayEmulatorStorage {
  constructor(private readonly db: TangoDb) {}

  async getRecord<T>(key: string): Promise<T | null> {
    const rows = await this.db
      .select()
      .from(lemonwayEmulatorRecords)
      .where(eq(lemonwayEmulatorRecords.recordKey, key))
      .limit(1);
    if (!rows[0]) return null;
    return rows[0].payloadJson as unknown as T;
  }

  async setRecord<T>(key: string, kind: string, value: T): Promise<void> {
    const payloadJson = value as unknown as Record<string, unknown>;
    await this.db
      .insert(lemonwayEmulatorRecords)
      .values({
        recordKey: key,
        recordKind: kind,
        payloadJson,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: lemonwayEmulatorRecords.recordKey,
        set: {
          recordKind: kind,
          payloadJson,
          updatedAt: new Date(),
        },
      });
  }

  async listByKind<T>(kind: string): Promise<T[]> {
    const rows = await this.db
      .select()
      .from(lemonwayEmulatorRecords)
      .where(eq(lemonwayEmulatorRecords.recordKind, kind));
    return rows.map((r) => r.payloadJson as unknown as T);
  }
}
