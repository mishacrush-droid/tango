import { sql } from "drizzle-orm";
import { BUNDLED_SAMPLE_CONTRACTS } from "@tango/ai";
import type { TangoDb } from "./client";
import { TangoApplicationService } from "./service";
import { deriveDeterministicDemoClientToken } from "./crypto-tokens";
import { sequestres } from "./schema";
import { eq } from "drizzle-orm";

export const DEMO_PERSONAS = {
  freelancerPrimary: {
    id: "user-demo-claire",
    email: "claire.moreau@studio-moreau.fr",
    displayName: "Claire Moreau",
    businessName: "Studio Moreau Design EURL",
    siret: "892 411 302 00018",
    address: "14 rue des Petites Écuries, 75010 Paris",
  },
  freelancerSecondary: {
    id: "user-demo-julien",
    email: "julien.lefevre@atelier-lefevre.fr",
    displayName: "Julien Lefèvre",
    businessName: "Atelier Lefèvre Conseil",
    siret: "904 118 221 00014",
    address: "28 quai Saint-Vincent, 69001 Lyon",
  },
  opsStaff: {
    id: "user-demo-ops",
    email: "ops@tango-demo.local",
    displayName: "Camille Laurent (Opérations Tango)",
  },
  opsChecker: {
    id: "user-demo-ops-checker",
    email: "finance-checker@tango-demo.local",
    displayName: "Nicolas Bernard (Validation Finance Tango)",
  },
} as const;

export interface SeededDemoResult {
  freelancerEmail: string;
  opsEmail: string;
  flagship12kSequestreId: string;
  flagship12kClientToken: string;
  reviewSequestreId: string;
  reviewClientToken: string;
  disputedSequestreId: string;
  disputedClientToken: string;
  otherFreelancerSequestreId: string;
}

export async function resetAndSeedDemoDatabase(
  db: TangoDb
): Promise<SeededDemoResult> {
  // Truncate all Stage 2 + Stage 1 tables cleanly in FK-safe order
  const tables = [
    "lemonway_emulator_records",
    "ordinary_invoices",
    "reconciliation_matches",
    "reconciliation_runs",
    "reconciliation_exceptions",
    "reconciliation_reports",
    "fee_quotes",
    "webhook_rejections",
    "provider_attempts",
    "funding_reservations",
    "payment_intents",
    "hosted_return_nonces",
    "client_guest_sessions",
    "dsr_deletion_requests",
    "stored_evidence_objects",
    "ai_jobs",
    "maker_checker_approvals",
    "privileged_audit_logs",
    "staff_recovery_codes",
    "staff_mfa_credentials",
    "staff_role_assignments",
    "kyc_verifications",
    "distributed_rate_limits",
    "worker_leases",
    "analytics_events",
    "pilot_signups",
    "audit_logs",
    "notifications",
    "ai_actions",
    "draft_invoices",
    "outbox_events",
    "webhook_inbox",
    "ledger_entries",
    "ledger_transactions",
    "ledger_accounts",
    "disputes",
    "psp_instructions",
    "payments",
    "deliverables",
    "milestone_funding_allocations",
    "milestones",
    "client_access_tokens",
    "agreement_versions",
    "sequestres",
    "clients",
    "magic_link_tokens",
    "sessions",
    "users",
  ];

  for (const t of tables) {
    await db.execute(sql.raw(`DELETE FROM ${t}`));
  }

  await db.execute(sql`
    INSERT INTO platform_controls (
      id,
      emergency_stop_active,
      emergency_stop_reason,
      ai_kill_switch_active,
      live_cohort_user_ids_json,
      live_max_per_tx_cents,
      live_max_aggregate_cents
    )
    VALUES ('global', FALSE, NULL, FALSE, '[]'::jsonb, 0, 0)
    ON CONFLICT (id) DO UPDATE SET
      emergency_stop_active = FALSE,
      emergency_stop_reason = NULL,
      ai_kill_switch_active = FALSE,
      live_cohort_user_ids_json = '[]'::jsonb,
      live_max_per_tx_cents = 0,
      live_max_aggregate_cents = 0,
      updated_at = NOW()
  `);

  const service = new TangoApplicationService(db);

  // 1. Insert Demo Personas
  await db.execute(
    sql`INSERT INTO users (id, email, role, display_name, business_name, siret, address, kyc_status, psp_account_id, locale, email_notifications_enabled, is_demo_persona)
        VALUES
        (${DEMO_PERSONAS.freelancerPrimary.id}, ${DEMO_PERSONAS.freelancerPrimary.email}, 'FREELANCER', ${DEMO_PERSONAS.freelancerPrimary.displayName}, ${DEMO_PERSONAS.freelancerPrimary.businessName}, ${DEMO_PERSONAS.freelancerPrimary.siret}, ${DEMO_PERSONAS.freelancerPrimary.address}, 'VERIFIED', 'sim_acct_claire01', 'fr', true, true),
        (${DEMO_PERSONAS.freelancerSecondary.id}, ${DEMO_PERSONAS.freelancerSecondary.email}, 'FREELANCER', ${DEMO_PERSONAS.freelancerSecondary.displayName}, ${DEMO_PERSONAS.freelancerSecondary.businessName}, ${DEMO_PERSONAS.freelancerSecondary.siret}, ${DEMO_PERSONAS.freelancerSecondary.address}, 'VERIFIED', 'sim_acct_julien02', 'fr', true, true),
        (${DEMO_PERSONAS.opsStaff.id}, ${DEMO_PERSONAS.opsStaff.email}, 'OPS', ${DEMO_PERSONAS.opsStaff.displayName}, 'Tango (Opérations Internes)', '', 'Paris, France', 'VERIFIED', null, 'fr', true, true),
        (${DEMO_PERSONAS.opsChecker.id}, ${DEMO_PERSONAS.opsChecker.email}, 'OPS', ${DEMO_PERSONAS.opsChecker.displayName}, 'Tango (Contrôle Finance)', '', 'Paris, France', 'VERIFIED', null, 'fr', true, true)`
  );

  // Seed Stage 2 RBAC roles and KYC verifications for demo personas
  await db.execute(sql`
    INSERT INTO staff_role_assignments (id, user_id, staff_role, granted_by_user_id)
    VALUES
      ('sra_demo_ops_support', ${DEMO_PERSONAS.opsStaff.id}, 'SUPPORT_READ_ONLY', 'system-seed'),
      ('sra_demo_ops_kyc', ${DEMO_PERSONAS.opsStaff.id}, 'KYC_REVIEWER', 'system-seed'),
      ('sra_demo_ops_dispute', ${DEMO_PERSONAS.opsStaff.id}, 'DISPUTE_MEDIATOR', 'system-seed'),
      ('sra_demo_ops_finop', ${DEMO_PERSONAS.opsStaff.id}, 'FINANCE_OPERATOR', 'system-seed'),
      ('sra_demo_ops_sec', ${DEMO_PERSONAS.opsStaff.id}, 'SECURITY_ADMIN', 'system-seed'),
      ('sra_demo_checker_finapp', ${DEMO_PERSONAS.opsChecker.id}, 'FINANCE_APPROVER', 'system-seed'),
      ('sra_demo_checker_support', ${DEMO_PERSONAS.opsChecker.id}, 'SUPPORT_READ_ONLY', 'system-seed')
  `);

  await db.execute(sql`
    INSERT INTO kyc_verifications (
      id, user_id, provider_name, provider_account_id, status,
      requirements_json, reason_codes_json, can_accept_funding, can_receive_payout, legal_hold, verified_at
    )
    VALUES
      ('kyc_demo_claire', ${DEMO_PERSONAS.freelancerPrimary.id}, 'simulated', 'sim_acct_claire01', 'VERIFIED', '[]'::jsonb, '[]'::jsonb, TRUE, TRUE, FALSE, NOW()),
      ('kyc_demo_julien', ${DEMO_PERSONAS.freelancerSecondary.id}, 'simulated', 'sim_acct_julien02', 'VERIFIED', '[]'::jsonb, '[]'::jsonb, TRUE, TRUE, FALSE, NOW())
  `);

  // 2. Create Clients covering NEW, PROVEN, and TRUSTED history badges (flat 4.9% HT applies to all)
  const clientNew = await service.createOrUpdateClient({
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
    name: "Antoine Mercier",
    companyName: "Maison Lumière SAS",
    email: "antoine.mercier@maison-lumiere.fr",
    cleanCompletedCount: 0,
    injectedTrustedTier: false,
    notes: "Nouveau client direct — Direction marketing & marque.",
  });

  const clientProven = await service.createOrUpdateClient({
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
    name: "Sophie Delacroix",
    companyName: "Kinetix Health",
    email: "sophie.delacroix@kinetix-health.fr",
    cleanCompletedCount: 1,
    injectedTrustedTier: false,
    notes: "Relation prouvée (1 séquestre terminé sans litige — tarif fixe 4,9 % HT).",
  });

  const clientTrusted = await service.createOrUpdateClient({
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
    name: "Marc Valéry",
    companyName: "Valéry Architecture & Urbanisme",
    email: "marc.valery@valery-arch.fr",
    cleanCompletedCount: 4,
    injectedTrustedTier: true,
    notes: "Client récurrent vérifié (badge d'historique uniquement — tarif fixe 4,9 % HT).",
  });

  const clientSecondary = await service.createOrUpdateClient({
    freelancerId: DEMO_PERSONAS.freelancerSecondary.id,
    name: "Hélène Garnier",
    companyName: "Boréal Éditions",
    email: "helene.garnier@boreal-editions.fr",
    cleanCompletedCount: 0,
  });

  // ---------------------------------------------------------------------------
  // Project 1: Flagship €12,000 30/40/30 with 30% acompte (AWAITING_ACCEPTANCE)
  // ---------------------------------------------------------------------------
  const seq12k = await service.createSequestre({
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
    clientId: clientNew.id,
    title: "Refonte Identité Visuelle & Design System — Maison Lumière",
    description:
      "Création complète de la nouvelle plateforme de marque, du système typographique et de la bibliothèque de composants Figma pour le lancement européen de Maison Lumière.",
    deliverableScope:
      "Livrables vectoriels, guide de style PDF/Figma, composants UI documentés et fichiers sources finaux prêts pour l'intégration front-end.",
    totalAmountCents: 1_200_000, // €12,000.00
    fundingMode: "ACOMPTE_30",
    depositBps: 3000, // 30% = €3,600.00
    feeBearer: "SPLIT_50_50",
    milestones: [
      {
        label: "Direction artistique, logotype & charte typographique",
        description:
          "Deux pistes créatives argumentées, finalisation du logotype principal et secondaire, palette chromatique et règles typographiques.",
        amountCents: 360_000, // €3,600 (30%)
        dueRule: "J+14 après provisionnement de l'acompte",
        dueDate: "2026-11-25",
        acceptanceCriteria: [
          "Remise des exports vectoriels SVG/PDF du logotype validé (versions clair/sombre)",
          "Spécification complète des polices de titrage et de corps avec licences identifiées",
          "Planche de contraste accessible WCAG AA validée sur la palette principale",
        ],
      },
      {
        label: "Design System Figma & maquettes web responsives",
        description:
          "Construction de la librairie de composants Figma (tokens, grilles, boutons, formulaires) et maquettes haute fidélité de 6 gabarits clés desktop/mobile.",
        amountCents: 480_000, // €4,800 (40%)
        dueRule: "J+28 après validation du Jalon 1",
        dueDate: "2026-12-15",
        acceptanceCriteria: [
          "Fichier Figma structuré avec variables de couleurs/espacements et variantes d'états",
          "Maquettes responsives (1440px et 390px) des 6 pages principales",
          "Prototype interactif cliquable couvrant le parcours d'achat principal",
        ],
      },
      {
        label: "Guidelines d'implémentation & transfert des sources",
        description:
          "Documentation de handoff développeur, export des assets optimisés et session de revue finale avec l'équipe technique.",
        amountCents: 360_000, // €3,600 (30%)
        dueRule: "J+10 après validation du Jalon 2",
        dueDate: "2026-12-28",
        acceptanceCriteria: [
          "Archive complète des assets SVG/WebP nommés selon la convention technique",
          "Documentation écrite des règles de responsive et d'animation dans Figma",
          "Transfert de propriété du fichier source Figma final au compte client",
        ],
      },
    ],
  });

  const token12k = deriveDeterministicDemoClientToken(seq12k.sequestreId);
  await service.sendSequestreToClient({
    sequestreId: seq12k.sequestreId,
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
    customRawTokenForSeed: token12k.rawToken,
  });

  // ---------------------------------------------------------------------------
  // Project 2: Partially Funded & Milestone 1 Submitted for Review (€8,000)
  // ---------------------------------------------------------------------------
  const seqReview = await service.createSequestre({
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
    clientId: clientProven.id,
    title: "Architecture UX & Parcours Patient — Kinetix Health",
    description:
      "Refonte de l'expérience de prise de rendez-vous et du tableau de bord de suivi patient sur web et mobile.",
    deliverableScope:
      "Cartographie des parcours, wireframes fonctionnels, maquettes UI et kit de composants.",
    totalAmountCents: 800_000, // €8,000.00
    fundingMode: "ACOMPTE_30",
    depositBps: 3000, // 30% = €2,400.00
    feeBearer: "CLIENT",
    milestones: [
      {
        label: "Audit ergonomique & architecture des parcours",
        description:
          "Analyse des points de friction actuels et arborescence cible des écrans.",
        amountCents: 240_000, // €2,400 (30%)
        dueRule: "Sous 10 jours ouvrés",
        dueDate: "2026-11-18",
        acceptanceCriteria: [
          "Rapport d'audit UX PDF couvrant les 4 parcours critiques",
          "Diagramme de flux utilisateur validé pour l'inscription et la prise de RDV",
        ],
      },
      {
        label: "Maquettes UI & Prototypes interactifs",
        description: "Écrans haute fidélité et tests d'utilisabilité.",
        amountCents: 560_000, // €5,600 (70%)
        dueRule: "Sous 20 jours ouvrés après Jalon 1",
        dueDate: "2026-12-10",
        acceptanceCriteria: [
          "Maquettes complètes desktop et mobile dans Figma",
          "Prototype interactif testé sur 5 scénarios utilisateurs",
        ],
      },
    ],
  });

  const tokenReview = deriveDeterministicDemoClientToken(seqReview.sequestreId);
  await service.sendSequestreToClient({
    sequestreId: seqReview.sequestreId,
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
    customRawTokenForSeed: tokenReview.rawToken,
  });
  await service.acceptAgreementByClient({
    rawClientToken: tokenReview.rawToken,
    versionNumber: 1,
    acceptedByName: clientProven.name,
    acceptedByEmail: clientProven.email,
    explicitConsentChecked: true,
    locale: "fr",
  });
  await service.initiateClientFunding({
    rawClientToken: tokenReview.rawToken,
    scenario: "CARD_SUCCESS",
  });

  const reviewDetail = await service.getSequestreDetailForFreelancer({
    sequestreId: seqReview.sequestreId,
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
  });
  const reviewM1 = reviewDetail.milestones[0]!;
  await service.submitDeliverable({
    sequestreId: seqReview.sequestreId,
    milestoneId: reviewM1.id,
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
    message:
      "Bonjour Sophie, voici le rapport d'audit ergonomique complet ainsi que le diagramme des flux cibles prêt pour votre validation.",
    checklistEvidence: [
      {
        criterion: "Rapport d'audit UX PDF couvrant les 4 parcours critiques",
        met: true,
        evidenceNote:
          "Document PDF de 24 pages joint + synthèse exécutive en page 3.",
      },
      {
        criterion:
          "Diagramme de flux utilisateur validé pour l'inscription et la prise de RDV",
        met: true,
        evidenceNote: "Lien FigJam partagé avec les 12 états d'erreur documentés.",
      },
    ],
    externalLinks: [
      {
        label: "Espace FigJam — Architecture & Flux Kinetix",
        url: "https://www.figma.com/file/demo-kinetix-ux-flows",
      },
    ],
    files: [
      {
        storageKey: "deliverables/demo-kinetix-audit-ux.pdf",
        originalFilename: "Kinetix_Audit_UX_v1.pdf",
        mimeType: "application/pdf",
        sizeBytes: 428_100,
        sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
        storedAtIso: new Date().toISOString(),
      },
    ],
  });

  // ---------------------------------------------------------------------------
  // Project 3: Disputed Milestone Project (€5,000, Full Funding, M1 Released, M2 Disputed)
  // ---------------------------------------------------------------------------
  const seqDisputed = await service.createSequestre({
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
    clientId: clientNew.id,
    title: "Campagne Digitale & Motion Design — Collection Hiver",
    description:
      "Conception et production de capsules vidéo motion design et déclinaisons réseaux sociaux.",
    deliverableScope:
      "Storyboard illustré, direction sonore et 3 capsules vidéo exportées en 4K/vertical.",
    totalAmountCents: 500_000, // €5,000.00
    fundingMode: "FULL_AMOUNT",
    feeBearer: "FREELANCER",
    milestones: [
      {
        label: "Storyboard illustré & Direction artistique animée",
        description: "Découpage plan par plan et styleframes haute résolution.",
        amountCents: 200_000, // €2,000
        dueRule: "J+7",
        dueDate: "2026-11-05",
        acceptanceCriteria: [
          "18 styleframes haute définition couvrant les 3 capsules",
          "Animatique rythmée validée avec piste sonore témoin",
        ],
      },
      {
        label: "Production Motion Design & Exports multi-formats",
        description: "Animation finale 60fps et déclinaisons 16:9, 1:1 et 9:16.",
        amountCents: 300_000, // €3,000
        dueRule: "J+21",
        dueDate: "2026-11-19",
        acceptanceCriteria: [
          "Livraison des 3 masters ProRes et MP4 H.264 dans les 3 ratios",
          "Intégration des sous-titres FR/EN synchronisés",
        ],
      },
    ],
  });

  const tokenDisputed = deriveDeterministicDemoClientToken(
    seqDisputed.sequestreId
  );
  await service.sendSequestreToClient({
    sequestreId: seqDisputed.sequestreId,
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
    customRawTokenForSeed: tokenDisputed.rawToken,
  });
  await service.acceptAgreementByClient({
    rawClientToken: tokenDisputed.rawToken,
    versionNumber: 1,
    acceptedByName: clientNew.name,
    acceptedByEmail: clientNew.email,
    explicitConsentChecked: true,
    locale: "fr",
  });
  await service.initiateClientFunding({
    rawClientToken: tokenDisputed.rawToken,
    scenario: "CARD_SUCCESS",
  });

  const disputedDetail = await service.getSequestreDetailForFreelancer({
    sequestreId: seqDisputed.sequestreId,
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
  });
  const dispM1 = disputedDetail.milestones[0]!;
  const dispM2 = disputedDetail.milestones[1]!;

  // Submit & release M1
  await service.submitDeliverable({
    sequestreId: seqDisputed.sequestreId,
    milestoneId: dispM1.id,
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
    message: "Styleframes et animatique livrés conformément au brief.",
    checklistEvidence: [
      {
        criterion: "18 styleframes haute définition couvrant les 3 capsules",
        met: true,
        evidenceNote: "Planche PDF haute résolution jointe.",
      },
      {
        criterion: "Animatique rythmée validée avec piste sonore témoin",
        met: true,
        evidenceNote: "Lien vidéo Frame.io inclus.",
      },
    ],
    externalLinks: [
      {
        label: "Frame.io — Animatique Collection Hiver",
        url: "https://frame.io/demo-storyboard-hiver",
      },
    ],
    files: [],
  });
  await service.approveMilestoneByClient({
    rawClientToken: tokenDisputed.rawToken,
    milestoneId: dispM1.id,
  });

  // Submit M2 & Open Dispute
  await service.submitDeliverable({
    sequestreId: seqDisputed.sequestreId,
    milestoneId: dispM2.id,
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
    message: "Exports finaux livrés en 16:9, 1:1 et 9:16 avec sous-titres.",
    checklistEvidence: [
      {
        criterion:
          "Livraison des 3 masters ProRes et MP4 H.264 dans les 3 ratios",
        met: true,
        evidenceNote: "9 fichiers master déposés.",
      },
      {
        criterion: "Intégration des sous-titres FR/EN synchronisés",
        met: true,
        evidenceNote: "Fichiers SRT et versions incrustées fournis.",
      },
    ],
    externalLinks: [
      {
        label: "Dossier Masters Motion Design",
        url: "https://frame.io/demo-masters-hiver",
      },
    ],
    files: [],
  });

  await service.openDispute({
    sequestreId: seqDisputed.sequestreId,
    milestoneId: dispM2.id,
    openedByRole: "CLIENT",
    openedByName: clientNew.name,
    reason:
      "Le format vertical 9:16 de la capsule n°3 présente un rognage sur les mentions produit et l'étalonnage diffère de la styleframe validée au Jalon 1.",
  });

  // ---------------------------------------------------------------------------
  // Project 4: Completed Séquestre (€4,000, Full Funding, Released & Completed)
  // ---------------------------------------------------------------------------
  const seqCompleted = await service.createSequestre({
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
    clientId: clientTrusted.id,
    title: "Identité Éditoriale & Monographie Annuelle — Valéry Architecture",
    description:
      "Direction artistique et mise en page de l'ouvrage rétrospectif annuel (160 pages).",
    deliverableScope: "Grille éditoriale InDesign, couverture et PDF pré-presse certifié.",
    totalAmountCents: 400_000, // €4,000.00
    fundingMode: "FULL_AMOUNT",
    feeBearer: "CLIENT",
    milestones: [
      {
        label: "Maquette complète & Fichier pré-presse certifié",
        description: "Livraison du PDF HD prêt à imprimer et des sources assemblées.",
        amountCents: 400_000,
        dueRule: "J+15",
        dueDate: "2026-10-25",
        acceptanceCriteria: [
          "PDF/X-4 pré-presse validé par l'imprimeur",
          "Archive InDesign assemblée avec polices et visuels CMJN",
        ],
      },
    ],
  });
  const tokenCompleted = deriveDeterministicDemoClientToken(
    seqCompleted.sequestreId
  );
  await service.sendSequestreToClient({
    sequestreId: seqCompleted.sequestreId,
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
    customRawTokenForSeed: tokenCompleted.rawToken,
  });
  await service.acceptAgreementByClient({
    rawClientToken: tokenCompleted.rawToken,
    versionNumber: 1,
    acceptedByName: clientTrusted.name,
    acceptedByEmail: clientTrusted.email,
    explicitConsentChecked: true,
    locale: "fr",
  });
  await service.initiateClientFunding({
    rawClientToken: tokenCompleted.rawToken,
    scenario: "CARD_SUCCESS",
  });
  const compDetail = await service.getSequestreDetailForFreelancer({
    sequestreId: seqCompleted.sequestreId,
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
  });
  await service.submitDeliverable({
    sequestreId: seqCompleted.sequestreId,
    milestoneId: compDetail.milestones[0]!.id,
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
    message: "Fichiers PDF/X-4 et assemblage InDesign livrés.",
    checklistEvidence: [
      {
        criterion: "PDF/X-4 pré-presse validé par l'imprimeur",
        met: true,
        evidenceNote: "Bon à tirer validé sans réserve.",
      },
      {
        criterion: "Archive InDesign assemblée avec polices et visuels CMJN",
        met: true,
        evidenceNote: "Archive complète transmise.",
      },
    ],
    externalLinks: [],
    files: [],
  });
  await service.approveMilestoneByClient({
    rawClientToken: tokenCompleted.rawToken,
    milestoneId: compDetail.milestones[0]!.id,
  });

  // Create a proforma test-mode invoice on the completed project
  await service.createDraftInvoice({
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
    sequestreId: seqCompleted.sequestreId,
    notes:
      "FACTURE PROFORMA · MODE TEST — Document préparatoire non fiscal (hors Plateforme Agréée).",
  });

  // ---------------------------------------------------------------------------
  // Project 5: Refunded Séquestre (€2,500)
  // ---------------------------------------------------------------------------
  const seqRefunded = await service.createSequestre({
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
    clientId: clientNew.id,
    title: "Prototype Salon Professionnel — Maison Lumière (Annulé d'un commun accord)",
    description: "Habillage scénographique d'un stand événementiel reporté à 2027.",
    deliverableScope: "Plans 3D et visuels grand format.",
    totalAmountCents: 250_000, // €2,500.00
    fundingMode: "FULL_AMOUNT",
    feeBearer: "SPLIT_50_50",
    milestones: [
      {
        label: "Scénographie 3D & fichiers d'impression",
        description: "Rendus 3D et gabarits imprimeur.",
        amountCents: 250_000,
        dueRule: "J+10",
        dueDate: "2026-10-15",
        acceptanceCriteria: ["Plans cotés 3D et fichiers HD"],
      },
    ],
  });
  const tokenRefunded = deriveDeterministicDemoClientToken(
    seqRefunded.sequestreId
  );
  await service.sendSequestreToClient({
    sequestreId: seqRefunded.sequestreId,
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
    customRawTokenForSeed: tokenRefunded.rawToken,
  });
  await service.acceptAgreementByClient({
    rawClientToken: tokenRefunded.rawToken,
    versionNumber: 1,
    acceptedByName: clientNew.name,
    acceptedByEmail: clientNew.email,
    explicitConsentChecked: true,
    locale: "fr",
  });
  await service.initiateClientFunding({
    rawClientToken: tokenRefunded.rawToken,
    scenario: "CARD_SUCCESS",
  });
  const refDetail = await service.getSequestreDetailForFreelancer({
    sequestreId: seqRefunded.sequestreId,
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
  });
  const refDisp = await service.openDispute({
    sequestreId: seqRefunded.sequestreId,
    milestoneId: refDetail.milestones[0]!.id,
    openedByRole: "CLIENT",
    openedByName: clientNew.name,
    reason:
      "Report du salon professionnel avant le démarrage des travaux ; demande de remboursement intégral du séquestre avec accord du freelance.",
  });
  await service.resolveDisputeByOps({
    opsUserId: DEMO_PERSONAS.opsStaff.id,
    disputeId: refDisp.disputeId,
    outcome: "REFUND_ALL",
    explanation:
      "Remboursement intégral du principal sécurisé (2 500,00 €) suite à l'annulation de l'événement avant tout démarrage des livrables.",
  });

  // ---------------------------------------------------------------------------
  // Project 6: Free-Tier Draft Séquestre (€950 <= €1,000)
  // ---------------------------------------------------------------------------
  await service.createSequestre({
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
    clientId: clientTrusted.id,
    title: "Refonte Signalétique Hall d'Entrée — Valéry Architecture",
    description: "Conception graphique de la signalétique directionnelle.",
    deliverableScope: "Planches vectorielles cotées.",
    totalAmountCents: 95_000, // €950.00 -> Flat 4.9% HT per milestone (no free tier)
    fundingMode: "FULL_AMOUNT",
    feeBearer: "FREELANCER",
    milestones: [
      {
        label: "Planches vectorielles & gabarits de découpe",
        description: "Fichiers prêts pour fabrication.",
        amountCents: 95_000,
        dueRule: "J+7",
        dueDate: "2026-12-01",
        acceptanceCriteria: ["Fichiers EPS/PDF vectorisés à l'échelle 1:1"],
      },
    ],
  });

  // ---------------------------------------------------------------------------
  // Project 7: Secondary Freelancer Séquestre (for authorization isolation tests)
  // ---------------------------------------------------------------------------
  const seqOther = await service.createSequestre({
    freelancerId: DEMO_PERSONAS.freelancerSecondary.id,
    clientId: clientSecondary.id,
    title: "Direction Artistique Collection Essais — Boréal Éditions",
    description: "Charte de couverture pour une collection de 6 ouvrages.",
    deliverableScope: "Gabarits InDesign et principes de couverture.",
    totalAmountCents: 320_000,
    fundingMode: "ACOMPTE_30",
    feeBearer: "FREELANCER",
    milestones: [
      {
        label: "Principe graphique & 3 couvertures pilotes",
        description: "Création de la grille de couverture.",
        amountCents: 320_000,
        dueRule: "J+14",
        dueDate: "2026-12-05",
        acceptanceCriteria: ["3 maquettes de couverture validées"],
      },
    ],
  });

  // Seed a sample Contract Radar advisory analysis on the 12k project
  await service.runContractRadarJob({
    userId: DEMO_PERSONAS.freelancerPrimary.id,
    sequestreId: seq12k.sequestreId,
    contractText: BUNDLED_SAMPLE_CONTRACTS[0]!.content,
    isBundledSample: true,
  });

  // Ensure clientNew cleanCompletedCount remains 0 (since only clientTrusted completed)
  await db
    .update(sequestres)
    .set({ updatedAt: new Date() })
    .where(eq(sequestres.id, seq12k.sequestreId));

  return {
    freelancerEmail: DEMO_PERSONAS.freelancerPrimary.email,
    opsEmail: DEMO_PERSONAS.opsStaff.email,
    flagship12kSequestreId: seq12k.sequestreId,
    flagship12kClientToken: token12k.rawToken,
    reviewSequestreId: seqReview.sequestreId,
    reviewClientToken: tokenReview.rawToken,
    disputedSequestreId: seqDisputed.sequestreId,
    disputedClientToken: tokenDisputed.rawToken,
    otherFreelancerSequestreId: seqOther.sequestreId,
  };
}
