import { z } from "zod";
import {
  assertSafeRuntimeStartup,
  type PreflightDecisionId,
  type PreflightDecisionStatus,
  type RuntimeCapabilitySnapshot,
} from "./capabilities";

export * from "./capabilities";
export * from "./observability";

const boolFromEnv = (defaultValue: "true" | "false") =>
  z
    .string()
    .default(defaultValue)
    .transform((v) => v === "true" || v === "1");

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  TANGO_ENV_TIER: z
    .enum(["local_demo", "ci_test", "sandbox_staging", "live_production"])
    .default("local_demo"),
  APP_URL: z.string().default("http://localhost:3000"),
  TANGO_DEMO_MODE: boolFromEnv("true"),
  DATABASE_URL: z.string().default("pglite://.data/pglite"),
  DB_POOL_MAX: z.coerce.number().int().positive().default(15),
  DB_IDLE_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
  DB_CONNECT_TIMEOUT_MS: z.coerce.number().int().positive().default(5_000),
  SESSION_SECRET: z
    .string()
    .min(16)
    .default("tango-stage1-local-dev-session-secret-replace-in-prod"),
  CLIENT_TOKEN_PEPPER: z
    .string()
    .min(16)
    .default("tango-stage1-local-dev-token-pepper-replace-in-prod"),
  PSP_WEBHOOK_SECRET: z
    .string()
    .min(16)
    .default("whsec_tango_stage1_simulated_psp_secret"),
  PSP_WEBHOOK_PREVIOUS_SECRET: z.string().optional().default(""),
  PSP_WEBHOOK_TOLERANCE_SECONDS: z.coerce.number().int().positive().default(300),

  // Stage 2 Provider & Capability Controls (all live capabilities disabled by default)
  PAYMENTS_MODE: z.enum(["simulated", "sandbox", "live"]).default("simulated"),
  PSP_PROVIDER: z.string().default("simulated"),
  KYC_PROVIDER: z.string().default("simulated"),
  SELECTED_SEPA_RAIL: z
    .enum(["UNSELECTED", "SEPA_CREDIT_TRANSFER", "SEPA_DIRECT_DEBIT"])
    .default("UNSELECTED"),
  LEDGER_CHART_VERSION: z
    .enum(["CHART_V1_STAGE1_MIRROR", "CHART_V2_PRODUCTION_DRAFT"])
    .default("CHART_V1_STAGE1_MIRROR"),

  // Lemonway REST API v2 Sandbox & Hybrid Demo Configuration
  LEMONWAY_API_BASE_URL: z
    .string()
    .default("https://sandbox-api.lemonway.fr"),
  LEMONWAY_WEBKIT_BASE_URL: z
    .string()
    .default("https://sandbox-webkit.lemonway.fr"),
  LEMONWAY_ENV_NAME: z.string().optional().default("tango-sandbox"),
  LEMONWAY_BASIC_API_KEY: z.string().optional().default(""),
  LEMONWAY_MERCHANT_SC_ACCOUNT_ID: z.string().default("SC"),
  LEMONWAY_DEFAULT_PSU_IP: z.string().default("127.0.0.1"),
  LEMONWAY_PROXY_URL: z.string().optional().default(""),
  LEMONWAY_USE_LOCAL_EMULATOR: boolFromEnv("true"),
  LEMONWAY_HYBRID_SANDBOX_ENABLED: boolFromEnv("true"),
  LEMONWAY_WEBHOOK_TOKEN: z.string().optional().default(""),
  LEMONWAY_ALLOWED_IPS: z.string().optional().default(""),
  CARD_MAX_PER_INTENT_CENTS: z.coerce.number().int().positive().default(300_000),
  DEADLINE_AUTO_RELEASE_ENABLED: boolFromEnv("false"),
  FRANCE_ONLY_B2B_ENABLED: boolFromEnv("true"),
  D_PSP_001_SANDBOX_APPROVED: boolFromEnv("false"),
  D_FEE_001_SANDBOX_APPROVED: boolFromEnv("false"),
  STORAGE_DRIVER: z.enum(["local", "s3_compatible"]).default("local"),
  STORAGE_LOCAL_DIR: z.string().default(".data/storage"),
  S3_ENDPOINT: z.string().optional().default(""),
  S3_REGION: z.string().default("eu-west-3"),
  S3_BUCKET_PRIVATE: z.string().optional().default(""),
  S3_KMS_KEY_ID: z.string().optional().default(""),

  EMAIL_PROVIDER: z
    .enum(["local_catcher", "resend", "postmark", "smtp", "transactional_smtp"])
    .default("local_catcher"),
  MAILPIT_SMTP_HOST: z.string().default("localhost"),
  MAILPIT_SMTP_PORT: z.coerce.number().default(1025),
  MAILPIT_HTTP_URL: z.string().default("http://localhost:8025"),
  EMAIL_FROM: z
    .string()
    .default("Tango Séquestre <notifications@usetango.fr>"),
  RESEND_API_KEY: z.string().optional().default(""),
  POSTMARK_SERVER_TOKEN: z.string().optional().default(""),
  SMTP_URL: z.string().optional().default(""),
  PILOT_ALERT_EMAIL: z.string().default("founders@usetango.fr"),
  PILOT_INVITE_ONLY_AUTH: boolFromEnv("true"),
  PILOT_ALLOWED_EMAILS: z.string().optional().default(""),
  SANDBOX_TTL_HOURS: z.coerce.number().int().positive().default(24),
  NEXT_PUBLIC_PLAUSIBLE_DOMAIN: z.string().optional().default(""),

  // Legal Identity & Mandatory French LCEN Disclosures (configurable via env without code edits)
  TANGO_LEGAL_ENTITY_NAME: z.string().default("Tango"),
  TANGO_LEGAL_ENTITY_STATUS: z
    .string()
    .default("Société par actions simplifiée (SAS) en cours de constitution"),
  TANGO_LEGAL_PUBLISHER_NAME: z.string().default("Direction de la publication Tango"),
  TANGO_LEGAL_CONTACT_EMAIL: z.string().default("contact@usetango.fr"),
  TANGO_LEGAL_DPO_EMAIL: z.string().default("privacy@usetango.fr"),
  TANGO_LEGAL_HOST_NAME: z
    .string()
    .default("Infrastructure Cloud Européenne (Région UE — Paris, France)"),
  TANGO_LEGAL_HOST_ADDRESS: z
    .string()
    .default("Union Européenne (France, Île-de-France)"),
  TANGO_LEGAL_REGISTERED_ADDRESS: z
    .string()
    .default("Paris, France"),
  TANGO_LEGAL_SIREN: z.string().optional().default(""),
  TANGO_LEGAL_RCS: z.string().optional().default(""),

  RATE_LIMIT_DRIVER: z
    .enum(["memory_dev", "postgres_distributed"])
    .default("postgres_distributed"),
  TRUSTED_PROXY_COUNT: z.coerce.number().int().nonnegative().default(0),

  FUNDING_ENABLED: boolFromEnv("false"),
  RELEASE_ENABLED: boolFromEnv("false"),
  REFUND_ENABLED: boolFromEnv("false"),
  FEE_COLLECTION_ENABLED: boolFromEnv("false"),
  ESIGNATURE_ENABLED: boolFromEnv("false"),
  ORDINARY_INVOICE_ISSUANCE_ENABLED: boolFromEnv("false"),

  AI_PROVIDER: z.enum(["mock", "anthropic", "mistral"]).default("mock"),
  AI_ALLOW_REAL_DOCUMENTS: boolFromEnv("false"),
  AI_CONTRACT_RADAR_ENABLED: boolFromEnv("false"),
  AI_COMMUNICATIONS_ENABLED: boolFromEnv("false"),
  AI_SCOPE_TO_SEQUESTRE_BETA: boolFromEnv("false"),
  AI_ACCEPTANCE_DESIGN_BETA: boolFromEnv("false"),
  AI_KILL_SWITCH_ACTIVE: boolFromEnv("false"),
  AI_QUALITY_MODEL: z.string().default("claude-sonnet-4-20250514"),
  AI_VOLUME_MODEL: z.string().default("mistral-small-latest"),
  AI_MONTHLY_COST_ALERT_CENTS_PER_USER: z.coerce
    .number()
    .int()
    .positive()
    .default(150),
  ANTHROPIC_API_KEY: z.string().optional().default(""),
  MISTRAL_API_KEY: z.string().optional().default(""),

  STAFF_MFA_REQUIRED: boolFromEnv("false"),
  RECONCILIATION_ENABLED: boolFromEnv("true"),
  EMERGENCY_STOP_ACTIVE: boolFromEnv("false"),
  LIVE_MAX_PER_TX_CENTS: z.coerce.number().int().nonnegative().default(0),
  LIVE_MAX_AGGREGATE_CENTS: z.coerce.number().int().nonnegative().default(0),
});

export type TangoConfig = z.infer<typeof envSchema>;

export function getConfig(
  overrides?: Record<string, string | undefined>
): TangoConfig {
  const isVercelServerless =
    (overrides?.VERCEL ?? process.env.VERCEL) === "1" ||
    Boolean(overrides?.VERCEL ?? process.env.VERCEL);
  const vercelHost =
    overrides?.VERCEL_PROJECT_PRODUCTION_URL ??
    process.env.VERCEL_PROJECT_PRODUCTION_URL ??
    overrides?.VERCEL_URL ??
    process.env.VERCEL_URL;

  const raw = {
    ...process.env,
    ...(isVercelServerless && !process.env.DATABASE_URL && !overrides?.DATABASE_URL
      ? { DATABASE_URL: "pglite:///tmp/tango-pglite" }
      : {}),
    ...(isVercelServerless &&
    !process.env.STORAGE_LOCAL_DIR &&
    !process.env.LOCAL_STORAGE_PATH &&
    !overrides?.STORAGE_LOCAL_DIR
      ? { STORAGE_LOCAL_DIR: "/tmp/tango-storage" }
      : {}),
    ...(isVercelServerless &&
    vercelHost &&
    !process.env.APP_URL &&
    !overrides?.APP_URL
      ? { APP_URL: `https://${vercelHost}` }
      : {}),
    ...(process.env.LOCAL_STORAGE_PATH && !overrides?.STORAGE_LOCAL_DIR
      ? { STORAGE_LOCAL_DIR: process.env.LOCAL_STORAGE_PATH }
      : {}),
    ...overrides,
  };
  return envSchema.parse(raw);
}

export function getValidatedRuntimeCapabilities(
  overrides?: Record<string, string | undefined>,
  decisionOverrides?: Partial<Record<PreflightDecisionId, PreflightDecisionStatus>>
): { config: TangoConfig; capabilities: RuntimeCapabilitySnapshot } {
  const config = getConfig(overrides);
  const capabilities = assertSafeRuntimeStartup(config, decisionOverrides);
  return { config, capabilities };
}

function extractMonorepoRootFromPath(rawPath: string): string | null {
  const markers = [
    "/packages/config",
    "\\packages\\config",
    "/apps/web",
    "\\apps\\web",
    "/apps/worker",
    "\\apps\\worker",
    "/packages/",
    "\\packages\\",
  ];
  for (const marker of markers) {
    const idx = rawPath.indexOf(marker);
    if (idx > 0) {
      return rawPath.slice(0, idx);
    }
  }
  return null;
}

export function getWorkspaceRoot(): string {
  if (process.env.TANGO_WORKSPACE_ROOT) {
    return process.env.TANGO_WORKSPACE_ROOT;
  }

  const fsMod =
    typeof process !== "undefined" && typeof process.getBuiltinModule === "function"
      ? (process.getBuiltinModule("node:fs") as
          | { existsSync?: (target: string) => boolean }
          | undefined)
      : undefined;
  const pathMod =
    typeof process !== "undefined" && typeof process.getBuiltinModule === "function"
      ? (process.getBuiltinModule("node:path") as
          | { join?: (...segments: string[]) => string }
          | undefined)
      : undefined;

  try {
    if (
      typeof import.meta !== "undefined" &&
      typeof import.meta.url === "string" &&
      import.meta.url.startsWith("file:")
    ) {
      const filePath = decodeURIComponent(new URL(import.meta.url).pathname);
      const normalizedFilePath = /^\/[A-Za-z]:\//.test(filePath)
        ? filePath.slice(1)
        : filePath;
      const fromModule = extractMonorepoRootFromPath(normalizedFilePath);
      if (fromModule && (!fsMod?.existsSync || fsMod.existsSync(fromModule))) {
        return fromModule;
      }
    }
  } catch {
    // Ignore in bundled browser/non-file runtimes
  }

  const cwd = process.cwd();
  const fromCwd = extractMonorepoRootFromPath(cwd);
  if (fromCwd && (!fsMod?.existsSync || fsMod.existsSync(fromCwd))) {
    return fromCwd;
  }

  if (fsMod?.existsSync && pathMod?.join) {
    if (fsMod.existsSync(pathMod.join(cwd, "pnpm-workspace.yaml"))) {
      return cwd;
    }
    const nestedWebsite = pathMod.join(cwd, "website");
    if (
      fsMod.existsSync(pathMod.join(nestedWebsite, "pnpm-workspace.yaml"))
    ) {
      return nestedWebsite;
    }
  }

  return cwd;
}

export const BRAND_TOKENS = {
  colors: {
    navy: "#1F2440",
    ivory: "#FAF6F0",
    coral: "#E85D3D",
    peach: "#F2B880",
    blueGreyDark: "#6B7290",
    blueGreyLight: "#A8ADC4",
    beige: "#E0D7C9",
  },
  fonts: {
    serif: "Oranienbaum, Georgia, serif",
    sans: "Liter, Inter, system-ui, sans-serif",
    mono: "'JetBrains Mono', monospace",
  },
} as const;

export interface LegalSourceEntry {
  id: string;
  titleFr: string;
  titleEn: string;
  reference: string;
  url: string;
  jurisdiction: "FR" | "EU";
  effectiveDate: string;
  lastReviewedDate: string;
  reviewRequired: boolean;
  summaryFr: string;
  summaryEn: string;
}

/**
 * Curated, versioned legal-source registry for Contract Radar, Communications Engine, & editorial pages.
 * Changes are tracked in version control and reviewed by Legal; citations outside this registry are rejected.
 */
export const SAMPLE_LEGAL_SOURCE_REGISTRY: readonly LegalSourceEntry[] = [
  {
    id: "FR-CCOM-L441-10",
    titleFr: "Délais de paiement interentreprises et indemnité forfaitaire de recouvrement",
    titleEn: "B2B statutory payment terms and fixed recovery indemnity",
    reference: "Code de commerce, art. L. 441-10 & D. 441-5",
    url: "https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000038414427",
    jurisdiction: "FR",
    effectiveDate: "2019-04-26",
    lastReviewedDate: "2026-09-25",
    reviewRequired: true,
    summaryFr:
      "Plafonne les délais de paiement convenus entre professionnels à 60 jours nets à compter de l'émission de la facture (ou 45 jours fin de mois si stipulé) et prévoit une indemnité forfaitaire de 40 € pour frais de recouvrement.",
    summaryEn:
      "Caps agreed B2B payment terms at 60 net days from invoice date (or 45 days end-of-month if agreed) and provides a €40 fixed recovery indemnity.",
  },
  {
    id: "FR-CPI-L131-3",
    titleFr: "Formalisme et délimitation de la cession des droits d'auteur",
    titleEn: "Specificity requirements for copyright assignment",
    reference: "Code de la propriété intellectuelle, art. L. 131-3",
    jurisdiction: "FR",
    url: "https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000032856338",
    effectiveDate: "2016-07-08",
    lastReviewedDate: "2026-09-25",
    reviewRequired: true,
    summaryFr:
      "Exige que chacun des droits cédés fasse l'objet d'une mention distincte dans l'acte de cession et que le domaine d'exploitation soit délimité quant à son étendue, sa destination, son lieu et sa durée.",
    summaryEn:
      "Requires each assigned right to be distinctly listed and delimited as to scope, purpose, territory, and duration.",
  },
  {
    id: "FR-CCIV-1217",
    titleFr: "Inexécution contractuelle et exception d'inexécution",
    titleEn: "Contractual non-performance and remedies",
    reference: "Code civil, art. 1217 & 1224",
    jurisdiction: "FR",
    url: "https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000036829852",
    effectiveDate: "2018-10-01",
    lastReviewedDate: "2026-09-25",
    reviewRequired: true,
    summaryFr:
      "Encadre les recours en cas d'inexécution et les conditions de résolution unilatérale ou contractuelle.",
    summaryEn:
      "Governs remedies for breach of contract and conditions for unilateral or termination clauses.",
  },
  {
    id: "FR-CCOM-L442-1",
    titleFr: "Déséquilibre significatif dans les droits et obligations des parties",
    titleEn: "Significant imbalance in B2B commercial obligations",
    reference: "Code de commerce, art. L. 442-1",
    jurisdiction: "FR",
    url: "https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000038414459",
    effectiveDate: "2019-04-26",
    lastReviewedDate: "2026-09-25",
    reviewRequired: true,
    summaryFr:
      "Engage la responsabilité de tout acteur économique soumettant son partenaire à des obligations créant un déséquilibre significatif (ex. révisions illimitées sans contrepartie ou résiliation discrétionnaire sans indemnisation des travaux réalisés).",
    summaryEn:
      "Prohibits subjecting a commercial partner to obligations creating a significant imbalance (e.g., unlimited unpaid revisions or arbitrary termination without compensation for work performed).",
  },
  {
    id: "FR-CCIV-1104",
    titleFr: "Bonne foi contractuelle et proportionnalité des clauses restrictives",
    titleEn: "Contractual good faith and proportionality of restrictive covenants",
    reference: "Code civil, art. 1104 & Jurisprudence Cass. com. (Non-concurrence)",
    jurisdiction: "FR",
    url: "https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000032040787",
    effectiveDate: "2016-10-01",
    lastReviewedDate: "2026-09-25",
    reviewRequired: true,
    summaryFr:
      "Les clauses de non-concurrence entre professionnels doivent être limitées dans le temps, dans l'espace et quant à l'activité visée, et proportionnées aux intérêts légitimes du créancier.",
    summaryEn:
      "Non-compete clauses must be bounded in duration, geography, and scope of activity, and proportionate to legitimate business interests.",
  },
  {
    id: "EU-AI-ACT-ART50",
    titleFr: "Obligations de transparence pour certains systèmes d'IA",
    titleEn: "Transparency obligations for certain AI systems",
    reference: "Règlement (UE) 2024/1689 (AI Act), art. 50",
    jurisdiction: "EU",
    url: "https://eur-lex.europa.eu/eli/reg/2024/1689/oj",
    effectiveDate: "2026-08-02",
    lastReviewedDate: "2026-09-25",
    reviewRequired: true,
    summaryFr:
      "Impose un étiquetage explicite des contenus générés ou assistés par l'IA et le maintien d'une supervision humaine.",
    summaryEn:
      "Requires explicit labeling of AI-generated or assisted content and appropriate human oversight.",
  },
] as const;
