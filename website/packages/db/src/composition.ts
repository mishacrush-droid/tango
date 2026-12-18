import { sql } from "drizzle-orm";
import {
  getValidatedRuntimeCapabilities,
  ObservabilityRegistry,
  type PreflightDecisionId,
  type PreflightDecisionStatus,
  type RuntimeCapabilitySnapshot,
  type TangoConfig,
} from "@tango/config";
import { CopilotService } from "@tango/ai";
import {
  createConfiguredEmailProvider,
  GatedBlockedESignatureProvider,
  LocalMailCatcherProvider,
  TransactionalEmailService,
  type ESignatureProvider,
} from "@tango/notifications";
import {
  DeterministicNeutralTestPaymentAdapter,
  GatedBlockedKycProvider,
  GatedBlockedPaymentAdapter,
  LemonwayRestV2Client,
  LemonwaySandboxKycProvider,
  LemonwaySandboxPaymentAdapter,
  LemonwayV2EmulatorEngine,
  SimulatedKycProvider,
  SimulatedPspProvider,
  type KycProvider,
  type ProviderNeutralPaymentAdapter,
} from "@tango/payments";
import {
  LocalPrivateStorageProvider,
  S3CompatiblePrivateStorageProvider,
  type StorageProvider,
} from "@tango/storage";
import { getDb, type TangoDb } from "./client";
import { DrizzleLemonwayEmulatorStorage } from "./lemonway-emulator-storage";
import { DrizzlePspInstructionLegStore } from "./psp-instruction-leg-store";

export interface RateLimitCheckResult {
  allowed: boolean;
  remaining: number;
  resetAtMs: number;
}

export class PostgresDistributedRateLimiter {
  private readonly db: TangoDb;

  constructor(db: TangoDb) {
    this.db = db;
  }

  /**
   * Atomically increments a sliding/fixed window counter in PostgreSQL (`distributed_rate_limits`)
   * so rate limits hold across multiple horizontally scaled web containers.
   */
  async consume(params: {
    bucketKey: string;
    maxRequests: number;
    windowMs: number;
    nowMs?: number;
  }): Promise<RateLimitCheckResult> {
    const nowMs = params.nowMs ?? Date.now();
    const windowMs = Math.max(1000, params.windowMs);
    const windowStartMs = Math.floor(nowMs / windowMs) * windowMs;
    const resetAtMs = windowStartMs + windowMs;

    const result = await this.db.execute(sql`
      INSERT INTO distributed_rate_limits (bucket_key, window_start_ms, request_count, updated_at)
      VALUES (${params.bucketKey}, ${windowStartMs}, 1, NOW())
      ON CONFLICT (bucket_key) DO UPDATE SET
        request_count = CASE
          WHEN distributed_rate_limits.window_start_ms = ${windowStartMs}
            THEN distributed_rate_limits.request_count + 1
          ELSE 1
        END,
        window_start_ms = ${windowStartMs},
        updated_at = NOW()
      RETURNING request_count
    `);

    const rows = Array.isArray(result)
      ? (result as Array<{ request_count?: number | string }>)
      : ((result as { rows?: Array<{ request_count?: number | string }> }).rows ?? []);
    const count = Number(rows[0]?.request_count ?? 1);
    const allowed = count <= params.maxRequests;

    return {
      allowed,
      remaining: Math.max(0, params.maxRequests - count),
      resetAtMs,
    };
  }
}

export interface ComposedRuntimeServices {
  db: TangoDb;
  config: TangoConfig;
  capabilities: RuntimeCapabilitySnapshot;
  observability: ObservabilityRegistry;
  storageProvider: StorageProvider;
  stage1SimulatedPsp: SimulatedPspProvider | null;
  paymentAdapter: ProviderNeutralPaymentAdapter;
  kycProvider: KycProvider;
  lemonwayClient: LemonwayRestV2Client;
  lemonwayEmulator: LemonwayV2EmulatorEngine;
  lemonwaySandboxAdapter: LemonwaySandboxPaymentAdapter;
  lemonwayKycProvider: LemonwaySandboxKycProvider;
  transactionalEmail: TransactionalEmailService;
  localMailCatcher: LocalMailCatcherProvider;
  eSignatureProvider: ESignatureProvider;
  copilot: CopilotService;
  rateLimiter: PostgresDistributedRateLimiter;
}

export interface ComposeRuntimeOptions {
  db?: TangoDb;
  envOverrides?: Record<string, string | undefined>;
  decisionOverrides?: Partial<Record<PreflightDecisionId, PreflightDecisionStatus>>;
  customPaymentAdapter?: ProviderNeutralPaymentAdapter;
  customKycProvider?: KycProvider;
  customStorageProvider?: StorageProvider;
}

/**
 * Shared runtime composition factory invoked by BOTH `apps/web` and `apps/worker`.
 * Enforces fail-closed startup validation (`assertSafeRuntimeStartup`) and wires
 * separate PSP, KYC, storage, email, e-signature, AI, observability, and rate-limit boundaries.
 */
export async function composeRuntimeServices(
  options?: ComposeRuntimeOptions
): Promise<ComposedRuntimeServices> {
  const { config, capabilities } = getValidatedRuntimeCapabilities(
    options?.envOverrides,
    options?.decisionOverrides
  );
  const db = options?.db ?? (await getDb());
  const observability = new ObservabilityRegistry();

  const storageProvider: StorageProvider =
    options?.customStorageProvider ??
    (config.STORAGE_DRIVER === "s3_compatible"
      ? new S3CompatiblePrivateStorageProvider({
          endpoint: config.S3_ENDPOINT,
          region: config.S3_REGION,
          bucket: config.S3_BUCKET_PRIVATE,
          kmsKeyId: config.S3_KMS_KEY_ID,
        })
      : new LocalPrivateStorageProvider(config.STORAGE_LOCAL_DIR));

  const resolvedLemonwayBasicKey =
    config.LEMONWAY_BASIC_API_KEY ||
    (config.LEMONWAY_USE_LOCAL_EMULATOR
      ? "lw_local_emulator_sandbox_basic_key"
      : "");

  const lemonwayEmulator = new LemonwayV2EmulatorEngine(
    new DrizzleLemonwayEmulatorStorage(db),
    {
      appUrl: config.APP_URL,
      expectedBasicApiKey: resolvedLemonwayBasicKey,
      merchantScAccountId: config.LEMONWAY_MERCHANT_SC_ACCOUNT_ID,
    }
  );

  const lemonwayClient = new LemonwayRestV2Client({
    environment: capabilities.paymentsMode === "live" ? "live" : "sandbox",
    apiBaseUrl: config.LEMONWAY_API_BASE_URL,
    webkitBaseUrl: config.LEMONWAY_WEBKIT_BASE_URL,
    environmentName: config.LEMONWAY_ENV_NAME,
    basicApiKey: resolvedLemonwayBasicKey,
    merchantScAccountId: config.LEMONWAY_MERCHANT_SC_ACCOUNT_ID,
    defaultPsuIp: config.LEMONWAY_DEFAULT_PSU_IP,
    useLocalEmulatorWebkit: config.LEMONWAY_USE_LOCAL_EMULATOR,
    appUrl: config.APP_URL,
    fetchImpl: config.LEMONWAY_USE_LOCAL_EMULATOR
      ? (url, init) => lemonwayEmulator.handleFetch(url, init)
      : undefined,
  });

  const pspInstructionLegStore = new DrizzlePspInstructionLegStore(db);
  const lemonwaySandboxAdapter = new LemonwaySandboxPaymentAdapter(
    lemonwayClient,
    capabilities.paymentsMode === "live" ? "live" : "sandbox",
    {
      cardMaxPerIntentCents: config.CARD_MAX_PER_INTENT_CENTS,
      legStore: pspInstructionLegStore,
    }
  );
  const lemonwayKycProvider = new LemonwaySandboxKycProvider(lemonwayClient);

  const stage1SimulatedPsp =
    capabilities.paymentsMode === "simulated"
      ? new SimulatedPspProvider(config.PSP_WEBHOOK_SECRET)
      : null;

  const paymentAdapter: ProviderNeutralPaymentAdapter =
    options?.customPaymentAdapter ??
    (capabilities.paymentsMode === "simulated"
      ? new DeterministicNeutralTestPaymentAdapter()
      : config.PSP_PROVIDER === "lemonway" &&
          !capabilities.blockedDecisions.includes("D-PSP-001")
        ? lemonwaySandboxAdapter
        : new GatedBlockedPaymentAdapter(
            capabilities.paymentsMode === "live" ? "live" : "sandbox"
          ));

  const kycProvider: KycProvider =
    options?.customKycProvider ??
    (config.KYC_PROVIDER === "simulated"
      ? new SimulatedKycProvider()
      : config.KYC_PROVIDER === "lemonway" &&
          !capabilities.blockedDecisions.includes("D-PSP-001")
        ? lemonwayKycProvider
        : new GatedBlockedKycProvider());

  const transactionalEmail = new TransactionalEmailService();
  const localMailCatcher = createConfiguredEmailProvider({
    provider: config.EMAIL_PROVIDER,
    fromAddress: config.EMAIL_FROM,
    resendApiKey: config.RESEND_API_KEY,
    postmarkServerToken: config.POSTMARK_SERVER_TOKEN,
    smtpUrl: config.SMTP_URL,
    mailpitHost: config.MAILPIT_SMTP_HOST,
    mailpitPort: config.MAILPIT_SMTP_PORT,
  });
  const eSignatureProvider = new GatedBlockedESignatureProvider();
  const copilot = new CopilotService({
    allowRealDocuments: config.AI_ALLOW_REAL_DOCUMENTS,
    qualityModel: config.AI_QUALITY_MODEL,
    volumeModel: config.AI_VOLUME_MODEL,
  });
  const rateLimiter = new PostgresDistributedRateLimiter(db);

  observability.log({
    severity: "INFO",
    service: "domain",
    event: "runtime.composed",
    attributes: {
      releaseLevel: capabilities.releaseLevel,
      paymentsMode: capabilities.paymentsMode,
      storageDriver: storageProvider.driverName,
      kycProvider: kycProvider.providerName,
      paymentAdapter: paymentAdapter.adapterId,
    },
  });

  return {
    db,
    config,
    capabilities,
    observability,
    storageProvider,
    stage1SimulatedPsp,
    paymentAdapter,
    kycProvider,
    lemonwayClient,
    lemonwayEmulator,
    lemonwaySandboxAdapter,
    lemonwayKycProvider,
    transactionalEmail,
    localMailCatcher,
    eSignatureProvider,
    copilot,
    rateLimiter,
  };
}
