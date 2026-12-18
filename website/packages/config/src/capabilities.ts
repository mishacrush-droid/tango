export type PreflightDecisionId =
  | "D-PSP-001"
  | "D-FEE-001"
  | "D-LEGAL-001"
  | "D-INV-001"
  | "D-AUTH-001"
  | "D-AI-001"
  | "D-INFRA-001"
  | "D-OPS-001";

export type PreflightDecisionStatus =
  | "BLOCKED_DECISION"
  | "APPROVED_SANDBOX"
  | "APPROVED_LIVE";

export interface PreflightDecisionRecord {
  id: PreflightDecisionId;
  status: PreflightDecisionStatus;
  owner: string;
  approver: string;
  jurisdiction: "FR" | "EU";
  effectiveDate: string | null;
  reviewDate: string;
  evidenceRef: string | null;
  enabledScope: string;
}

/**
 * Default Preflight Decision Registry matching `website/docs/release/stage-2-release-manifest.md`.
 * Every external vendor, legal, finance, privacy, infrastructure, and operations gate starts
 * as `BLOCKED_DECISION` until accountable human owners supply signed evidence.
 */
export const DEFAULT_PREFLIGHT_DECISIONS: Readonly<
  Record<PreflightDecisionId, PreflightDecisionRecord>
> = {
  "D-PSP-001": {
    id: "D-PSP-001",
    status: "BLOCKED_DECISION",
    owner: "Head of Payments & Partnerships",
    approver: "CEO + General Counsel + ACPR Regulatory Counsel",
    jurisdiction: "FR",
    effectiveDate: null,
    reviewDate: "2026-12-17",
    evidenceRef: null,
    enabledScope:
      "NONE (Selected launch PSP: Lemonway ACPR CIB 16568; simulated Stage 1 only until signed contract, REGAFI registration & credentials)",
  },
  "D-FEE-001": {
    id: "D-FEE-001",
    status: "BLOCKED_DECISION",
    owner: "VP Finance & Head of Product",
    approver: "CFO + Tax Counsel",
    jurisdiction: "FR",
    effectiveDate: null,
    reviewDate: "2026-12-17",
    evidenceRef: null,
    enabledScope:
      "NONE (FEE_COLLECTION_ENABLED=false; RC-FLAT-490-HT-V1 estimates only pending tax-counsel sign-off)",
  },
  "D-LEGAL-001": {
    id: "D-LEGAL-001",
    status: "BLOCKED_DECISION",
    owner: "General Counsel",
    approver: "General Counsel + External Commercial Law Firm",
    jurisdiction: "FR",
    effectiveDate: null,
    reviewDate: "2026-12-01",
    evidenceRef: null,
    enabledScope: "NONE (ESIGNATURE_ENABLED=false; non-binding demo wording retained)",
  },
  "D-INV-001": {
    id: "D-INV-001",
    status: "BLOCKED_DECISION",
    owner: "VP Finance & Tax Counsel",
    approver: "CFO + General Counsel",
    jurisdiction: "FR",
    effectiveDate: null,
    reviewDate: "2026-12-01",
    evidenceRef: null,
    enabledScope: "NONE (ORDINARY_INVOICE_ISSUANCE_ENABLED=false; DRAFT watermark retained)",
  },
  "D-AUTH-001": {
    id: "D-AUTH-001",
    status: "BLOCKED_DECISION",
    owner: "Head of Operations & CISO",
    approver: "COO + CFO + General Counsel",
    jurisdiction: "FR",
    effectiveDate: null,
    reviewDate: "2026-12-01",
    evidenceRef: null,
    enabledScope: "SUBSTRATE_ONLY (RBAC, MFA, step-up & maker/checker enforced; live thresholds pending)",
  },
  "D-AI-001": {
    id: "D-AI-001",
    status: "BLOCKED_DECISION",
    owner: "DPO & Head of AI Engineering",
    approver: "DPO + General Counsel + CTO",
    jurisdiction: "EU",
    effectiveDate: null,
    reviewDate: "2026-12-01",
    evidenceRef: null,
    enabledScope: "MOCK_OFFLINE_ONLY (AI_ALLOW_REAL_DOCUMENTS=false)",
  },
  "D-INFRA-001": {
    id: "D-INFRA-001",
    status: "BLOCKED_DECISION",
    owner: "CTO & Staff Infrastructure Lead",
    approver: "CTO + CISO + DPO",
    jurisdiction: "EU",
    effectiveDate: null,
    reviewDate: "2026-12-01",
    evidenceRef: null,
    enabledScope: "LOCAL_CI_ONLY (EU production cloud/KMS/PITR sign-off pending)",
  },
  "D-OPS-001": {
    id: "D-OPS-001",
    status: "BLOCKED_DECISION",
    owner: "COO & Payments Operations Lead",
    approver: "CEO + COO + CTO",
    jurisdiction: "FR",
    effectiveDate: null,
    reviewDate: "2026-12-01",
    evidenceRef: null,
    enabledScope: "RUNBOOKS_PREPARED (Named 24/7 on-call roster pending)",
  },
} as const;

export type EnvironmentTier =
  | "local_demo"
  | "ci_test"
  | "sandbox_staging"
  | "live_production";

export type PaymentsMode = "simulated" | "sandbox" | "live";

export type SelectedSepaRail =
  | "UNSELECTED"
  | "SEPA_CREDIT_TRANSFER"
  | "SEPA_DIRECT_DEBIT";

export type LedgerChartVersion =
  | "CHART_V1_STAGE1_MIRROR"
  | "CHART_V2_PRODUCTION_DRAFT";

export interface RuntimeCapabilitySnapshot {
  envTier: EnvironmentTier;
  paymentsMode: PaymentsMode;
  demoMode: boolean;
  pspProvider: string;
  kycProvider: string;
  storageDriver: "local" | "s3_compatible";
  emailProvider:
    | "local_catcher"
    | "resend"
    | "postmark"
    | "smtp"
    | "transactional_smtp";
  rateLimitDriver: "memory_dev" | "postgres_distributed";
  selectedSepaRail: SelectedSepaRail;
  ledgerChartVersion: LedgerChartVersion;
  fundingEnabled: boolean;
  releaseEnabled: boolean;
  refundEnabled: boolean;
  feeCollectionEnabled: boolean;
  esignatureEnabled: boolean;
  ordinaryInvoiceIssuanceEnabled: boolean;
  aiAllowRealDocuments: boolean;
  aiContractRadarEnabled: boolean;
  aiCommunicationsEnabled: boolean;
  aiScopeToSequestreBeta: boolean;
  aiAcceptanceDesignBeta: boolean;
  aiKillSwitchActive: boolean;
  staffMfaRequired: boolean;
  reconciliationEnabled: boolean;
  emergencyStopActive: boolean;
  cardMaxPerIntentCents: number;
  deadlineAutoReleaseEnabled: boolean;
  franceOnlyB2bEnabled: boolean;
  liveMaxPerTxCents: number;
  liveMaxAggregateCents: number;
  blockedDecisions: PreflightDecisionId[];
  releaseLevel: "R0" | "R1";
}

export class UnsafeRuntimeConfigurationError extends Error {
  public readonly violations: readonly string[];

  constructor(violations: readonly string[]) {
    super(
      `Unsafe Tango Stage 2 runtime configuration rejected (fail-closed): ${violations.join(
        " | "
      )}`
    );
    this.name = "UnsafeRuntimeConfigurationError";
    this.violations = violations;
  }
}

const PLACEHOLDER_SECRET_MARKERS = [
  "stage1",
  "replace-in-prod",
  "simulated",
  "changeme",
  "placeholder",
  "example",
  "default-secret",
];

function containsPlaceholderMarker(secretValue: string): boolean {
  const lower = secretValue.toLowerCase();
  return PLACEHOLDER_SECRET_MARKERS.some((m) => lower.includes(m));
}

export interface StartupValidationInput {
  NODE_ENV: "development" | "test" | "production";
  TANGO_ENV_TIER: EnvironmentTier;
  APP_URL: string;
  TANGO_DEMO_MODE: boolean;
  PAYMENTS_MODE: PaymentsMode;
  PSP_PROVIDER: string;
  KYC_PROVIDER: string;
  STORAGE_DRIVER: "local" | "s3_compatible";
  EMAIL_PROVIDER:
    | "local_catcher"
    | "resend"
    | "postmark"
    | "smtp"
    | "transactional_smtp";
  RATE_LIMIT_DRIVER: "memory_dev" | "postgres_distributed";
  SELECTED_SEPA_RAIL: SelectedSepaRail;
  LEDGER_CHART_VERSION: LedgerChartVersion;
  SESSION_SECRET: string;
  CLIENT_TOKEN_PEPPER: string;
  PSP_WEBHOOK_SECRET: string;
  FUNDING_ENABLED: boolean;
  RELEASE_ENABLED: boolean;
  REFUND_ENABLED: boolean;
  FEE_COLLECTION_ENABLED: boolean;
  ESIGNATURE_ENABLED: boolean;
  ORDINARY_INVOICE_ISSUANCE_ENABLED: boolean;
  AI_PROVIDER: "mock" | "anthropic" | "mistral";
  AI_ALLOW_REAL_DOCUMENTS: boolean;
  AI_CONTRACT_RADAR_ENABLED: boolean;
  AI_COMMUNICATIONS_ENABLED: boolean;
  AI_SCOPE_TO_SEQUESTRE_BETA: boolean;
  AI_ACCEPTANCE_DESIGN_BETA: boolean;
  AI_KILL_SWITCH_ACTIVE: boolean;
  STAFF_MFA_REQUIRED: boolean;
  RECONCILIATION_ENABLED: boolean;
  EMERGENCY_STOP_ACTIVE: boolean;
  LIVE_MAX_PER_TX_CENTS: number;
  LIVE_MAX_AGGREGATE_CENTS: number;
  TRUSTED_PROXY_COUNT: number;
  LEMONWAY_API_BASE_URL?: string;
  LEMONWAY_WEBKIT_BASE_URL?: string;
  LEMONWAY_ENV_NAME?: string;
  LEMONWAY_BASIC_API_KEY?: string;
  LEMONWAY_USE_LOCAL_EMULATOR?: boolean;
  LEMONWAY_HYBRID_SANDBOX_ENABLED?: boolean;
  LEMONWAY_WEBHOOK_TOKEN?: string;
  LEMONWAY_ALLOWED_IPS?: string;
  CARD_MAX_PER_INTENT_CENTS?: number;
  DEADLINE_AUTO_RELEASE_ENABLED?: boolean;
  FRANCE_ONLY_B2B_ENABLED?: boolean;
  D_PSP_001_SANDBOX_APPROVED?: boolean;
  D_FEE_001_SANDBOX_APPROVED?: boolean;
}

/**
 * Validates that runtime configuration and decision gates are internally consistent
 * and fail closed whenever live/sandbox/fee/legal/invoice/AI capabilities are enabled
 * without the required environment isolation, non-simulated providers, secrets, and
 * human-approved decision records.
 */
export class EmergencyStopBlockedError extends Error {
  constructor(action: string) {
    super(
      `Emergency stop is active: "${action}" is temporarily halted while webhooks, reconciliation, disputes, and supervised refunds remain operational`
    );
    this.name = "EmergencyStopBlockedError";
  }
}

export function assertSafeRuntimeStartup(
  cfg: StartupValidationInput,
  decisionOverrides?: Partial<Record<PreflightDecisionId, PreflightDecisionStatus>>
): RuntimeCapabilitySnapshot {
  const sandboxPspPromoted =
    cfg.PAYMENTS_MODE === "sandbox" && Boolean(cfg.D_PSP_001_SANDBOX_APPROVED);
  const sandboxFeePromoted =
    cfg.PAYMENTS_MODE === "sandbox" && Boolean(cfg.D_FEE_001_SANDBOX_APPROVED);

  const decisions: Record<PreflightDecisionId, PreflightDecisionStatus> = {
    "D-PSP-001":
      decisionOverrides?.["D-PSP-001"] ??
      (sandboxPspPromoted
        ? "APPROVED_SANDBOX"
        : DEFAULT_PREFLIGHT_DECISIONS["D-PSP-001"].status),
    "D-FEE-001":
      decisionOverrides?.["D-FEE-001"] ??
      (sandboxFeePromoted
        ? "APPROVED_SANDBOX"
        : DEFAULT_PREFLIGHT_DECISIONS["D-FEE-001"].status),
    "D-LEGAL-001":
      decisionOverrides?.["D-LEGAL-001"] ??
      DEFAULT_PREFLIGHT_DECISIONS["D-LEGAL-001"].status,
    "D-INV-001":
      decisionOverrides?.["D-INV-001"] ?? DEFAULT_PREFLIGHT_DECISIONS["D-INV-001"].status,
    "D-AUTH-001":
      decisionOverrides?.["D-AUTH-001"] ?? DEFAULT_PREFLIGHT_DECISIONS["D-AUTH-001"].status,
    "D-AI-001":
      decisionOverrides?.["D-AI-001"] ?? DEFAULT_PREFLIGHT_DECISIONS["D-AI-001"].status,
    "D-INFRA-001":
      decisionOverrides?.["D-INFRA-001"] ??
      DEFAULT_PREFLIGHT_DECISIONS["D-INFRA-001"].status,
    "D-OPS-001":
      decisionOverrides?.["D-OPS-001"] ?? DEFAULT_PREFLIGHT_DECISIONS["D-OPS-001"].status,
  };

  const violations: string[] = [];

  // 1. Live & Sandbox mode vs simulator / demo mode / decision gates
  if (cfg.PAYMENTS_MODE === "live") {
    if (cfg.TANGO_ENV_TIER !== "live_production" || cfg.NODE_ENV !== "production") {
      violations.push(
        "PAYMENTS_MODE=live requires TANGO_ENV_TIER=live_production and NODE_ENV=production"
      );
    }
    if (cfg.TANGO_DEMO_MODE) {
      violations.push("PAYMENTS_MODE=live forbids TANGO_DEMO_MODE=true");
    }
    if (
      cfg.PSP_PROVIDER === "simulated" ||
      cfg.PSP_PROVIDER === "unselected_blocked"
    ) {
      violations.push("PAYMENTS_MODE=live forbids simulated or unselected PSP_PROVIDER");
    }
    if (
      cfg.KYC_PROVIDER === "simulated" ||
      cfg.KYC_PROVIDER === "unselected_blocked"
    ) {
      violations.push("PAYMENTS_MODE=live forbids simulated or unselected KYC_PROVIDER");
    }
    if (decisions["D-PSP-001"] !== "APPROVED_LIVE") {
      violations.push("PAYMENTS_MODE=live requires D-PSP-001=APPROVED_LIVE");
    }
    if (decisions["D-INFRA-001"] !== "APPROVED_LIVE") {
      violations.push("PAYMENTS_MODE=live requires D-INFRA-001=APPROVED_LIVE");
    }
    if (decisions["D-AUTH-001"] !== "APPROVED_LIVE") {
      violations.push("PAYMENTS_MODE=live requires D-AUTH-001=APPROVED_LIVE");
    }
    if (decisions["D-OPS-001"] !== "APPROVED_LIVE") {
      violations.push("PAYMENTS_MODE=live requires D-OPS-001=APPROVED_LIVE");
    }
    if (cfg.STORAGE_DRIVER === "local") {
      violations.push("PAYMENTS_MODE=live forbids STORAGE_DRIVER=local");
    }
    if (cfg.EMAIL_PROVIDER === "local_catcher") {
      violations.push("PAYMENTS_MODE=live forbids EMAIL_PROVIDER=local_catcher");
    }
    if (cfg.RATE_LIMIT_DRIVER === "memory_dev") {
      violations.push("PAYMENTS_MODE=live forbids RATE_LIMIT_DRIVER=memory_dev");
    }
    if (
      !cfg.APP_URL.startsWith("https://") ||
      cfg.APP_URL.includes("localhost") ||
      cfg.APP_URL.includes("127.0.0.1") ||
      cfg.APP_URL.includes(".local")
    ) {
      violations.push("PAYMENTS_MODE=live requires a public HTTPS APP_URL");
    }
    if (
      cfg.SESSION_SECRET.length < 32 ||
      containsPlaceholderMarker(cfg.SESSION_SECRET)
    ) {
      violations.push(
        "PAYMENTS_MODE=live requires non-placeholder SESSION_SECRET (>=32 chars)"
      );
    }
    if (
      cfg.CLIENT_TOKEN_PEPPER.length < 32 ||
      containsPlaceholderMarker(cfg.CLIENT_TOKEN_PEPPER)
    ) {
      violations.push(
        "PAYMENTS_MODE=live requires non-placeholder CLIENT_TOKEN_PEPPER (>=32 chars)"
      );
    }
    if (
      cfg.PSP_WEBHOOK_SECRET.length < 32 ||
      containsPlaceholderMarker(cfg.PSP_WEBHOOK_SECRET)
    ) {
      violations.push(
        "PAYMENTS_MODE=live requires non-placeholder PSP_WEBHOOK_SECRET (>=32 chars)"
      );
    }
    if (!cfg.STAFF_MFA_REQUIRED) {
      violations.push("PAYMENTS_MODE=live requires STAFF_MFA_REQUIRED=true");
    }
    if (!cfg.RECONCILIATION_ENABLED) {
      violations.push("PAYMENTS_MODE=live requires RECONCILIATION_ENABLED=true");
    }
    if (cfg.LEDGER_CHART_VERSION === "CHART_V1_STAGE1_MIRROR") {
      violations.push(
        "PAYMENTS_MODE=live forbids Stage 1 test mirror chart (CHART_V1_STAGE1_MIRROR)"
      );
    }
    if (cfg.LIVE_MAX_PER_TX_CENTS <= 0 || cfg.LIVE_MAX_AGGREGATE_CENTS <= 0) {
      violations.push(
        "PAYMENTS_MODE=live requires positive LIVE_MAX_PER_TX_CENTS and LIVE_MAX_AGGREGATE_CENTS"
      );
    }
    if (cfg.SELECTED_SEPA_RAIL === "SEPA_DIRECT_DEBIT") {
      violations.push(
        "PAYMENTS_MODE=live forbids SELECTED_SEPA_RAIL=SEPA_DIRECT_DEBIT (8-week Core refund risk; use SEPA_CREDIT_TRANSFER)"
      );
    }
    if (cfg.PSP_PROVIDER === "lemonway") {
      if (cfg.LEMONWAY_USE_LOCAL_EMULATOR) {
        violations.push("PAYMENTS_MODE=live forbids LEMONWAY_USE_LOCAL_EMULATOR=true");
      }
      if (!cfg.LEMONWAY_BASIC_API_KEY || !cfg.LEMONWAY_ENV_NAME) {
        violations.push(
          "PAYMENTS_MODE=live with PSP_PROVIDER=lemonway requires LEMONWAY_BASIC_API_KEY and LEMONWAY_ENV_NAME"
        );
      }
      const apiHost = (cfg.LEMONWAY_API_BASE_URL ?? "").toLowerCase();
      const webkitHost = (cfg.LEMONWAY_WEBKIT_BASE_URL ?? "").toLowerCase();
      if (
        apiHost.includes("sandbox") ||
        apiHost.includes("localhost") ||
        webkitHost.includes("sandbox") ||
        webkitHost.includes("localhost")
      ) {
        violations.push(
          "PAYMENTS_MODE=live forbids sandbox or localhost Lemonway API/WebKit base URLs"
        );
      }
    }
  }

  if (cfg.PAYMENTS_MODE === "sandbox") {
    if (cfg.TANGO_DEMO_MODE) {
      violations.push("PAYMENTS_MODE=sandbox forbids TANGO_DEMO_MODE=true");
    }
    if (
      cfg.PSP_PROVIDER === "simulated" ||
      cfg.PSP_PROVIDER === "unselected_blocked" ||
      cfg.KYC_PROVIDER === "simulated" ||
      cfg.KYC_PROVIDER === "unselected_blocked"
    ) {
      violations.push(
        "PAYMENTS_MODE=sandbox requires selected non-simulated PSP_PROVIDER and KYC_PROVIDER"
      );
    }
    if (decisions["D-PSP-001"] === "BLOCKED_DECISION") {
      violations.push(
        "PAYMENTS_MODE=sandbox requires D-PSP-001=APPROVED_SANDBOX or APPROVED_LIVE"
      );
    }
    if (
      cfg.PSP_PROVIDER === "lemonway" &&
      !cfg.LEMONWAY_USE_LOCAL_EMULATOR &&
      (!cfg.LEMONWAY_BASIC_API_KEY || !cfg.LEMONWAY_ENV_NAME)
    ) {
      violations.push(
        "PSP_PROVIDER=lemonway without LEMONWAY_USE_LOCAL_EMULATOR=true requires LEMONWAY_BASIC_API_KEY and LEMONWAY_ENV_NAME"
      );
    }
  }

  // 2. Real payment instruction flags require non-simulated mode & D-PSP-001
  if (
    (cfg.FUNDING_ENABLED || cfg.RELEASE_ENABLED || cfg.REFUND_ENABLED) &&
    cfg.PAYMENTS_MODE === "simulated"
  ) {
    violations.push(
      "FUNDING_ENABLED / RELEASE_ENABLED / REFUND_ENABLED cannot be true while PAYMENTS_MODE=simulated"
    );
  }

  // 3. Fee collection requires D-FEE-001 and production chart of accounts
  if (cfg.FEE_COLLECTION_ENABLED) {
    if (decisions["D-FEE-001"] === "BLOCKED_DECISION") {
      violations.push("FEE_COLLECTION_ENABLED=true requires approved D-FEE-001");
    }
    if (cfg.LEDGER_CHART_VERSION === "CHART_V1_STAGE1_MIRROR") {
      violations.push(
        "FEE_COLLECTION_ENABLED=true requires CHART_V2_PRODUCTION_DRAFT ledger chart"
      );
    }
  }

  // 4. E-signature & silent-client deadline auto-release require D-LEGAL-001
  if (cfg.ESIGNATURE_ENABLED && decisions["D-LEGAL-001"] === "BLOCKED_DECISION") {
    violations.push("ESIGNATURE_ENABLED=true requires approved D-LEGAL-001");
  }
  if (
    cfg.DEADLINE_AUTO_RELEASE_ENABLED &&
    decisions["D-LEGAL-001"] !== "APPROVED_LIVE"
  ) {
    violations.push(
      "DEADLINE_AUTO_RELEASE_ENABLED=true requires D-LEGAL-001=APPROVED_LIVE (disabled by default in C1/C2)"
    );
  }

  // 5. Ordinary non-draft invoices require D-INV-001
  if (
    cfg.ORDINARY_INVOICE_ISSUANCE_ENABLED &&
    decisions["D-INV-001"] === "BLOCKED_DECISION"
  ) {
    violations.push(
      "ORDINARY_INVOICE_ISSUANCE_ENABLED=true requires approved D-INV-001"
    );
  }

  // 6. Real documents in AI require D-AI-001 and non-mock EU provider
  if (cfg.AI_ALLOW_REAL_DOCUMENTS) {
    if (decisions["D-AI-001"] === "BLOCKED_DECISION") {
      violations.push("AI_ALLOW_REAL_DOCUMENTS=true requires approved D-AI-001");
    }
    if (cfg.AI_PROVIDER === "mock") {
      violations.push(
        "AI_ALLOW_REAL_DOCUMENTS=true cannot target mock provider; requires approved EU provider"
      );
    }
  }

  if (violations.length > 0) {
    throw new UnsafeRuntimeConfigurationError(violations);
  }

  const blockedDecisions = (Object.keys(decisions) as PreflightDecisionId[]).filter(
    (id) => decisions[id] === "BLOCKED_DECISION"
  );

  return {
    envTier: cfg.TANGO_ENV_TIER,
    paymentsMode: cfg.PAYMENTS_MODE,
    demoMode: cfg.TANGO_DEMO_MODE,
    pspProvider: cfg.PSP_PROVIDER,
    kycProvider: cfg.KYC_PROVIDER,
    storageDriver: cfg.STORAGE_DRIVER,
    emailProvider: cfg.EMAIL_PROVIDER,
    rateLimitDriver: cfg.RATE_LIMIT_DRIVER,
    selectedSepaRail: cfg.SELECTED_SEPA_RAIL,
    ledgerChartVersion: cfg.LEDGER_CHART_VERSION,
    fundingEnabled: cfg.FUNDING_ENABLED && !cfg.EMERGENCY_STOP_ACTIVE,
    releaseEnabled: cfg.RELEASE_ENABLED && !cfg.EMERGENCY_STOP_ACTIVE,
    refundEnabled: cfg.REFUND_ENABLED, // Emergency stop preserves supervised refunds!
    feeCollectionEnabled: cfg.FEE_COLLECTION_ENABLED,
    esignatureEnabled: cfg.ESIGNATURE_ENABLED,
    ordinaryInvoiceIssuanceEnabled: cfg.ORDINARY_INVOICE_ISSUANCE_ENABLED,
    aiAllowRealDocuments: cfg.AI_ALLOW_REAL_DOCUMENTS && !cfg.AI_KILL_SWITCH_ACTIVE,
    aiContractRadarEnabled: cfg.AI_CONTRACT_RADAR_ENABLED && !cfg.AI_KILL_SWITCH_ACTIVE,
    aiCommunicationsEnabled:
      cfg.AI_COMMUNICATIONS_ENABLED && !cfg.AI_KILL_SWITCH_ACTIVE,
    aiScopeToSequestreBeta:
      cfg.AI_SCOPE_TO_SEQUESTRE_BETA && !cfg.AI_KILL_SWITCH_ACTIVE,
    aiAcceptanceDesignBeta:
      cfg.AI_ACCEPTANCE_DESIGN_BETA && !cfg.AI_KILL_SWITCH_ACTIVE,
    aiKillSwitchActive: cfg.AI_KILL_SWITCH_ACTIVE,
    staffMfaRequired: cfg.STAFF_MFA_REQUIRED,
    reconciliationEnabled: cfg.RECONCILIATION_ENABLED,
    emergencyStopActive: cfg.EMERGENCY_STOP_ACTIVE,
    cardMaxPerIntentCents: cfg.CARD_MAX_PER_INTENT_CENTS ?? 300_000,
    deadlineAutoReleaseEnabled: Boolean(cfg.DEADLINE_AUTO_RELEASE_ENABLED),
    franceOnlyB2bEnabled: cfg.FRANCE_ONLY_B2B_ENABLED ?? true,
    liveMaxPerTxCents: cfg.LIVE_MAX_PER_TX_CENTS,
    liveMaxAggregateCents: cfg.LIVE_MAX_AGGREGATE_CENTS,
    blockedDecisions,
    releaseLevel: cfg.PAYMENTS_MODE === "sandbox" ? "R1" : "R0",
  };
}
