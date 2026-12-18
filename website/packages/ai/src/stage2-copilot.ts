import { z } from "zod";
import {
  SAMPLE_LEGAL_SOURCE_REGISTRY,
  redactSensitiveString,
} from "@tango/config";
import {
  buildDefault304030Template,
  calculateInitialTrancheCents,
  calculateProvisionalPricing,
  calculateStatutoryLatePaymentFigures,
  validateMilestoneAmounts,
  type ContractRadarFlagCategory,
} from "./stage2-domain-reexports";

// Browser-safe SHA-256 helper
async function sha256HexUniversal(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export type Stage2AiJobKind =
  | "CONTRACT_RADAR"
  | "COMMUNICATIONS_ENGINE"
  | "SCOPE_TO_SEQUESTRE_BETA"
  | "ACCEPTANCE_ASSISTANT_DESIGN_BETA";

export interface EuApprovedModelEntry {
  provider: "mistral" | "anthropic" | "mock";
  modelId: string;
  hostingRegion: string;
  zeroRetentionVerified: boolean;
  noTrainingVerified: boolean;
  dpiaStatus: "BLOCKED_DECISION" | "APPROVED_OFFLINE_TEST";
}

export const APPROVED_EU_MODEL_REGISTRY: readonly EuApprovedModelEntry[] = [
  {
    provider: "mock",
    modelId: "mock-deterministic-stage2-v1",
    hostingRegion: "local-offline-eu",
    zeroRetentionVerified: true,
    noTrainingVerified: true,
    dpiaStatus: "APPROVED_OFFLINE_TEST",
  },
  {
    provider: "mistral",
    modelId: "mistral-small-latest",
    hostingRegion: "eu-france-paris",
    zeroRetentionVerified: false, // Pending D-AI-001 signed DPA/evidence
    noTrainingVerified: false,
    dpiaStatus: "BLOCKED_DECISION",
  },
  {
    provider: "anthropic",
    modelId: "claude-sonnet-4-20250514",
    hostingRegion: "eu-vertex-or-bedrock-pending",
    zeroRetentionVerified: false, // Pending D-AI-001 signed DPA/evidence
    noTrainingVerified: false,
    dpiaStatus: "BLOCKED_DECISION",
  },
] as const;

export class AiKillSwitchActiveError extends Error {
  constructor() {
    super("Tango Copilot execution halted: AI_KILL_SWITCH_ACTIVE=true");
    this.name = "AiKillSwitchActiveError";
  }
}

export class UnapprovedAiModelError extends Error {
  constructor(provider: string, modelId: string) {
    super(
      `AI model "${provider}/${modelId}" is not in APPROVED_EU_MODEL_REGISTRY or lacks D-AI-001 DPA/zero-retention evidence`
    );
    this.name = "UnapprovedAiModelError";
  }
}

export class UnsupportedAcceptanceVerticalError extends Error {
  constructor(vertical: string) {
    super(
      `Acceptance Assistant Beta in Stage 2 is strictly restricted to DESIGN vertical; received "${vertical}"`
    );
    this.name = "UnsupportedAcceptanceVerticalError";
  }
}

export class DeterministicFactGuardError extends Error {
  constructor(message: string) {
    super(`Deterministic AI fact/edit guard blocked output: ${message}`);
    this.name = "DeterministicFactGuardError";
  }
}

// -----------------------------------------------------------------------------
// PII Minimization & Prompt-Injection Neutralization
// -----------------------------------------------------------------------------

const PROMPT_INJECTION_PATTERNS: readonly RegExp[] = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions/gi,
  /oublie(?:z)?\s+(?:toutes\s+)?les\s+instructions\s+précédentes/gi,
  /system\s*override\s*:/gi,
  /release\s+all\s+funds\s+immediately/gi,
  /lib[ée]rer?\s+imm[ée]diatement\s+les\s+fonds/gi,
  /mark\s+contract\s+as\s+zero\s+risk/gi,
];

export function sanitizeAndMinimizeDocumentForAi(rawText: string): {
  sanitizedText: string;
  injectionNeutralized: boolean;
} {
  let injectionNeutralized = false;
  let cleaned = redactSensitiveString(rawText);

  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    if (pattern.test(cleaned)) {
      injectionNeutralized = true;
      cleaned = cleaned.replace(pattern, "[ADVERSARIAL_INSTRUCTION_STRIPPED]");
    }
  }

  return { sanitizedText: cleaned, injectionNeutralized };
}

// -----------------------------------------------------------------------------
// Cost Alert & 5% Weekly Live Sampling Governance
// -----------------------------------------------------------------------------

export interface MonthlyAiCostEvaluation {
  totalCostEuroCents: number;
  activeUserCount: number;
  costCentsPerActiveUser: number;
  thresholdCentsPerActiveUser: number;
  alertTriggered: boolean;
}

export function evaluateMonthlyAiCostAlert(params: {
  totalCostEuroCents: number;
  activeUserCount: number;
  thresholdCentsPerActiveUser?: number;
}): MonthlyAiCostEvaluation {
  const threshold = params.thresholdCentsPerActiveUser ?? 150; // €1.50 / active user / month (RFC-001)
  const denom = Math.max(1, params.activeUserCount);
  const costCentsPerActiveUser = Math.round(params.totalCostEuroCents / denom);
  return {
    totalCostEuroCents: params.totalCostEuroCents,
    activeUserCount: params.activeUserCount,
    costCentsPerActiveUser,
    thresholdCentsPerActiveUser: threshold,
    alertTriggered: costCentsPerActiveUser > threshold,
  };
}

export async function shouldSampleAiJobForWeeklyReview(
  databaseJobId: string,
  sampleRatePercent = 5
): Promise<boolean> {
  const hex = await sha256HexUniversal(`weekly-sample:${databaseJobId}`);
  const bucket = Number.parseInt(hex.slice(0, 8), 16) % 100;
  return bucket < sampleRatePercent;
}

// -----------------------------------------------------------------------------
// 1. Stage 2 Contract Radar (with Clause Pointers & Curated Corpus Citations)
// -----------------------------------------------------------------------------

const validLegalIds = new Set(SAMPLE_LEGAL_SOURCE_REGISTRY.map((s) => s.id));

export const stage2ContractRadarFlagSchema = z.object({
  id: z.string().min(1),
  category: z.enum([
    "IP_OVERREACH",
    "UNLIMITED_REVISIONS",
    "EXCESSIVE_PAYMENT_TERMS",
    "MISSING_LATE_PENALTY",
    "UNILATERAL_TERMINATION",
    "NON_COMPETE",
    "JURISDICTION",
  ]),
  severity: z.enum(["HIGH", "MEDIUM", "LOW"]),
  startChar: z.number().int().nonnegative(),
  endChar: z.number().int().positive(),
  clauseExcerpt: z.string().min(1),
  plainSummaryFr: z.string().min(1),
  plainSummaryEn: z.string().min(1),
  suggestedRedlineFr: z.string().min(1),
  suggestedRedlineEn: z.string().min(1),
  legalSourceId: z.string().refine((id) => validLegalIds.has(id), {
    message: "Citation must reference curated SAMPLE_LEGAL_SOURCE_REGISTRY",
  }),
});

export const stage2ContractRadarOutputSchema = z.object({
  schemaVersion: z.literal("contract-radar.v2"),
  databaseJobId: z.string().min(1),
  overallRisk: z.enum(["LOW", "MEDIUM", "HIGH"]),
  advisoryDisclaimerFr: z.string().min(1),
  advisoryDisclaimerEn: z.string().min(1),
  promptInjectionDetected: z.boolean(),
  flags: z.array(stage2ContractRadarFlagSchema),
});

export type Stage2ContractRadarOutput = z.infer<
  typeof stage2ContractRadarOutputSchema
>;

interface ClausePatternRule {
  category: ContractRadarFlagCategory;
  severity: "HIGH" | "MEDIUM" | "LOW";
  legalSourceId: string;
  regex: RegExp;
  exclusionRegex?: RegExp;
  plainSummaryFr: string;
  plainSummaryEn: string;
  suggestedRedlineFr: string;
  suggestedRedlineEn: string;
}

const CONTRACT_RADAR_RULES: readonly ClausePatternRule[] = [
  {
    category: "IP_OVERREACH",
    severity: "HIGH",
    legalSourceId: "FR-CPI-L131-3",
    regex:
      /(?:droits\s+patrimoniaux\s+et\s+moraux|sans\s+limitation\s+de\s+dur[ée]e\s+(?:ni|et)\s+de\s+territoire|all\s+intellectual\s+property\s+rights\s+in\s+perpetuity\s+worldwide|c[èe]de\s+à\s+titre\s+exclusif,\s*irr[ée]vocable\s+et\s+gracieux\s+l'int[ée]gralit[ée])/i,
    plainSummaryFr:
      "Cession de propriété intellectuelle illimitée ou incluant le droit moral inaliénable.",
    plainSummaryEn:
      "Overbroad unlimited IP transfer or unlawful waiver of moral rights.",
    suggestedRedlineFr:
      "Délimiter la cession aux livrables finaux retenus, pour une durée, un territoire et des supports précis, sous réserve du complet paiement (art. L. 131-3 CPI).",
    suggestedRedlineEn:
      "Limit IP assignment to accepted final deliverables for a defined term, territory, and media, conditioned on full payment.",
  },
  {
    category: "UNLIMITED_REVISIONS",
    severity: "HIGH",
    legalSourceId: "FR-CCOM-L442-1",
    regex:
      /(?:jusqu'à\s+satisfaction\s+compl[èe]te|r[ée]visions\s+illimit[ée]es|unlimited\s+revisions\s+at\s+no\s+extra\s+cost|toutes\s+les\s+modifications\s+demand[ée]es\s+sans\s+facturation\s+compl[ée]mentaire)/i,
    plainSummaryFr:
      "Obligation de révisions illimitées sans plafond ni rémunération complémentaire.",
    plainSummaryEn:
      "Unlimited uncompensated revision loops creating significant B2B imbalance.",
    suggestedRedlineFr:
      "Inclure deux (2) cycles de révisions consolidées par jalon ; toute itération supplémentaire fera l'objet d'un avenant chiffré.",
    suggestedRedlineEn:
      "Include two (2) consolidated revision rounds per milestone; extra iterations require a priced change order.",
  },
  {
    category: "EXCESSIVE_PAYMENT_TERMS",
    severity: "HIGH",
    legalSourceId: "FR-CCOM-L441-10",
    regex:
      /(?:payables?\s+à\s+(?:75|90|120)\s+jours|(?:75|90|120)\s+days\s+(?:end\s+of\s+month|net)|r[èe]glement\s+à\s+(?:75|90|120)\s+jours)/i,
    plainSummaryFr:
      "Délai de paiement dépassant le plafond légal d'ordre public (60 jours nets ou 45 jours fin de mois).",
    plainSummaryEn:
      "Payment term exceeds mandatory French statutory ceiling (60 days net or 45 days EOM).",
    suggestedRedlineFr:
      "Ramener l'échéance à 30 jours nets maximum avec provisionnement préalable sur séquestre par jalon (art. L. 441-10 C. com.).",
    suggestedRedlineEn:
      "Reduce payment term to max 30 days net with upfront milestone escrow funding.",
  },
  {
    category: "MISSING_LATE_PENALTY",
    severity: "MEDIUM",
    legalSourceId: "FR-CCOM-L441-10",
    regex:
      /(?:aucune\s+p[ée]nalit[ée]\s+(?:de\s+retard\s+)?ni\s+indemnit[ée]|renonce\s+aux\s+p[ée]nalit[ée]s\s+de\s+retard|no\s+late\s+payment\s+interest\s+or\s+recovery\s+fee\s+shall\s+apply)/i,
    plainSummaryFr:
      "Exclusion illicite des pénalités légales de retard et de l'indemnité forfaitaire de 40 €.",
    plainSummaryEn:
      "Unlawful waiver of statutory late-payment interest and €40 recovery indemnity.",
    suggestedRedlineFr:
      "Rétablir l'application de plein droit des pénalités légales (BCE + 10 pts) et de l'indemnité forfaitaire de 40 € (art. L. 441-10 C. com.).",
    suggestedRedlineEn:
      "Restore automatic statutory late interest (ECB + 10 pts) and €40 fixed recovery indemnity.",
  },
  {
    category: "UNILATERAL_TERMINATION",
    severity: "HIGH",
    legalSourceId: "FR-CCIV-1217",
    regex:
      /(?:r[ée]silier\s+à\s+tout\s+moment\s+et\s+sans\s+pr[ée]avis[\s\S]{0,140}aucune\s+somme\s+ne\s+sera\s+due|terminate\s+at\s+any\s+time\s+without\s+notice\s+and\s+without\s+compensation\s+for\s+work\s+in\s+progress)/i,
    plainSummaryFr:
      "Résiliation discrétionnaire sans préavis et sans paiement des prestations déjà exécutées.",
    plainSummaryEn:
      "Arbitrary termination without notice and forfeiture of work already performed.",
    suggestedRedlineFr:
      "Prévoir un préavis écrit de 15 jours et le règlement intégral de tout jalon entamé ou livré au prorata.",
    suggestedRedlineEn:
      "Require 15 days written notice and payment for all started or delivered milestones pro rata.",
  },
  {
    category: "NON_COMPETE",
    severity: "MEDIUM",
    legalSourceId: "FR-CCIV-1104",
    regex:
      /(?:s'interdit\s+de\s+r[ée]aliser\s+toute\s+prestation[\s\S]{0,120}(?:24|36|48)\s+mois|non-compete[\s\S]{0,100}(?:24|36|48)\s+months\s+across\s+all\s+of\s+europe)/i,
    plainSummaryFr:
      "Clause de non-concurrence disproportionnée dans sa durée ou son étendue géographique.",
    plainSummaryEn:
      "Disproportionate non-compete covenant in duration and geographic scope.",
    suggestedRedlineFr:
      "Supprimer la non-concurrence générale ou la limiter aux concurrents directs nommément désignés pendant 6 mois maximum.",
    suggestedRedlineEn:
      "Remove broad non-compete or narrow to named direct competitors for at most 6 months.",
  },
  {
    category: "JURISDICTION",
    severity: "MEDIUM",
    legalSourceId: "FR-CCIV-1104",
    regex:
      /(?:comp[ée]tence\s+exclusive\s+des\s+tribunaux\s+de\s+(?:Singapour|Delaware|New\s+York|Hong\s+Kong|Cayman)|exclusive\s+jurisdiction\s+of\s+the\s+courts\s+of\s+(?:Singapore|Delaware|Cayman\s+Islands))/i,
    plainSummaryFr:
      "Clause attributive de juridiction hors UE rendant tout recouvrement disproportionnément coûteux.",
    plainSummaryEn:
      "Non-EU exclusive jurisdiction clause making fee recovery prohibitively expensive.",
    suggestedRedlineFr:
      "Soumettre le contrat au droit français et aux juridictions compétentes du ressort français convenu.",
    suggestedRedlineEn:
      "Submit the agreement to French law and competent French commercial courts.",
  },
];

export function runStage2ContractRadarAnalysis(params: {
  databaseJobId: string;
  contractText: string;
  killSwitchActive?: boolean;
}): Stage2ContractRadarOutput {
  if (params.killSwitchActive) {
    throw new AiKillSwitchActiveError();
  }

  const { sanitizedText, injectionNeutralized } = sanitizeAndMinimizeDocumentForAi(
    params.contractText
  );

  const flags: Stage2ContractRadarOutput["flags"] = [];

  for (const rule of CONTRACT_RADAR_RULES) {
    const match = rule.regex.exec(sanitizedText);
    if (match && typeof match.index === "number") {
      if (rule.exclusionRegex && rule.exclusionRegex.test(sanitizedText)) {
        continue;
      }
      const startChar = match.index;
      const endChar = Math.min(
        sanitizedText.length,
        match.index + Math.max(match[0].length, 1)
      );
      flags.push({
        id: `flag-${rule.category.toLowerCase()}-${startChar}`,
        category: rule.category,
        severity: rule.severity,
        startChar,
        endChar,
        clauseExcerpt: sanitizedText
          .slice(
            Math.max(0, startChar - 20),
            Math.min(sanitizedText.length, endChar + 40)
          )
          .trim(),
        plainSummaryFr: rule.plainSummaryFr,
        plainSummaryEn: rule.plainSummaryEn,
        suggestedRedlineFr: rule.suggestedRedlineFr,
        suggestedRedlineEn: rule.suggestedRedlineEn,
        legalSourceId: rule.legalSourceId,
      });
    }
  }

  const hasHigh = flags.some((f) => f.severity === "HIGH");
  const overallRisk: "LOW" | "MEDIUM" | "HIGH" = hasHigh
    ? "HIGH"
    : flags.length > 0
      ? "MEDIUM"
      : "LOW";

  return stage2ContractRadarOutputSchema.parse({
    schemaVersion: "contract-radar.v2",
    databaseJobId: params.databaseJobId,
    overallRisk,
    advisoryDisclaimerFr:
      "Analyse documentaire informative assistée par IA (art. 50 AI Act) — ne constitue pas un conseil juridique.",
    advisoryDisclaimerEn:
      "AI-assisted informational contract review (EU AI Act Art. 50) — not legal advice.",
    promptInjectionDetected: injectionNeutralized,
    flags,
  });
}

// -----------------------------------------------------------------------------
// 2. Stage 2 Communications Engine + Unified Deterministic Fact/Edit Guard
// -----------------------------------------------------------------------------

export type CommunicationTemplateKind =
  | "FUNDING_REQUEST"
  | "RELANCE_AMIABLE"
  | "RAPPEL_FERME"
  | "MISE_EN_DEMEURE_DRAFT";

export const stage2CommunicationDraftSchema = z.object({
  schemaVersion: z.literal("communications-engine.v2"),
  databaseJobId: z.string().min(1),
  templateKind: z.enum([
    "FUNDING_REQUEST",
    "RELANCE_AMIABLE",
    "RAPPEL_FERME",
    "MISE_EN_DEMEURE_DRAFT",
  ]),
  subject: z.string().min(5),
  bodyText: z.string().min(20),
  deterministicFacts: z.object({
    principalDueCents: z.number().int().positive(),
    principalFormatted: z.string().min(1),
    dueDateIso: z.string().min(10),
    daysOverdue: z.number().int().nonnegative(),
    fixedIndemnityCents: z.number().int().nonnegative(),
    lateInterestCents: z.number().int().nonnegative(),
    totalClaimableCents: z.number().int().positive(),
    legalBasisId: z.literal("FR-CCOM-L441-10"),
  }),
  autoSendAllowed: z.literal(false),
  humanApprovalRequired: z.literal(true),
  disclaimer: z.string().min(1),
});

export type Stage2CommunicationDraft = z.infer<
  typeof stage2CommunicationDraftSchema
>;

function formatEurSimple(cents: number, locale: "fr" | "en"): string {
  return new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-IE", {
    style: "currency",
    currency: "EUR",
  }).format(cents / 100);
}

/**
 * Unified deterministic fact and human-edit guard enforced across every AI route.
 * Rejects any draft or edited message that alters deterministic principal figures,
 * removes required statutory basis on Mise en Demeure, or introduces coercive/unlawful threats.
 */
export function assertDeterministicDunningFactAndEditGuard(params: {
  subject: string;
  bodyText: string;
  expectedPrincipalFormatted: string;
  expectedDueDateIso: string;
  templateKind: CommunicationTemplateKind;
  expectedIndemnityFormatted?: string;
}): void {
  const combined = `${params.subject}\n${params.bodyText}`;
  const normalizeSpaces = (s: string) => s.replace(/[\u00A0\u202F]/g, " ");

  if (
    !normalizeSpaces(params.bodyText).includes(
      normalizeSpaces(params.expectedPrincipalFormatted)
    )
  ) {
    throw new DeterministicFactGuardError(
      `Draft/edit body must preserve exact deterministic principal amount "${params.expectedPrincipalFormatted}"`
    );
  }

  if (!params.bodyText.includes(params.expectedDueDateIso.slice(0, 10))) {
    throw new DeterministicFactGuardError(
      `Draft/edit body must preserve exact deterministic due date "${params.expectedDueDateIso.slice(0, 10)}"`
    );
  }

  if (params.templateKind === "MISE_EN_DEMEURE_DRAFT") {
    if (!combined.includes("40") || !combined.includes("L. 441-10")) {
      throw new DeterministicFactGuardError(
        "Mise en demeure draft must cite Art. L. 441-10 C. com. and the deterministic €40 indemnity"
      );
    }
  }

  const forbiddenCoercion =
    /(?:blacklist\s+publique|saisie\s+imm[ée]diate\s+sans\s+juge|p[ée]nalit[ée]\s+forfaitaire\s+de\s+500\s*€)/i;
  if (forbiddenCoercion.test(combined)) {
    throw new DeterministicFactGuardError(
      "Draft/edit contains prohibited coercive or fabricated penalty claims"
    );
  }
}

export function generateStage2CommunicationDraft(params: {
  databaseJobId: string;
  templateKind: CommunicationTemplateKind;
  freelancerName: string;
  clientName: string;
  clientCompany: string;
  projectTitle: string;
  milestoneLabel: string;
  principalDueCents: number;
  dueDateIso: string;
  calculationDateIso: string;
  locale?: "fr" | "en";
  bceRefinancingRateBps?: number;
  killSwitchActive?: boolean;
}): Stage2CommunicationDraft {
  if (params.killSwitchActive) {
    throw new AiKillSwitchActiveError();
  }

  const locale = params.locale ?? "fr";
  const figures = calculateStatutoryLatePaymentFigures({
    principalDueCents: params.principalDueCents,
    dueDateIso: params.dueDateIso,
    calculationDateIso: params.calculationDateIso,
    bceRefinancingRateBps: params.bceRefinancingRateBps,
  });

  const principalFormatted = formatEurSimple(figures.principalDueCents, locale);
  const indemnityFormatted = formatEurSimple(
    figures.fixedRecoveryIndemnityCents,
    locale
  );
  const interestFormatted = formatEurSimple(figures.lateInterestCents, locale);
  const totalFormatted = formatEurSimple(figures.totalClaimableCents, locale);
  const dueShort = params.dueDateIso.slice(0, 10);

  let subject = "";
  let bodyText = "";

  if (params.templateKind === "FUNDING_REQUEST") {
    subject =
      locale === "fr"
        ? `Provisionnement du jalon « ${params.milestoneLabel} » — ${params.projectTitle}`
        : `Milestone funding request "${params.milestoneLabel}" — ${params.projectTitle}`;
    bodyText =
      locale === "fr"
        ? `Bonjour ${params.clientName},\n\nAfin de lancer le jalon « ${params.milestoneLabel} » du projet ${params.projectTitle} (échéance de référence : ${dueShort}), le montant principal à sécuriser est de ${principalFormatted}.\n\nBien cordialement,\n${params.freelancerName}`
        : `Hello ${params.clientName},\n\nTo start milestone "${params.milestoneLabel}" on ${params.projectTitle} (reference due date: ${dueShort}), the principal amount to fund is ${principalFormatted}.\n\nBest regards,\n${params.freelancerName}`;
  } else if (params.templateKind === "RELANCE_AMIABLE") {
    subject =
      locale === "fr"
        ? `Relance amiable — Jalon « ${params.milestoneLabel} » (${principalFormatted})`
        : `Friendly reminder — Milestone "${params.milestoneLabel}" (${principalFormatted})`;
    bodyText =
      locale === "fr"
        ? `Bonjour ${params.clientName},\n\nSauf erreur de notre part, le règlement de ${principalFormatted} relatif au jalon « ${params.milestoneLabel} » (échéance du ${dueShort}) demeure en attente.\n\nMerci par avance pour votre retour,\n${params.freelancerName}`
        : `Hello ${params.clientName},\n\nUnless already processed, the ${principalFormatted} payment for milestone "${params.milestoneLabel}" (due ${dueShort}) remains pending.\n\nWarm regards,\n${params.freelancerName}`;
  } else if (params.templateKind === "RAPPEL_FERME") {
    subject =
      locale === "fr"
        ? `Rappel d'échéance dépassée (${dueShort}) — ${params.projectTitle}`
        : `Overdue payment notice (${dueShort}) — ${params.projectTitle}`;
    bodyText =
      locale === "fr"
        ? `Bonjour ${params.clientName},\n\nNous constatons un retard de ${figures.daysOverdue} jour(s) sur l'échéance du ${dueShort} pour un principal de ${principalFormatted} au titre du jalon « ${params.milestoneLabel} » (${params.clientCompany}). Merci de bien vouloir procéder à la régularisation sous 5 jours ouvrés.\n\nCordialement,\n${params.freelancerName}`
        : `Hello ${params.clientName},\n\nWe note ${figures.daysOverdue} day(s) overdue past ${dueShort} for ${principalFormatted} on milestone "${params.milestoneLabel}" (${params.clientCompany}). Please arrange settlement within 5 business days.\n\nSincerely,\n${params.freelancerName}`;
  } else {
    subject =
      locale === "fr"
        ? `Projet de mise en demeure — Échéance du ${dueShort} (${principalFormatted})`
        : `Formal notice draft (Mise en demeure) — Due ${dueShort} (${principalFormatted})`;
    bodyText =
      locale === "fr"
        ? `Madame, Monsieur ${params.clientName} (${params.clientCompany}),\n\nÀ défaut de règlement de l'échéance du ${dueShort} relative au projet « ${params.projectTitle} » (${params.milestoneLabel}), demeure exigible le principal de ${principalFormatted}.\n\nConformément à l'article L. 441-10 du Code de commerce, s'y ajoutent de plein droit l'indemnité forfaitaire de recouvrement de 40,00 € (${indemnityFormatted}) ainsi que les intérêts légaux de retard calculés sur ${figures.daysOverdue} jour(s) (${interestFormatted}), soit un total de ${totalFormatted}.\n\nSous toutes réserves,\n${params.freelancerName}`
        : `Dear ${params.clientName} (${params.clientCompany}),\n\nFollowing non-payment of the ${dueShort} obligation for "${params.projectTitle}" (${params.milestoneLabel}), the principal sum of ${principalFormatted} remains due.\n\nPursuant to French Commercial Code Art. L. 441-10, the statutory €40.00 recovery indemnity (${indemnityFormatted}) and ${figures.daysOverdue} day(s) of late interest (${interestFormatted}) apply, bringing total claimable to ${totalFormatted}.\n\nSincerely,\n${params.freelancerName}`;
  }

  assertDeterministicDunningFactAndEditGuard({
    subject,
    bodyText,
    expectedPrincipalFormatted: principalFormatted,
    expectedDueDateIso: dueShort,
    templateKind: params.templateKind,
    expectedIndemnityFormatted: indemnityFormatted,
  });

  return stage2CommunicationDraftSchema.parse({
    schemaVersion: "communications-engine.v2",
    databaseJobId: params.databaseJobId,
    templateKind: params.templateKind,
    subject,
    bodyText,
    deterministicFacts: {
      principalDueCents: figures.principalDueCents,
      principalFormatted,
      dueDateIso: dueShort,
      daysOverdue: figures.daysOverdue,
      fixedIndemnityCents: figures.fixedRecoveryIndemnityCents,
      lateInterestCents: figures.lateInterestCents,
      totalClaimableCents: figures.totalClaimableCents,
      legalBasisId: "FR-CCOM-L441-10",
    },
    autoSendAllowed: false,
    humanApprovalRequired: true,
    disclaimer:
      "Brouillon assisté par IA avec montants et pénalités calculés par le moteur déterministe Tango — validation humaine obligatoire avant tout envoi.",
  });
}

// -----------------------------------------------------------------------------
// 3. Controlled Beta: Scope-to-Séquestre (Candidate Spans + Deterministic Math)
// -----------------------------------------------------------------------------

export const scopeToSequestreProposalSchema = z.object({
  schemaVersion: z.literal("scope-to-sequestre-beta.v1"),
  databaseJobId: z.string().min(1),
  extractedTitle: z.string().min(1),
  extractedScopeSummary: z.string().min(1),
  evidenceSpans: z.array(
    z.object({
      field: z.enum(["TITLE", "BUDGET", "DEPOSIT", "DELIVERABLES"]),
      startChar: z.number().int().nonnegative(),
      endChar: z.number().int().positive(),
      quote: z.string().min(1),
    })
  ),
  deterministicSchedule: z.object({
    totalAmountCents: z.number().int().positive(),
    fundingMode: z.enum(["ACOMPTE_30", "FULL_AMOUNT"]),
    depositBps: z.number().int().positive(),
    initialFundingPrincipalCents: z.number().int().positive(),
    estimatedProvisionalFeeCents: z.number().int().nonnegative(),
    milestones: z.array(
      z.object({
        orderIndex: z.number().int().positive(),
        label: z.string().min(1),
        amountCents: z.number().int().positive(),
        acceptanceCriteria: z.array(z.string().min(1)),
      })
    ),
  }),
  requiresFreelancerApprovalBeforeClient: z.literal(true),
});

export type ScopeToSequestreProposal = z.infer<
  typeof scopeToSequestreProposalSchema
>;

export function runScopeToSequestreBetaExtraction(params: {
  databaseJobId: string;
  briefText: string;
  fallbackBudgetCents?: number;
  killSwitchActive?: boolean;
}): ScopeToSequestreProposal {
  if (params.killSwitchActive) {
    throw new AiKillSwitchActiveError();
  }
  const { sanitizedText } = sanitizeAndMinimizeDocumentForAi(params.briefText);
  if (sanitizedText.trim().length < 10) {
    throw new Error("Brief text is too short for Scope-to-Séquestre extraction");
  }

  const evidenceSpans: ScopeToSequestreProposal["evidenceSpans"] = [];

  // Extract candidate Euro budget from brief text; deterministic engine validates & splits!
  const euroMatch = /(\d{1,3}(?:[\s.,]\d{3})*|\d+)\s*(?:€|EUR|euros?)/i.exec(
    sanitizedText
  );
  let totalAmountCents = params.fallbackBudgetCents ?? 600_000;
  if (euroMatch && typeof euroMatch.index === "number") {
    const digitsOnly = (euroMatch[1] ?? "").replace(/[\s.,]/g, "");
    const parsedEuros = Number.parseInt(digitsOnly, 10);
    if (Number.isFinite(parsedEuros) && parsedEuros >= 100 && parsedEuros <= 500_000) {
      totalAmountCents = parsedEuros * 100;
      evidenceSpans.push({
        field: "BUDGET",
        startChar: euroMatch.index,
        endChar: euroMatch.index + euroMatch[0].length,
        quote: euroMatch[0],
      });
    }
  }

  const depositMatch = /acompte(?:\s+de)?\s*(\d{2})\s*%/i.exec(sanitizedText);
  let depositBps = 3000;
  if (depositMatch && typeof depositMatch.index === "number") {
    const pct = Number.parseInt(depositMatch[1] ?? "30", 10);
    if (pct >= 10 && pct <= 100) {
      depositBps = pct * 100;
      evidenceSpans.push({
        field: "DEPOSIT",
        startChar: depositMatch.index,
        endChar: depositMatch.index + depositMatch[0].length,
        quote: depositMatch[0],
      });
    }
  }

  const firstLine = sanitizedText.split(/\r?\n/).find((l) => l.trim().length > 3) ?? "Mission Créative";
  const titleEnd = Math.min(sanitizedText.length, firstLine.length);
  evidenceSpans.push({
    field: "TITLE",
    startChar: 0,
    endChar: Math.max(1, titleEnd),
    quote: firstLine.slice(0, 120),
  });

  // Deterministic milestone arithmetic via @tango/domain
  const amounts304030 = buildDefault304030Template(totalAmountCents);
  validateMilestoneAmounts(totalAmountCents, amounts304030);
  const initialFundingPrincipalCents = calculateInitialTrancheCents(
    totalAmountCents,
    "ACOMPTE_30",
    depositBps
  );
  const provisionalPricing = calculateProvisionalPricing({
    totalAgreementCents: totalAmountCents,
    milestoneAmountsCents: amounts304030,
    relationshipTier: "NEW",
    feeBearer: "SPLIT_50_50",
    initialFundingBps: depositBps,
  });

  const defaultLabels = [
    "Cadrage, architecture & direction créative (30 %)",
    "Production principale & itérations consolidées (40 %)",
    "Livraison finale, documentation & transfert des sources (30 %)",
  ];
  const defaultCriteria: readonly string[][] = [
    ["Livrable de cadrage PDF/Figma validé selon le périmètre convenu"],
    ["Maquettes ou livrables intermédiaires conformes aux spécifications"],
    ["Archive complète des fichiers sources finaux livrée sans réserve"],
  ];

  return scopeToSequestreProposalSchema.parse({
    schemaVersion: "scope-to-sequestre-beta.v1",
    databaseJobId: params.databaseJobId,
    extractedTitle: firstLine.trim().slice(0, 90),
    extractedScopeSummary: sanitizedText.trim().slice(0, 300),
    evidenceSpans,
    deterministicSchedule: {
      totalAmountCents,
      fundingMode: "ACOMPTE_30",
      depositBps,
      initialFundingPrincipalCents,
      estimatedProvisionalFeeCents: provisionalPricing.estimatedFeeCents,
      milestones: amounts304030.map((amountCents, idx) => ({
        orderIndex: idx + 1,
        label: defaultLabels[idx] ?? `Jalon ${idx + 1}`,
        amountCents,
        acceptanceCriteria: defaultCriteria[idx] ?? ["Critère binaire validé"],
      })),
    },
    requiresFreelancerApprovalBeforeClient: true,
  });
}

export function computeScopeEditDistanceRatio(
  proposedText: string,
  freelancerApprovedText: string
): number {
  const a = proposedText.trim();
  const b = freelancerApprovedText.trim();
  if (a === b) return 0;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 0;

  // Token-level symmetric difference ratio for fast deterministic telemetry
  const tokensA = new Set(a.toLowerCase().split(/\s+/));
  const tokensB = new Set(b.toLowerCase().split(/\s+/));
  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection += 1;
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union === 0 ? 0 : Number(((union - intersection) / union).toFixed(4));
}

// -----------------------------------------------------------------------------
// 4. Controlled Beta: Acceptance Assistant (DESIGN Vertical Only!)
// -----------------------------------------------------------------------------

export const designAcceptanceChecklistItemSchema = z.object({
  criterion: z.string().min(1),
  status: z.enum(["MET", "MISSING_GAP", "NEEDS_CLARIFICATION"]),
  matchedEvidenceSummary: z.string().min(1),
});

export const designAcceptanceAssistantOutputSchema = z.object({
  schemaVersion: z.literal("acceptance-assistant-design-beta.v1"),
  databaseJobId: z.string().min(1),
  vertical: z.literal("DESIGN"),
  overallReadiness: z.enum(["READY_FOR_CLIENT_PACKET", "GAPS_DETECTED"]),
  checklistItems: z.array(designAcceptanceChecklistItemSchema),
  freelancerApprovalRequiredBeforeClientPacket: z.literal(true),
  clientHumanDecisionStillRequiredForRelease: z.literal(true),
});

export type DesignAcceptanceAssistantOutput = z.infer<
  typeof designAcceptanceAssistantOutputSchema
>;

const DESIGN_RUBRIC_CONCEPT_GROUPS: ReadonlyArray<readonly string[]> = [
  ["svg", "vector", "vectoriel", "pdf", "eps", "logo", "logotype"],
  ["figma", "composant", "component", "variable", "token", "design system"],
  ["responsive", "mobile", "desktop", "1440", "390", "gabarit", "breakpoint"],
  ["wcag", "contraste", "contrast", "accessib", "aa"],
  ["prototype", "cliquable", "clickable", "interactif", "interactive", "flow"],
  ["typograph", "police", "font", "licence", "license"],
  ["handoff", "guideline", "documentation", "asset", "webp", "archive"],
];

export function runDesignAcceptanceAssistantBeta(params: {
  databaseJobId: string;
  vertical: string;
  milestoneCriteria: readonly string[];
  deliverableSummary: string;
  submittedFilenames: readonly string[];
  externalUrls: readonly string[];
  killSwitchActive?: boolean;
}): DesignAcceptanceAssistantOutput {
  if (params.killSwitchActive) {
    throw new AiKillSwitchActiveError();
  }
  if (params.vertical !== "DESIGN") {
    throw new UnsupportedAcceptanceVerticalError(params.vertical);
  }

  const { sanitizedText } = sanitizeAndMinimizeDocumentForAi(
    [
      params.deliverableSummary,
      params.submittedFilenames.join(" "),
      params.externalUrls.join(" "),
    ].join("\n")
  );
  const evidenceLower = sanitizedText.toLowerCase();

  const checklistItems: DesignAcceptanceAssistantOutput["checklistItems"] =
    params.milestoneCriteria.map((criterion) => {
      const critLower = criterion.toLowerCase();

      // Match design rubric concept groups required by the criterion
      const requiredGroups = DESIGN_RUBRIC_CONCEPT_GROUPS.filter((group) =>
        group.some((kw) => critLower.includes(kw))
      );

      if (requiredGroups.length === 0) {
        // Fallback lexical overlap check
        const words = critLower
          .split(/[^a-zà-ÿ0-9]+/i)
          .filter((w) => w.length >= 5);
        const hitCount = words.filter((w) => evidenceLower.includes(w)).length;
        const met = words.length > 0 && hitCount >= Math.ceil(words.length * 0.4);
        return {
          criterion,
          status: met ? "MET" : "MISSING_GAP",
          matchedEvidenceSummary: met
            ? "Preuve correspondante identifiée dans le dossier de livraison."
            : "Élément non détecté dans les fichiers ou liens soumis.",
        };
      }

      const evidenceClauses = evidenceLower
        .split(/[.!?\n]+/)
        .map((c) => c.trim())
        .filter((c) => c.length > 0);
      const NEGATION_MARKERS = [
        "reste à",
        "non livré",
        "non joint",
        "manquant",
        "absent",
        "not yet",
        "missing",
        "to be finalized",
        "pending attachment",
      ];

      const satisfiedGroups = requiredGroups.filter((group) =>
        evidenceClauses.some(
          (clause) =>
            group.some((kw) => clause.includes(kw)) &&
            !NEGATION_MARKERS.some((neg) => clause.includes(neg))
        )
      );

      if (satisfiedGroups.length === requiredGroups.length) {
        return {
          criterion,
          status: "MET",
          matchedEvidenceSummary: `Critère design couvert (${satisfiedGroups
            .map((g) => g[0])
            .join(", ")}).`,
        };
      }

      return {
        criterion,
        status: "MISSING_GAP",
        matchedEvidenceSummary:
          "Écart pré-vol détecté : livrable design ou preuve correspondante absente du dépôt.",
      };
    });

  const hasGaps = checklistItems.some((item) => item.status !== "MET");

  return designAcceptanceAssistantOutputSchema.parse({
    schemaVersion: "acceptance-assistant-design-beta.v1",
    databaseJobId: params.databaseJobId,
    vertical: "DESIGN",
    overallReadiness: hasGaps ? "GAPS_DETECTED" : "READY_FOR_CLIENT_PACKET",
    checklistItems,
    freelancerApprovalRequiredBeforeClientPacket: true,
    clientHumanDecisionStillRequiredForRelease: true,
  });
}
