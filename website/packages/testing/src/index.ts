import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  composeRuntimeServices,
  createDatabaseConnection,
  resetAndSeedDemoDatabase,
  TangoApplicationService,
  TangoStage2ProductionService,
  type ComposeRuntimeOptions,
} from "@tango/db";
import {
  DeterministicNeutralTestPaymentAdapter,
  SimulatedKycProvider,
} from "@tango/payments";

export async function createIsolatedTestService(): Promise<TangoApplicationService> {
  const db = await createDatabaseConnection("memory://");
  return new TangoApplicationService(db);
}

export async function createIsolatedStage2TestHarness(
  options?: Omit<ComposeRuntimeOptions, "db"> & { seedDemoData?: boolean }
) {
  const db = await createDatabaseConnection("memory://");
  const seeded = (options?.seedDemoData ?? true)
    ? await resetAndSeedDemoDatabase(db)
    : null;
  const tempStorageDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "tango-stage2-test-storage-")
  );
  const paymentAdapter =
    (options?.customPaymentAdapter as DeterministicNeutralTestPaymentAdapter | undefined) ??
    new DeterministicNeutralTestPaymentAdapter();
  const kycProvider =
    (options?.customKycProvider as SimulatedKycProvider | undefined) ??
    new SimulatedKycProvider();

  const runtime = await composeRuntimeServices({
    db,
    envOverrides: {
      STORAGE_LOCAL_DIR: tempStorageDir,
      PSP_WEBHOOK_SECRET: "whsec_stage2_active_secret_key_0001",
      PSP_WEBHOOK_PREVIOUS_SECRET: "whsec_stage2_previous_secret_key_0000",
      ...options?.envOverrides,
    },
    decisionOverrides: options?.decisionOverrides,
    customPaymentAdapter: paymentAdapter,
    customKycProvider: kycProvider,
    customStorageProvider: options?.customStorageProvider,
  });

  const stage1 = new TangoApplicationService(db);
  const stage2 = new TangoStage2ProductionService(runtime);

  const cleanup = () => {
    fs.rmSync(tempStorageDir, { recursive: true, force: true });
  };

  return {
    db,
    seeded,
    stage1,
    stage2,
    runtime,
    paymentAdapter,
    kycProvider,
    tempStorageDir,
    cleanup,
  };
}
