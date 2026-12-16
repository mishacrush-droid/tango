import { z } from "zod";
import {
  getConfig,
  SAMPLE_LEGAL_SOURCE_REGISTRY,
  type LegalSourceEntry,
} from "@tango/config";
import { type AiJobStatus } from "@tango/domain";

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export type AiJobType = "CONTRACT_RADAR" | "DUNNING_WRITER";

export type ContractRadarFlagCategory =
  | "IP_OVERREACH"
  | "UNLIMITED_REVISIONS"
  | "EXCESSIVE_PAYMENT_TERMS"
  | "MISSING_LATE_PENALTY"
  | "UNILATERAL_TERMINATION"
  | "NON_COMPETE"
  | "JURISDICTION";

export type FlagSeverity = "HIGH" | "MEDIUM" | "LOW";

export type AdvisoryFeedbackValue = "USEFUL" | "NOT_USEFUL" | "DISMISSED";

export type HumanActionDecision = "APPROVED" | "EDITED" | "REJECTED";

export interface BundledSampleContract {
  id: string;
  titleFr: string;
  titleEn: string;
  profile: "RISKY" | "CLEAN";
  isBundledSample: true;
  content: string;
}

export const BUNDLED_SAMPLE_CONTRACTS: readonly BundledSampleContract[] = [
  {
    id: "sample-risky-brand-agency-fr",
    titleFr: "Contrat de sous-traitance créative — Agence Horizon (Profil risqué — 7 clauses signalées)",
    titleEn: "Creative Subcontracting Agreement — Horizon Agency (Risky profile — 7 flagged clauses)",
    profile: "RISKY",
    isBundledSample: true,
    content: [
      "CONTRAT DE PRESTATION DE SERVICES CRÉATIFS (MODÈLE D'ANALYSE)",
      "Article 4 — Propriété Intellectuelle : Le Prestataire cède à titre exclusif, irrévocable et gracieux l'intégralité de ses droits patrimoniaux et moraux sur toutes les créations, esquisses, fichiers sources, brouillons non retenus et méthodes préexistantes, pour tout support connu ou inconnu, sans limitation de durée ni de territoire.",
      "Article 5 — Validation et Corrections : Le Prestataire s'engage à effectuer toutes les modifications, itérations et révisions demandées par le Client jusqu'à satisfaction complète de ce dernier, sans facturation complémentaire.",
      "Article 6 — Conditions de Règlement : Les factures du Prestataire sont payables à 90 jours fin de mois après validation finale de l'ensemble du projet. Aucun acompte ne sera versé au démarrage.",
      "Article 7 — Retard de Paiement : Tout retard de règlement ne pourra donner lieu à aucune pénalité ni indemnité de recouvrement sans mise en demeure judiciaire préalable.",
      "Article 9 — Résiliation Unilatérale : Le Client peut résilier le présent contrat à tout moment et sans préavis par simple courriel. En cas de résiliation avant livraison finale, aucune somme ne sera due au titre des travaux intermédiaires déjà exécutés.",
      "Article 11 — Non-concurrence : Le Prestataire s'interdit de réaliser toute prestation de design, d'identité visuelle ou de conseil numérique pour toute entreprise exerçant en Europe pendant une durée de 36 mois suivant la fin de la mission.",
      "Article 14 — Juridiction Compétente : Tout différend relatif au présent contrat sera soumis à la compétence exclusive des tribunaux de Singapour.",
    ].join("\n\n"),
  },
  {
    id: "sample-clean-sequestre-fr",
    titleFr: "Conditions particulières de mission — Studio Kinetix (Profil équilibré — 0 alerte critique)",
    titleEn: "Project Statement of Work — Studio Kinetix (Balanced profile — 0 critical flags)",
    profile: "CLEAN",
    isBundledSample: true,
    content: [
      "CONVENTION DE MISSION CRÉATIVE & SÉQUESTRE PAR JALONS (MODÈLE D'ANALYSE)",
      "Article 1 — Périmètre et Jalons : La mission est découpée en 3 jalons (30 % / 40 % / 30 %) dotés de critères d'acceptation binaires vérifiables. Chaque jalon inclut deux (2) cycles de révisions consolidées.",
      "Article 2 — Séquestre et Acompte : Un acompte initial de 30 % est provisionné avant le démarrage du Jalon 1. Les jalons suivants sont financés avant leur exécution respective.",
      "Article 3 — Délais de Règlement et Pénalités : Conformément à l'article L. 441-10 du Code de commerce, les sommes sont réglées sous 30 jours maximum. Tout retard entraîne de plein droit l'application des pénalités légales et de l'indemnité forfaitaire de 40 € pour frais de recouvrement.",
      "Article 4 — Cession des Droits : Les droits d'exploitation sur les livrables finaux retenus sont cédés pour une durée de 5 ans en France et dans l'Union européenne pour les usages définis au devis, sous réserve du complet règlement du prix convenu (art. L. 131-3 CPI).",
      "Article 5 — Résiliation : En cas d'arrêt anticipé du projet à l'initiative du Client, tout jalon commencé ou livré demeure acquis au Prestataire au prorata du travail accompli.",
      "Article 6 — Droit applicable et Juridiction : Le contrat est régi par le droit français et relève de la compétence du Tribunal des activités économiques de Paris.",
    ].join("\n\n"),
  },
] as const;

const validLegalSourceIds = new Set(SAMPLE_LEGAL_SOURCE_REGISTRY.map((s) => s.id));

export const contractRadarFlagSchema = z.object({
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
  titleFr: z.string().min(1),
  titleEn: z.string().min(1),
  clauseQuote: z.string().min(1),
  explanationFr: z.string().min(1),
  explanationEn: z.string().min(1),
  suggestedRedlineFr: z.string().min(1),
  suggestedRedlineEn: z.string().min(1),
  legalSourceId: z
    .string()
    .refine((id) => validLegalSourceIds.has(id), {
      message: "Legal citation must exist in SAMPLE_LEGAL_SOURCE_REGISTRY",
    }),
});

export const contractRadarOutputSchema = z.object({
  summaryFr: z.string().min(1),
  summaryEn: z.string().min(1),
  overallRisk: z.enum(["LOW", "MEDIUM", "HIGH"]),
  disclaimerFr: z.string().min(1),
  disclaimerEn: z.string().min(1),
  flags: z.array(contractRadarFlagSchema),
});

export type ContractRadarFlag = z.infer<typeof contractRadarFlagSchema>;
export type ContractRadarOutput = z.infer<typeof contractRadarOutputSchema>;

export const dunningDraftInputSchema = z.object({
  sequestreId: z.string().min(1),
  milestoneId: z.string().nullable().optional(),
  invoiceNumber: z.string().nullable().optional(),
  freelancerName: z.string().min(1),
  clientName: z.string().min(1),
  clientCompany: z.string().min(1),
  projectTitle: z.string().min(1),
  milestoneLabel: z.string().min(1),
  amountCents: z.number().int().positive(),
  currency: z.literal("EUR"),
  dueDateIso: z.string().nullable().optional(),
  reminderStep: z.enum(["FUNDING_NUDGE", "RELANCE_AMIABLE", "RAPPEL_FERME"]),
  tone: z.enum(["WARM", "CALM_PROFESSIONAL", "FIRM"]),
  locale: z.enum(["fr", "en"]).default("fr"),
});

export type DunningDraftInput = z.infer<typeof dunningDraftInputSchema>;

export const dunningDraftOutputSchema = z.object({
  subject: z.string().min(1),
  bodyText: z.string().min(1),
  toneApplied: z.enum(["WARM", "CALM_PROFESSIONAL", "FIRM"]),
  deterministicAmountFormatted: z.string().min(1),
  disclaimer: z.string().min(1),
});

export type DunningDraftOutput = z.infer<typeof dunningDraftOutputSchema>;

export class PrivacyGateBlockedError extends Error {
  constructor(message?: string) {
    super(
      message ??
        "Privacy gate blocked external AI call: AI_ALLOW_REAL_DOCUMENTS=false. Real-user documents must remain local to MockAiProvider until EU DPA, zero-retention terms, and DPIA are verified."
    );
    this.name = "PrivacyGateBlockedError";
  }
}

export interface AiProviderExecutionResult<T> {
  status: AiJobStatus;
  providerName: string;
  modelName: string;
  promptVersion: string;
  inputHash: string;
  attempts: number;
  tokensIn: number;
  tokensOut: number;
  costEuroCents: number;
  output: T | null;
  errorMessage?: string;
}

export interface AiProvider {
  readonly providerName: "mock" | "anthropic" | "mistral";
  generateContractRadarRaw(input: {
    contractText: string;
    isBundledSample: boolean;
  }): Promise<unknown>;
  generateDunningDraftRaw(input: DunningDraftInput): Promise<unknown>;
}

export function formatCentsEurDeterministic(
  amountCents: number,
  locale: "fr" | "en" = "fr"
): string {
  const euros = amountCents / 100;
  return new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-IE", {
    style: "currency",
    currency: "EUR",
  }).format(euros);
}

/**
 * Deterministic offline MockAiProvider for Stage 1.
 * Can also simulate malformed output on first attempt to test the 1-retry and graceful unavailable logic.
 */
export class MockAiProvider implements AiProvider {
  public readonly providerName = "mock" as const;
  private failAttemptsRemaining: number;

  constructor(options?: { failAttempts?: number }) {
    this.failAttemptsRemaining = options?.failAttempts ?? 0;
  }

  async generateContractRadarRaw(input: {
    contractText: string;
    isBundledSample: boolean;
  }): Promise<unknown> {
    if (this.failAttemptsRemaining > 0) {
      this.failAttemptsRemaining -= 1;
      return { malformed: true, invalidSchema: 123 };
    }

    const text = input.contractText;
    const lower = text.toLowerCase();
    const flags: ContractRadarFlag[] = [];

    if (
      lower.includes("irrévocable") ||
      lower.includes("irrevocable") ||
      lower.includes("droits patrimoniaux et moraux") ||
      lower.includes("all intellectual property") ||
      lower.includes("sans limitation de durée")
    ) {
      flags.push({
        id: "flag-ip-overreach",
        category: "IP_OVERREACH",
        severity: "HIGH",
        titleFr: "Cession de propriété intellectuelle excessive et non délimitée",
        titleEn: "Overbroad and unlimited IP assignment clause",
        clauseQuote:
          "« cède à titre exclusif, irrévocable et gracieux l'intégralité de ses droits patrimoniaux et moraux ... sans limitation de durée ni de territoire »",
        explanationFr:
          "En droit français, le droit moral est inaliénable et toute cession de droits patrimoniaux doit délimiter précisément les modes d'exploitation, la destination, la durée et le territoire.",
        explanationEn:
          "Under French copyright law, moral rights cannot be waived and economic rights transfers must specify exact scope, purpose, duration, and territory.",
        suggestedRedlineFr:
          "Conditionner la cession au complet paiement du prix et limiter les droits cédés aux livrables finaux retenus, pour une durée de 5 ans et pour les seuls supports prévus au devis.",
        suggestedRedlineEn:
          "Condition the assignment on full payment of the agreed price and limit transferred rights to accepted final deliverables for a 5-year term and specified media.",
        legalSourceId: "FR-CPI-L131-3",
      });
    }

    if (
      lower.includes("jusqu'à satisfaction") ||
      lower.includes("révisions illimitées") ||
      lower.includes("unlimited revisions") ||
      lower.includes("sans facturation complémentaire")
    ) {
      flags.push({
        id: "flag-unlimited-revisions",
        category: "UNLIMITED_REVISIONS",
        severity: "HIGH",
        titleFr: "Révisions illimitées sans plafond ni critères objectifs",
        titleEn: "Unlimited revisions without cap or objective acceptance criteria",
        clauseQuote:
          "« effectuer toutes les modifications, itérations et révisions demandées par le Client jusqu'à satisfaction complète de ce dernier, sans facturation complémentaire »",
        explanationFr:
          "Une clause d'acceptation purement subjective (« jusqu'à satisfaction ») combinée à des retours illimités bloque la validation des jalons et expose le freelance à un travail non rémunéré.",
        explanationEn:
          "Subjective acceptance combined with uncapped revisions prevents milestone sign-off and exposes the freelancer to uncompensated scope creep.",
        suggestedRedlineFr:
          "Inclure deux (2) cycles de révisions consolidées par jalon sur la base des critères d'acceptation binaires du séquestre ; facturer tout cycle supplémentaire au tarif journalier convenu.",
        suggestedRedlineEn:
          "Include two (2) consolidated revision rounds per milestone against binary acceptance criteria; bill additional rounds at the agreed daily rate.",
        legalSourceId: "FR-CCOM-L442-1",
      });
    }

    if (
      lower.includes("90 jours") ||
      lower.includes("90 days") ||
      lower.includes("aucun acompte")
    ) {
      flags.push({
        id: "flag-excessive-payment-terms",
        category: "EXCESSIVE_PAYMENT_TERMS",
        severity: "HIGH",
        titleFr: "Délai de paiement supérieur au plafond légal (90 jours) et absence d'acompte",
        titleEn: "Payment terms exceeding statutory cap (90 days) and zero upfront deposit",
        clauseQuote:
          "« payables à 90 jours fin de mois après validation finale de l'ensemble du projet. Aucun acompte ne sera versé au démarrage. »",
        explanationFr:
          "Le plafond légal interentreprises en France est de 60 jours nets à compter de l'émission de la facture (ou 45 jours fin de mois).",
        explanationEn:
          "The French B2B statutory maximum payment term is 60 net days from invoice issue date (or 45 days end-of-month).",
        suggestedRedlineFr:
          "Prévoir un acompte initial de 30 % en séquestre avant démarrage, puis un règlement sous 30 jours nets à validation de chaque jalon.",
        suggestedRedlineEn:
          "Require a 30% initial deposit in séquestre before work begins, with milestone settlement within 30 net days of approval.",
        legalSourceId: "FR-CCOM-L441-10",
      });
    }

    if (
      lower.includes("aucune pénalité") ||
      lower.includes("no late penalty") ||
      (!lower.includes("40 €") && !lower.includes("l. 441-10"))
    ) {
      flags.push({
        id: "flag-missing-late-penalty",
        category: "MISSING_LATE_PENALTY",
        severity: "MEDIUM",
        titleFr: "Renonciation ou omission des pénalités de retard et de l'indemnité forfaitaire de 40 €",
        titleEn: "Waiver or omission of statutory late-payment penalties and €40 recovery indemnity",
        clauseQuote:
          "« Tout retard de règlement ne pourra donner lieu à aucune pénalité ni indemnité de recouvrement »",
        explanationFr:
          "Les pénalités de retard et l'indemnité forfaitaire de 40 € sont exigibles de plein droit sans qu'un rappel soit nécessaire entre professionnels.",
        explanationEn:
          "Late-payment interest and the €40 fixed recovery indemnity apply by operation of law in French B2B contracts.",
        suggestedRedlineFr:
          "Rétablir la mention légale des pénalités de retard exigibles de plein droit au lendemain de l'échéance ainsi que l'indemnité forfaitaire de 40 € (art. L. 441-10 et D. 441-5 du Code de commerce).",
        suggestedRedlineEn:
          "Restore the statutory late-payment interest clause and the €40 fixed recovery indemnity (Commercial Code art. L. 441-10 & D. 441-5).",
        legalSourceId: "FR-CCOM-L441-10",
      });
    }

    if (
      lower.includes("sans préavis") ||
      lower.includes("aucune somme ne sera due") ||
      lower.includes("without notice")
    ) {
      flags.push({
        id: "flag-unilateral-termination",
        category: "UNILATERAL_TERMINATION",
        severity: "HIGH",
        titleFr: "Résiliation discrétionnaire sans paiement des travaux déjà exécutés",
        titleEn: "Discretionary termination without payment for work already performed",
        clauseQuote:
          "« En cas de résiliation avant livraison finale, aucune somme ne sera due au titre des travaux intermédiaires déjà exécutés. »",
        explanationFr:
          "Priver le prestataire de toute rémunération pour un jalon déjà exécuté en cas d'arrêt unilatéral crée un déséquilibre contractuel majeur.",
        explanationEn:
          "Denying compensation for work already performed upon unilateral cancellation creates a severe contractual imbalance.",
        suggestedRedlineFr:
          "Stipuler qu'en cas d'arrêt anticipé hors faute grave prouvée, l'acompte et tout jalon entamé ou livré restent acquis au Prestataire.",
        suggestedRedlineEn:
          "Specify that upon early termination without proven material breach, the initial deposit and any started or delivered milestone remain payable.",
        legalSourceId: "FR-CCIV-1217",
      });
    }

    if (
      lower.includes("non-concurrence") ||
      lower.includes("36 mois") ||
      lower.includes("non-compete")
    ) {
      flags.push({
        id: "flag-non-compete",
        category: "NON_COMPETE",
        severity: "MEDIUM",
        titleFr: "Clause de non-concurrence disproportionnée (36 mois, toute l'Europe)",
        titleEn: "Disproportionate non-compete clause (36 months, pan-European scope)",
        clauseQuote:
          "« s'interdit de réaliser toute prestation de design, d'identité visuelle ou de conseil numérique pour toute entreprise exerçant en Europe pendant une durée de 36 mois »",
        explanationFr:
          "Une interdiction générale d'exercer son cœur de métier pendant 3 ans sur tout un continent entrave la liberté d'entreprendre du travailleur indépendant.",
        explanationEn:
          "A broad 3-year continent-wide ban on core creative services restricts an independent worker's freedom to operate.",
        suggestedRedlineFr:
          "Remplacer par une obligation de confidentialité stricte ou limiter l'exclusivité aux concurrents directs nommément désignés pendant la seule durée de la mission.",
        suggestedRedlineEn:
          "Replace with a confidentiality obligation or limit exclusivity to named direct competitors solely during the active project term.",
        legalSourceId: "FR-CCOM-L442-1",
      });
    }

    if (lower.includes("singapour") || lower.includes("singapore")) {
      flags.push({
        id: "flag-jurisdiction",
        category: "JURISDICTION",
        severity: "LOW",
        titleFr: "Juridiction étrangère éloignée (Singapour) coûteuse en cas de litige",
        titleEn: "Distant foreign exclusive jurisdiction (Singapore)",
        clauseQuote:
          "« soumis à la compétence exclusive des tribunaux de Singapour. »",
        explanationFr:
          "Pour une mission réalisée en France en euros, une juridiction hors UE rend tout recours judiciaire disproportionnellement coûteux.",
        explanationEn:
          "For a EUR project executed in France, a non-EU forum makes enforcement prohibitively expensive.",
        suggestedRedlineFr:
          "Soumettre le contrat au droit français et à la compétence des tribunaux du ressort du siège social des parties en France.",
        suggestedRedlineEn:
          "Specify French law and jurisdiction of the commercial courts in France.",
        legalSourceId: "FR-CCIV-1217",
      });
    }

    const overallRisk =
      flags.some((f) => f.severity === "HIGH")
        ? "HIGH"
        : flags.length > 0
          ? "MEDIUM"
          : "LOW";

    return {
      summaryFr:
        flags.length === 0
          ? "Analyse contractuelle terminée : aucune clause critique détectée. Les délais de paiement, l'acompte et le périmètre de cession sont équilibrés."
          : `Analyse contractuelle terminée : ${flags.length} point(s) d'attention identifié(s) avant signature.`,
      summaryEn:
        flags.length === 0
          ? "Contract clause review complete: no critical risk clauses detected. Payment terms, deposit, and IP scope are balanced."
          : `Contract clause review complete: ${flags.length} risk flag(s) identified for review before signing.`,
      overallRisk,
      disclaimerFr:
        "Aide à la relecture contractuelle par IA — ne constitue pas un conseil juridique.",
      disclaimerEn:
        "AI-assisted contract review — not legal advice.",
      flags,
    };
  }

  async generateDunningDraftRaw(input: DunningDraftInput): Promise<unknown> {
    if (this.failAttemptsRemaining > 0) {
      this.failAttemptsRemaining -= 1;
      return { brokenDraft: null };
    }

    const formattedAmount = formatCentsEurDeterministic(
      input.amountCents,
      input.locale
    );
    const duePartFr = input.dueDateIso
      ? ` (échéance indicative : ${input.dueDateIso})`
      : "";
    const duePartEn = input.dueDateIso
      ? ` (target date: ${input.dueDateIso})`
      : "";

    if (input.locale === "en") {
      const subject =
        input.reminderStep === "FUNDING_NUDGE"
          ? `[Tango Séquestre] Funding reminder for "${input.projectTitle}" — ${input.milestoneLabel} (${formattedAmount})`
          : input.reminderStep === "RELANCE_AMIABLE"
            ? `Friendly follow-up: ${input.milestoneLabel} (${formattedAmount}) — ${input.projectTitle}`
            : `Action required: pending settlement of ${formattedAmount} for ${input.projectTitle}`;

      const greeting = `Hello ${input.clientName} (${input.clientCompany}),`;
      const toneLine =
        input.tone === "WARM"
          ? "I hope your week is going well. I am writing to share a quick update so we can keep our project timeline on track."
          : input.tone === "CALM_PROFESSIONAL"
            ? "I am reaching out regarding the next scheduled step on our Tango Séquestre agreement."
            : "Please note that the next project milestone requires action to avoid a schedule pause.";

      const bodyText = [
        greeting,
        "",
        toneLine,
        "",
        `Project: ${input.projectTitle}`,
        `Milestone / Reference: ${input.milestoneLabel}${
          input.invoiceNumber ? ` (Draft Invoice ${input.invoiceNumber})` : ""
        }`,
        `Principal amount: ${formattedAmount}${duePartEn}`,
        "",
        "As agreed in our versioned scope, work on a milestone begins or releases once the corresponding principal is confirmed in the séquestre workspace.",
        "",
        `Best regards,\n${input.freelancerName}`,
      ].join("\n");

      return {
        subject,
        bodyText,
        toneApplied: input.tone,
        deterministicAmountFormatted: formattedAmount,
        disclaimer:
          "AI-generated draft — requires explicit freelancer review and approval before sending.",
      };
    }

    const subject =
      input.reminderStep === "FUNDING_NUDGE"
        ? `[Tango Séquestre] Provisionnement attendu — ${input.projectTitle} (${input.milestoneLabel} · ${formattedAmount})`
        : input.reminderStep === "RELANCE_AMIABLE"
          ? `Point d'étape : ${input.milestoneLabel} (${formattedAmount}) — ${input.projectTitle}`
          : `Rappel d'échéance : ${input.milestoneLabel} (${formattedAmount}) — ${input.projectTitle}`;

    const toneIntro =
      input.tone === "WARM"
        ? "J'espère que vous allez bien. Je me permets ce court message pour que nous puissions maintenir notre calendrier de livraison dans les meilleures conditions."
        : input.tone === "CALM_PROFESSIONAL"
          ? "Je vous contacte au sujet de la prochaine étape prévue sur notre accord Tango Séquestre."
          : "J'attire votre attention sur l'échéance en attente ci-dessous afin d'éviter tout décalage dans le calendrier d'exécution.";

    const bodyText = [
      `Bonjour ${input.clientName} (${input.clientCompany}),`,
      "",
      toneIntro,
      "",
      `Projet : ${input.projectTitle}`,
      `Jalon / Référence : ${input.milestoneLabel}${
        input.invoiceNumber ? ` (Facture brouillon ${input.invoiceNumber})` : ""
      }`,
      `Montant principal : ${formattedAmount}${duePartFr}`,
      "",
      "Conformément à notre accord versionné, la sécurisation ou la validation de ce jalon dans l'espace Tango Séquestre permet d'enclencher la suite des livrables en toute sérénité pour nos deux structures.",
      "",
      `Bien cordialement,\n${input.freelancerName}`,
    ].join("\n");

    return {
      subject,
      bodyText,
      toneApplied: input.tone,
      deterministicAmountFormatted: formattedAmount,
      disclaimer:
        "Brouillon généré par IA — nécessite votre validation ou modification explicite avant tout envoi.",
    };
  }
}

/**
 * Optional external provider adapter shell that strictly enforces the default-deny
 * `AI_ALLOW_REAL_DOCUMENTS=false` privacy gate before any external network call can occur.
 */
export class ExternalConfiguredAiProvider implements AiProvider {
  public readonly providerName: "anthropic" | "mistral";
  private readonly allowRealDocuments: boolean;
  private readonly fallbackMock = new MockAiProvider();

  constructor(
    providerName: "anthropic" | "mistral",
    allowRealDocuments: boolean
  ) {
    this.providerName = providerName;
    this.allowRealDocuments = allowRealDocuments;
  }

  async generateContractRadarRaw(input: {
    contractText: string;
    isBundledSample: boolean;
  }): Promise<unknown> {
    if (!input.isBundledSample && !this.allowRealDocuments) {
      throw new PrivacyGateBlockedError();
    }
    return this.fallbackMock.generateContractRadarRaw(input);
  }

  async generateDunningDraftRaw(input: DunningDraftInput): Promise<unknown> {
    return this.fallbackMock.generateDunningDraftRaw(input);
  }
}

export class CopilotService {
  private readonly provider: AiProvider;
  private readonly allowRealDocuments: boolean;
  private readonly qualityModel: string;
  private readonly volumeModel: string;

  constructor(options?: {
    provider?: AiProvider;
    allowRealDocuments?: boolean;
    qualityModel?: string;
    volumeModel?: string;
  }) {
    const cfg = getConfig();
    this.allowRealDocuments =
      options?.allowRealDocuments ?? cfg.AI_ALLOW_REAL_DOCUMENTS;
    this.qualityModel = options?.qualityModel ?? cfg.AI_QUALITY_MODEL;
    this.volumeModel = options?.volumeModel ?? cfg.AI_VOLUME_MODEL;

    if (options?.provider) {
      this.provider = options.provider;
    } else if (cfg.AI_PROVIDER === "anthropic" || cfg.AI_PROVIDER === "mistral") {
      this.provider = new ExternalConfiguredAiProvider(
        cfg.AI_PROVIDER,
        this.allowRealDocuments
      );
    } else {
      this.provider = new MockAiProvider();
    }
  }

  /**
   * Runs Contract Radar (JOB-2).
   * - Enforces privacy gate: if provider !== "mock" and !isBundledSample and !allowRealDocuments -> throws PrivacyGateBlockedError.
   * - Validates output with Zod; retries ONCE on malformed output, then degrades gracefully to status = "UNAVAILABLE".
   * - Returns immediately viewable advisory output (`COMPLETED_ADVISORY`), requiring no approve/edit/reject gate.
   */
  async runContractRadar(params: {
    contractText: string;
    isBundledSample: boolean;
  }): Promise<AiProviderExecutionResult<ContractRadarOutput>> {
    const trimmed = params.contractText.trim();
    if (!trimmed) {
      throw new Error("Contract text cannot be empty");
    }
    if (trimmed.length > 100_000) {
      throw new Error("Contract text exceeds maximum document size (100,000 characters)");
    }

    if (
      this.provider.providerName !== "mock" &&
      !params.isBundledSample &&
      !this.allowRealDocuments
    ) {
      throw new PrivacyGateBlockedError();
    }

    const inputHash = await sha256Hex(trimmed);

    let attempts = 0;
    const maxAttempts = 2; // Initial attempt + at most 1 retry on malformed output

    while (attempts < maxAttempts) {
      attempts += 1;
      try {
        const raw = await this.provider.generateContractRadarRaw({
          contractText: trimmed,
          isBundledSample: params.isBundledSample,
        });
        const parsed = contractRadarOutputSchema.parse(raw);
        return {
          status: "COMPLETED_ADVISORY",
          providerName: this.provider.providerName,
          modelName:
            this.provider.providerName === "mock"
              ? "mock-contract-radar-v1"
              : this.qualityModel,
          promptVersion: "contract-radar-stage1-v1.0",
          inputHash,
          attempts,
          tokensIn: Math.ceil(trimmed.length / 4),
          tokensOut: 420,
          costEuroCents: 0,
          output: parsed,
        };
      } catch (err) {
        if (err instanceof PrivacyGateBlockedError) {
          throw err;
        }
        if (attempts >= maxAttempts) {
          return {
            status: "UNAVAILABLE",
            providerName: this.provider.providerName,
            modelName:
              this.provider.providerName === "mock"
                ? "mock-contract-radar-v1"
                : this.qualityModel,
            promptVersion: "contract-radar-stage1-v1.0",
            inputHash,
            attempts,
            tokensIn: Math.ceil(trimmed.length / 4),
            tokensOut: 0,
            costEuroCents: 0,
            output: null,
            errorMessage:
              "AI analysis temporarily unavailable after schema validation retry.",
          };
        }
      }
    }

    return {
      status: "UNAVAILABLE",
      providerName: this.provider.providerName,
      modelName: "mock-contract-radar-v1",
      promptVersion: "contract-radar-stage1-v1.0",
      inputHash,
      attempts,
      tokensIn: 0,
      tokensOut: 0,
      costEuroCents: 0,
      output: null,
    };
  }

  /**
   * Runs Dunning Writer (JOB-3).
   * - Validates input and output schemas.
   * - Retries ONCE on malformed output, then returns status = "UNAVAILABLE".
   * - Returns status = "NEEDS_REVIEW" because dunning proposes an external communication
   *   and requires explicit human approval/edit/rejection before sending.
   */
  async generateDunningDraft(
    rawInput: DunningDraftInput
  ): Promise<AiProviderExecutionResult<DunningDraftOutput>> {
    const input = dunningDraftInputSchema.parse(rawInput);
    const inputHash = await sha256Hex(JSON.stringify(input));

    let attempts = 0;
    const maxAttempts = 2;

    while (attempts < maxAttempts) {
      attempts += 1;
      try {
        const raw = await this.provider.generateDunningDraftRaw(input);
        const parsed = dunningDraftOutputSchema.parse(raw);
        return {
          status: "NEEDS_REVIEW",
          providerName: this.provider.providerName,
          modelName:
            this.provider.providerName === "mock"
              ? "mock-dunning-writer-v1"
              : this.volumeModel,
          promptVersion: "dunning-writer-stage1-v1.0",
          inputHash,
          attempts,
          tokensIn: 260,
          tokensOut: 190,
          costEuroCents: 0,
          output: parsed,
        };
      } catch {
        if (attempts >= maxAttempts) {
          return {
            status: "UNAVAILABLE",
            providerName: this.provider.providerName,
            modelName:
              this.provider.providerName === "mock"
                ? "mock-dunning-writer-v1"
                : this.volumeModel,
            promptVersion: "dunning-writer-stage1-v1.0",
            inputHash,
            attempts,
            tokensIn: 260,
            tokensOut: 0,
            costEuroCents: 0,
            output: null,
            errorMessage:
              "AI draft generation temporarily unavailable after schema validation retry.",
          };
        }
      }
    }

    return {
      status: "UNAVAILABLE",
      providerName: this.provider.providerName,
      modelName: "mock-dunning-writer-v1",
      promptVersion: "dunning-writer-stage1-v1.0",
      inputHash,
      attempts,
      tokensIn: 0,
      tokensOut: 0,
      costEuroCents: 0,
      output: null,
    };
  }

  getLegalSourceById(sourceId: string): LegalSourceEntry | undefined {
    return SAMPLE_LEGAL_SOURCE_REGISTRY.find((s) => s.id === sourceId);
  }
}

export * from "./stage2-copilot";
export * from "./golden-datasets";
