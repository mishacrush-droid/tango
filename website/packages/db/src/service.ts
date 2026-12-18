import crypto from "node:crypto";
import { and, asc, desc, eq, inArray, lt } from "drizzle-orm";
import { getConfig } from "@tango/config";
import {
  ACCEPTANCE_TEXT_VERSION,
  allocateFundingTrancheToMilestones,
  assertMilestoneCoversFreelancerFee,
  assertValidDisputeTransition,
  assertValidMilestoneTransition,
  assertValidPaymentTransition,
  assertValidSequestreTransition,
  buildDisputeResolutionPlan,
  calculateInitialTrancheCents,
  calculateProvisionalPricing,
  canMilestoneSubmitDeliverable,
  computeAgreementCanonicalHash,
  computeNextFundingRequest,
  deriveFundingProjection,
  deriveMilestoneDisputedBadge,
  deriveSequestreDisputedBadge,
  evaluateSequestreLifecycleFromMilestones,
  isDisputeOpenStatus,
  requiresAgreementReversioning,
  TrustTierService,
  validateAgreementSnapshot,
  type AgreementVersionSnapshot,
  type DisputeResolutionOutcome,
  type DisputeStatus,
  type FeeBearer,
  type FundingMode,
  type KycStatus,
  type MilestoneStatus,
  type SequestreStatus,
} from "@tango/domain";
import {
  buildCompensatingCorrectionLines,
  buildFundingConfirmedLines,
  buildRefundConfirmedLines,
  buildReleaseConfirmedLines,
  computeDerivedLedgerBalances,
  validateBalancedJournalLines,
  type DerivedLedgerBalances,
  type LedgerEntryRecord,
  type LedgerLineInput,
  type LedgerTransactionMetadata,
  type LedgerTransactionRecord,
  type LedgerTransactionType,
} from "@tango/ledger";
import {
  computePayloadSha256,
  SimulatedPspProvider,
  type PaymentMethodType,
  type SignedPspWebhookEnvelope,
  type SimulatedFundingScenario,
} from "@tango/payments";
import {
  CopilotService,
  type AdvisoryFeedbackValue,
  type ContractRadarOutput,
  type DunningDraftInput,
  type DunningDraftOutput,
  type HumanActionDecision,
} from "@tango/ai";
import {
  createConfiguredEmailProvider,
  LocalMailCatcherProvider,
  sanitizeAnalyticsProperties,
  type AnalyticsEventName,
  type OutboundEmailCategory,
} from "@tango/notifications";
import type { StoredFileMetadata } from "@tango/storage";
import type { TangoDb } from "./client";
import {
  agreementVersions,
  aiActions,
  analyticsEvents,
  auditLogs,
  clientAccessTokens,
  clients,
  deliverables,
  disputes,
  draftInvoices,
  kycVerifications,
  ledgerAccounts,
  ledgerEntries,
  ledgerTransactions,
  magicLinkTokens,
  milestoneFundingAllocations,
  milestones,
  notifications,
  outboxEvents,
  payments,
  pilotSignups,
  pspInstructions,
  sequestres,
  sessions,
  users,
  webhookInbox,
  type DeliverableCriterionEvidence,
  type DeliverableExternalLink,
  type DraftInvoiceLineItem,
} from "./schema";
import {
  deriveDeterministicDemoClientToken,
  generateRandomToken,
  hashToken,
} from "./crypto-tokens";

export class AuthorizationError extends Error {
  constructor(message = "Accès non autorisé / Unauthorized access") {
    super(message);
    this.name = "AuthorizationError";
  }
}

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export interface CreateMilestoneInput {
  label: string;
  description: string;
  amountCents: number;
  dueRule: string;
  dueDate: string | null;
  acceptanceCriteria: string[];
}

export interface CreateSequestreInput {
  freelancerId: string;
  clientId: string;
  title: string;
  description: string;
  deliverableScope: string;
  totalAmountCents: number;
  fundingMode: FundingMode;
  depositBps?: number;
  feeBearer: FeeBearer;
  milestones: CreateMilestoneInput[];
}

export class TangoApplicationService {
  public readonly db: TangoDb;
  public readonly psp: SimulatedPspProvider;
  public readonly mailCatcher: LocalMailCatcherProvider;
  public readonly copilot: CopilotService;

  constructor(
    db: TangoDb,
    options?: {
      psp?: SimulatedPspProvider;
      mailCatcher?: LocalMailCatcherProvider;
      copilot?: CopilotService;
    }
  ) {
    const cfg = getConfig();
    this.db = db;
    this.psp = options?.psp ?? new SimulatedPspProvider(cfg.PSP_WEBHOOK_SECRET);
    this.mailCatcher =
      options?.mailCatcher ??
      createConfiguredEmailProvider({
        provider: cfg.EMAIL_PROVIDER,
        fromAddress: cfg.EMAIL_FROM,
        resendApiKey: cfg.RESEND_API_KEY,
        postmarkServerToken: cfg.POSTMARK_SERVER_TOKEN,
        smtpUrl: cfg.SMTP_URL,
        mailpitHost: cfg.MAILPIT_SMTP_HOST,
        mailpitPort: cfg.MAILPIT_SMTP_PORT,
      });
    this.copilot = options?.copilot ?? new CopilotService();
  }

  // ---------------------------------------------------------------------------
  // Audit, Notifications & Analytics
  // ---------------------------------------------------------------------------

  async recordAudit(params: {
    sequestreId?: string | null;
    actorRole: "FREELANCER" | "CLIENT" | "OPS" | "SYSTEM" | "PSP_WEBHOOK";
    actorId?: string | null;
    actorLabel: string;
    action: string;
    summaryFr: string;
    summaryEn: string;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    await this.db.insert(auditLogs).values({
      id: crypto.randomUUID(),
      sequestreId: params.sequestreId ?? null,
      actorRole: params.actorRole,
      actorId: params.actorId ?? null,
      actorLabel: params.actorLabel,
      action: params.action,
      summaryFr: params.summaryFr,
      summaryEn: params.summaryEn,
      metadataJson: params.metadata ?? {},
    });
  }

  async trackAnalytics(params: {
    eventName: AnalyticsEventName;
    userId?: string | null;
    sequestreId?: string | null;
    milestoneId?: string | null;
    properties?: Record<string, string | number | boolean | null | undefined>;
  }): Promise<void> {
    const sanitized = sanitizeAnalyticsProperties(params.properties ?? {});
    await this.db.insert(analyticsEvents).values({
      id: crypto.randomUUID(),
      eventName: params.eventName,
      userId: params.userId ?? null,
      sequestreId: params.sequestreId ?? null,
      milestoneId: params.milestoneId ?? null,
      propertiesJson: sanitized,
    });
  }

  async notifyParty(params: {
    userId?: string | null;
    sequestreId?: string | null;
    recipientEmail: string;
    category: OutboundEmailCategory;
    titleFr: string;
    titleEn: string;
    bodyFr: string;
    bodyEn: string;
    locale?: "fr" | "en";
    approvedByUserId?: string | null;
  }): Promise<void> {
    const useEn = params.locale === "en";
    const sent = await this.mailCatcher.sendEmail({
      toEmail: params.recipientEmail,
      subject: useEn ? params.titleEn : params.titleFr,
      bodyText: useEn ? params.bodyEn : params.bodyFr,
      category: params.category,
      sequestreId: params.sequestreId ?? null,
      approvedByUserId: params.approvedByUserId ?? null,
    });

    await this.db.insert(notifications).values({
      id: crypto.randomUUID(),
      userId: params.userId ?? null,
      sequestreId: params.sequestreId ?? null,
      recipientEmail: params.recipientEmail,
      category: params.category,
      titleFr: params.titleFr,
      titleEn: params.titleEn,
      bodyFr: params.bodyFr,
      bodyEn: params.bodyEn,
      emailDeliveryStatus: sent.status,
    });
  }

  // ---------------------------------------------------------------------------
  // Authentication, Sessions & Onboarding
  // ---------------------------------------------------------------------------

  async requestMagicLink(params: {
    email: string;
    displayName?: string;
    enforceInviteAllowlist?: boolean;
    locale?: "fr" | "en";
  }): Promise<{
    rawToken: string;
    expiresAt: Date;
    userId: string;
    invited: boolean;
  }> {
    const cfg = getConfig();
    const normalizedEmail = params.email.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes("@")) {
      throw new ValidationError("Adresse e-mail invalide / Invalid email address");
    }

    let [user] = await this.db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail));

    const allowlistSet = new Set(
      (cfg.PILOT_ALLOWED_EMAILS || "")
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean)
    );

    if (params.enforceInviteAllowlist) {
      const isExistingEligibleUser =
        Boolean(user) &&
        !user!.isSandbox &&
        (!user!.isDemoPersona || user!.role === "OPS");
      const isAllowlisted = allowlistSet.has(normalizedEmail);

      if (!isExistingEligibleUser && !isAllowlisted) {
        return {
          rawToken: "",
          expiresAt: new Date(0),
          userId: "",
          invited: false,
        };
      }
    }

    if (!user) {
      const userId = crypto.randomUUID();
      await this.db.insert(users).values({
        id: userId,
        email: normalizedEmail,
        role: "FREELANCER",
        displayName:
          params.displayName?.trim() ||
          normalizedEmail.split("@")[0] ||
          "Freelance",
        kycStatus: "NOT_STARTED",
        locale: params.locale ?? "fr",
        isDemoPersona: false,
        isSandbox: false,
      });
      [user] = await this.db
        .select()
        .from(users)
        .where(eq(users.id, userId));
      await this.trackAnalytics({
        eventName: "auth.registered",
        userId,
      });
    }

    if (!user) {
      throw new Error("Failed to resolve user account");
    }

    const { rawToken, tokenHash } = generateRandomToken("mlk");
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes

    await this.db.insert(magicLinkTokens).values({
      id: crypto.randomUUID(),
      email: normalizedEmail,
      tokenHash,
      expiresAt,
    });

    const baseUrl = cfg.APP_URL.replace(/\/$/, "");
    const verifyUrl = `${baseUrl}/auth/verify?token=${encodeURIComponent(rawToken)}`;

    await this.notifyParty({
      userId: user.id,
      recipientEmail: normalizedEmail,
      category: "MAGIC_LINK",
      locale: params.locale ?? user.locale,
      titleFr: "Votre lien de connexion sécurisé — Tango",
      titleEn: "Your secure sign-in link — Tango",
      bodyFr: `Bonjour ${user.displayName},\n\nCliquez sur ce lien à usage unique (valable 30 minutes) pour accéder à votre espace Tango :\n${verifyUrl}\n\nSi vous n'êtes pas à l'origine de cette demande, vous pouvez ignorer cet e-mail.`,
      bodyEn: `Hello ${user.displayName},\n\nUse this single-use link (valid for 30 minutes) to access your Tango workspace:\n${verifyUrl}\n\nIf you did not request this link, you can safely ignore this email.`,
    });

    return { rawToken, expiresAt, userId: user.id, invited: true };
  }

  async consumeMagicLinkAndCreateSession(rawToken: string): Promise<{
    rawSessionToken: string;
    user: typeof users.$inferSelect;
  }> {
    const tokenHash = hashToken(rawToken);
    const [record] = await this.db
      .select()
      .from(magicLinkTokens)
      .where(eq(magicLinkTokens.tokenHash, tokenHash));

    if (!record || record.consumedAt || record.expiresAt < new Date()) {
      throw new AuthorizationError(
        "Lien de connexion invalide ou expiré / Invalid or expired magic link"
      );
    }

    await this.db
      .update(magicLinkTokens)
      .set({ consumedAt: new Date() })
      .where(eq(magicLinkTokens.id, record.id));

    const [user] = await this.db
      .select()
      .from(users)
      .where(eq(users.email, record.email));

    if (!user) {
      throw new AuthorizationError("Utilisateur introuvable / User not found");
    }

    const session = await this.createSessionForUser(user.id);
    return {
      rawSessionToken: session.rawSessionToken,
      user,
    };
  }

  async createSessionForUser(userId: string): Promise<{
    rawSessionToken: string;
    sessionId: string;
    expiresAt: Date;
  }> {
    const { rawToken, tokenHash } = generateRandomToken("sess");
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const sessionId = crypto.randomUUID();

    await this.db.insert(sessions).values({
      id: sessionId,
      userId,
      tokenHash,
      expiresAt,
    });

    return { rawSessionToken: rawToken, sessionId, expiresAt };
  }

  async signInDemoPersona(email: string): Promise<{
    rawSessionToken: string;
    user: typeof users.$inferSelect;
  }> {
    const cfg = getConfig();
    if (!cfg.TANGO_DEMO_MODE) {
      throw new AuthorizationError(
        "Demo persona sign-in is disabled when TANGO_DEMO_MODE is false"
      );
    }

    const [user] = await this.db
      .select()
      .from(users)
      .where(eq(users.email, email.trim().toLowerCase()));

    if (!user || !user.isDemoPersona) {
      throw new AuthorizationError("Demo persona not found");
    }

    await this.trackAnalytics({
      eventName: "demo.started",
      userId: user.id,
      properties: { role: user.role },
    });

    const session = await this.createSessionForUser(user.id);
    return {
      rawSessionToken: session.rawSessionToken,
      user,
    };
  }

  async getUserBySessionToken(
    rawSessionToken: string | undefined | null
  ): Promise<(typeof users.$inferSelect) | null> {
    if (!rawSessionToken) return null;
    const tokenHash = hashToken(rawSessionToken);
    const [session] = await this.db
      .select()
      .from(sessions)
      .where(eq(sessions.tokenHash, tokenHash));

    if (!session || session.expiresAt < new Date()) {
      return null;
    }

    const [user] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, session.userId));

    if (!user) {
      return null;
    }

    if (
      user.isSandbox &&
      user.sandboxExpiresAt &&
      user.sandboxExpiresAt < new Date()
    ) {
      return null;
    }

    return user;
  }

  async purgeExpiredSandboxWorkspaces(): Promise<number> {
    const expiredUsers = await this.db
      .select({ id: users.id })
      .from(users)
      .where(
        and(eq(users.isSandbox, true), lt(users.sandboxExpiresAt, new Date()))
      );

    for (const u of expiredUsers) {
      await this.deleteSandboxUserTenantRows(u.id, true);
    }
    return expiredUsers.length;
  }

  private async deleteSandboxUserTenantRows(
    userId: string,
    deleteUserRow: boolean
  ): Promise<void> {
    const userSequestres = await this.db
      .select({ id: sequestres.id })
      .from(sequestres)
      .where(eq(sequestres.freelancerId, userId));
    const seqIds = userSequestres.map((s) => s.id);

    if (seqIds.length > 0) {
      await this.db
        .delete(ledgerEntries)
        .where(inArray(ledgerEntries.sequestreId, seqIds));
      await this.db
        .delete(ledgerTransactions)
        .where(inArray(ledgerTransactions.sequestreId, seqIds));
      await this.db
        .delete(ledgerAccounts)
        .where(inArray(ledgerAccounts.sequestreId, seqIds));
      await this.db
        .delete(outboxEvents)
        .where(inArray(outboxEvents.sequestreId, seqIds));
      await this.db
        .delete(auditLogs)
        .where(inArray(auditLogs.sequestreId, seqIds));
    }

    await this.db.delete(draftInvoices).where(eq(draftInvoices.freelancerId, userId));
    await this.db.delete(aiActions).where(eq(aiActions.userId, userId));
    await this.db.delete(notifications).where(eq(notifications.userId, userId));
    await this.db.delete(auditLogs).where(eq(auditLogs.actorId, userId));
    await this.db.delete(sequestres).where(eq(sequestres.freelancerId, userId));
    await this.db.delete(clients).where(eq(clients.freelancerId, userId));

    if (deleteUserRow) {
      await this.db
        .delete(kycVerifications)
        .where(eq(kycVerifications.userId, userId));
      await this.db.delete(sessions).where(eq(sessions.userId, userId));
      await this.db.delete(users).where(eq(users.id, userId));
    }
  }

  private async seedSandboxPortfolioForUser(userId: string): Promise<{
    flagshipSequestreId: string;
    flagshipClientToken: string;
    reviewSequestreId: string;
    reviewClientToken: string;
  }> {
    const clientLumiere = await this.createOrUpdateClient({
      freelancerId: userId,
      name: "Antoine Mercier",
      companyName: "Maison Lumière SAS",
      email: "antoine.mercier@maison-lumiere.fr",
      cleanCompletedCount: 0,
      injectedTrustedTier: false,
      notes: "Nouveau client — Refonte identité & design system (acompte 30 %).",
    });

    const clientKinetix = await this.createOrUpdateClient({
      freelancerId: userId,
      name: "Sophie Delacroix",
      companyName: "Kinetix Health",
      email: "sophie.delacroix@kinetix-health.fr",
      cleanCompletedCount: 1,
      injectedTrustedTier: false,
      notes: "Relation prouvée (historique de missions — tarif fixe 4,9 % HT).",
    });

    // 1. Flagship €12,000 30/40/30 awaiting client acceptance & acompte
    const seq12k = await this.createSequestre({
      freelancerId: userId,
      clientId: clientLumiere.id,
      title: "Refonte Identité Visuelle & Design System — Maison Lumière",
      description:
        "Création de la plateforme de marque, du système typographique et de la bibliothèque de composants Figma.",
      deliverableScope:
        "Exports vectoriels SVG/PDF, guide de style complet et librairie Figma documentée.",
      totalAmountCents: 1_200_000,
      fundingMode: "ACOMPTE_30",
      depositBps: 3000,
      feeBearer: "SPLIT_50_50",
      milestones: [
        {
          label: "Direction artistique, logotype & charte typographique",
          description:
            "Pistes créatives argumentées, finalisation du logotype et spécification typographique.",
          amountCents: 360_000,
          dueRule: "J+14 après provisionnement de l'acompte",
          dueDate: "2027-01-20",
          acceptanceCriteria: [
            "Exports vectoriels SVG/PDF du logotype validé (versions clair/sombre)",
            "Spécification complète des polices de titrage et de corps",
            "Planche de contraste accessible WCAG AA validée",
          ],
        },
        {
          label: "Design System Figma & maquettes web responsives",
          description:
            "Librairie de composants Figma (tokens, grilles, états) et 6 maquettes clés desktop/mobile.",
          amountCents: 480_000,
          dueRule: "J+28 après validation du Jalon 1",
          dueDate: "2027-02-15",
          acceptanceCriteria: [
            "Fichier Figma structuré avec variables et variantes d'états",
            "Maquettes responsives (1440px et 390px) des 6 pages principales",
          ],
        },
        {
          label: "Guidelines d'implémentation & transfert des sources",
          description:
            "Documentation de handoff développeur, export des assets optimisés et session de transfert.",
          amountCents: 360_000,
          dueRule: "J+10 après validation du Jalon 2",
          dueDate: "2027-02-28",
          acceptanceCriteria: [
            "Archive complète des assets SVG/WebP optimisés",
            "Transfert du fichier source Figma final au compte client",
          ],
        },
      ],
    });

    const token12k = deriveDeterministicDemoClientToken(seq12k.sequestreId);
    await this.sendSequestreToClient({
      sequestreId: seq12k.sequestreId,
      freelancerId: userId,
      customRawTokenForSeed: token12k.rawToken,
    });

    // 2. Funded & Deliverable Submitted mission (€8,000) ready for client approval
    const seqReview = await this.createSequestre({
      freelancerId: userId,
      clientId: clientKinetix.id,
      title: "Architecture UX & Parcours Patient — Kinetix Health",
      description:
        "Refonte de l'expérience de prise de rendez-vous et du tableau de bord patient.",
      deliverableScope:
        "Cartographie des parcours, wireframes fonctionnels et maquettes UI.",
      totalAmountCents: 800_000,
      fundingMode: "ACOMPTE_30",
      depositBps: 3000,
      feeBearer: "CLIENT",
      milestones: [
        {
          label: "Audit ergonomique & architecture des parcours",
          description:
            "Analyse des points de friction actuels et arborescence cible des écrans.",
          amountCents: 240_000,
          dueRule: "Sous 10 jours ouvrés",
          dueDate: "2027-01-15",
          acceptanceCriteria: [
            "Rapport d'audit UX PDF couvrant les 4 parcours critiques",
            "Diagramme de flux utilisateur validé pour la prise de RDV",
          ],
        },
        {
          label: "Maquettes UI & Prototypes interactifs",
          description: "Écrans haute fidélité et tests d'utilisabilité.",
          amountCents: 560_000,
          dueRule: "Sous 20 jours ouvrés après Jalon 1",
          dueDate: "2027-02-10",
          acceptanceCriteria: [
            "Maquettes complètes desktop et mobile dans Figma",
            "Prototype interactif testé sur 5 scénarios utilisateurs",
          ],
        },
      ],
    });

    const tokenReview = deriveDeterministicDemoClientToken(seqReview.sequestreId);
    await this.sendSequestreToClient({
      sequestreId: seqReview.sequestreId,
      freelancerId: userId,
      customRawTokenForSeed: tokenReview.rawToken,
    });
    await this.acceptAgreementByClient({
      rawClientToken: tokenReview.rawToken,
      versionNumber: 1,
      acceptedByName: clientKinetix.name,
      acceptedByEmail: clientKinetix.email,
      explicitConsentChecked: true,
      locale: "fr",
    });
    await this.initiateClientFunding({
      rawClientToken: tokenReview.rawToken,
      scenario: "CARD_SUCCESS",
    });

    const reviewDetail = await this.getSequestreDetailForFreelancer({
      sequestreId: seqReview.sequestreId,
      freelancerId: userId,
    });
    await this.submitDeliverable({
      sequestreId: seqReview.sequestreId,
      milestoneId: reviewDetail.milestones[0]!.id,
      freelancerId: userId,
      message:
        "Voici le rapport d'audit ergonomique complet ainsi que le diagramme des flux cibles prêt pour votre validation.",
      checklistEvidence: [
        {
          criterion: "Rapport d'audit UX PDF couvrant les 4 parcours critiques",
          met: true,
          evidenceNote: "Document PDF de 24 pages joint + synthèse exécutive.",
        },
        {
          criterion:
            "Diagramme de flux utilisateur validé pour la prise de RDV",
          met: true,
          evidenceNote: "Espace FigJam partagé avec les 12 états documentés.",
        },
      ],
      externalLinks: [
        {
          label: "FigJam — Architecture & Flux Kinetix",
          url: "https://www.figma.com/file/kinetix-ux-flows",
        },
      ],
      files: [],
    });

    // 3. Draft project (€2,400) ready for editing or sending
    await this.createSequestre({
      freelancerId: userId,
      clientId: clientLumiere.id,
      title: "Campagne Éditoriale Printemps — Maison Lumière",
      description: "Conception de 4 gabarits éditoriaux et déclinaisons social media.",
      deliverableScope: "Templates Figma et guide éditorial.",
      totalAmountCents: 240_000,
      fundingMode: "FULL_AMOUNT",
      feeBearer: "FREELANCER",
      milestones: [
        {
          label: "Gabarits éditoriaux & livraison finale",
          description: "Remise des 4 gabarits prêts à publier.",
          amountCents: 240_000,
          dueRule: "J+7",
          dueDate: "2027-02-01",
          acceptanceCriteria: ["4 formats Figma responsives livrés"],
        },
      ],
    });

    return {
      flagshipSequestreId: seq12k.sequestreId,
      flagshipClientToken: token12k.rawToken,
      reviewSequestreId: seqReview.sequestreId,
      reviewClientToken: tokenReview.rawToken,
    };
  }

  /**
   * Provisions a private, per-visitor 24h isolated Sandbox tenant (`Mode Test`)
   * so multiple concurrent public visitors never share or overwrite test data.
   */
  async provisionIsolatedSandboxWorkspace(params?: {
    locale?: "fr" | "en";
  }): Promise<{
    rawSessionToken: string;
    user: typeof users.$inferSelect;
    flagshipSequestreId: string;
    flagshipClientToken: string;
    reviewSequestreId: string;
    reviewClientToken: string;
  }> {
    await this.purgeExpiredSandboxWorkspaces();
    const cfg = getConfig();
    const ttlMs = cfg.SANDBOX_TTL_HOURS * 60 * 60 * 1000;
    const expiresAt = new Date(Date.now() + ttlMs);
    const shortId = crypto.randomBytes(6).toString("hex");
    const userId = `user-sbx-${shortId}`;
    const sandboxEmail = `claire.moreau+${shortId}@sandbox.usetango.fr`;
    const locale = params?.locale ?? "fr";

    await this.db.insert(users).values({
      id: userId,
      email: sandboxEmail,
      role: "FREELANCER",
      displayName: "Claire Moreau",
      businessName: "Studio Moreau Design EURL",
      siret: "892 411 302 00018",
      address: "14 rue des Petites Écuries, 75010 Paris",
      kycStatus: "VERIFIED",
      pspAccountId: `test_acct_${shortId}`,
      locale,
      emailNotificationsEnabled: true,
      isDemoPersona: false,
      isSandbox: true,
      sandboxSessionId: shortId,
      sandboxExpiresAt: expiresAt,
    });

    await this.db.insert(kycVerifications).values({
      id: `kyc_sbx_${shortId}`,
      userId,
      providerName: "simulated",
      providerAccountId: `test_acct_${shortId}`,
      status: "VERIFIED",
      requirementsJson: [],
      reasonCodesJson: [],
      canAcceptFunding: true,
      canReceivePayout: true,
      legalHold: false,
      verifiedAt: new Date(),
    });

    const portfolio = await this.seedSandboxPortfolioForUser(userId);

    const [user] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, userId));
    if (!user) {
      throw new Error("Failed to create isolated Sandbox workspace");
    }

    const { rawToken, tokenHash } = generateRandomToken("sbxs");
    await this.db.insert(sessions).values({
      id: crypto.randomUUID(),
      userId,
      tokenHash,
      expiresAt,
    });

    await this.trackAnalytics({
      eventName: "sandbox.started",
      userId,
      properties: { locale, ttlHours: cfg.SANDBOX_TTL_HOURS },
    });

    return {
      rawSessionToken: rawToken,
      user,
      ...portfolio,
    };
  }

  /**
   * Resets ONLY the signed-in visitor's isolated Sandbox workspace, never
   * touching real accounts or other concurrent visitors' sandboxes.
   */
  async resetIsolatedSandboxWorkspace(userId: string): Promise<{
    flagshipSequestreId: string;
    flagshipClientToken: string;
  }> {
    const [user] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, userId));

    if (!user || !user.isSandbox) {
      throw new AuthorizationError(
        "Seuls les espaces Sandbox Mode Test isolés peuvent être réinitialisés / Only isolated Test Mode Sandbox workspaces can be reset"
      );
    }

    await this.deleteSandboxUserTenantRows(userId, false);
    const portfolio = await this.seedSandboxPortfolioForUser(userId);

    await this.trackAnalytics({
      eventName: "sandbox.reset",
      userId,
    });

    return {
      flagshipSequestreId: portfolio.flagshipSequestreId,
      flagshipClientToken: portfolio.flagshipClientToken,
    };
  }

  async revokeSession(rawSessionToken: string): Promise<void> {
    const tokenHash = hashToken(rawSessionToken);
    await this.db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
  }

  async updateFreelancerProfileAndKyc(params: {
    userId: string;
    displayName: string;
    businessName: string;
    siret: string;
    address: string;
    locale?: "fr" | "en";
    emailNotificationsEnabled?: boolean;
    simulateKycStatus?: KycStatus;
  }): Promise<typeof users.$inferSelect> {
    const [existing] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, params.userId));

    if (!existing) {
      throw new AuthorizationError("Utilisateur introuvable");
    }

    let kycStatus = existing.kycStatus;
    let pspAccountId = existing.pspAccountId;

    if (params.simulateKycStatus) {
      const sim = this.psp.simulateKycOnboarding({
        userId: params.userId,
        targetStatus: params.simulateKycStatus,
      });
      kycStatus = sim.kycStatus;
      pspAccountId = sim.providerAccountId;

      const isVerified = kycStatus === "VERIFIED";
      const providerAcct = pspAccountId ?? `sim_acct_${params.userId}`;
      const [existingKyc] = await this.db
        .select()
        .from(kycVerifications)
        .where(eq(kycVerifications.userId, params.userId))
        .limit(1);

      if (existingKyc) {
        await this.db
          .update(kycVerifications)
          .set({
            providerAccountId: providerAcct,
            status: kycStatus,
            canAcceptFunding: isVerified,
            canReceivePayout: isVerified,
            verifiedAt: isVerified ? new Date() : null,
            lastCheckedAt: new Date(),
          })
          .where(eq(kycVerifications.id, existingKyc.id));
      } else {
        await this.db.insert(kycVerifications).values({
          id: `kyc_${crypto.randomUUID()}`,
          userId: params.userId,
          providerName: "simulated",
          providerAccountId: providerAcct,
          status: kycStatus,
          requirementsJson: [],
          reasonCodesJson: [],
          canAcceptFunding: isVerified,
          canReceivePayout: isVerified,
          legalHold: false,
          verifiedAt: isVerified ? new Date() : null,
          lastCheckedAt: new Date(),
        });
      }
    }

    await this.db
      .update(users)
      .set({
        displayName: params.displayName.trim(),
        businessName: params.businessName.trim(),
        siret: params.siret.trim(),
        address: params.address.trim(),
        locale: params.locale ?? existing.locale,
        emailNotificationsEnabled:
          params.emailNotificationsEnabled ?? existing.emailNotificationsEnabled,
        kycStatus,
        pspAccountId,
        updatedAt: new Date(),
      })
      .where(eq(users.id, params.userId));

    await this.trackAnalytics({
      eventName: "onboarding.completed",
      userId: params.userId,
      properties: { kycStatus },
    });

    await this.recordAudit({
      actorRole: "FREELANCER",
      actorId: params.userId,
      actorLabel: params.displayName.trim(),
      action: "profile.updated",
      summaryFr: `Profil professionnel et statut KYC simulé (${kycStatus}) mis à jour.`,
      summaryEn: `Business profile and simulated KYC status (${kycStatus}) updated.`,
      metadata: { kycStatus, pspAccountId },
    });

    const [updated] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, params.userId));
    if (!updated) throw new Error("Failed to load updated user");
    return updated;
  }

  // ---------------------------------------------------------------------------
  // Clients
  // ---------------------------------------------------------------------------

  async createOrUpdateClient(params: {
    id?: string;
    freelancerId: string;
    name: string;
    companyName: string;
    email: string;
    notes?: string;
    cleanCompletedCount?: number;
    injectedTrustedTier?: boolean;
  }): Promise<typeof clients.$inferSelect> {
    if (!params.name.trim() || !params.companyName.trim() || !params.email.trim()) {
      throw new ValidationError(
        "Le nom du contact, la société et l'e-mail du client sont requis"
      );
    }

    if (params.id) {
      const [existing] = await this.db
        .select()
        .from(clients)
        .where(
          and(
            eq(clients.id, params.id),
            eq(clients.freelancerId, params.freelancerId)
          )
        );
      if (!existing) {
        throw new AuthorizationError("Client introuvable ou accès refusé");
      }

      await this.db
        .update(clients)
        .set({
          name: params.name.trim(),
          companyName: params.companyName.trim(),
          email: params.email.trim().toLowerCase(),
          notes: params.notes?.trim() ?? existing.notes,
          cleanCompletedCount:
            params.cleanCompletedCount ?? existing.cleanCompletedCount,
          injectedTrustedTier:
            params.injectedTrustedTier ?? existing.injectedTrustedTier,
          updatedAt: new Date(),
        })
        .where(eq(clients.id, params.id));

      const [updated] = await this.db
        .select()
        .from(clients)
        .where(eq(clients.id, params.id));
      if (!updated) throw new Error("Failed to update client");
      return updated;
    }

    const clientId = crypto.randomUUID();
    await this.db.insert(clients).values({
      id: clientId,
      freelancerId: params.freelancerId,
      name: params.name.trim(),
      companyName: params.companyName.trim(),
      email: params.email.trim().toLowerCase(),
      notes: params.notes?.trim() ?? "",
      cleanCompletedCount: params.cleanCompletedCount ?? 0,
      injectedTrustedTier: params.injectedTrustedTier ?? false,
    });

    const [created] = await this.db
      .select()
      .from(clients)
      .where(eq(clients.id, clientId));
    if (!created) throw new Error("Failed to create client");
    return created;
  }

  // ---------------------------------------------------------------------------
  // Séquestre Creation, Versioning & Client Acceptance
  // ---------------------------------------------------------------------------

  async createSequestre(input: CreateSequestreInput): Promise<{
    sequestreId: string;
    versionNumber: number;
    contentHash: string;
  }> {
    const [freelancer] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, input.freelancerId));
    if (!freelancer) {
      throw new AuthorizationError("Freelance introuvable");
    }

    const [client] = await this.db
      .select()
      .from(clients)
      .where(
        and(
          eq(clients.id, input.clientId),
          eq(clients.freelancerId, input.freelancerId)
        )
      );
    if (!client) {
      throw new AuthorizationError("Client introuvable pour ce freelance");
    }

    const depositBps =
      input.fundingMode === "FULL_AMOUNT" ? 10_000 : input.depositBps ?? 3000;

    const relationshipTier = TrustTierService.resolveTier({
      cleanCompletedCount: client.cleanCompletedCount,
      injectedTrustedOverride: client.injectedTrustedTier,
    });

    for (const m of input.milestones) {
      assertMilestoneCoversFreelancerFee(
        m.amountCents,
        input.feeBearer,
        undefined,
        m.label.trim() || undefined
      );
    }

    const pricing = calculateProvisionalPricing({
      totalAgreementCents: input.totalAmountCents,
      milestoneAmountsCents: input.milestones.map((m) => m.amountCents),
      relationshipTier,
      feeBearer: input.feeBearer,
      initialFundingBps: depositBps,
    });

    const snapshot: AgreementVersionSnapshot = {
      versionNumber: 1,
      projectTitle: input.title.trim(),
      projectDescription: input.description.trim(),
      deliverableScope: input.deliverableScope.trim(),
      currency: "EUR",
      totalAmountCents: input.totalAmountCents,
      fundingMode: input.fundingMode,
      depositBps,
      feeBearer: input.feeBearer,
      freelancerSnapshot: {
        displayName: freelancer.displayName,
        businessName: freelancer.businessName || freelancer.displayName,
        siret: freelancer.siret || "En cours d'immatriculation (Démo)",
        email: freelancer.email,
        address: freelancer.address || "Paris, France",
      },
      clientSnapshot: {
        name: client.name,
        companyName: client.companyName,
        email: client.email,
      },
      milestones: input.milestones.map((m, idx) => ({
        orderIndex: idx + 1,
        label: m.label.trim(),
        description: m.description.trim(),
        amountCents: m.amountCents,
        dueRule: m.dueRule.trim(),
        dueDate: m.dueDate ?? null,
        acceptanceCriteria: m.acceptanceCriteria
          .map((c) => c.trim())
          .filter((c) => c.length > 0),
      })),
    };

    validateAgreementSnapshot(snapshot);
    const contentHash = computeAgreementCanonicalHash(snapshot);
    const sequestreId = crypto.randomUUID();

    await this.db.insert(sequestres).values({
      id: sequestreId,
      freelancerId: freelancer.id,
      clientId: client.id,
      title: snapshot.projectTitle,
      description: snapshot.projectDescription,
      deliverableScope: snapshot.deliverableScope,
      currency: "EUR",
      totalAmountCents: snapshot.totalAmountCents,
      fundingMode: snapshot.fundingMode,
      depositBps: snapshot.depositBps,
      feeBearer: snapshot.feeBearer,
      relationshipTier,
      estimatedFeeCents: pricing.estimatedFeeCents,
      status: "DRAFT",
      currentVersion: 1,
    });

    await this.db.insert(agreementVersions).values({
      id: crypto.randomUUID(),
      sequestreId,
      versionNumber: 1,
      contentHash,
      snapshotJson: snapshot,
    });

    for (const m of snapshot.milestones) {
      await this.db.insert(milestones).values({
        id: crypto.randomUUID(),
        sequestreId,
        orderIndex: m.orderIndex,
        label: m.label,
        description: m.description,
        amountCents: m.amountCents,
        fundedCents: 0,
        releasedCents: 0,
        refundedCents: 0,
        dueRule: m.dueRule,
        dueDate: m.dueDate,
        acceptanceCriteriaJson: m.acceptanceCriteria,
        status: "PENDING_FUNDING",
      });
    }

    // Initialize mirror/control ledger accounts for this séquestre
    await this.db.insert(ledgerAccounts).values([
      {
        id: crypto.randomUUID(),
        sequestreId,
        code: "PSP_SAFEGUARDED_FUNDS_CONTROL",
        normalSide: "DEBIT",
        currency: "EUR",
      },
      {
        id: crypto.randomUUID(),
        sequestreId,
        code: "SEQUESTRE_PRINCIPAL_OBLIGATION",
        normalSide: "CREDIT",
        currency: "EUR",
      },
    ]);

    await this.recordAudit({
      sequestreId,
      actorRole: "FREELANCER",
      actorId: freelancer.id,
      actorLabel: freelancer.displayName,
      action: "sequestre.created",
      summaryFr: `Séquestre « ${snapshot.projectTitle} » créé (Version 1 · ${(
        snapshot.totalAmountCents / 100
      ).toFixed(2)} €).`,
      summaryEn: `Séquestre "${snapshot.projectTitle}" created (Version 1 · €${(
        snapshot.totalAmountCents / 100
      ).toFixed(2)}).`,
      metadata: { versionNumber: 1, contentHash },
    });

    await this.trackAnalytics({
      eventName: "sequestre.created",
      userId: freelancer.id,
      sequestreId,
      properties: {
        totalAmountCents: snapshot.totalAmountCents,
        fundingMode: snapshot.fundingMode,
        relationshipTier,
      },
    });

    return { sequestreId, versionNumber: 1, contentHash };
  }

  /**
   * Updates an agreement's scope, amount, milestones, or acceptance criteria.
   * If the agreement was already accepted (or awaiting acceptance), creates an immutable
   * new version (`currentVersion + 1`), clears `acceptedVersion`, and transitions to
   * `AWAITING_ACCEPTANCE` requiring fresh client acceptance. Never mutates prior snapshots!
   */
  async reviseSequestreAgreement(params: {
    sequestreId: string;
    freelancerId: string;
    title: string;
    description: string;
    deliverableScope: string;
    totalAmountCents: number;
    fundingMode: FundingMode;
    depositBps?: number;
    feeBearer: FeeBearer;
    milestones: CreateMilestoneInput[];
  }): Promise<{
    newVersionNumber: number;
    reacceptanceRequired: boolean;
    contentHash: string;
  }> {
    const [seq] = await this.db
      .select()
      .from(sequestres)
      .where(eq(sequestres.id, params.sequestreId));

    if (!seq || seq.freelancerId !== params.freelancerId) {
      throw new AuthorizationError("Séquestre introuvable ou accès non autorisé");
    }

    const existingMilestones = await this.db
      .select()
      .from(milestones)
      .where(eq(milestones.sequestreId, seq.id));

    const totalFunded = existingMilestones.reduce(
      (acc, m) => acc + m.fundedCents,
      0
    );
    if (totalFunded > 0) {
      throw new ValidationError(
        "Impossible de réécrire les montants des jalons après le provisionnement des fonds."
      );
    }

    const versions = await this.db
      .select()
      .from(agreementVersions)
      .where(eq(agreementVersions.sequestreId, seq.id))
      .orderBy(desc(agreementVersions.versionNumber));

    const latestVersion = versions[0];
    if (!latestVersion) {
      throw new Error("Missing current agreement version");
    }

    const depositBps =
      params.fundingMode === "FULL_AMOUNT"
        ? 10_000
        : params.depositBps ?? seq.depositBps;

    const proposedWithoutVersion: Omit<AgreementVersionSnapshot, "versionNumber"> =
      {
        projectTitle: params.title.trim(),
        projectDescription: params.description.trim(),
        deliverableScope: params.deliverableScope.trim(),
        currency: "EUR",
        totalAmountCents: params.totalAmountCents,
        fundingMode: params.fundingMode,
        depositBps,
        feeBearer: params.feeBearer,
        freelancerSnapshot: latestVersion.snapshotJson.freelancerSnapshot,
        clientSnapshot: latestVersion.snapshotJson.clientSnapshot,
        milestones: params.milestones.map((m, idx) => ({
          orderIndex: idx + 1,
          label: m.label.trim(),
          description: m.description.trim(),
          amountCents: m.amountCents,
          dueRule: m.dueRule.trim(),
          dueDate: m.dueDate ?? null,
          acceptanceCriteria: m.acceptanceCriteria
            .map((c) => c.trim())
            .filter((c) => c.length > 0),
        })),
      };

    const changed = requiresAgreementReversioning(
      latestVersion.snapshotJson,
      proposedWithoutVersion
    );
    if (!changed) {
      return {
        newVersionNumber: seq.currentVersion,
        reacceptanceRequired: false,
        contentHash: latestVersion.contentHash,
      };
    }

    const newVersionNumber = seq.currentVersion + 1;
    const newSnapshot: AgreementVersionSnapshot = {
      ...proposedWithoutVersion,
      versionNumber: newVersionNumber,
    };
    validateAgreementSnapshot(newSnapshot);
    const contentHash = computeAgreementCanonicalHash(newSnapshot);

    for (const m of newSnapshot.milestones) {
      assertMilestoneCoversFreelancerFee(
        m.amountCents,
        newSnapshot.feeBearer,
        undefined,
        m.label
      );
    }

    const pricing = calculateProvisionalPricing({
      totalAgreementCents: newSnapshot.totalAmountCents,
      milestoneAmountsCents: newSnapshot.milestones.map((m) => m.amountCents),
      relationshipTier: seq.relationshipTier,
      feeBearer: newSnapshot.feeBearer,
      initialFundingBps: depositBps,
    });

    const nextStatus: SequestreStatus =
      seq.status === "DRAFT" ? "DRAFT" : "AWAITING_ACCEPTANCE";
    assertValidSequestreTransition(seq.status, nextStatus);

    const reacceptanceRequired = seq.acceptedVersion !== null;

    await this.db.insert(agreementVersions).values({
      id: crypto.randomUUID(),
      sequestreId: seq.id,
      versionNumber: newVersionNumber,
      contentHash,
      snapshotJson: newSnapshot,
    });

    await this.db
      .delete(milestones)
      .where(eq(milestones.sequestreId, seq.id));

    for (const m of newSnapshot.milestones) {
      await this.db.insert(milestones).values({
        id: crypto.randomUUID(),
        sequestreId: seq.id,
        orderIndex: m.orderIndex,
        label: m.label,
        description: m.description,
        amountCents: m.amountCents,
        fundedCents: 0,
        releasedCents: 0,
        refundedCents: 0,
        dueRule: m.dueRule,
        dueDate: m.dueDate,
        acceptanceCriteriaJson: m.acceptanceCriteria,
        status: "PENDING_FUNDING",
      });
    }

    await this.db
      .update(sequestres)
      .set({
        title: newSnapshot.projectTitle,
        description: newSnapshot.projectDescription,
        deliverableScope: newSnapshot.deliverableScope,
        totalAmountCents: newSnapshot.totalAmountCents,
        fundingMode: newSnapshot.fundingMode,
        depositBps: newSnapshot.depositBps,
        feeBearer: newSnapshot.feeBearer,
        estimatedFeeCents: pricing.estimatedFeeCents,
        currentVersion: newVersionNumber,
        acceptedVersion: null,
        acceptedAt: null,
        status: nextStatus,
        updatedAt: new Date(),
      })
      .where(eq(sequestres.id, seq.id));

    await this.recordAudit({
      sequestreId: seq.id,
      actorRole: "FREELANCER",
      actorId: params.freelancerId,
      actorLabel: newSnapshot.freelancerSnapshot.displayName,
      action: "agreement.reversioned",
      summaryFr: `Nouvelle version de l'accord créée (v${newVersionNumber}). Nouvelle acceptation client requise.`,
      summaryEn: `New agreement version created (v${newVersionNumber}). Re-acceptance by client required.`,
      metadata: {
        previousVersion: seq.currentVersion,
        newVersionNumber,
        contentHash,
        reacceptanceRequired,
      },
    });

    return {
      newVersionNumber,
      reacceptanceRequired,
      contentHash,
    };
  }

  /**
   * Issues a scoped, expiring client access token and transitions DRAFT -> AWAITING_ACCEPTANCE.
   * Stores ONLY the token hash in PostgreSQL.
   */
  async sendSequestreToClient(params: {
    sequestreId: string;
    freelancerId: string;
    customRawTokenForSeed?: string;
    expiresAtOverride?: Date;
  }): Promise<{ rawClientToken: string; expiresAt: Date }> {
    const [seq] = await this.db
      .select()
      .from(sequestres)
      .where(eq(sequestres.id, params.sequestreId));

    if (!seq || seq.freelancerId !== params.freelancerId) {
      throw new AuthorizationError("Séquestre introuvable ou accès non autorisé");
    }

    const [client] = await this.db
      .select()
      .from(clients)
      .where(eq(clients.id, seq.clientId));
    if (!client) {
      throw new Error("Client record missing");
    }

    if (seq.status === "DRAFT" || seq.status === "EXPIRED") {
      assertValidSequestreTransition(seq.status, "AWAITING_ACCEPTANCE");
      await this.db
        .update(sequestres)
        .set({
          status: "AWAITING_ACCEPTANCE",
          sentAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(sequestres.id, seq.id));
    }

    const generated = params.customRawTokenForSeed
      ? {
          rawToken: params.customRawTokenForSeed,
          tokenHash: hashToken(params.customRawTokenForSeed),
        }
      : generateRandomToken("scli");

    const expiresAt =
      params.expiresAtOverride ??
      new Date(Date.now() + 14 * 24 * 60 * 60 * 1000); // 14 days

    await this.db.insert(clientAccessTokens).values({
      id: crypto.randomUUID(),
      sequestreId: seq.id,
      tokenHash: generated.tokenHash,
      scopedEmail: client.email,
      expiresAt,
    });

    await this.notifyParty({
      userId: seq.freelancerId,
      sequestreId: seq.id,
      recipientEmail: client.email,
      category: "CLIENT_INVITATION",
      titleFr: `Proposition de séquestre Tango : ${seq.title} (v${seq.currentVersion})`,
      titleEn: `Tango Séquestre proposal: ${seq.title} (v${seq.currentVersion})`,
      bodyFr: `Vous êtes invité(e) à examiner et accepter l'accord versionné v${seq.currentVersion} pour le projet « ${seq.title} ».`,
      bodyEn: `You are invited to review and accept versioned agreement v${seq.currentVersion} for project "${seq.title}".`,
    });

    await this.recordAudit({
      sequestreId: seq.id,
      actorRole: "FREELANCER",
      actorId: seq.freelancerId,
      actorLabel: "Freelance",
      action: "sequestre.sent_to_client",
      summaryFr: `Lien d'accès client sécurisé émis pour ${client.companyName} (v${seq.currentVersion}).`,
      summaryEn: `Secure client access link issued for ${client.companyName} (v${seq.currentVersion}).`,
      metadata: {
        versionNumber: seq.currentVersion,
        expiresAtIso: expiresAt.toISOString(),
      },
    });

    await this.trackAnalytics({
      eventName: "sequestre.sent",
      userId: seq.freelancerId,
      sequestreId: seq.id,
      properties: { versionNumber: seq.currentVersion },
    });

    return { rawClientToken: generated.rawToken, expiresAt };
  }

  /**
   * Verifies a client guest token and enforces expiration/revocation server-side.
   */
  async verifyClientToken(rawToken: string): Promise<{
    sequestre: typeof sequestres.$inferSelect;
    tokenRecord: typeof clientAccessTokens.$inferSelect;
  }> {
    if (!rawToken || rawToken.trim().length < 8) {
      throw new AuthorizationError("Jeton d'accès client invalide / Invalid client token");
    }
    const tokenHash = hashToken(rawToken.trim());
    const [tokenRecord] = await this.db
      .select()
      .from(clientAccessTokens)
      .where(eq(clientAccessTokens.tokenHash, tokenHash));

    if (!tokenRecord) {
      throw new AuthorizationError(
        "Jeton d'accès client introuvable / Client access token not found"
      );
    }
    if (tokenRecord.revokedAt) {
      throw new AuthorizationError(
        "Ce lien d'accès client a été révoqué / This client link has been revoked"
      );
    }
    if (tokenRecord.expiresAt < new Date()) {
      throw new AuthorizationError(
        "Ce lien d'accès client a expiré / This client access link has expired"
      );
    }

    const [sequestre] = await this.db
      .select()
      .from(sequestres)
      .where(eq(sequestres.id, tokenRecord.sequestreId));

    if (!sequestre) {
      throw new AuthorizationError("Séquestre introuvable");
    }

    await this.db
      .update(clientAccessTokens)
      .set({ lastAccessedAt: new Date() })
      .where(eq(clientAccessTokens.id, tokenRecord.id));

    return { sequestre, tokenRecord };
  }

  /**
   * Records explicit client acceptance of a specific agreement version.
   * Labelled "client acceptance recorded", not a certified e-signature.
   */
  async acceptAgreementByClient(params: {
    rawClientToken: string;
    versionNumber: number;
    acceptedByName: string;
    acceptedByEmail: string;
    explicitConsentChecked: boolean;
    locale: "fr" | "en";
    userAgentSummary?: string;
  }): Promise<{
    sequestreId: string;
    acceptedVersion: number;
    contentHash: string;
  }> {
    if (!params.explicitConsentChecked) {
      throw new ValidationError(
        "Vous devez cocher la case d'acceptation explicite des termes et critères des jalons."
      );
    }
    if (!params.acceptedByName.trim() || !params.acceptedByEmail.trim()) {
      throw new ValidationError(
        "Le nom complet et l'e-mail du signataire client sont requis."
      );
    }

    const { sequestre } = await this.verifyClientToken(params.rawClientToken);

    if (sequestre.currentVersion !== params.versionNumber) {
      throw new ValidationError(
        `Version obsolète : la version actuelle est v${sequestre.currentVersion} (soumise : v${params.versionNumber}).`
      );
    }

    const [versionRecord] = await this.db
      .select()
      .from(agreementVersions)
      .where(
        and(
          eq(agreementVersions.sequestreId, sequestre.id),
          eq(agreementVersions.versionNumber, params.versionNumber)
        )
      );

    if (!versionRecord) {
      throw new ValidationError("Version de l'accord introuvable");
    }

    const now = new Date();
    assertValidSequestreTransition(sequestre.status, "ACTIVE");

    await this.db
      .update(agreementVersions)
      .set({
        acceptedAt: now,
        acceptedByName: params.acceptedByName.trim(),
        acceptedByEmail: params.acceptedByEmail.trim().toLowerCase(),
        acceptanceLocale: params.locale,
        acceptanceTextVersion: ACCEPTANCE_TEXT_VERSION,
        userAgentSummary: params.userAgentSummary ?? "stage1-browser-client",
      })
      .where(eq(agreementVersions.id, versionRecord.id));

    await this.db
      .update(sequestres)
      .set({
        status: "ACTIVE",
        acceptedVersion: params.versionNumber,
        acceptedAt: now,
        updatedAt: now,
      })
      .where(eq(sequestres.id, sequestre.id));

    await this.recordAudit({
      sequestreId: sequestre.id,
      actorRole: "CLIENT",
      actorLabel: `${params.acceptedByName.trim()} (${params.acceptedByEmail.trim()})`,
      action: "agreement.client_acceptance_recorded",
      summaryFr: `Acceptation client enregistrée pour la version v${params.versionNumber} (Empreinte SHA-256 : ${versionRecord.contentHash.slice(
        0,
        12
      )}…).`,
      summaryEn: `Client acceptance recorded for version v${params.versionNumber} (SHA-256 hash: ${versionRecord.contentHash.slice(
        0,
        12
      )}…).`,
      metadata: {
        versionNumber: params.versionNumber,
        contentHash: versionRecord.contentHash,
        acceptanceTextVersion: ACCEPTANCE_TEXT_VERSION,
        locale: params.locale,
      },
    });

    await this.trackAnalytics({
      eventName: "client.agreement_accepted",
      sequestreId: sequestre.id,
      properties: {
        versionNumber: params.versionNumber,
        locale: params.locale,
      },
    });

    return {
      sequestreId: sequestre.id,
      acceptedVersion: params.versionNumber,
      contentHash: versionRecord.contentHash,
    };
  }

  // ---------------------------------------------------------------------------
  // Client Funding Simulation & Idempotent Signed PSP Webhook Processing
  // ---------------------------------------------------------------------------

  async initiateClientFunding(params: {
    rawClientToken: string;
    scenario: SimulatedFundingScenario;
    deferFinalWebhookProcessing?: boolean;
  }): Promise<{
    paymentId: string;
    providerReference: string;
    amountCents: number;
    fundingType: "INITIAL_ACOMPTE" | "FULL_FUNDING" | "MILESTONE_TOP_UP";
    webhooksEmitted: SignedPspWebhookEnvelope[];
  }> {
    const { sequestre } = await this.verifyClientToken(params.rawClientToken);

    if (
      sequestre.status !== "ACTIVE" ||
      sequestre.acceptedVersion !== sequestre.currentVersion
    ) {
      throw new ValidationError(
        "La version courante de l'accord doit être acceptée avant de simuler le financement."
      );
    }

    const ms = await this.db
      .select()
      .from(milestones)
      .where(eq(milestones.sequestreId, sequestre.id))
      .orderBy(asc(milestones.orderIndex));

    const nextReq = computeNextFundingRequest({
      totalAmountCents: sequestre.totalAmountCents,
      fundingMode: sequestre.fundingMode,
      depositBps: sequestre.depositBps,
      milestones: ms,
    });

    if (!nextReq) {
      throw new ValidationError(
        "Ce séquestre est déjà intégralement financé / This séquestre is already 100% funded."
      );
    }

    const method: PaymentMethodType =
      params.scenario.startsWith("SEPA_") ? "SEPA_TRANSFER" : "CARD";
    const paymentId = crypto.randomUUID();

    const session = this.psp.createFundingSession({
      sequestreId: sequestre.id,
      milestoneId: nextReq.targetMilestoneId,
      paymentId,
      amountCents: nextReq.amountCents,
      currency: "EUR",
      method,
      scenario: params.scenario,
    });

    await this.db.insert(payments).values({
      id: paymentId,
      sequestreId: sequestre.id,
      milestoneId: nextReq.targetMilestoneId,
      fundingType: nextReq.type,
      method,
      scenario: params.scenario,
      amountCents: nextReq.amountCents,
      refundedCents: 0,
      currency: "EUR",
      status: session.initialStatus,
      providerReference: session.providerReference,
    });

    await this.recordAudit({
      sequestreId: sequestre.id,
      actorRole: "CLIENT",
      actorLabel: "Client",
      action: "funding.session_started",
      summaryFr: `Simulation de paiement initiée (${params.scenario} · ${(
        nextReq.amountCents / 100
      ).toFixed(2)} €). Aucune écriture au grand livre tant que le PSP n'a pas confirmé.`,
      summaryEn: `Simulated payment initiated (${params.scenario} · €${(
        nextReq.amountCents / 100
      ).toFixed(2)}). No ledger posting until PSP confirmation.`,
      metadata: {
        paymentId,
        providerReference: session.providerReference,
        scenario: params.scenario,
        amountCents: nextReq.amountCents,
      },
    });

    await this.trackAnalytics({
      eventName: "funding.started",
      sequestreId: sequestre.id,
      milestoneId: nextReq.targetMilestoneId,
      properties: {
        amountCents: nextReq.amountCents,
        method,
        scenario: params.scenario,
      },
    });

    // Enqueue outbox events and process webhooks
    for (let i = 0; i < session.webhooksToEmit.length; i++) {
      const env = session.webhooksToEmit[i]!;
      const isSecondStepOfSepa =
        params.scenario === "SEPA_PENDING_THEN_SUCCESS" &&
        i === 1 &&
        params.deferFinalWebhookProcessing;

      await this.db.insert(outboxEvents).values({
        id: crypto.randomUUID(),
        sequestreId: sequestre.id,
        eventType: `psp_webhook.${env.payload.eventType}`,
        payloadJson: {
          rawBody: env.rawBody,
          signatureHeader: env.signatureHeader,
        },
        status: isSecondStepOfSepa ? "PENDING" : "PROCESSED",
      });

      if (!isSecondStepOfSepa) {
        await this.processSignedPspWebhook({
          rawBody: env.rawBody,
          signatureHeader: env.signatureHeader,
        });
      }
    }

    return {
      paymentId,
      providerReference: session.providerReference,
      amountCents: nextReq.amountCents,
      fundingType: nextReq.type,
      webhooksEmitted: session.webhooksToEmit,
    };
  }

  /**
   * Verifies HMAC-SHA256 signature and idempotently processes a simulated PSP webhook.
   * Replaying the exact same webhook `eventId` or transaction origin is a safe no-op.
   */
  async processSignedPspWebhook(params: {
    rawBody: string;
    signatureHeader: string;
  }): Promise<{
    alreadyProcessed: boolean;
    eventId: string;
    eventType: string;
  }> {
    const payloadHash = computePayloadSha256(params.rawBody);

    let parsedPayload;
    try {
      parsedPayload = this.psp.verifyAndParseWebhook(
        params.rawBody,
        params.signatureHeader
      );
    } catch (err) {
      const errorMsg =
        err instanceof Error ? err.message : "Invalid webhook signature";
      await this.recordAudit({
        actorRole: "PSP_WEBHOOK",
        actorLabel: "PSP Webhook Verifier",
        action: "webhook.signature_rejected",
        summaryFr: `Webhook PSP rejeté : signature HMAC invalide (${errorMsg}).`,
        summaryEn: `PSP webhook rejected: invalid HMAC signature (${errorMsg}).`,
        metadata: { payloadHash },
      });
      throw new AuthorizationError(errorMsg);
    }

    const [existingInbox] = await this.db
      .select()
      .from(webhookInbox)
      .where(eq(webhookInbox.eventId, parsedPayload.eventId));

    if (existingInbox && existingInbox.processingStatus === "PROCESSED") {
      await this.db
        .update(webhookInbox)
        .set({ attempts: existingInbox.attempts + 1 })
        .where(eq(webhookInbox.id, existingInbox.id));

      return {
        alreadyProcessed: true,
        eventId: parsedPayload.eventId,
        eventType: parsedPayload.eventType,
      };
    }

    const inboxId = existingInbox?.id ?? crypto.randomUUID();
    if (!existingInbox) {
      await this.db.insert(webhookInbox).values({
        id: inboxId,
        eventId: parsedPayload.eventId,
        eventType: parsedPayload.eventType,
        providerReference: parsedPayload.providerReference,
        sequestreId: parsedPayload.sequestreId,
        payloadHash,
        signatureStatus: "VALID",
        processingStatus: "PENDING",
        attempts: 1,
        rawBody: params.rawBody,
        signatureHeader: params.signatureHeader,
      });
    } else {
      await this.db
        .update(webhookInbox)
        .set({ attempts: existingInbox.attempts + 1 })
        .where(eq(webhookInbox.id, inboxId));
    }

    try {
      await this.applyVerifiedWebhookDomainEffects(parsedPayload);

      await this.db
        .update(webhookInbox)
        .set({
          processingStatus: "PROCESSED",
          processedAt: new Date(),
          lastError: null,
        })
        .where(eq(webhookInbox.id, inboxId));

      return {
        alreadyProcessed: false,
        eventId: parsedPayload.eventId,
        eventType: parsedPayload.eventType,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Webhook processing error";
      await this.db
        .update(webhookInbox)
        .set({
          processingStatus: "FAILED",
          lastError: msg,
        })
        .where(eq(webhookInbox.id, inboxId));
      throw err;
    }
  }

  private async applyVerifiedWebhookDomainEffects(
    payload: ReturnType<SimulatedPspProvider["verifyAndParseWebhook"]>
  ): Promise<void> {
    const [seq] = await this.db
      .select()
      .from(sequestres)
      .where(eq(sequestres.id, payload.sequestreId));

    if (!seq) {
      throw new Error(`Séquestre not found for webhook: ${payload.sequestreId}`);
    }

    const [client] = await this.db
      .select()
      .from(clients)
      .where(eq(clients.id, seq.clientId));
    const [freelancer] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, seq.freelancerId));

    switch (payload.eventType) {
      case "payment.pending": {
        if (payload.paymentId) {
          const [pay] = await this.db
            .select()
            .from(payments)
            .where(eq(payments.id, payload.paymentId));
          if (pay && pay.status === "CREATED") {
            assertValidPaymentTransition(pay.status, "PENDING");
            await this.db
              .update(payments)
              .set({ status: "PENDING", updatedAt: new Date() })
              .where(eq(payments.id, pay.id));
          }
        }
        await this.recordAudit({
          sequestreId: seq.id,
          actorRole: "PSP_WEBHOOK",
          actorLabel: "Simulated PSP",
          action: "payment.pending",
          summaryFr: `Paiement SEPA/Carte en attente de compensation (${(
            payload.amountCents / 100
          ).toFixed(2)} €). Aucune écriture comptable enregistrée.`,
          summaryEn: `Payment pending settlement (€${(
            payload.amountCents / 100
          ).toFixed(2)}). No ledger entry posted.`,
          metadata: { eventId: payload.eventId },
        });
        break;
      }

      case "payment.failed":
      case "payment.expired": {
        const targetStatus =
          payload.eventType === "payment.expired" ? "EXPIRED" : "FAILED";
        if (payload.paymentId) {
          const [pay] = await this.db
            .select()
            .from(payments)
            .where(eq(payments.id, payload.paymentId));
          if (pay && pay.status !== targetStatus) {
            assertValidPaymentTransition(pay.status, targetStatus);
            await this.db
              .update(payments)
              .set({
                status: targetStatus,
                failureReason:
                  payload.failureReason ?? "Échec de paiement simulé",
                updatedAt: new Date(),
              })
              .where(eq(payments.id, pay.id));
          }
        }
        await this.recordAudit({
          sequestreId: seq.id,
          actorRole: "PSP_WEBHOOK",
          actorLabel: "Simulated PSP",
          action: payload.eventType,
          summaryFr: `Échec ou expiration du paiement simulé (${
            payload.failureReason ?? targetStatus
          }). Aucune écriture au grand livre.`,
          summaryEn: `Simulated payment ${targetStatus.toLowerCase()} (${
            payload.failureReason ?? targetStatus
          }). No ledger posting.`,
          metadata: {
            eventId: payload.eventId,
            paymentId: payload.paymentId,
          },
        });
        await this.trackAnalytics({
          eventName: "funding.failed",
          sequestreId: seq.id,
          milestoneId: payload.milestoneId ?? null,
          properties: {
            amountCents: payload.amountCents,
            status: targetStatus,
          },
        });
        break;
      }

      case "payment.succeeded": {
        if (!payload.paymentId) {
          throw new Error("payment.succeeded requires paymentId");
        }
        const [pay] = await this.db
          .select()
          .from(payments)
          .where(eq(payments.id, payload.paymentId));
        if (!pay) {
          throw new Error(`Payment not found: ${payload.paymentId}`);
        }
        if (pay.status === "SUCCEEDED") {
          return; // Already processed idempotently
        }
        assertValidPaymentTransition(pay.status, "SUCCEEDED");

        // 1. Post balanced double-entry journal FUNDING_CONFIRMED
        const posted = await this.postLedgerTransaction({
          sequestreId: seq.id,
          milestoneId: payload.milestoneId ?? null,
          transactionType: "FUNDING_CONFIRMED",
          originType: "psp_payment_succeeded",
          originId: payload.eventId,
          description: `Provisionnement confirmé (${pay.fundingType}) — Réf. ${payload.providerReference}`,
          lines: buildFundingConfirmedLines(payload.amountCents),
          metadata: {
            providerEventId: payload.eventId,
            paymentId: pay.id,
            milestoneId: payload.milestoneId ?? undefined,
          },
        });

        if (posted.duplicateIgnored) {
          return;
        }

        // 2. Allocate tranche to milestones in display order
        const currentMilestones = await this.db
          .select()
          .from(milestones)
          .where(eq(milestones.sequestreId, seq.id))
          .orderBy(asc(milestones.orderIndex));

        const allocationResult = allocateFundingTrancheToMilestones(
          seq.totalAmountCents,
          payload.amountCents,
          currentMilestones
        );

        for (const alloc of allocationResult.allocations) {
          await this.db.insert(milestoneFundingAllocations).values({
            id: crypto.randomUUID(),
            sequestreId: seq.id,
            milestoneId: alloc.milestoneId,
            paymentId: pay.id,
            allocatedCents: alloc.allocatedCents,
          });
          await this.db
            .update(milestones)
            .set({
              fundedCents: alloc.newFundedCents,
              status: alloc.newStatus,
              updatedAt: new Date(),
            })
            .where(eq(milestones.id, alloc.milestoneId));
        }

        await this.db
          .update(payments)
          .set({
            status: "SUCCEEDED",
            failureReason: null,
            updatedAt: new Date(),
          })
          .where(eq(payments.id, pay.id));

        const now = new Date();
        if (!seq.firstFundedAt) {
          await this.db
            .update(sequestres)
            .set({ firstFundedAt: now, updatedAt: now })
            .where(eq(sequestres.id, seq.id));
        }

        const timeToFundingMs = seq.sentAt
          ? Math.max(0, now.getTime() - seq.sentAt.getTime())
          : 0;

        await this.recordAudit({
          sequestreId: seq.id,
          actorRole: "PSP_WEBHOOK",
          actorLabel: "Simulated PSP",
          action: "payment.succeeded",
          summaryFr: `Fonds sécurisés confirmés : ${(
            payload.amountCents / 100
          ).toFixed(2)} € (${allocationResult.fundingProjection}). Grand livre équilibré mis à jour.`,
          summaryEn: `Secured funds confirmed: €${(
            payload.amountCents / 100
          ).toFixed(2)} (${allocationResult.fundingProjection}). Balanced ledger updated.`,
          metadata: {
            eventId: payload.eventId,
            paymentId: pay.id,
            amountCents: payload.amountCents,
            allocations: allocationResult.allocations,
          },
        });

        await this.trackAnalytics({
          eventName: "funding.succeeded",
          sequestreId: seq.id,
          milestoneId: payload.milestoneId ?? null,
          properties: {
            amountCents: payload.amountCents,
            fundingProjection: allocationResult.fundingProjection,
            timeToFundingMs,
          },
        });

        if (freelancer) {
          await this.notifyParty({
            userId: freelancer.id,
            sequestreId: seq.id,
            recipientEmail: freelancer.email,
            category: "FUNDING_CONFIRMATION",
            titleFr: `Fonds sécurisés confirmés (${(
              payload.amountCents / 100
            ).toFixed(2)} €) — ${seq.title}`,
            titleEn: `Secured funds confirmed (€${(
              payload.amountCents / 100
            ).toFixed(2)}) — ${seq.title}`,
            bodyFr: `Le provisionnement de ${(payload.amountCents / 100).toFixed(
              2
            )} € a été confirmé et alloué aux jalons.`,
            bodyEn: `Funding of €${(payload.amountCents / 100).toFixed(
              2
            )} was confirmed and allocated to milestones.`,
          });
        }
        break;
      }

      case "release.succeeded": {
        if (!payload.milestoneId) {
          throw new Error("release.succeeded requires milestoneId");
        }
        const [ms] = await this.db
          .select()
          .from(milestones)
          .where(eq(milestones.id, payload.milestoneId));
        if (!ms) {
          throw new Error(`Milestone not found: ${payload.milestoneId}`);
        }

        const posted = await this.postLedgerTransaction({
          sequestreId: seq.id,
          milestoneId: ms.id,
          transactionType: "MILESTONE_RELEASE_CONFIRMED",
          originType: "psp_release_succeeded",
          originId: payload.eventId,
          description: `Libération confirmée — Jalon ${ms.orderIndex} (${ms.label})`,
          lines: buildReleaseConfirmedLines(payload.amountCents),
          metadata: {
            providerEventId: payload.eventId,
            milestoneId: ms.id,
            disputeId: payload.disputeId ?? undefined,
            destinationReference: payload.providerReference,
          },
        });

        if (posted.duplicateIgnored) {
          return;
        }

        await this.db
          .update(pspInstructions)
          .set({ status: "SUCCEEDED", updatedAt: new Date() })
          .where(eq(pspInstructions.providerReference, payload.providerReference));

        const newReleasedCents = ms.releasedCents + payload.amountCents;
        const newMilestoneStatus: MilestoneStatus =
          ms.refundedCents > 0 || newReleasedCents < ms.fundedCents
            ? "PARTIALLY_REFUNDED"
            : "RELEASED";

        assertValidMilestoneTransition(ms.status, newMilestoneStatus);

        await this.db
          .update(milestones)
          .set({
            releasedCents: newReleasedCents,
            status: newMilestoneStatus,
            releasedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(milestones.id, ms.id));

        if (payload.disputeId) {
          await this.finalizeDisputeIfInstructionsComplete(payload.disputeId);
        }

        await this.refreshSequestreCompletionState(seq.id);

        // Check if next milestone needs top-up funding in acompte mode
        const refreshedMilestones = await this.db
          .select()
          .from(milestones)
          .where(eq(milestones.sequestreId, seq.id))
          .orderBy(asc(milestones.orderIndex));

        const nextFunding = computeNextFundingRequest({
          totalAmountCents: seq.totalAmountCents,
          fundingMode: seq.fundingMode,
          depositBps: seq.depositBps,
          milestones: refreshedMilestones,
        });

        if (nextFunding && nextFunding.type === "MILESTONE_TOP_UP" && client) {
          await this.notifyParty({
            userId: seq.freelancerId,
            sequestreId: seq.id,
            recipientEmail: client.email,
            category: "FUNDING_TOP_UP_REQUEST",
            titleFr: `Complément de séquestre attendu (${(
              nextFunding.amountCents / 100
            ).toFixed(2)} €) — Jalon ${nextFunding.targetMilestoneOrderIndex}`,
            titleEn: `Top-up funding requested (€${(
              nextFunding.amountCents / 100
            ).toFixed(2)}) — Milestone ${nextFunding.targetMilestoneOrderIndex}`,
            bodyFr: nextFunding.explanationFr,
            bodyEn: nextFunding.explanationEn,
          });
        }

        if (freelancer) {
          await this.notifyParty({
            userId: freelancer.id,
            sequestreId: seq.id,
            recipientEmail: freelancer.email,
            category: "RELEASE_CONFIRMED",
            titleFr: `Fonds libérés (${(payload.amountCents / 100).toFixed(
              2
            )} €) — ${ms.label}`,
            titleEn: `Funds released (€${(payload.amountCents / 100).toFixed(
              2
            )}) — ${ms.label}`,
            bodyFr: `La libération de ${(payload.amountCents / 100).toFixed(
              2
            )} € sur le jalon « ${ms.label} » est confirmée au grand livre.`,
            bodyEn: `Release of €${(payload.amountCents / 100).toFixed(
              2
            )} on milestone "${ms.label}" is confirmed in the ledger.`,
          });
        }

        await this.recordAudit({
          sequestreId: seq.id,
          actorRole: "PSP_WEBHOOK",
          actorLabel: "Simulated PSP",
          action: "release.succeeded",
          summaryFr: `Libération confirmée : ${(
            payload.amountCents / 100
          ).toFixed(2)} € sur « ${ms.label} ».`,
          summaryEn: `Release confirmed: €${(payload.amountCents / 100).toFixed(
            2
          )} on "${ms.label}".`,
          metadata: {
            eventId: payload.eventId,
            milestoneId: ms.id,
            amountCents: payload.amountCents,
          },
        });

        await this.trackAnalytics({
          eventName: "release.completed",
          sequestreId: seq.id,
          milestoneId: ms.id,
          properties: { amountCents: payload.amountCents },
        });
        break;
      }

      case "release.failed": {
        await this.db
          .update(pspInstructions)
          .set({
            status: "FAILED",
            failureReason:
              payload.failureReason ?? "Échec de libération PSP simulé",
            updatedAt: new Date(),
          })
          .where(eq(pspInstructions.providerReference, payload.providerReference));

        await this.recordAudit({
          sequestreId: seq.id,
          actorRole: "PSP_WEBHOOK",
          actorLabel: "Simulated PSP",
          action: "release.failed",
          summaryFr: `Échec de l'instruction de libération (${
            payload.failureReason ?? "Erreur PSP"
          }). Aucune écriture au grand livre.`,
          summaryEn: `Release instruction failed (${
            payload.failureReason ?? "PSP error"
          }). No ledger entry posted.`,
          metadata: {
            eventId: payload.eventId,
            providerReference: payload.providerReference,
          },
        });

        await this.trackAnalytics({
          eventName: "release.failed",
          sequestreId: seq.id,
          milestoneId: payload.milestoneId ?? null,
          properties: { amountCents: payload.amountCents },
        });
        break;
      }

      case "refund.succeeded": {
        if (!payload.milestoneId) {
          throw new Error("refund.succeeded requires milestoneId");
        }
        const [ms] = await this.db
          .select()
          .from(milestones)
          .where(eq(milestones.id, payload.milestoneId));
        if (!ms) {
          throw new Error(`Milestone not found: ${payload.milestoneId}`);
        }

        const posted = await this.postLedgerTransaction({
          sequestreId: seq.id,
          milestoneId: ms.id,
          transactionType: "REFUND_CONFIRMED",
          originType: "psp_refund_succeeded",
          originId: payload.eventId,
          description: `Remboursement confirmé — Jalon ${ms.orderIndex} (${ms.label})`,
          lines: buildRefundConfirmedLines(payload.amountCents),
          metadata: {
            providerEventId: payload.eventId,
            milestoneId: ms.id,
            disputeId: payload.disputeId ?? undefined,
            destinationReference: payload.providerReference,
          },
        });

        if (posted.duplicateIgnored) {
          return;
        }

        await this.db
          .update(pspInstructions)
          .set({ status: "SUCCEEDED", updatedAt: new Date() })
          .where(eq(pspInstructions.providerReference, payload.providerReference));

        const newRefundedCents = ms.refundedCents + payload.amountCents;
        const isFullMilestoneRefund = newRefundedCents === ms.fundedCents;
        const newMilestoneStatus: MilestoneStatus = isFullMilestoneRefund
          ? "REFUNDED"
          : "PARTIALLY_REFUNDED";

        assertValidMilestoneTransition(ms.status, newMilestoneStatus);

        await this.db
          .update(milestones)
          .set({
            refundedCents: newRefundedCents,
            status: newMilestoneStatus,
            refundedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(milestones.id, ms.id));

        if (payload.disputeId) {
          await this.finalizeDisputeIfInstructionsComplete(payload.disputeId);
        }

        await this.refreshSequestreCompletionState(seq.id);

        if (client) {
          await this.notifyParty({
            userId: seq.freelancerId,
            sequestreId: seq.id,
            recipientEmail: client.email,
            category: "REFUND_CONFIRMED",
            titleFr: `Remboursement confirmé (${(
              payload.amountCents / 100
            ).toFixed(2)} €) — ${ms.label}`,
            titleEn: `Refund confirmed (€${(payload.amountCents / 100).toFixed(
              2
            )}) — ${ms.label}`,
            bodyFr: `Le remboursement de ${(payload.amountCents / 100).toFixed(
              2
            )} € sur le jalon « ${ms.label} » a été confirmé.`,
            bodyEn: `Refund of €${(payload.amountCents / 100).toFixed(
              2
            )} on milestone "${ms.label}" was confirmed.`,
          });
        }

        await this.recordAudit({
          sequestreId: seq.id,
          actorRole: "PSP_WEBHOOK",
          actorLabel: "Simulated PSP",
          action: "refund.succeeded",
          summaryFr: `Remboursement confirmé : ${(
            payload.amountCents / 100
          ).toFixed(2)} € sur « ${ms.label} ».`,
          summaryEn: `Refund confirmed: €${(payload.amountCents / 100).toFixed(
            2
          )} on "${ms.label}".`,
          metadata: {
            eventId: payload.eventId,
            milestoneId: ms.id,
            amountCents: payload.amountCents,
          },
        });

        await this.trackAnalytics({
          eventName: "refund.completed",
          sequestreId: seq.id,
          milestoneId: ms.id,
          properties: { amountCents: payload.amountCents },
        });
        break;
      }

      case "refund.failed": {
        await this.db
          .update(pspInstructions)
          .set({
            status: "FAILED",
            failureReason:
              payload.failureReason ?? "Échec de remboursement PSP simulé",
            updatedAt: new Date(),
          })
          .where(eq(pspInstructions.providerReference, payload.providerReference));

        await this.recordAudit({
          sequestreId: seq.id,
          actorRole: "PSP_WEBHOOK",
          actorLabel: "Simulated PSP",
          action: "refund.failed",
          summaryFr: `Échec de l'instruction de remboursement (${
            payload.failureReason ?? "Erreur PSP"
          }). Aucune écriture au grand livre.`,
          summaryEn: `Refund instruction failed (${
            payload.failureReason ?? "PSP error"
          }). No ledger entry posted.`,
          metadata: {
            eventId: payload.eventId,
            providerReference: payload.providerReference,
          },
        });

        await this.trackAnalytics({
          eventName: "refund.failed",
          sequestreId: seq.id,
          milestoneId: payload.milestoneId ?? null,
          properties: { amountCents: payload.amountCents },
        });
        break;
      }

      case "kyc.updated": {
        break;
      }
    }
  }

  private async finalizeDisputeIfInstructionsComplete(
    disputeId: string
  ): Promise<void> {
    const [dispute] = await this.db
      .select()
      .from(disputes)
      .where(eq(disputes.id, disputeId));
    if (!dispute) return;

    const instructions = await this.db
      .select()
      .from(pspInstructions)
      .where(eq(pspInstructions.disputeId, disputeId));

    const allSucceeded =
      instructions.length > 0 &&
      instructions.every((inst) => inst.status === "SUCCEEDED");

    if (allSucceeded && dispute.status !== "RESOLVED" && dispute.status !== "CLOSED") {
      assertValidDisputeTransition(dispute.status, "RESOLVED");
      await this.db
        .update(disputes)
        .set({
          status: "RESOLVED",
          resolvedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(disputes.id, disputeId));
    }
  }

  private async refreshSequestreCompletionState(
    sequestreId: string
  ): Promise<void> {
    const [seq] = await this.db
      .select()
      .from(sequestres)
      .where(eq(sequestres.id, sequestreId));
    if (!seq) return;

    const ms = await this.db
      .select()
      .from(milestones)
      .where(eq(milestones.sequestreId, sequestreId));

    const ds = await this.db
      .select()
      .from(disputes)
      .where(eq(disputes.sequestreId, sequestreId));

    const hasOpenDispute = deriveSequestreDisputedBadge(ds);
    const nextStatus = evaluateSequestreLifecycleFromMilestones({
      currentStatus: seq.status,
      milestones: ms,
      hasOpenDispute,
    });

    if (nextStatus !== seq.status) {
      assertValidSequestreTransition(seq.status, nextStatus);
      await this.db
        .update(sequestres)
        .set({
          status: nextStatus,
          completedAt: nextStatus === "COMPLETED" ? new Date() : seq.completedAt,
          updatedAt: new Date(),
        })
        .where(eq(sequestres.id, sequestreId));

      if (nextStatus === "COMPLETED") {
        const [client] = await this.db
          .select()
          .from(clients)
          .where(eq(clients.id, seq.clientId));
        if (client) {
          await this.db
            .update(clients)
            .set({
              cleanCompletedCount: client.cleanCompletedCount + 1,
              updatedAt: new Date(),
            })
            .where(eq(clients.id, client.id));
        }

        await this.recordAudit({
          sequestreId,
          actorRole: "SYSTEM",
          actorLabel: "Tango Domain Engine",
          action: "sequestre.completed",
          summaryFr:
            "Séquestre terminé avec succès : tous les jalons ont été intégralement libérés et aucun litige n'est ouvert.",
          summaryEn:
            "Séquestre completed: all milestones have been released and no open dispute remains.",
        });
      } else if (nextStatus === "REFUNDED") {
        await this.recordAudit({
          sequestreId,
          actorRole: "SYSTEM",
          actorLabel: "Tango Domain Engine",
          action: "sequestre.refunded",
          summaryFr:
            "Séquestre clôturé à l'état remboursé (distinct d'un projet terminé).",
          summaryEn:
            "Séquestre closed in refunded terminal state (distinct from completed).",
        });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Deliverables & Milestone Approvals
  // ---------------------------------------------------------------------------

  async submitDeliverable(params: {
    sequestreId: string;
    milestoneId: string;
    freelancerId: string;
    message: string;
    checklistEvidence: DeliverableCriterionEvidence[];
    externalLinks: DeliverableExternalLink[];
    files: StoredFileMetadata[];
    isDraft?: boolean;
  }): Promise<{ deliverableId: string; milestoneStatus: MilestoneStatus }> {
    const [seq] = await this.db
      .select()
      .from(sequestres)
      .where(eq(sequestres.id, params.sequestreId));

    if (!seq || seq.freelancerId !== params.freelancerId) {
      throw new AuthorizationError("Séquestre introuvable ou accès non autorisé");
    }

    const [ms] = await this.db
      .select()
      .from(milestones)
      .where(
        and(
          eq(milestones.id, params.milestoneId),
          eq(milestones.sequestreId, seq.id)
        )
      );
    if (!ms) {
      throw new ValidationError("Jalon introuvable");
    }

    const ds = await this.db
      .select()
      .from(disputes)
      .where(eq(disputes.sequestreId, seq.id));
    const isDisputed = deriveMilestoneDisputedBadge(ms.id, ds);

    const isDraft = params.isDraft === true;
    if (!isDraft) {
      const check = canMilestoneSubmitDeliverable(ms, isDisputed);
      if (!check.allowed) {
        throw new ValidationError(
          check.reasonFr ?? "Ce jalon ne peut pas recevoir de soumission."
        );
      }
      assertValidMilestoneTransition(ms.status, "SUBMITTED");
    }

    const deliverableId = crypto.randomUUID();
    await this.db.insert(deliverables).values({
      id: deliverableId,
      sequestreId: seq.id,
      milestoneId: ms.id,
      message: params.message.trim(),
      checklistEvidenceJson: params.checklistEvidence,
      externalLinksJson: params.externalLinks,
      filesJson: params.files,
      isDraft,
    });

    let nextStatus = ms.status;
    if (!isDraft) {
      nextStatus = "SUBMITTED";
      await this.db
        .update(milestones)
        .set({
          status: "SUBMITTED",
          submittedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(milestones.id, ms.id));

      const [client] = await this.db
        .select()
        .from(clients)
        .where(eq(clients.id, seq.clientId));

      if (client) {
        await this.notifyParty({
          userId: seq.freelancerId,
          sequestreId: seq.id,
          recipientEmail: client.email,
          category: "DELIVERABLE_SUBMITTED",
          titleFr: `Livrable soumis pour validation — ${ms.label} (${seq.title})`,
          titleEn: `Deliverable submitted for review — ${ms.label} (${seq.title})`,
          bodyFr: `Le freelance a soumis les livrables et preuves d'acceptation pour le jalon « ${ms.label} ».`,
          bodyEn: `The freelancer submitted deliverables and checklist evidence for milestone "${ms.label}".`,
        });
      }

      await this.recordAudit({
        sequestreId: seq.id,
        actorRole: "FREELANCER",
        actorId: seq.freelancerId,
        actorLabel: "Freelance",
        action: "deliverable.submitted",
        summaryFr: `Livrables et preuves soumis pour le jalon ${ms.orderIndex} (« ${ms.label} »).`,
        summaryEn: `Deliverables and checklist evidence submitted for Milestone ${ms.orderIndex} ("${ms.label}").`,
        metadata: {
          milestoneId: ms.id,
          deliverableId,
          fileCount: params.files.length,
          linkCount: params.externalLinks.length,
        },
      });

      await this.trackAnalytics({
        eventName: "deliverable.submitted",
        userId: seq.freelancerId,
        sequestreId: seq.id,
        milestoneId: ms.id,
      });
    }

    return { deliverableId, milestoneStatus: nextStatus };
  }

  async requestMilestoneChangesByClient(params: {
    rawClientToken: string;
    milestoneId: string;
    reason: string;
  }): Promise<void> {
    const reason = params.reason.trim();
    if (!reason) {
      throw new ValidationError(
        "Un motif précis est obligatoire pour demander des modifications sur un jalon."
      );
    }

    const { sequestre } = await this.verifyClientToken(params.rawClientToken);
    const [ms] = await this.db
      .select()
      .from(milestones)
      .where(
        and(
          eq(milestones.id, params.milestoneId),
          eq(milestones.sequestreId, sequestre.id)
        )
      );
    if (!ms) {
      throw new ValidationError("Jalon introuvable");
    }

    assertValidMilestoneTransition(ms.status, "CHANGES_REQUESTED");

    await this.db
      .update(milestones)
      .set({
        status: "CHANGES_REQUESTED",
        lastChangeRequestReason: reason,
        updatedAt: new Date(),
      })
      .where(eq(milestones.id, ms.id));

    const [freelancer] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, sequestre.freelancerId));

    if (freelancer) {
      await this.notifyParty({
        userId: freelancer.id,
        sequestreId: sequestre.id,
        recipientEmail: freelancer.email,
        category: "CHANGES_REQUESTED",
        titleFr: `Modifications demandées sur « ${ms.label} » — ${sequestre.title}`,
        titleEn: `Changes requested on "${ms.label}" — ${sequestre.title}`,
        bodyFr: `Motif indiqué par le client : ${reason}`,
        bodyEn: `Client reason: ${reason}`,
      });
    }

    await this.recordAudit({
      sequestreId: sequestre.id,
      actorRole: "CLIENT",
      actorLabel: "Client",
      action: "milestone.changes_requested",
      summaryFr: `Modifications demandées sur le jalon ${ms.orderIndex} (« ${ms.label} ») : ${reason}`,
      summaryEn: `Changes requested on Milestone ${ms.orderIndex} ("${ms.label}"): ${reason}`,
      metadata: { milestoneId: ms.id, reason },
    });

    await this.trackAnalytics({
      eventName: "milestone.changes_requested",
      sequestreId: sequestre.id,
      milestoneId: ms.id,
    });
  }

  /**
   * Client approves a submitted milestone and requests release of its secured principal.
   * Blocks ordinary release if an open dispute exists on the milestone!
   * Remember: A release request does not itself mean success; the ledger updates only when
   * the separate simulated PSP confirmation webhook is processed.
   */
  async approveMilestoneByClient(params: {
    rawClientToken: string;
    milestoneId: string;
    deferReleaseWebhookConfirmation?: boolean;
    simulateReleaseFailure?: boolean;
  }): Promise<{
    instructionId: string;
    providerReference: string;
    confirmationWebhook: SignedPspWebhookEnvelope;
  }> {
    const { sequestre } = await this.verifyClientToken(params.rawClientToken);
    const [ms] = await this.db
      .select()
      .from(milestones)
      .where(
        and(
          eq(milestones.id, params.milestoneId),
          eq(milestones.sequestreId, sequestre.id)
        )
      );
    if (!ms) {
      throw new ValidationError("Jalon introuvable");
    }

    const ds = await this.db
      .select()
      .from(disputes)
      .where(eq(disputes.sequestreId, sequestre.id));

    if (deriveMilestoneDisputedBadge(ms.id, ds)) {
      throw new ValidationError(
        "Libération ordinaire bloquée : ce jalon fait l'objet d'un litige ouvert en attente de décision des opérations."
      );
    }

    assertValidMilestoneTransition(ms.status, "APPROVED");
    assertValidMilestoneTransition("APPROVED", "RELEASE_PENDING");

    const releasableCents = ms.fundedCents - ms.releasedCents - ms.refundedCents;
    if (releasableCents <= 0) {
      throw new ValidationError("Aucun principal sécurisé disponible à libérer sur ce jalon.");
    }

    const now = new Date();
    await this.db
      .update(milestones)
      .set({
        status: "RELEASE_PENDING",
        approvedAt: now,
        updatedAt: now,
      })
      .where(eq(milestones.id, ms.id));

    const dispatch = this.psp.createReleaseInstruction({
      sequestreId: sequestre.id,
      milestoneId: ms.id,
      amountCents: releasableCents,
      currency: "EUR",
      simulateFailure: params.simulateReleaseFailure,
    });

    const instructionId = crypto.randomUUID();
    await this.db.insert(pspInstructions).values({
      id: instructionId,
      sequestreId: sequestre.id,
      milestoneId: ms.id,
      instructionType: "RELEASE",
      amountCents: releasableCents,
      providerReference: dispatch.providerReference,
      status: "PENDING",
      rawWebhookEnvelopeJson: {
        rawBody: dispatch.confirmationWebhook.rawBody,
        signatureHeader: dispatch.confirmationWebhook.signatureHeader,
      },
    });

    await this.recordAudit({
      sequestreId: sequestre.id,
      actorRole: "CLIENT",
      actorLabel: "Client",
      action: "milestone.approved_release_requested",
      summaryFr: `Jalon ${ms.orderIndex} (« ${ms.label} ») approuvé par le client. Instruction de libération (${(
        releasableCents / 100
      ).toFixed(2)} €) envoyée au PSP simulé.`,
      summaryEn: `Milestone ${ms.orderIndex} ("${ms.label}") approved by client. Release instruction (€${(
        releasableCents / 100
      ).toFixed(2)}) dispatched to simulated PSP.`,
      metadata: {
        milestoneId: ms.id,
        instructionId,
        providerReference: dispatch.providerReference,
        amountCents: releasableCents,
      },
    });

    await this.trackAnalytics({
      eventName: "milestone.approved",
      sequestreId: sequestre.id,
      milestoneId: ms.id,
      properties: { amountCents: releasableCents },
    });

    await this.trackAnalytics({
      eventName: "release.requested",
      sequestreId: sequestre.id,
      milestoneId: ms.id,
      properties: { amountCents: releasableCents },
    });

    await this.db.insert(outboxEvents).values({
      id: crypto.randomUUID(),
      sequestreId: sequestre.id,
      eventType: `psp_webhook.${dispatch.confirmationWebhook.payload.eventType}`,
      payloadJson: {
        rawBody: dispatch.confirmationWebhook.rawBody,
        signatureHeader: dispatch.confirmationWebhook.signatureHeader,
      },
      status: params.deferReleaseWebhookConfirmation ? "PENDING" : "PROCESSED",
    });

    if (!params.deferReleaseWebhookConfirmation) {
      await this.processSignedPspWebhook({
        rawBody: dispatch.confirmationWebhook.rawBody,
        signatureHeader: dispatch.confirmationWebhook.signatureHeader,
      });
    }

    return {
      instructionId,
      providerReference: dispatch.providerReference,
      confirmationWebhook: dispatch.confirmationWebhook,
    };
  }

  // ---------------------------------------------------------------------------
  // Disputes & Human Operations Resolution (Section 6.6)
  // ---------------------------------------------------------------------------

  async openDispute(params: {
    sequestreId: string;
    milestoneId: string;
    openedByRole: "CLIENT" | "FREELANCER";
    openedByName: string;
    reason: string;
    evidenceFiles?: StoredFileMetadata[];
  }): Promise<{ disputeId: string; priorMilestoneState: MilestoneStatus }> {
    const reason = params.reason.trim();
    if (!reason) {
      throw new ValidationError("Veuillez décrire précisément le motif du litige.");
    }

    const [seq] = await this.db
      .select()
      .from(sequestres)
      .where(eq(sequestres.id, params.sequestreId));
    if (!seq) {
      throw new ValidationError("Séquestre introuvable");
    }

    const [ms] = await this.db
      .select()
      .from(milestones)
      .where(
        and(
          eq(milestones.id, params.milestoneId),
          eq(milestones.sequestreId, seq.id)
        )
      );
    if (!ms) {
      throw new ValidationError("Jalon introuvable");
    }

    const existingDisputes = await this.db
      .select()
      .from(disputes)
      .where(eq(disputes.milestoneId, ms.id));

    if (existingDisputes.some((d) => isDisputeOpenStatus(d.status))) {
      throw new ValidationError("Un litige est déjà ouvert sur ce jalon.");
    }

    const disputeId = crypto.randomUUID();
    const priorMilestoneState = ms.status;

    await this.db.insert(disputes).values({
      id: disputeId,
      sequestreId: seq.id,
      milestoneId: ms.id,
      openedByRole: params.openedByRole,
      openedByName: params.openedByName.trim(),
      reason,
      evidenceFilesJson: params.evidenceFiles ?? [],
      evidenceNotesJson: [
        {
          author: params.openedByName.trim(),
          text: reason,
          createdAtIso: new Date().toISOString(),
        },
      ],
      priorMilestoneState,
      status: "OPENED",
      internalOpsNotesJson: [],
    });

    await this.recordAudit({
      sequestreId: seq.id,
      actorRole: params.openedByRole,
      actorLabel: params.openedByName.trim(),
      action: "dispute.opened",
      summaryFr: `Litige ouvert sur le jalon ${ms.orderIndex} (« ${ms.label} »). État antérieur enregistré : ${priorMilestoneState}. Libération ordinaire gelée.`,
      summaryEn: `Dispute opened on Milestone ${ms.orderIndex} ("${ms.label}"). Recorded prior state: ${priorMilestoneState}. Ordinary release frozen.`,
      metadata: {
        disputeId,
        milestoneId: ms.id,
        priorMilestoneState,
        reason,
      },
    });

    await this.trackAnalytics({
      eventName: "dispute.opened",
      sequestreId: seq.id,
      milestoneId: ms.id,
      properties: { openedByRole: params.openedByRole },
    });

    return { disputeId, priorMilestoneState };
  }

  async addOpsDisputeNoteOrStatusTransition(params: {
    opsUserId: string;
    disputeId: string;
    nextStatus?: DisputeStatus;
    internalNote?: string;
  }): Promise<void> {
    const [opsUser] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, params.opsUserId));
    if (!opsUser || opsUser.role !== "OPS") {
      throw new AuthorizationError("Réservé à l'équipe Opérations / Staff only");
    }

    const [dispute] = await this.db
      .select()
      .from(disputes)
      .where(eq(disputes.id, params.disputeId));
    if (!dispute) {
      throw new ValidationError("Litige introuvable");
    }

    const nextNotes = [...dispute.internalOpsNotesJson];
    if (params.internalNote?.trim()) {
      nextNotes.push({
        id: crypto.randomUUID(),
        authorName: opsUser.displayName,
        note: params.internalNote.trim(),
        createdAtIso: new Date().toISOString(),
      });
    }

    let statusToSet = dispute.status;
    if (params.nextStatus && params.nextStatus !== dispute.status) {
      assertValidDisputeTransition(dispute.status, params.nextStatus);
      statusToSet = params.nextStatus;
    }

    await this.db
      .update(disputes)
      .set({
        status: statusToSet,
        internalOpsNotesJson: nextNotes,
        updatedAt: new Date(),
      })
      .where(eq(disputes.id, dispute.id));

    await this.recordAudit({
      sequestreId: dispute.sequestreId,
      actorRole: "OPS",
      actorId: opsUser.id,
      actorLabel: opsUser.displayName,
      action: "dispute.ops_updated",
      summaryFr: `Mise à jour opérations sur le litige (${statusToSet}).`,
      summaryEn: `Operations update on dispute (${statusToSet}).`,
      metadata: { disputeId: dispute.id, status: statusToSet },
    });
  }

  /**
   * Executes one of the 5 human operations dispute-resolution outcomes (Section 6.6):
   * 1. RESUME_DELIVERY
   * 2. RELEASE_PRINCIPAL
   * 3. REFUND_ALL
   * 4. SPLIT_REFUND_RELEASE
   * 5. CLOSE_WITHOUT_MOVEMENT
   */
  async resolveDisputeByOps(params: {
    opsUserId: string;
    disputeId: string;
    outcome: DisputeResolutionOutcome;
    explanation: string;
    releaseAmountCents?: number;
    refundAmountCents?: number;
    moveToChangesRequested?: boolean;
    deferProviderConfirmation?: boolean;
    simulateProviderFailure?: boolean;
  }): Promise<{
    disputeStatus: DisputeStatus;
    milestoneStatus: MilestoneStatus;
    instructionsCreated: string[];
  }> {
    const [opsUser] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, params.opsUserId));
    if (!opsUser || opsUser.role !== "OPS") {
      throw new AuthorizationError("Réservé à l'équipe Opérations / Staff only");
    }

    const [dispute] = await this.db
      .select()
      .from(disputes)
      .where(eq(disputes.id, params.disputeId));
    if (!dispute) {
      throw new ValidationError("Litige introuvable");
    }
    if (!isDisputeOpenStatus(dispute.status)) {
      throw new ValidationError("Ce litige est déjà résolu ou clôturé.");
    }

    const [ms] = await this.db
      .select()
      .from(milestones)
      .where(eq(milestones.id, dispute.milestoneId));
    if (!ms) {
      throw new ValidationError("Jalon introuvable");
    }

    const securedUnreleasedCents = Math.max(
      0,
      ms.fundedCents - ms.releasedCents - ms.refundedCents
    );

    const plan = buildDisputeResolutionPlan({
      outcome: params.outcome,
      priorMilestoneState: dispute.priorMilestoneState,
      securedUnreleasedCents,
      releaseAmountCents: params.releaseAmountCents,
      refundAmountCents: params.refundAmountCents,
      explanation: params.explanation,
      moveToChangesRequested: params.moveToChangesRequested,
    });

    const instructionsCreated: string[] = [];
    const webhooksToProcess: SignedPspWebhookEnvelope[] = [];

    assertValidMilestoneTransition(ms.status, plan.immediateMilestoneState);
    await this.db
      .update(milestones)
      .set({
        status: plan.immediateMilestoneState,
        lastChangeRequestReason:
          plan.outcome === "RESUME_DELIVERY" && params.moveToChangesRequested
            ? params.explanation.trim()
            : ms.lastChangeRequestReason,
        updatedAt: new Date(),
      })
      .where(eq(milestones.id, ms.id));

    if (plan.requiresProviderRelease) {
      const relDispatch = this.psp.createReleaseInstruction({
        sequestreId: dispute.sequestreId,
        milestoneId: ms.id,
        disputeId: dispute.id,
        amountCents: plan.releaseAmountCents,
        currency: "EUR",
        simulateFailure: params.simulateProviderFailure,
      });
      const relInstId = crypto.randomUUID();
      instructionsCreated.push(relInstId);
      webhooksToProcess.push(relDispatch.confirmationWebhook);

      await this.db.insert(pspInstructions).values({
        id: relInstId,
        sequestreId: dispute.sequestreId,
        milestoneId: ms.id,
        disputeId: dispute.id,
        instructionType: "RELEASE",
        amountCents: plan.releaseAmountCents,
        providerReference: relDispatch.providerReference,
        status: "PENDING",
        rawWebhookEnvelopeJson: {
          rawBody: relDispatch.confirmationWebhook.rawBody,
          signatureHeader: relDispatch.confirmationWebhook.signatureHeader,
        },
      });
    }

    if (plan.requiresProviderRefund) {
      const refDispatch = this.psp.createRefundInstruction({
        sequestreId: dispute.sequestreId,
        milestoneId: ms.id,
        disputeId: dispute.id,
        amountCents: plan.refundAmountCents,
        currency: "EUR",
        simulateFailure: params.simulateProviderFailure,
      });
      const refInstId = crypto.randomUUID();
      instructionsCreated.push(refInstId);
      webhooksToProcess.push(refDispatch.confirmationWebhook);

      await this.db.insert(pspInstructions).values({
        id: refInstId,
        sequestreId: dispute.sequestreId,
        milestoneId: ms.id,
        disputeId: dispute.id,
        instructionType: "REFUND",
        amountCents: plan.refundAmountCents,
        providerReference: refDispatch.providerReference,
        status: "PENDING",
        rawWebhookEnvelopeJson: {
          rawBody: refDispatch.confirmationWebhook.rawBody,
          signatureHeader: refDispatch.confirmationWebhook.signatureHeader,
        },
      });
    }

    const requiresFinancialConfirmation =
      plan.requiresProviderRelease || plan.requiresProviderRefund;

    const immediateDisputeStatus: DisputeStatus = requiresFinancialConfirmation
      ? "UNDER_REVIEW"
      : "RESOLVED";

    assertValidDisputeTransition(dispute.status, immediateDisputeStatus);

    await this.db
      .update(disputes)
      .set({
        status: immediateDisputeStatus,
        resolutionOutcome: plan.outcome,
        resolutionExplanation: params.explanation.trim(),
        resolutionReleaseCents: plan.releaseAmountCents,
        resolutionRefundCents: plan.refundAmountCents,
        resolvedByUserId: opsUser.id,
        resolvedAt: requiresFinancialConfirmation ? null : new Date(),
        updatedAt: new Date(),
      })
      .where(eq(disputes.id, dispute.id));

    await this.recordAudit({
      sequestreId: dispute.sequestreId,
      actorRole: "OPS",
      actorId: opsUser.id,
      actorLabel: opsUser.displayName,
      action: `dispute.resolution_selected.${plan.outcome.toLowerCase()}`,
      summaryFr: `Décision humaine Opérations (${plan.outcome}) : ${params.explanation.trim()}`,
      summaryEn: `Human Operations resolution (${plan.outcome}): ${params.explanation.trim()}`,
      metadata: {
        disputeId: dispute.id,
        outcome: plan.outcome,
        releaseAmountCents: plan.releaseAmountCents,
        refundAmountCents: plan.refundAmountCents,
      },
    });

    if (!params.deferProviderConfirmation) {
      for (const env of webhooksToProcess) {
        await this.processSignedPspWebhook({
          rawBody: env.rawBody,
          signatureHeader: env.signatureHeader,
        });
      }
    }

    await this.trackAnalytics({
      eventName: "dispute.resolved",
      sequestreId: dispute.sequestreId,
      milestoneId: ms.id,
      properties: {
        outcome: plan.outcome,
        releaseAmountCents: plan.releaseAmountCents,
        refundAmountCents: plan.refundAmountCents,
      },
    });

    const [updatedDispute] = await this.db
      .select()
      .from(disputes)
      .where(eq(disputes.id, dispute.id));
    const [updatedMilestone] = await this.db
      .select()
      .from(milestones)
      .where(eq(milestones.id, ms.id));

    return {
      disputeStatus: updatedDispute?.status ?? immediateDisputeStatus,
      milestoneStatus: updatedMilestone?.status ?? plan.immediateMilestoneState,
      instructionsCreated,
    };
  }

  /**
   * Allows Operations staff to safely retry a failed or pending PSP instruction.
   */
  async retryPspInstructionByOps(params: {
    opsUserId: string;
    instructionId: string;
  }): Promise<void> {
    const [opsUser] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, params.opsUserId));
    if (!opsUser || opsUser.role !== "OPS") {
      throw new AuthorizationError("Réservé à l'équipe Opérations / Staff only");
    }

    const [inst] = await this.db
      .select()
      .from(pspInstructions)
      .where(eq(pspInstructions.id, params.instructionId));
    if (!inst) {
      throw new ValidationError("Instruction PSP introuvable");
    }
    if (inst.status === "SUCCEEDED") {
      return;
    }

    const dispatch =
      inst.instructionType === "RELEASE"
        ? this.psp.createReleaseInstruction({
            sequestreId: inst.sequestreId,
            milestoneId: inst.milestoneId,
            disputeId: inst.disputeId,
            amountCents: inst.amountCents,
            currency: "EUR",
            simulateFailure: false,
          })
        : this.psp.createRefundInstruction({
            sequestreId: inst.sequestreId,
            milestoneId: inst.milestoneId,
            disputeId: inst.disputeId,
            amountCents: inst.amountCents,
            currency: "EUR",
            simulateFailure: false,
          });

    await this.processSignedPspWebhook({
      rawBody: dispatch.confirmationWebhook.rawBody,
      signatureHeader: dispatch.confirmationWebhook.signatureHeader,
    });
  }

  // ---------------------------------------------------------------------------
  // Double-Entry Ledger Operations
  // ---------------------------------------------------------------------------

  async postLedgerTransaction(params: {
    sequestreId: string;
    milestoneId?: string | null;
    transactionType: LedgerTransactionType;
    originType: string;
    originId: string;
    description: string;
    reversesTransactionId?: string | null;
    metadata?: LedgerTransactionMetadata;
    lines: readonly LedgerLineInput[];
  }): Promise<{
    transactionId: string;
    duplicateIgnored: boolean;
  }> {
    validateBalancedJournalLines(params.lines);

    const [existing] = await this.db
      .select()
      .from(ledgerTransactions)
      .where(
        and(
          eq(ledgerTransactions.originType, params.originType),
          eq(ledgerTransactions.originId, params.originId)
        )
      );

    if (existing) {
      return { transactionId: existing.id, duplicateIgnored: true };
    }

    const txId = crypto.randomUUID();
    const now = new Date();

    await this.db.insert(ledgerTransactions).values({
      id: txId,
      sequestreId: params.sequestreId,
      milestoneId: params.milestoneId ?? null,
      transactionType: params.transactionType,
      originType: params.originType,
      originId: params.originId,
      description: params.description,
      currency: "EUR",
      reversesTransactionId: params.reversesTransactionId ?? null,
      metadataJson: params.metadata ?? {},
      createdAt: now,
    });

    for (const line of params.lines) {
      await this.db.insert(ledgerEntries).values({
        id: crypto.randomUUID(),
        transactionId: txId,
        sequestreId: params.sequestreId,
        milestoneId: params.milestoneId ?? null,
        accountCode: line.accountCode,
        direction: line.direction,
        amountCents: line.amountCents,
        currency: "EUR",
        createdAt: now,
      });
    }

    const balances = await this.getSequestreLedgerBalances(params.sequestreId);
    if (!balances.isBalanced || balances.securedPrincipalCents < 0) {
      throw new Error(
        `Ledger invariant failure on ${params.transactionType}: securedPrincipalCents=${balances.securedPrincipalCents}`
      );
    }

    return { transactionId: txId, duplicateIgnored: false };
  }

  async postCompensatingCorrection(params: {
    sequestreId: string;
    originalTransactionId: string;
    reason: string;
    originId: string;
  }): Promise<{ transactionId: string }> {
    const [origTx] = await this.db
      .select()
      .from(ledgerTransactions)
      .where(eq(ledgerTransactions.id, params.originalTransactionId));
    if (!origTx || origTx.sequestreId !== params.sequestreId) {
      throw new ValidationError("Transaction d'origine introuvable");
    }

    const origEntries = await this.db
      .select()
      .from(ledgerEntries)
      .where(eq(ledgerEntries.transactionId, origTx.id));

    const reversedLines = buildCompensatingCorrectionLines(
      origEntries.map((e) => ({
        accountCode: e.accountCode,
        direction: e.direction,
        amountCents: e.amountCents,
      }))
    );

    const posted = await this.postLedgerTransaction({
      sequestreId: params.sequestreId,
      milestoneId: origTx.milestoneId,
      transactionType: "COMPENSATING_CORRECTION",
      originType: "compensating_correction",
      originId: params.originId,
      description: `Écriture compensatoire d'annulation (Réf. ${origTx.id.slice(
        0,
        8
      )}) : ${params.reason}`,
      reversesTransactionId: origTx.id,
      metadata: {
        reversesTransactionId: origTx.id,
        reversesTransactionType: origTx.transactionType,
        reason: params.reason,
      },
      lines: reversedLines,
    });

    return { transactionId: posted.transactionId };
  }

  async getSequestreLedgerTransactions(
    sequestreId: string
  ): Promise<LedgerTransactionRecord[]> {
    const txs = await this.db
      .select()
      .from(ledgerTransactions)
      .where(eq(ledgerTransactions.sequestreId, sequestreId))
      .orderBy(asc(ledgerTransactions.createdAt));

    const entries = await this.db
      .select()
      .from(ledgerEntries)
      .where(eq(ledgerEntries.sequestreId, sequestreId));

    const entriesByTx = new Map<string, LedgerEntryRecord[]>();
    for (const e of entries) {
      const list = entriesByTx.get(e.transactionId) ?? [];
      list.push({
        id: e.id,
        transactionId: e.transactionId,
        sequestreId: e.sequestreId,
        milestoneId: e.milestoneId,
        accountCode: e.accountCode,
        direction: e.direction,
        amountCents: e.amountCents,
        currency: "EUR",
        createdAt: e.createdAt,
      });
      entriesByTx.set(e.transactionId, list);
    }

    return txs.map((t) => ({
      id: t.id,
      sequestreId: t.sequestreId,
      milestoneId: t.milestoneId,
      transactionType: t.transactionType,
      originType: t.originType,
      originId: t.originId,
      description: t.description,
      currency: "EUR",
      reversesTransactionId: t.reversesTransactionId,
      metadata: t.metadataJson,
      createdAt: t.createdAt,
      entries: entriesByTx.get(t.id) ?? [],
    }));
  }

  async getSequestreLedgerBalances(
    sequestreId: string
  ): Promise<DerivedLedgerBalances> {
    const txs = await this.getSequestreLedgerTransactions(sequestreId);
    const ms = await this.db
      .select()
      .from(milestones)
      .where(eq(milestones.sequestreId, sequestreId));
    return computeDerivedLedgerBalances(txs, ms);
  }

  async getFreelancerDashboardBalances(
    freelancerId: string
  ): Promise<DerivedLedgerBalances> {
    const freelancerSequestres = await this.db
      .select()
      .from(sequestres)
      .where(eq(sequestres.freelancerId, freelancerId));

    const allTxs: LedgerTransactionRecord[] = [];
    const allMilestones: Array<{
      id: string;
      status: string;
      fundedCents: number;
      releasedCents: number;
      refundedCents: number;
    }> = [];

    for (const s of freelancerSequestres) {
      const txs = await this.getSequestreLedgerTransactions(s.id);
      allTxs.push(...txs);
      const ms = await this.db
        .select()
        .from(milestones)
        .where(eq(milestones.sequestreId, s.id));
      allMilestones.push(...ms);
    }

    return computeDerivedLedgerBalances(allTxs, allMilestones);
  }

  // ---------------------------------------------------------------------------
  // Draft Invoices & Copilot AI Actions (Section 6.7 & 9)
  // ---------------------------------------------------------------------------

  async createDraftInvoice(params: {
    freelancerId: string;
    sequestreId: string;
    milestoneId?: string | null;
    issueDateIso?: string;
    dueDateIso?: string;
    notes?: string;
  }): Promise<typeof draftInvoices.$inferSelect> {
    const [seq] = await this.db
      .select()
      .from(sequestres)
      .where(eq(sequestres.id, params.sequestreId));
    if (!seq || seq.freelancerId !== params.freelancerId) {
      throw new AuthorizationError("Séquestre introuvable ou accès non autorisé");
    }

    let amountCents = seq.totalAmountCents;
    let lineItems: DraftInvoiceLineItem[] = [];

    if (params.milestoneId) {
      const [ms] = await this.db
        .select()
        .from(milestones)
        .where(
          and(
            eq(milestones.id, params.milestoneId),
            eq(milestones.sequestreId, seq.id)
          )
        );
      if (!ms) {
        throw new ValidationError("Jalon introuvable pour ce brouillon de facture");
      }
      amountCents = ms.amountCents;
      lineItems = [
        {
          description: `${seq.title} — Jalon ${ms.orderIndex} : ${ms.label}`,
          quantity: 1,
          unitAmountCents: ms.amountCents,
          totalAmountCents: ms.amountCents,
        },
      ];
    } else {
      const msList = await this.db
        .select()
        .from(milestones)
        .where(eq(milestones.sequestreId, seq.id))
        .orderBy(asc(milestones.orderIndex));
      lineItems = msList.map((m) => ({
        description: `Jalon ${m.orderIndex} — ${m.label}`,
        quantity: 1,
        unitAmountCents: m.amountCents,
        totalAmountCents: m.amountCents,
      }));
    }

    const existingInvoices = await this.db
      .select()
      .from(draftInvoices)
      .where(eq(draftInvoices.freelancerId, params.freelancerId));

    const invoiceNumber = `DRAFT-2026-${String(
      existingInvoices.length + 1
    ).padStart(4, "0")}`;
    const issueDateIso =
      params.issueDateIso ?? new Date().toISOString().slice(0, 10);
    const dueDateIso =
      params.dueDateIso ??
      new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);

    const [freelancerUser] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, params.freelancerId));
    const isTestModeUser = Boolean(
      freelancerUser?.isSandbox || freelancerUser?.isDemoPersona
    );
    const defaultProformaNote = isTestModeUser
      ? "FACTURE PROFORMA · MODE TEST — Document préparatoire non fiscal (hors Plateforme Agréée)."
      : "PROFORMA / BROUILLON DE FACTURE — Document préparatoire lié au séquestre (hors flux certifié Plateforme Agréée).";

    const invoiceId = crypto.randomUUID();
    await this.db.insert(draftInvoices).values({
      id: invoiceId,
      freelancerId: params.freelancerId,
      sequestreId: seq.id,
      milestoneId: params.milestoneId ?? null,
      invoiceNumber,
      issueDateIso,
      dueDateIso,
      amountCents,
      currency: "EUR",
      lineItemsJson: lineItems,
      notes: params.notes?.trim() || defaultProformaNote,
    });

    await this.recordAudit({
      sequestreId: seq.id,
      actorRole: "FREELANCER",
      actorId: params.freelancerId,
      actorLabel: "Freelance",
      action: "invoice.draft_created",
      summaryFr: `Facture brouillon ${invoiceNumber} générée (${(
        amountCents / 100
      ).toFixed(2)} €).`,
      summaryEn: `Draft invoice ${invoiceNumber} generated (€${(
        amountCents / 100
      ).toFixed(2)}).`,
      metadata: { invoiceId, invoiceNumber, amountCents },
    });

    await this.trackAnalytics({
      eventName: "invoice.created",
      userId: params.freelancerId,
      sequestreId: seq.id,
      milestoneId: params.milestoneId ?? null,
      properties: { amountCents },
    });

    const [created] = await this.db
      .select()
      .from(draftInvoices)
      .where(eq(draftInvoices.id, invoiceId));
    if (!created) throw new Error("Failed to create draft invoice");
    return created;
  }

  async runContractRadarJob(params: {
    userId: string;
    sequestreId?: string | null;
    contractText: string;
    isBundledSample: boolean;
  }): Promise<{
    aiActionId: string;
    status: string;
    output: ContractRadarOutput | null;
  }> {
    const result = await this.copilot.runContractRadar({
      contractText: params.contractText,
      isBundledSample: params.isBundledSample,
    });

    const aiActionId = crypto.randomUUID();
    await this.db.insert(aiActions).values({
      id: aiActionId,
      userId: params.userId,
      sequestreId: params.sequestreId ?? null,
      jobType: "CONTRACT_RADAR",
      status: result.status,
      inputHash: result.inputHash,
      provider: result.providerName,
      model: result.modelName,
      promptVersion: result.promptVersion,
      tokensIn: result.tokensIn,
      tokensOut: result.tokensOut,
      costEuroCents: result.costEuroCents,
      outputJson: result.output,
      humanDecision: null,
      advisoryFeedback: null,
    });

    return {
      aiActionId,
      status: result.status,
      output: result.output,
    };
  }

  /**
   * Records optional useful/not-useful/dismissed feedback on an advisory Contract Radar scan
   * without gating or blocking access to the analysis.
   */
  async recordContractRadarFeedback(params: {
    userId: string;
    aiActionId: string;
    feedback: AdvisoryFeedbackValue;
  }): Promise<void> {
    const [action] = await this.db
      .select()
      .from(aiActions)
      .where(eq(aiActions.id, params.aiActionId));
    if (!action || action.userId !== params.userId) {
      throw new AuthorizationError("Analyse IA introuvable ou accès refusé");
    }

    await this.db
      .update(aiActions)
      .set({
        advisoryFeedback: params.feedback,
        decidedByUserId: params.userId,
        decidedAt: new Date(),
      })
      .where(eq(aiActions.id, params.aiActionId));
  }

  async createDunningDraftJob(
    params: DunningDraftInput & { userId: string }
  ): Promise<{
    aiActionId: string;
    status: string;
    output: DunningDraftOutput | null;
  }> {
    const result = await this.copilot.generateDunningDraft(params);
    const aiActionId = crypto.randomUUID();

    await this.db.insert(aiActions).values({
      id: aiActionId,
      userId: params.userId,
      sequestreId: params.sequestreId,
      jobType: "DUNNING_WRITER",
      status: result.status,
      inputHash: result.inputHash,
      provider: result.providerName,
      model: result.modelName,
      promptVersion: result.promptVersion,
      tokensIn: result.tokensIn,
      tokensOut: result.tokensOut,
      costEuroCents: result.costEuroCents,
      outputJson: result.output,
      humanDecision: null,
    });

    return {
      aiActionId,
      status: result.status,
      output: result.output,
    };
  }

  /**
   * Enforces the mandatory human approve/edit/reject gate before sending a dunning reminder.
   * No message is sent if `decision === "REJECTED"`.
   */
  async decideAndSendDunningReminder(params: {
    userId: string;
    aiActionId: string;
    decision: HumanActionDecision;
    editedSubject?: string;
    editedBodyText?: string;
  }): Promise<{
    decision: HumanActionDecision;
    emailSent: boolean;
    deliveryStatus?: "QUEUED" | "DELIVERED_LOCAL" | "FAILED";
  }> {
    const [action] = await this.db
      .select()
      .from(aiActions)
      .where(eq(aiActions.id, params.aiActionId));

    if (!action || action.userId !== params.userId) {
      throw new AuthorizationError("Brouillon IA introuvable ou accès non autorisé");
    }
    if (action.jobType !== "DUNNING_WRITER") {
      throw new ValidationError("Cette action IA n'est pas un brouillon de relance");
    }

    const originalDraft = action.outputJson as DunningDraftOutput | null;
    if (!originalDraft) {
      throw new ValidationError("Aucun contenu de brouillon disponible");
    }

    const finalSubject =
      params.editedSubject?.trim() || originalDraft.subject;
    const finalBody =
      params.editedBodyText?.trim() || originalDraft.bodyText;

    await this.db
      .update(aiActions)
      .set({
        status: params.decision,
        humanDecision: params.decision,
        editedOutputJson:
          params.decision === "EDITED"
            ? { subject: finalSubject, bodyText: finalBody }
            : null,
        decidedByUserId: params.userId,
        decidedAt: new Date(),
      })
      .where(eq(aiActions.id, action.id));

    if (params.decision === "REJECTED") {
      await this.recordAudit({
        sequestreId: action.sequestreId,
        actorRole: "FREELANCER",
        actorId: params.userId,
        actorLabel: "Freelance",
        action: "dunning.rejected",
        summaryFr: "Brouillon de relance rejeté par le freelance. Aucun e-mail envoyé.",
        summaryEn: "Dunning reminder draft rejected by freelancer. No email sent.",
        metadata: { aiActionId: action.id },
      });
      return { decision: "REJECTED", emailSent: false };
    }

    if (!action.sequestreId) {
      throw new ValidationError("Séquestre associé requis pour l'envoi");
    }

    const [seq] = await this.db
      .select()
      .from(sequestres)
      .where(eq(sequestres.id, action.sequestreId));
    if (!seq) {
      throw new ValidationError("Séquestre introuvable");
    }

    const [client] = await this.db
      .select()
      .from(clients)
      .where(eq(clients.id, seq.clientId));
    if (!client) {
      throw new ValidationError("Client introuvable");
    }

    await this.trackAnalytics({
      eventName: "reminder.approved",
      userId: params.userId,
      sequestreId: seq.id,
      properties: { decision: params.decision },
    });

    await this.notifyParty({
      userId: params.userId,
      sequestreId: seq.id,
      recipientEmail: client.email,
      category: "DUNNING_REMINDER",
      titleFr: finalSubject,
      titleEn: finalSubject,
      bodyFr: finalBody,
      bodyEn: finalBody,
      approvedByUserId: params.userId,
    });

    await this.recordAudit({
      sequestreId: seq.id,
      actorRole: "FREELANCER",
      actorId: params.userId,
      actorLabel: "Freelance",
      action: `dunning.${params.decision.toLowerCase()}_and_sent`,
      summaryFr: `Relance approuvée (${params.decision}) par le freelance et envoyée à ${client.email}.`,
      summaryEn: `Dunning reminder approved (${params.decision}) by freelancer and sent to ${client.email}.`,
      metadata: { aiActionId: action.id, decision: params.decision },
    });

    await this.trackAnalytics({
      eventName: "reminder.sent",
      userId: params.userId,
      sequestreId: seq.id,
    });

    return {
      decision: params.decision,
      emailSent: true,
      deliveryStatus: "DELIVERED_LOCAL",
    };
  }

  // ---------------------------------------------------------------------------
  // Pilot Signups, Privacy Data Export & Deletion Propagation
  // ---------------------------------------------------------------------------

  async createPilotSignup(params: {
    fullName: string;
    email: string;
    activitySector: string;
    annualBillingBand: string;
    intendedProjectSummary: string;
    consentGiven: boolean;
    acquisitionSource: string;
    locale: "fr" | "en";
  }): Promise<{ signupId: string }> {
    if (!params.consentGiven) {
      throw new ValidationError(
        "Le consentement explicite au traitement des données pour le pilote est requis."
      );
    }
    if (
      !params.fullName.trim() ||
      !params.email.trim().includes("@") ||
      !params.intendedProjectSummary.trim()
    ) {
      throw new ValidationError(
        "Veuillez renseigner votre nom, un e-mail valide et le projet envisagé."
      );
    }

    const signupId = crypto.randomUUID();
    await this.db.insert(pilotSignups).values({
      id: signupId,
      fullName: params.fullName.trim(),
      email: params.email.trim().toLowerCase(),
      activitySector: params.activitySector.trim(),
      annualBillingBand: params.annualBillingBand.trim(),
      intendedProjectSummary: params.intendedProjectSummary.trim(),
      consentGiven: params.consentGiven,
      acquisitionSource: params.acquisitionSource.trim() || "direct",
      locale: params.locale,
    });

    const cfg = getConfig();
    const normalizedApplicantEmail = params.email.trim().toLowerCase();
    const cleanName = params.fullName.trim();
    const sandboxUrl = `${cfg.APP_URL.replace(/\/$/, "")}${
      params.locale === "en" ? "/en/sandbox" : "/sandbox"
    }`;

    await this.mailCatcher.sendEmail({
      toEmail: normalizedApplicantEmail,
      category: "PILOT_CONFIRMATION",
      subject:
        params.locale === "en"
          ? "Your Tango Pilot Application is Confirmed"
          : "Candidature enregistrée — Cohorte Pilote Tango",
      bodyText:
        params.locale === "en"
          ? `Hello ${cleanName},\n\nThank you for applying to the Tango Séquestre pilot cohort (Ref: ${signupId}). Our team reviews applications weekly as we onboard new independent studios and consultants.\n\nIn the meantime, you can explore a private Test Mode workspace anytime at:\n${sandboxUrl}\n\n— The Tango Team`
          : `Bonjour ${cleanName},\n\nNous avons bien enregistré votre demande d'accès à la cohorte pilote Tango Séquestre (Réf : ${signupId}). Notre équipe étudie les candidatures chaque semaine au fil de l'ouverture des accès.\n\nEn attendant votre invitation, vous pouvez tester l'intégralité du parcours dans un espace Sandbox isolé :\n${sandboxUrl}\n\n— L'équipe Tango`,
    });

    if (cfg.PILOT_ALERT_EMAIL) {
      await this.mailCatcher.sendEmail({
        toEmail: cfg.PILOT_ALERT_EMAIL,
        category: "PILOT_LEAD_ALERT",
        subject: `[Tango Pilot] New application — ${cleanName} (${params.annualBillingBand.trim()})`,
        bodyText: [
          `Reference: ${signupId}`,
          `Name: ${cleanName}`,
          `Email: ${normalizedApplicantEmail}`,
          `Sector: ${params.activitySector.trim()}`,
          `Annual Billing: ${params.annualBillingBand.trim()}`,
          `Source: ${params.acquisitionSource.trim() || "direct"} (${params.locale})`,
          `Project Summary: ${params.intendedProjectSummary.trim()}`,
        ].join("\n"),
      });
    }

    await this.trackAnalytics({
      eventName: "pilot.signup",
      properties: {
        activitySector: params.activitySector.trim(),
        annualBillingBand: params.annualBillingBand.trim(),
        acquisitionSource: params.acquisitionSource.trim() || "direct",
        locale: params.locale,
      },
    });

    return { signupId };
  }

  /**
   * Produces a real Stage 1 JSON export of a user's personal and transaction data (RGPD Art. 20).
   */
  async exportUserDataJson(userId: string): Promise<Record<string, unknown>> {
    const [user] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, userId));
    if (!user) {
      throw new AuthorizationError("Utilisateur introuvable");
    }

    const userClients = await this.db
      .select()
      .from(clients)
      .where(eq(clients.freelancerId, userId));
    const userSequestres = await this.db
      .select()
      .from(sequestres)
      .where(eq(sequestres.freelancerId, userId));
    const userInvoices = await this.db
      .select()
      .from(draftInvoices)
      .where(eq(draftInvoices.freelancerId, userId));
    const userAiActions = await this.db
      .select()
      .from(aiActions)
      .where(eq(aiActions.userId, userId));
    const userNotifications = await this.db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId));

    return {
      exportedAtIso: new Date().toISOString(),
      environment:
        user.isSandbox || user.isDemoPersona
          ? "Tango Sandbox (Mode Test)"
          : "Tango Séquestre",
      user,
      clients: userClients,
      sequestres: userSequestres,
      draftInvoices: userInvoices,
      aiActionsAudit: userAiActions,
      notifications: userNotifications,
    };
  }

  /**
   * Deletes a user's account and cascades deletion across clients, séquestres, sessions,
   * and restricted `ai_actions` audit records.
   */
  async deleteUserAccountAndPropagate(userId: string): Promise<void> {
    await this.db.delete(aiActions).where(eq(aiActions.userId, userId));
    await this.db.delete(notifications).where(eq(notifications.userId, userId));
    await this.db.delete(sessions).where(eq(sessions.userId, userId));
    await this.db.delete(users).where(eq(users.id, userId));
  }

  // ---------------------------------------------------------------------------
  // Composite Query Helpers for Freelancer, Client & Ops Views
  // ---------------------------------------------------------------------------

  async getSequestreDetailForFreelancer(params: {
    sequestreId: string;
    freelancerId: string;
  }) {
    const [seq] = await this.db
      .select()
      .from(sequestres)
      .where(eq(sequestres.id, params.sequestreId));

    if (!seq || seq.freelancerId !== params.freelancerId) {
      throw new AuthorizationError("Séquestre introuvable ou accès refusé");
    }
    return this.assembleSequestreBundle(seq);
  }

  async getSequestreDetailForClientToken(rawClientToken: string) {
    const { sequestre } = await this.verifyClientToken(rawClientToken);
    return this.assembleSequestreBundle(sequestre);
  }

  async getSequestreDetailForOps(params: {
    opsUserId: string;
    sequestreId: string;
  }) {
    const [opsUser] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, params.opsUserId));
    if (!opsUser || opsUser.role !== "OPS") {
      throw new AuthorizationError("Réservé à l'équipe Opérations / Staff only");
    }
    const [seq] = await this.db
      .select()
      .from(sequestres)
      .where(eq(sequestres.id, params.sequestreId));
    if (!seq) {
      throw new ValidationError("Séquestre introuvable");
    }
    return this.assembleSequestreBundle(seq);
  }

  private async assembleSequestreBundle(
    seq: typeof sequestres.$inferSelect
  ) {
    const [freelancer] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, seq.freelancerId));
    const [client] = await this.db
      .select()
      .from(clients)
      .where(eq(clients.id, seq.clientId));
    const msList = await this.db
      .select()
      .from(milestones)
      .where(eq(milestones.sequestreId, seq.id))
      .orderBy(asc(milestones.orderIndex));
    const versions = await this.db
      .select()
      .from(agreementVersions)
      .where(eq(agreementVersions.sequestreId, seq.id))
      .orderBy(desc(agreementVersions.versionNumber));
    const delivs = await this.db
      .select()
      .from(deliverables)
      .where(eq(deliverables.sequestreId, seq.id))
      .orderBy(desc(deliverables.submittedAt));
    const payList = await this.db
      .select()
      .from(payments)
      .where(eq(payments.sequestreId, seq.id))
      .orderBy(desc(payments.createdAt));
    const instructions = await this.db
      .select()
      .from(pspInstructions)
      .where(eq(pspInstructions.sequestreId, seq.id))
      .orderBy(desc(pspInstructions.createdAt));
    const dispList = await this.db
      .select()
      .from(disputes)
      .where(eq(disputes.sequestreId, seq.id))
      .orderBy(desc(disputes.createdAt));
    const invoices = await this.db
      .select()
      .from(draftInvoices)
      .where(eq(draftInvoices.sequestreId, seq.id))
      .orderBy(desc(draftInvoices.createdAt));
    const aiList = await this.db
      .select()
      .from(aiActions)
      .where(eq(aiActions.sequestreId, seq.id))
      .orderBy(desc(aiActions.createdAt));
    const audits = await this.db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.sequestreId, seq.id))
      .orderBy(desc(auditLogs.createdAt));
    const ledgerTxs = await this.getSequestreLedgerTransactions(seq.id);
    const balances = computeDerivedLedgerBalances(ledgerTxs, msList);

    const fundingProjection = deriveFundingProjection(
      seq.totalAmountCents,
      msList
    );
    const isDisputed = deriveSequestreDisputedBadge(dispList);
    const nextFundingRequest = computeNextFundingRequest({
      totalAmountCents: seq.totalAmountCents,
      fundingMode: seq.fundingMode,
      depositBps: seq.depositBps,
      milestones: msList,
    });
    const pricing = calculateProvisionalPricing({
      totalAgreementCents: seq.totalAmountCents,
      milestoneAmountsCents: msList.map((m) => m.amountCents),
      relationshipTier: seq.relationshipTier,
      feeBearer: seq.feeBearer,
      initialFundingBps: seq.depositBps,
    });

    return {
      sequestre: seq,
      freelancer: freelancer ?? null,
      client: client ?? null,
      milestones: msList.map((m) => ({
        ...m,
        isDisputed: deriveMilestoneDisputedBadge(m.id, dispList),
        deliverableGate: canMilestoneSubmitDeliverable(
          m,
          deriveMilestoneDisputedBadge(m.id, dispList)
        ),
      })),
      versions,
      deliverables: delivs,
      payments: payList,
      pspInstructions: instructions,
      disputes: dispList,
      draftInvoices: invoices,
      aiActions: aiList,
      auditLogs: audits,
      ledgerTransactions: ledgerTxs,
      balances,
      fundingProjection,
      isDisputed,
      nextFundingRequest,
      pricing,
    };
  }
}
