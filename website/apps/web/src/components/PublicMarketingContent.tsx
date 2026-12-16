"use client";

import React, { useState } from "react";
import Link from "next/link";
import type { LegalSourceEntry } from "@tango/config";
import { formatEurCents, StatusBadge, TangoLoopMark } from "@tango/ui";
import { CopyButton, MilestoneStepper, type MilestoneStepItem } from "@/components/ui";
import { PublicShell } from "./PublicShell";
import { PricingCalculatorSection } from "./PricingCalculatorSection";
import { PilotSignupForm } from "./PilotSignupForm";

const FALLBACK_LEGAL_SOURCES: readonly LegalSourceEntry[] = [
  {
    id: "FR-CCOM-L441-10",
    titleFr:
      "Délais de paiement interentreprises et indemnité forfaitaire de recouvrement",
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
    titleFr:
      "Déséquilibre significatif dans les droits et obligations des parties",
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
    titleFr:
      "Bonne foi contractuelle et proportionnalité des clauses restrictives",
    titleEn:
      "Contractual good faith and proportionality of restrictive covenants",
    reference:
      "Code civil, art. 1104 & Jurisprudence Cass. com. (Non-concurrence)",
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
];

// ============================================================================
// Interactive Bilateral Séquestre Walkthrough (FR & EN)
// ============================================================================

interface WalkthroughStageData {
  index: number;
  stepTitleFr: string;
  stepTitleEn: string;
  stepSubFr: string;
  stepSubEn: string;
  agreementStatusBadge: string;
  securedCents: number;
  releasedCents: number;
  milestones: Array<{
    nameFr: string;
    nameEn: string;
    amountCents: number;
    statusFr: string;
    statusEn: string;
    tone: "emerald" | "amber" | "slate";
  }>;
  ledgerEventCode: string;
  ledgerLines: Array<{
    direction: "DEBIT" | "CREDIT";
    account: string;
    amountCents: number;
  }>;
  freelancerView: {
    headlineFr: string;
    headlineEn: string;
    detailFr: string;
    detailEn: string;
    actionPillFr: string;
    actionPillEn: string;
  };
  clientView: {
    headlineFr: string;
    headlineEn: string;
    detailFr: string;
    detailEn: string;
    actionPillFr: string;
    actionPillEn: string;
  };
}

const WALKTHROUGH_STAGES: readonly [
  WalkthroughStageData,
  ...WalkthroughStageData[],
] = [
  {
    index: 0,
    stepTitleFr: "1. Accord signé",
    stepTitleEn: "1. Agreement Signed",
    stepSubFr: "Version v1 immuable",
    stepSubEn: "Immutable v1 scope",
    agreementStatusBadge: "ACCEPTED · v1",
    securedCents: 0,
    releasedCents: 0,
    milestones: [
      {
        nameFr: "J1 · Direction artistique (30 %)",
        nameEn: "M1 · Art Direction (30%)",
        amountCents: 360_000,
        statusFr: "En attente de l'acompte (3 600 €)",
        statusEn: "Awaiting 30% acompte (€3,600)",
        tone: "amber",
      },
      {
        nameFr: "J2 · Design System Figma (40 %)",
        nameEn: "M2 · Figma Design System (40%)",
        amountCents: 480_000,
        statusFr: "Planifié avant Jalon 2",
        statusEn: "Scheduled before Milestone 2",
        tone: "slate",
      },
      {
        nameFr: "J3 · Handoff & Sources (30 %)",
        nameEn: "M3 · Handover & Sources (30%)",
        amountCents: 360_000,
        statusFr: "Planifié avant Jalon 3",
        statusEn: "Scheduled before Milestone 3",
        tone: "slate",
      },
    ],
    ledgerEventCode: "AGREEMENT_VERSION_LOCKED (SHA-256)",
    ledgerLines: [],
    freelancerView: {
      headlineFr: "Périmètre verrouillé et critères d'acceptation binaires",
      headlineEn: "Locked scope and binary acceptance criteria",
      detailFr:
        "Claire Moreau génère la proposition v1 (empreinte SHA-256) avec 3 jalons vérifiables. Tant que l'acompte de 30 % n'est pas confirmé, aucun livrable n'est exigé.",
      detailEn:
        "Claire Moreau issues proposal v1 (SHA-256 fingerprinted) across 3 verifiable milestones. Work only begins once the 30% acompte is confirmed.",
      actionPillFr: "Lien invité /s/[token] envoyé au client",
      actionPillEn: "Guest link /s/[token] shared with client",
    },
    clientView: {
      headlineFr: "Revue sans création de compte ni friction bancaire",
      headlineEn: "Frictionless guest review with zero forced signup",
      detailFr:
        "Maison Lumière ouvre son espace invité dédié, vérifie les critères objectifs de recette de chaque jalon et accepte explicitement la version v1. Toute modification future exigera une ré-acceptation v2.",
      detailEn:
        "Maison Lumière opens their dedicated guest link, verifies objective milestone criteria, and explicitly accepts v1. Any later edit creates v2 requiring fresh consent.",
      actionPillFr: "Accord v1 accepté · Prêt à provisionner 3 600 €",
      actionPillEn: "v1 accepted · Ready to fund €3,600 acompte",
    },
  },
  {
    index: 1,
    stepTitleFr: "2. Acompte & jalons financés",
    stepTitleEn: "2. Acompte & Milestones Funded",
    stepSubFr: "3 600 € cantonnés (J1)",
    stepSubEn: "€3,600 ring-fenced (M1)",
    agreementStatusBadge: "FUNDED_ACTIVE",
    securedCents: 360_000,
    releasedCents: 0,
    milestones: [
      {
        nameFr: "J1 · Direction artistique (30 %)",
        nameEn: "M1 · Art Direction (30%)",
        amountCents: 360_000,
        statusFr: "100 % Financé · Prêt à démarrer",
        statusEn: "100% Funded · Ready to start",
        tone: "emerald",
      },
      {
        nameFr: "J2 · Design System Figma (40 %)",
        nameEn: "M2 · Figma Design System (40%)",
        amountCents: 480_000,
        statusFr: "Appelé avant démarrage J2",
        statusEn: "Called prior to M2 kickoff",
        tone: "slate",
      },
      {
        nameFr: "J3 · Handoff & Sources (30 %)",
        nameEn: "M3 · Handover & Sources (30%)",
        amountCents: 360_000,
        statusFr: "Appelé avant démarrage J3",
        statusEn: "Called prior to M3 kickoff",
        tone: "slate",
      },
    ],
    ledgerEventCode: "FUNDING_CONFIRMED · HMAC Webhook",
    ledgerLines: [
      {
        direction: "DEBIT",
        account: "PSP_SAFEGUARDED_FUNDS_CONTROL",
        amountCents: 360_000,
      },
      {
        direction: "CREDIT",
        account: "SEQUESTRE_PRINCIPAL_OBLIGATION",
        amountCents: 360_000,
      },
    ],
    freelancerView: {
      headlineFr: "Feu vert financier : vous travaillez sur fonds vérifiés",
      headlineEn: "Financial green light: work starts against verified funds",
      detailFr:
        "Le webhook PSP signé (idempotent) crédite le grand livre à partie double. Le Jalon 1 (3 600,00 €) est intégralement couvert : l'interface déverrouille le dépôt officiel des livrables.",
      detailEn:
        "The signed, replay-safe PSP webhook posts to the double-entry ledger. Milestone 1 (€3,600.00) is 100% covered, unlocking official deliverable submission.",
      actionPillFr: "✓ 3 600,00 € sécurisés · Production Jalon 1 ouverte",
      actionPillEn: "✓ €3,600.00 secured · Milestone 1 unlocked",
    },
    clientView: {
      headlineFr: "Votre acompte est affecté au Jalon 1, pas versé dans le vide",
      headlineEn: "Your deposit is ring-fenced to Milestone 1, never a blank check",
      detailFr:
        "Contrairement à un virement bancaire classique sans filet, les 3 600,00 € demeurent affectés au Jalon 1 jusqu'à la livraison conforme ou l'arbitrage humain en cas de litige.",
      detailEn:
        "Unlike an unprotected wire transfer, the €3,600.00 remains ring-fenced on Milestone 1 until compliant delivery or documented human dispute resolution.",
      actionPillFr: "Reçu de provisionnement disponible pour la comptabilité",
      actionPillEn: "Funding receipt ready for Finance / AP",
    },
  },
  {
    index: 2,
    stepTitleFr: "3. Livrable déposé",
    stepTitleEn: "3. Deliverable Submitted",
    stepSubFr: "Preuves horodatées",
    stepSubEn: "Timestamped evidence",
    agreementStatusBadge: "IN_REVIEW",
    securedCents: 360_000,
    releasedCents: 0,
    milestones: [
      {
        nameFr: "J1 · Direction artistique (30 %)",
        nameEn: "M1 · Art Direction (30%)",
        amountCents: 360_000,
        statusFr: "Livrable soumis · En revue client",
        statusEn: "Submitted · In client review",
        tone: "amber",
      },
      {
        nameFr: "J2 · Design System Figma (40 %)",
        nameEn: "M2 · Figma Design System (40%)",
        amountCents: 480_000,
        statusFr: "En attente validation J1",
        statusEn: "Pending M1 completion",
        tone: "slate",
      },
      {
        nameFr: "J3 · Handoff & Sources (30 %)",
        nameEn: "M3 · Handover & Sources (30%)",
        amountCents: 360_000,
        statusFr: "Planifié",
        statusEn: "Upcoming",
        tone: "slate",
      },
    ],
    ledgerEventCode: "DELIVERABLE_EVIDENCE_RECORDED · Hold Maintained",
    ledgerLines: [
      {
        direction: "DEBIT",
        account: "PSP_SAFEGUARDED_FUNDS_CONTROL",
        amountCents: 360_000,
      },
      {
        direction: "CREDIT",
        account: "SEQUESTRE_PRINCIPAL_OBLIGATION",
        amountCents: 360_000,
      },
    ],
    freelancerView: {
      headlineFr: "Dépôt structuré face aux critères convenus",
      headlineEn: "Structured handover matched to agreed criteria",
      detailFr:
        "Claire dépose le dossier de direction artistique (PDF + lien Figma) en cochant la checklist pré-soumission (3 pistes typographiques, grille WCAG AA, 2 cycles de retours inclus).",
      detailEn:
        "Claire submits the art direction package (PDF + Figma link) against the binary checklist (3 type concepts, WCAG AA contrast grid, 2 consolidated revision rounds).",
      actionPillFr: "Preuve horodatée · Notification envoyée au client",
      actionPillEn: "Evidence timestamped · Client notified",
    },
    clientView: {
      headlineFr: "Validation claire, demande d'ajustement ou médiation humaine",
      headlineEn: "Clear sign-off, constructive revision, or human mediation",
      detailFr:
        "Depuis son lien invité, le client consulte les pièces et dispose de 3 actions transparentes : approuver le jalon, demander une révision précise, ou geler le jalon via l'équipe Opérations.",
      detailEn:
        "From their guest workspace, the client inspects deliverables with 3 clear choices: approve to release funds, request specific revisions, or open a human-reviewed dispute.",
      actionPillFr: "3 options : Approuver · Réviser · Ouvrir un litige",
      actionPillEn: "3 choices: Approve · Request changes · Open dispute",
    },
  },
  {
    index: 3,
    stepTitleFr: "4. Validation & déblocage",
    stepTitleEn: "4. Approval & Release",
    stepSubFr: " Écriture équilibrée + Appel J2",
    stepSubEn: "Balanced release + M2 call",
    agreementStatusBadge: "M1_RELEASED → M2_CALL",
    securedCents: 0,
    releasedCents: 360_000,
    milestones: [
      {
        nameFr: "J1 · Direction artistique (30 %)",
        nameEn: "M1 · Art Direction (30%)",
        amountCents: 360_000,
        statusFr: "✓ Approuvé & Libéré (3 600 €)",
        statusEn: "✓ Approved & Released (€3,600)",
        tone: "emerald",
      },
      {
        nameFr: "J2 · Design System Figma (40 %)",
        nameEn: "M2 · Figma Design System (40%)",
        amountCents: 480_000,
        statusFr: "Appel de fonds actif : 4 800 €",
        statusEn: "Active top-up request: €4,800",
        tone: "amber",
      },
      {
        nameFr: "J3 · Handoff & Sources (30 %)",
        nameEn: "M3 · Handover & Sources (30%)",
        amountCents: 360_000,
        statusFr: "Appelé après J2 (3 600 €)",
        statusEn: "Requested after M2 (€3,600)",
        tone: "slate",
      },
    ],
    ledgerEventCode: "MILESTONE_RELEASE_CONFIRMED · Balanced",
    ledgerLines: [
      {
        direction: "DEBIT",
        account: "SEQUESTRE_PRINCIPAL_OBLIGATION",
        amountCents: 360_000,
      },
      {
        direction: "CREDIT",
        account: "PSP_SAFEGUARDED_FUNDS_CONTROL",
        amountCents: 360_000,
      },
    ],
    freelancerView: {
      headlineFr: "Encaissement immédiat et préparation automatique du Jalon 2",
      headlineEn: "Immediate release and automatic Milestone 2 top-up call",
      detailFr:
        "Les 3 600,00 € sont libérés avec écriture comptable inverse équilibrée. Tango prépare automatiquement l'appel de fonds de 4 800,00 € pour sécuriser le Jalon 2 avant sa production.",
      detailEn:
        "€3,600.00 releases via a balanced offsetting ledger entry. Tango automatically generates the €4,800.00 top-up request so Milestone 2 is protected before work continues.",
      actionPillFr: "✓ 3 600,00 € libérés · Brouillon facture disponible",
      actionPillEn: "✓ €3,600.00 released · Draft invoice ready",
    },
    clientView: {
      headlineFr: "Confiance prouvée : cap vers le tarif préférentiel Proven (2,9 %)",
      headlineEn: "Proven trust: unlocking the 2.9% Proven tier on the next mission",
      detailFr:
        "Le client télécharge le récapitulatif d'approbation horodaté pour sa direction financière et finance sereinement l'étape suivante. Au terme du projet sans litige, le taux relationnel baisse de 4,9 % à 2,9 %.",
      detailEn:
        "The client downloads a clean approval audit trail for Finance and funds Milestone 2 with confidence. Completing the project cleanly drops future fees from 4.9% to 2.9%.",
      actionPillFr: "Piste d'audit comptable prête · Jalon 2 prêt à financer",
      actionPillEn: "Audit trail exported · Ready to fund Milestone 2",
    },
  },
] as const;

export function InteractiveSequestreWalkthrough({
  locale,
}: {
  locale: "fr" | "en";
}) {
  const isFr = locale === "fr";
  const [activeStage, setActiveStage] = useState<number>(1);
  const [perspective, setPerspective] = useState<"freelancer" | "client">(
    "freelancer"
  );

  const stage = WALKTHROUGH_STAGES[activeStage] ?? WALKTHROUGH_STAGES[0];
  const activePerspective =
    perspective === "freelancer" ? stage.freelancerView : stage.clientView;

  const stepperItems: MilestoneStepItem[] = WALKTHROUGH_STAGES.map((s) => ({
    id: `walkthrough-step-${s.index}`,
    label: isFr ? s.stepTitleFr : s.stepTitleEn,
    sublabel: isFr ? s.stepSubFr : s.stepSubEn,
    status:
      s.index < activeStage
        ? "completed"
        : s.index === activeStage
          ? "current"
          : "upcoming",
  }));

  return (
    <div
      data-testid="interactive-sequestre-walkthrough"
      className="bg-white border border-[#1F2440]/20 rounded-sm shadow-sm overflow-hidden"
    >
      {/* Top Bar: Title + Perspective Toggle */}
      <div className="bg-[#FAF6F0] border-b border-[#1F2440]/15 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D] block">
            {isFr
              ? "Aperçu interactif du Séquestre · Mission 12 000 € (30 / 40 / 30)"
              : "Interactive Séquestre Walkthrough · €12,000 Mission (30 / 40 / 30)"}
          </span>
          <h3 className="font-editorial text-2xl sm:text-3xl text-[#1F2440] mt-0.5">
            {isFr
              ? "Cliquez sur chaque étape et basculez entre Freelance et Client"
              : "Click through each stage and switch between Freelancer & Client views"}
          </h3>
        </div>

        {/* Segmented Perspective Switcher */}
        <div
          role="group"
          aria-label={
            isFr ? "Choisir le point de vue" : "Select participant perspective"
          }
          className="inline-flex p-1 bg-[#E0D7C9]/55 border border-[#1F2440]/20 rounded-sm"
        >
          <button
            type="button"
            data-testid="walkthrough-perspective-freelancer"
            aria-pressed={perspective === "freelancer"}
            onClick={() => setPerspective("freelancer")}
            className={`px-3.5 py-1.5 text-xs font-mono uppercase tracking-wider rounded-sm transition-all ${
              perspective === "freelancer"
                ? "bg-[#1F2440] text-[#FAF6F0] shadow-sm"
                : "text-[#1F2440] hover:bg-white/60"
            }`}
          >
            {isFr ? "Vue Freelance" : "Freelancer View"}
          </button>
          <button
            type="button"
            data-testid="walkthrough-perspective-client"
            aria-pressed={perspective === "client"}
            onClick={() => setPerspective("client")}
            className={`px-3.5 py-1.5 text-xs font-mono uppercase tracking-wider rounded-sm transition-all ${
              perspective === "client"
                ? "bg-[#E85D3D] text-[#FAF6F0] shadow-sm"
                : "text-[#1F2440] hover:bg-white/60"
            }`}
          >
            {isFr ? "Vue Client (/s/token)" : "Client View (/s/token)"}
          </button>
        </div>
      </div>

      {/* Interactive 4-Step Stepper */}
      <div className="px-5 sm:px-6 py-4 border-b border-[#1F2440]/15 bg-white">
        <MilestoneStepper
          steps={stepperItems}
          onStepClick={(idx) => setActiveStage(idx)}
          ariaLabel={
            isFr
              ? "Étapes du cycle Tango Séquestre"
              : "Tango Séquestre lifecycle stages"
          }
        />
      </div>

      {/* Main Split View: Perspective Narrative + Live Balanced Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Perspective Workspace Simulation */}
        <div className="lg:col-span-7 p-6 sm:p-8 space-y-6 border-b lg:border-b-0 lg:border-r border-[#1F2440]/15">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`px-2.5 py-1 text-[11px] font-mono uppercase tracking-wider rounded-sm border ${
                perspective === "freelancer"
                  ? "bg-[#1F2440]/10 text-[#1F2440] border-[#1F2440]/25"
                  : "bg-[#E85D3D]/15 text-[#9e2a10] border-[#E85D3D]/40"
              }`}
            >
              {perspective === "freelancer"
                ? isFr
                  ? "Interface Freelance · Studio Moreau Design"
                  : "Freelancer Workspace · Studio Moreau Design"
                : isFr
                  ? "Espace Invité Client · Maison Lumière SAS"
                  : "Guest Client Workspace · Maison Lumière SAS"}
            </span>
            <div className="flex items-center gap-2 text-[11px] font-mono text-[#6B7290]">
              <span>sha256:8f4d9c…21a7</span>
              <CopyButton
                value="sha256:8f4d9c40e12b9b71c8044e39d10a21a7"
                locale={locale}
                size="xs"
                label={isFr ? "Copier hash" : "Copy hash"}
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <h4 className="font-editorial text-2xl sm:text-3xl text-[#1F2440]">
              {isFr
                ? activePerspective.headlineFr
                : activePerspective.headlineEn}
            </h4>
            <p className="text-sm text-[#1F2440]/85 leading-relaxed">
              {isFr ? activePerspective.detailFr : activePerspective.detailEn}
            </p>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#FAF6F0] border border-[#1F2440]/20 rounded-sm text-xs font-mono text-[#1F2440]">
              <span className="w-2 h-2 rounded-full bg-[#E85D3D]" />
              <span>
                {isFr
                  ? activePerspective.actionPillFr
                  : activePerspective.actionPillEn}
              </span>
            </div>
          </div>

          {/* Milestone Status Cards */}
          <div className="space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#6B7290]">
              {isFr
                ? "État des 3 jalons de l'accord (12 000,00 €)"
                : "Live status of the 3 milestones (€12,000.00)"}
            </div>
            {stage.milestones.map((m) => {
              const badgeStyles =
                m.tone === "emerald"
                  ? "bg-emerald-950/10 text-emerald-900 border-emerald-700/30"
                  : m.tone === "amber"
                    ? "bg-[#F2B880]/35 text-[#1F2440] border-[#E85D3D]/40"
                    : "bg-[#FAF6F0] text-[#6B7290] border-[#1F2440]/15";
              return (
                <div
                  key={m.nameEn}
                  className="flex flex-wrap items-center justify-between gap-2 p-3 bg-[#FAF6F0]/70 border border-[#1F2440]/15 rounded-sm text-xs font-mono tabular-nums"
                >
                  <div>
                    <span className="font-semibold text-[#1F2440]">
                      {isFr ? m.nameFr : m.nameEn}
                    </span>
                    <span className="ml-2 text-[#6B7290]">
                      {formatEurCents(m.amountCents, locale)}
                    </span>
                  </div>
                  <span className={`px-2 py-0.5 border rounded-sm text-[11px] ${badgeStyles}`}>
                    {isFr ? m.statusFr : m.statusEn}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Step Navigation Controls */}
          <div className="flex items-center justify-between pt-2 border-t border-[#1F2440]/10">
            <button
              type="button"
              disabled={activeStage === 0}
              onClick={() => setActiveStage((prev) => Math.max(0, prev - 1))}
              className="px-3.5 py-1.5 text-xs font-mono border border-[#1F2440]/25 disabled:opacity-40 hover:bg-[#FAF6F0] rounded-sm transition-colors"
            >
              ← {isFr ? "Étape précédente" : "Previous stage"}
            </button>
            <span className="text-xs font-mono tabular-nums text-[#6B7290]">
              {activeStage + 1} / {WALKTHROUGH_STAGES.length}
            </span>
            <button
              type="button"
              disabled={activeStage === WALKTHROUGH_STAGES.length - 1}
              onClick={() =>
                setActiveStage((prev) =>
                  Math.min(WALKTHROUGH_STAGES.length - 1, prev + 1)
                )
              }
              className="px-3.5 py-1.5 text-xs font-mono bg-[#1F2440] text-[#FAF6F0] disabled:opacity-40 hover:bg-[#E85D3D] rounded-sm transition-colors"
            >
              {isFr ? "Étape suivante" : "Next stage"} →
            </button>
          </div>
        </div>

        {/* Right: Live Double-Entry Ledger Inspector */}
        <div className="lg:col-span-5 bg-[#1F2440] text-[#FAF6F0] p-6 sm:p-8 flex flex-col justify-between space-y-6">
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-2 border-b border-[#6B7290]/40 pb-3.5">
              <div>
                <span className="font-mono text-[11px] uppercase tracking-widest text-[#F2B880] block">
                  {isFr
                    ? "Grand Livre à Partie Double (Simulé)"
                    : "Double-Entry Ledger (Simulated)"}
                </span>
                <span className="font-mono text-xs text-white">
                  {stage.agreementStatusBadge}
                </span>
              </div>
              <span className="px-2 py-0.5 bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-[10px] font-mono uppercase rounded-sm">
                {isFr ? "✓ Débits = Crédits" : "✓ Debits = Credits"}
              </span>
            </div>

            {/* Derived Ledger Balances */}
            <div className="grid grid-cols-2 gap-3 font-mono tabular-nums">
              <div className="p-3 bg-[#FAF6F0]/5 border border-[#6B7290]/30 rounded-sm">
                <div className="text-[10px] uppercase text-[#A8ADC4]">
                  {isFr ? "Principal sécurisé" : "Secured principal"}
                </div>
                <div className="text-lg font-bold text-[#F2B880] mt-0.5">
                  {formatEurCents(stage.securedCents, locale)}
                </div>
              </div>
              <div className="p-3 bg-[#FAF6F0]/5 border border-[#6B7290]/30 rounded-sm">
                <div className="text-[10px] uppercase text-[#A8ADC4]">
                  {isFr ? "Principal libéré" : "Released principal"}
                </div>
                <div className="text-lg font-bold text-emerald-300 mt-0.5">
                  {formatEurCents(stage.releasedCents, locale)}
                </div>
              </div>
            </div>

            {/* Journal Lines */}
            <div className="space-y-2">
              <div className="text-[11px] font-mono text-[#F2B880]">
                {stage.ledgerEventCode}
              </div>

              {stage.ledgerLines.length === 0 ? (
                <div className="p-4 bg-[#FAF6F0]/5 border border-[#6B7290]/30 rounded-sm text-xs text-[#A8ADC4] font-mono leading-relaxed">
                  {isFr
                    ? "Aucune écriture monétaire tant que le webhook PSP n'a pas confirmé l'encaissement de l'acompte (source de vérité externe)."
                    : "Zero ledger postings until a signed PSP webhook confirms settlement (never trust browser redirects alone)."}
                </div>
              ) : (
                <div className="space-y-2 font-mono tabular-nums text-xs">
                  {stage.ledgerLines.map((line) => (
                    <div
                      key={`${line.direction}-${line.account}`}
                      className="p-3 bg-[#FAF6F0]/5 border border-[#6B7290]/30 rounded-sm flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <span
                          className={`inline-block px-1.5 py-0.5 text-[10px] rounded-sm mr-2 ${
                            line.direction === "DEBIT"
                              ? "bg-[#F2B880]/20 text-[#F2B880]"
                              : "bg-emerald-950/70 text-emerald-300"
                          }`}
                        >
                          {line.direction}
                        </span>
                        <span className="text-[11px] text-[#FAF6F0] break-all">
                          {line.account}
                        </span>
                      </div>
                      <span className="font-bold text-white shrink-0">
                        {formatEurCents(line.amountCents, locale)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-[#6B7290]/30 pt-3.5 flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-[#A8ADC4]">
              {isFr
                ? "Envie d'exécuter ce flux vous-même ?"
                : "Want to run this exact workflow hands-on?"}
            </span>
            <Link
              href={isFr ? "/sandbox" : "/en/sandbox"}
              className="text-xs font-mono uppercase tracking-wider text-[#F2B880] hover:text-white underline underline-offset-4"
            >
              {isFr ? "Tester dans le Sandbox →" : "Try in Interactive Sandbox →"}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 1. PublicHomeView (/ and /en)
// ============================================================================

export function PublicHomeView({ locale }: { locale: "fr" | "en" }) {
  const isFr = locale === "fr";

  const clientPitchSnippet = isFr
    ? "Pour sécuriser mutuellement notre collaboration, je vous propose d'utiliser Tango Séquestre : l'acompte de 30 % est affecté au Jalon 1 sur critères objectifs de recette, sans création de compte requise de votre côté, et chaque étape n'est libérée qu'à votre validation."
    : "To protect both sides of our engagement, I use Tango Séquestre: the 30% acompte is ring-fenced against Milestone 1's agreed deliverables—with no account signup needed on your end—and funds release milestone-by-milestone upon your approval.";

  return (
    <PublicShell locale={locale} currentPath={isFr ? "/" : "/en"}>
      {/* Hero Section */}
      <section className="border-b border-[#1F2440]/15 py-16 sm:py-24 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-[#E0D7C9]/60 border border-[#1F2440]/20 text-xs font-mono uppercase tracking-wider">
              <span className="w-2 h-2 rounded-full bg-[#E85D3D]" />
              <span>
                {isFr
                  ? "Tango Séquestre · La confiance se danse à deux"
                  : "Tango Séquestre · Trust takes two"}
              </span>
            </div>

            <h1 className="font-editorial text-4xl sm:text-6xl leading-[1.08] tracking-tight text-[#1F2440]">
              {isFr
                ? "Sécurisez vos revenus freelances avant de démarrer. Rendez-les prévisibles une fois encaissés."
                : "Secure freelance income before work starts, then make it feel predictable after it lands."}
            </h1>

            <p className="text-lg text-[#1F2440]/80 max-w-2xl leading-relaxed">
              {isFr
                ? "Tango transforme l'acompte français de 30 % en un séquestre structuré par jalons. Le freelance travaille sur des fonds vérifiés ; le client valide chaque livrable sur des critères objectifs et conserve un droit de recours clair."
                : "Tango productizes the customary French 30% acompte into milestone-based payment protection. The freelancer works against verified funds; the client approves deliverables against binary criteria with a clear dispute and refund path."}
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                href={isFr ? "/pilote" : "/en/pilot"}
                data-testid="hero-join-pilot"
                className="px-6 py-3 bg-[#E85D3D] hover:bg-[#d14c2d] text-[#FAF6F0] font-medium text-sm rounded-sm transition-colors"
              >
                {isFr ? "Rejoindre le pilote" : "Join the pilot"}
              </Link>
              <Link
                href={isFr ? "/sandbox" : "/en/sandbox"}
                data-testid="hero-explore-demo"
                className="px-6 py-3 bg-[#1F2440] hover:bg-[#1F2440]/90 text-[#FAF6F0] font-medium text-sm rounded-sm transition-colors"
              >
                {isFr
                  ? "Essayer le Sandbox interactif"
                  : "Try Interactive Sandbox"}
              </Link>
              <Link
                href={isFr ? "/tarifs" : "/en/pricing"}
                className="px-4 py-3 text-sm font-mono underline underline-offset-4 text-[#1F2440] hover:text-[#E85D3D]"
              >
                {isFr
                  ? "Simuler les frais (Gratuit ≤ 1 000 €)"
                  : "Calculate fees (Free ≤ €1,000)"}
              </Link>
            </div>
          </div>

          {/* Fully Localized Vault Sample Card */}
          <div className="lg:col-span-5 bg-[#1F2440] text-[#FAF6F0] p-6 sm:p-8 rounded-sm border border-[#6B7290]/40 space-y-6 shadow-sm">
            <div className="flex items-center justify-between border-b border-[#6B7290]/40 pb-4">
              <div className="flex items-center gap-3">
                <TangoLoopMark variant="dark" className="w-10 h-8" />
                <div>
                  <div className="font-mono text-[11px] uppercase tracking-widest text-[#F2B880]">
                    {isFr ? "Aperçu Séquestre Type" : "Sample Séquestre"}
                  </div>
                  <div className="font-editorial text-xl">
                    Maison Lumière · 30 / 40 / 30
                  </div>
                </div>
              </div>
              <StatusBadge
                label={isFr ? "Acompte 30 % · Actif" : "30% Acompte · Active"}
                tone="warning"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="p-3.5 bg-[#FAF6F0]/5 border border-[#6B7290]/30 rounded-sm">
                <div className="text-[11px] font-mono uppercase text-[#A8ADC4]">
                  {isFr
                    ? "Valeur totale de l'accord"
                    : "Total agreement value"}
                </div>
                <div className="font-mono tabular-nums text-2xl font-bold mt-1">
                  {formatEurCents(1_200_000, locale)}
                </div>
              </div>
              <div className="p-3.5 bg-[#FAF6F0]/5 border border-[#6B7290]/30 rounded-sm">
                <div className="text-[11px] font-mono uppercase text-[#F2B880]">
                  {isFr ? "Acompte initial (30 %)" : "Initial acompte (30%)"}
                </div>
                <div className="font-mono tabular-nums text-2xl font-bold text-[#F2B880] mt-1">
                  {formatEurCents(360_000, locale)}
                </div>
              </div>
            </div>

            <div className="space-y-2.5 text-xs font-mono tabular-nums">
              <div className="flex items-center justify-between gap-2 p-2.5 bg-emerald-950/40 border border-emerald-500/30 rounded-sm">
                <span>
                  {isFr
                    ? "1. Direction artistique (30 %)"
                    : "1. Art Direction (30%)"}
                </span>
                <span className="text-emerald-300">
                  {isFr
                    ? `${formatEurCents(360_000, locale)} · Financé par l'acompte`
                    : `${formatEurCents(360_000, locale)} · Funded by acompte`}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 p-2.5 bg-[#FAF6F0]/5 border border-[#6B7290]/30 rounded-sm">
                <span>
                  {isFr
                    ? "2. Design System Figma (40 %)"
                    : "2. Figma Design System (40%)"}
                </span>
                <span className="text-[#A8ADC4]">
                  {isFr
                    ? `${formatEurCents(480_000, locale)} · Appelé avant Jalon 2`
                    : `${formatEurCents(480_000, locale)} · Called before M2`}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 p-2.5 bg-[#FAF6F0]/5 border border-[#6B7290]/30 rounded-sm">
                <span>
                  {isFr
                    ? "3. Handoff & Sources (30 %)"
                    : "3. Handover & Sources (30%)"}
                </span>
                <span className="text-[#A8ADC4]">
                  {isFr
                    ? `${formatEurCents(360_000, locale)} · Appelé avant Jalon 3`
                    : `${formatEurCents(360_000, locale)} · Called before M3`}
                </span>
              </div>
            </div>

            <p className="text-xs text-[#A8ADC4] leading-relaxed">
              {isFr
                ? "Modèle de cantonnement adossé à un établissement de paiement agréé dans l'UE (CMF art. L. 523-1) — Tango n'encaisse jamais de fonds pour compte de tiers en son nom propre."
                : "Safeguarding model backed by an EU-licensed Payment Service Provider (CMF art. L. 523-1)—Tango never holds third-party funds in its own name."}
            </p>
          </div>
        </div>
      </section>

      {/* Verified French Market Context Strip */}
      <section className="bg-[#1F2440] text-[#FAF6F0] border-b border-[#6B7290]/30 py-10 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              stat: "82 %",
              labelFr: "des entreprises françaises subissent des retards de paiement interentreprises",
              labelEn: "of French businesses suffer B2B late payments across supply chains",
            },
            {
              stat: "42 j",
              labelFr: "de retard moyen constaté pour les TPE et structures indépendantes",
              labelEn: "average payment delay experienced by micro-businesses and independents",
            },
            {
              stat: "53 %",
              labelFr: "des freelances français déclarent peiner à être payés rapidement (étude Malt/BCG)",
              labelEn: "of French freelancers report difficulty getting paid on time (Malt/BCG)",
            },
            {
              stat: "0 €",
              labelFr: "de frais Tango sur tout accord ≤ 1 000 € pour ancrer le réflexe séquestre",
              labelEn: "Tango fee on agreements ≤ €1,000 to make payment protection effortless",
            },
          ].map((item) => (
            <div
              key={item.stat}
              className="border-l-2 border-[#E85D3D] pl-4 space-y-1"
            >
              <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#F2B880]">
                {item.stat}
              </div>
              <p className="text-xs text-[#A8ADC4] leading-relaxed">
                {isFr ? item.labelFr : item.labelEn}
              </p>
            </div>
          ))}
        </div>

        {/* Upcoming Roadmap Pillar: Tango Pro & Salaire */}
        <div className="bg-[#FAF8F5] border border-[#1F2440]/20 p-6 sm:p-8 rounded-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2">
              <StatusBadge
                label={isFr ? "Feuille de route · À venir" : "Upcoming Roadmap"}
                tone="neutral"
              />
              <span className="font-mono text-xs uppercase tracking-wider text-[#6B7290]">
                Tango Pro &amp; Tango Salaire · 14–19 € / {isFr ? "mois HT" : "mo excl. VAT"}
              </span>
            </div>
            <h2 className="font-editorial text-2xl sm:text-3xl text-[#1F2440]">
              {isFr
                ? "Après la sécurisation de l'encaissement : le lissage mensuel des revenus"
                : "Beyond payment protection: automated tax reserves and monthly income smoothing"}
            </h2>
            <p className="text-sm text-[#1F2440]/80 leading-relaxed">
              {isFr
                ? "En cours de développement pour les prochaines étapes : provisionnement automatique URSSAF et TVA à chaque libération de jalon, versement d'un salaire mensuel régulier, prévisionnel à 90 jours et conformité facturation électronique 2026–2027."
                : "Planned on our upcoming roadmap: automatic URSSAF and VAT provisioning at milestone release, steady monthly payout smoothing, 90-day cashflow forecasting, and 2026–2027 French e-invoicing readiness."}
            </p>
          </div>
          <Link
            href={isFr ? "/pilote" : "/en/pilot"}
            className="tango-btn-press shrink-0 px-5 py-2.5 bg-[#1F2440] hover:bg-[#E85D3D] text-[#FAF6F0] text-xs font-mono uppercase tracking-wider rounded-sm transition-colors"
          >
            {isFr ? "Être informé en priorité →" : "Get priority updates →"}
          </Link>
        </div>
      </section>

      {/* Interactive Séquestre Product Preview */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 border-b border-[#1F2440]/15">
        <div className="max-w-7xl mx-auto">
          <InteractiveSequestreWalkthrough locale={locale} />
        </div>
      </section>

      {/* Bilateral Comparison: Sans Tango vs Avec Tango Séquestre */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 border-b border-[#1F2440]/15 bg-[#E0D7C9]/25">
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="max-w-3xl space-y-2">
            <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
              {isFr ? "Comparaison Opérationnelle" : "Operational Comparison"}
            </span>
            <h2 className="font-editorial text-3xl sm:text-4xl text-[#1F2440]">
              {isFr
                ? "Sans Tango vs Avec Tango Séquestre"
                : "Without Tango vs. With Tango Séquestre"}
            </h2>
            <p className="text-sm sm:text-base text-[#1F2440]/80 leading-relaxed">
              {isFr
                ? "Les outils de facturation suivent l'argent après coup ; les places de marché ne protègent que leurs propres missions. Tango sécurise vos clients directs."
                : "Invoicing apps only track money after the fact; marketplaces lock you on-platform. Tango protects your direct client relationships."}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Sans Tango */}
            <div className="bg-white/80 border border-[#1F2440]/20 p-6 sm:p-8 rounded-sm space-y-5">
              <div className="flex items-center justify-between border-b border-[#1F2440]/15 pb-3">
                <span className="font-mono text-xs uppercase tracking-wider text-[#6B7290] font-semibold">
                  {isFr
                    ? "Sans Tango · Devis & virement classiques"
                    : "Without Tango · Traditional quote & wire"}
                </span>
                <span className="text-xs font-mono text-[#9e2a10]">
                  {isFr ? "Risque asymétrique" : "Asymmetric risk"}
                </span>
              </div>
              <ul className="space-y-3.5 text-sm text-[#1F2440]/85">
                {[
                  {
                    fr: "Acompte de 30 % versé sans visibilité sur les 70 % restants — vous livrez les jalons 2 et 3 à découvert.",
                    en: "30% deposit wired upfront, leaving the remaining 70% completely unsecured while you deliver final files.",
                  },
                  {
                    fr: "Périmètre dispersé dans des fils d'e-mails ; retours subjectifs (« à affiner ») qui étirent la mission sans avenant.",
                    en: "Scope buried in email threads; subjective revisions stretch timelines without versioned re-acceptance.",
                  },
                  {
                    fr: "Le client hésite à virer un acompte élevé à un nouveau prestataire sans garantie de bonne fin.",
                    en: "New corporate clients hesitate to wire upfront deposits without a structured delivery or refund guarantee.",
                  },
                  {
                    fr: "Relances manuelles inconfortables après livraison, qui dégradent la relation commerciale.",
                    en: "Awkward manual payment chasing after handover that erodes client goodwill.",
                  },
                ].map((row) => (
                  <li key={row.en} className="flex items-start gap-3">
                    <span className="font-mono text-[#9e2a10] font-bold mt-0.5">
                      ×
                    </span>
                    <span className="leading-relaxed">
                      {isFr ? row.fr : row.en}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Avec Tango Séquestre */}
            <div className="bg-[#1F2440] text-[#FAF6F0] border border-[#1F2440] p-6 sm:p-8 rounded-sm space-y-5 shadow-sm">
              <div className="flex items-center justify-between border-b border-[#6B7290]/40 pb-3">
                <span className="font-mono text-xs uppercase tracking-wider text-[#F2B880] font-semibold">
                  {isFr
                    ? "Avec Tango Séquestre · Protection bilatérale"
                    : "With Tango Séquestre · Bilateral protection"}
                </span>
                <span className="px-2 py-0.5 bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-[11px] font-mono rounded-sm">
                  {isFr ? "100 % financé avant livraison" : "100% funded pre-handover"}
                </span>
              </div>
              <ul className="space-y-3.5 text-sm text-[#FAF6F0]/90">
                {[
                  {
                    fr: "Acompte de 30 % affecté au Jalon 1, puis appels de fonds automatiques pour sécuriser chaque jalon suivant avant démarrage.",
                    en: "30% acompte covers Milestone 1, followed by automated top-ups securing every subsequent milestone before work starts.",
                  },
                  {
                    fr: "Accord versionné (SHA-256) et checklist binaire : tout changement de périmètre génère une v2 soumise à accord client.",
                    en: "SHA-256 versioned scope & binary checklist — every material scope change creates an immutable v2 requiring client sign-off.",
                  },
                  {
                    fr: "Espace client invité sans mot de passe (/s/[token]) offrant une garantie explicite de remboursement en cas de non-livraison.",
                    en: "Passwordless guest workspace (/s/[token]) giving your buyer an explicit delivery & human-mediated refund guarantee.",
                  },
                  {
                    fr: "Tarification dégressive récompensant la fiabilité : 4,9 % (New) → 2,9 % (Proven) → 1,9 % (Trusted, plafonné à 990 €).",
                    en: "Declining relationship fees that reward trust: 4.9% (New) → 2.9% (Proven) → 1.9% (Trusted, capped at €990).",
                  },
                ].map((row) => (
                  <li key={row.en} className="flex items-start gap-3">
                    <span className="font-mono text-emerald-400 font-bold mt-0.5">
                      ✓
                    </span>
                    <span className="leading-relaxed">
                      {isFr ? row.fr : row.en}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Objection Handler: Pourquoi vos clients apprécient Tango */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 border-b border-[#1F2440]/15">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5 space-y-4">
            <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
              {isFr
                ? "Réassurance Client B2B"
                : "B2B Client Reassurance"}
            </span>
            <h2 className="font-editorial text-3xl sm:text-4xl text-[#1F2440]">
              {isFr
                ? "Pourquoi vos clients apprécient qu'on leur propose Tango"
                : "Why your clients welcome Tango instead of feeling distrusted"}
            </h2>
            <p className="text-sm sm:text-base text-[#1F2440]/80 leading-relaxed">
              {isFr
                ? "Proposer Tango ne signale pas de la méfiance : cela offre à votre client une garantie de bonne fin. Son acompte n'est pas versé dans le vide — il est affecté à des jalons précis, libérable uniquement sur validation des critères convenus."
                : "Proposing Tango doesn't signal distrust—it gives your client a structured delivery guarantee. Their deposit isn't wired into a black box; it is ring-fenced against binary milestones and released upon approval."}
            </p>

            {/* Ready-to-copy Devis / Proposal Snippet */}
            <div className="bg-[#FAF6F0] border border-[#1F2440]/20 p-4 rounded-sm space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] uppercase text-[#1F2440] font-semibold">
                  {isFr
                    ? "Formulation prête à copier dans vos devis / e-mails"
                    : "Ready-to-paste wording for your client proposal"}
                </span>
                <CopyButton
                  value={clientPitchSnippet}
                  locale={locale}
                  size="xs"
                  variant="navy"
                />
              </div>
              <p className="text-xs text-[#1F2440]/85 italic leading-relaxed">
                « {clientPitchSnippet} »
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              {
                num: "01",
                titleFr: "Zéro création de compte",
                titleEn: "Zero forced signup",
                bodyFr:
                  "Le décideur ou la direction achats ouvre un lien unique sécurisé (/s/[token]), consulte le périmètre versionné et valide en moins de deux minutes.",
                bodyEn:
                  "Your buyer or procurement lead opens a secure single-click link (/s/[token]), reviews versioned terms, and approves in under two minutes.",
              },
              {
                num: "02",
                titleFr: "Garantie de remboursement",
                titleEn: "Structured refund path",
                bodyFr:
                  "Pour un nouveau prestataire hors plateforme, le séquestre rassure le directeur financier : les fonds ne sortent qu'une fois le jalon livré et validé.",
                bodyEn:
                  "When hiring a direct independent specialist, finance teams love knowing funds stay ring-fenced until each milestone deliverable is verified.",
              },
              {
                num: "03",
                titleFr: "Piste d'audit comptable",
                titleEn: "Clean Finance audit trail",
                bodyFr:
                  "Chaque acceptation de version, provisionnement et déblocage génère une trace horodatée exportable pour le rapprochement comptable du client.",
                bodyEn:
                  "Every version acceptance, funding tranche, and release produces a timestamped record ready for corporate accounting reconciliation.",
              },
            ].map((card) => (
              <div
                key={card.num}
                className="bg-white border border-[#1F2440]/20 p-6 rounded-sm space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2.5">
                  <span className="font-mono text-xs font-bold text-[#E85D3D]">
                    {card.num}
                  </span>
                  <h3 className="font-editorial text-2xl text-[#1F2440]">
                    {isFr ? card.titleFr : card.titleEn}
                  </h3>
                  <p className="text-xs text-[#1F2440]/80 leading-relaxed">
                    {isFr ? card.bodyFr : card.bodyEn}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Three Pillars with clear Pilot vs Upcoming Roadmap labels */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 border-b border-[#1F2440]/15">
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="max-w-3xl space-y-2">
            <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
              {isFr
                ? "Architecture Produit & Feuille de Route"
                : "Product Architecture & Roadmap"}
            </span>
            <h2 className="font-editorial text-3xl sm:text-4xl">
              {isFr
                ? "Un système financier unifié pour l'activité indépendante"
                : "One unified financial operating system for independent work"}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white border border-[#1F2440]/20 p-6 rounded-sm space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold uppercase text-[#1F2440]">
                  01 · Tango Séquestre
                </span>
                <StatusBadge
                  label={isFr ? "Cohorte Pilote & Sandbox" : "Pilot & Sandbox"}
                  tone="navy"
                />
              </div>
              <h3 className="font-editorial text-2xl">
                {isFr
                  ? "Protection par jalons autour de l'acompte"
                  : "Milestone escrow built around the acompte"}
              </h3>
              <p className="text-sm text-[#1F2440]/80 leading-relaxed">
                {isFr
                  ? "Accords versionnés, acompte de 30 % ou financement intégral, revue des livrables par le client sans création de compte forcée, grand livre à partie double et gestion humaine des litiges."
                  : "Versioned agreements, 30% acompte or full funding, frictionless guest client review, double-entry ledger, and human-led dispute resolution."}
              </p>
            </div>

            <div className="bg-white border border-[#1F2440]/20 p-6 rounded-sm space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold uppercase text-[#1F2440]">
                  02 · Tango Copilot
                </span>
                <StatusBadge
                  label={
                    isFr ? "Inclus dans le Sandbox" : "Available in Sandbox"
                  }
                  tone="warning"
                />
              </div>
              <h3 className="font-editorial text-2xl">
                {isFr
                  ? "Contract Radar & Brouillons de relance"
                  : "Contract Radar & Dunning Drafts"}
              </h3>
              <p className="text-sm text-[#1F2440]/80 leading-relaxed">
                {isFr
                  ? "Détection consultative des clauses à risque (cession PI, délais > 60j, révisions illimitées) et rédaction de relances factuelles soumises à votre approbation explicite avant tout envoi."
                  : "Advisory contract clause triage and deterministic payment reminders requiring explicit freelancer approval before sending."}
              </p>
            </div>

            <div className="bg-[#E0D7C9]/35 border border-[#1F2440]/15 p-6 rounded-sm space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold uppercase text-[#6B7290]">
                  03 · Tango Salaire & Pro
                </span>
                <StatusBadge
                  label={isFr ? "Feuille de route · À venir" : "Upcoming Roadmap"}
                  tone="neutral"
                />
              </div>
              <h3 className="font-editorial text-2xl text-[#1F2440]/85">
                {isFr
                  ? "Lissage de revenu, provisions & e-facturation"
                  : "Income smoothing, tax reserves & e-invoicing"}
              </h3>
              <p className="text-sm text-[#6B7290] leading-relaxed">
                {isFr
                  ? "Provisionnement automatique URSSAF/TVA, versement mensuel régulier, agrégation bancaire DSP2 et connexion Plateforme Agréée (calendrier 2026–2027)."
                  : "Automatic URSSAF/VAT reserves, monthly payout smoothing, open banking aggregation, and Plateforme Agréée e-invoicing (2026–2027 French mandate)."}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Pricing Calculator */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 border-b border-[#1F2440]/15">
        <div className="max-w-7xl mx-auto">
          <PricingCalculatorSection locale={locale} />
        </div>
      </section>

      {/* Pilot Conversion Section */}
      <section className="py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto">
          <PilotSignupForm locale={locale} defaultSource="homepage" />
        </div>
      </section>
    </PublicShell>
  );
}

// ============================================================================
// 2. PublicProductView (/produit and /en/product)
// ============================================================================

export function PublicProductView({ locale }: { locale: "fr" | "en" }) {
  const isFr = locale === "fr";
  return (
    <PublicShell
      locale={locale}
      currentPath={isFr ? "/produit" : "/en/product"}
    >
      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-16">
        {/* Hero */}
        <div className="space-y-4 max-w-3xl">
          <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
            {isFr ? "Fonctionnement en 6 étapes" : "How Tango Séquestre Works"}
          </span>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#1F2440]">
            {isFr
              ? "Une protection symétrique pensée pour le freelance comme pour le client"
              : "Two-sided payment protection designed for both freelancer and client"}
          </h1>
          <p className="text-base text-[#1F2440]/80 leading-relaxed">
            {isFr
              ? "Le client n'est pas un simple formulaire de paiement : il dispose d'un espace dédié sans mot de passe pour vérifier le périmètre versionné, provisionner l'acompte, valider les livrables et télécharger la synthèse."
              : "The client is a first-class user, not just a payment form: they receive a dedicated guest workspace to review the versioned scope, fund the deposit, approve deliverables, and download records."}
          </p>
        </div>

        {/* 6-Step End-to-End Mechanics Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[
            {
              step: "01",
              titleFr: "Cadrage & Accord versionné (v1)",
              titleEn: "Versioned Scope & Milestones (v1)",
              descFr:
                "Définissez le budget, les jalons (ex. 30 / 40 / 30) et des critères d'acceptation binaires. Une empreinte SHA-256 scelle la version.",
              descEn:
                "Define budget, milestone splits (e.g. 30 / 40 / 30), and binary acceptance criteria. A SHA-256 hash seals each version.",
            },
            {
              step: "02",
              titleFr: "Acceptation explicite sans compte",
              titleEn: "Passwordless Client Acceptance",
              descFr:
                "Votre client ouvre /s/[token], vérifie le contrat et valide la version active. Tout changement ultérieur crée une v2 requérant sa ré-acceptation.",
              descEn:
                "Your client opens /s/[token], reviews terms, and accepts v1. Any material edit later generates v2 requiring fresh acceptance.",
            },
            {
              step: "03",
              titleFr: "Provisionnement Acompte 30 % ou 100 %",
              titleEn: "30% Acompte or 100% Upfront Funding",
              descFr:
                "En mode Acompte 30 %, le versement initial couvre le Jalon 1. Les jalons suivants font l'objet d'appels automatiques avant leur démarrage.",
              descEn:
                "In 30% acompte mode, initial funding covers Milestone 1. Subsequent milestones trigger automated top-up requests before work starts.",
            },
            {
              step: "04",
              titleFr: "Dépôt de preuves pré-soumission",
              titleEn: "Evidence-Backed Deliverable Handover",
              descFr:
                "Un jalon doit être financé à 100 % avant la soumission officielle. Le freelance joint fichiers et URLs vérifiables face aux critères.",
              descEn:
                "A milestone must be 100% funded before submission. The freelancer attaches verifiable files and links matched to the checklist.",
            },
            {
              step: "05",
              titleFr: "Validation & Grand Livre équilibré",
              titleEn: "Client Approval & Balanced Release",
              descFr:
                "L'approbation déclenche la libération du principal et enregistre une écriture comptable à partie double (Débits = Crédits).",
              descEn:
                "Client approval triggers release and posts an immutable integer-cent double-entry journal (Debits = Credits).",
            },
            {
              step: "06",
              titleFr: "Médiation humaine en cas de litige",
              titleEn: "Human-Only Dispute Arbitration",
              descFr:
                "En cas de désaccord, le jalon est gelé et transmis à l'équipe Opérations (/ops) avec 5 issues documentées — jamais tranché par une IA.",
              descEn:
                "If a dispute arises, the milestone freezes for human Operations review (/ops) with 5 structured outcomes—never auto-decided by AI.",
            },
          ].map((item) => (
            <div
              key={item.step}
              className="bg-white border border-[#1F2440]/20 p-6 rounded-sm space-y-2.5"
            >
              <span className="font-mono text-xs font-bold text-[#E85D3D]">
                {isFr ? `ÉTAPE ${item.step}` : `STEP ${item.step}`}
              </span>
              <h2 className="font-editorial text-2xl text-[#1F2440]">
                {isFr ? item.titleFr : item.titleEn}
              </h2>
              <p className="text-xs sm:text-sm text-[#1F2440]/80 leading-relaxed">
                {isFr ? item.descFr : item.descEn}
              </p>
            </div>
          ))}
        </div>

        {/* Interactive Walkthrough right on the Product page as well */}
        <InteractiveSequestreWalkthrough locale={locale} />

        {/* Symmetric Value Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="bg-white border border-[#1F2440]/20 p-6 sm:p-8 rounded-sm space-y-4">
            <span className="font-mono text-xs uppercase text-[#E85D3D]">
              {isFr ? "Pour le Freelance" : "For the Freelancer"}
            </span>
            <h2 className="font-editorial text-2xl">
              {isFr
                ? "Fonds sécurisés avant chaque jalon de travail"
                : "Verified funds before each milestone starts"}
            </h2>
            <ul className="space-y-2.5 text-sm text-[#1F2440]/85 list-disc pl-5">
              <li>
                {isFr
                  ? "Choix explicite entre Acompte de 30 % (suivi d'appels de fonds par jalon) ou Financement intégral à 100 %."
                  : "Explicit choice between 30% acompte (followed by per-milestone top-ups) or 100% upfront funding."}
              </li>
              <li>
                {isFr
                  ? "Règle stricte de protection : un jalon doit être financé à 100 % avant la soumission officielle des livrables."
                  : "Strict protection rule: a milestone must be 100% funded before official deliverable submission."}
              </li>
              <li>
                {isFr
                  ? "Critères d'acceptation binaires et checklist de preuves pré-soumission pour éviter les retours subjectifs infinis."
                  : "Binary acceptance criteria and pre-submission evidence checklist to prevent subjective scope creep."}
              </li>
              <li>
                {isFr
                  ? "Copilot Contract Radar (analyse consultative des clauses PI / délais > 60 j) et brouillons de relance soumis à validation humaine."
                  : "Copilot Contract Radar (advisory IP & >60-day payment term triage) and human-gated dunning communication drafts."}
              </li>
            </ul>
          </div>

          <div className="bg-[#1F2440] text-[#FAF6F0] p-6 sm:p-8 rounded-sm space-y-4">
            <span className="font-mono text-xs uppercase text-[#F2B880]">
              {isFr ? "Pour le Client Financeur" : "For the Funding Client"}
            </span>
            <h2 className="font-editorial text-2xl">
              {isFr
                ? "Visibilité sur les livrables et garantie de remboursement"
                : "Deliverable clarity and structured refund path"}
            </h2>
            <ul className="space-y-2.5 text-sm text-[#A8ADC4] list-disc pl-5">
              <li>
                {isFr
                  ? "Accès invité sécurisé par jeton haché : pas de création de compte complexe pour accepter et financer."
                  : "Secure guest access via hashed token: no forced account creation to review, accept, and fund."}
              </li>
              <li>
                {isFr
                  ? "Les fonds ne sont libérés qu'après validation du jalon ou décision humaine documentée en cas de litige."
                  : "Funds release only upon milestone approval or documented human resolution if a dispute arises."}
              </li>
              <li>
                {isFr
                  ? "Toute modification du périmètre ou des montants après acceptation génère une nouvelle version qui requiert votre ré-acceptation."
                  : "Any change to scope or amounts after acceptance creates a new version requiring fresh client acceptance."}
              </li>
              <li>
                {isFr
                  ? "Interface bilingue FR / EN dans l'espace invité pour accompagner les clients internationaux travaillant avec des freelances français."
                  : "Bilingual FR / EN guest workspace controls so international teams can review French engagements effortlessly."}
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom CTA Bar */}
        <div className="bg-[#FAF6F0] border border-[#1F2440]/20 p-6 sm:p-8 rounded-sm flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-editorial text-2xl text-[#1F2440]">
              {isFr
                ? "Testez l'espace Freelance et le portail Client Invité en conditions réelles"
                : "Experience the Freelancer workspace and Guest Client portal hands-on"}
            </h3>
            <p className="text-xs sm:text-sm text-[#6B7290]">
              {isFr
                ? "Espace Sandbox Mode Test privé et isolé pendant 24h, pré-chargé avec des missions réalistes."
                : "Private 24-hour isolated Test Mode Sandbox pre-loaded with sample agreements."}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={isFr ? "/sandbox" : "/en/sandbox"}
              className="px-5 py-2.5 bg-[#1F2440] hover:bg-[#1F2440]/90 text-[#FAF6F0] text-sm font-medium rounded-sm transition-colors"
            >
              {isFr ? "Lancer le Sandbox →" : "Launch Interactive Sandbox →"}
            </Link>
            <Link
              href={isFr ? "/pilote" : "/en/pilot"}
              className="px-5 py-2.5 bg-[#E85D3D] hover:bg-[#d14c2d] text-[#FAF6F0] text-sm font-medium rounded-sm transition-colors"
            >
              {isFr ? "Postuler au pilote" : "Join the pilot"}
            </Link>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}

// ============================================================================
// 3. PublicPricingView (/tarifs and /en/pricing)
// ============================================================================

export function PublicPricingView({ locale }: { locale: "fr" | "en" }) {
  const isFr = locale === "fr";
  return (
    <PublicShell
      locale={locale}
      currentPath={isFr ? "/tarifs" : "/en/pricing"}
    >
      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-14">
        <div className="max-w-3xl space-y-3">
          <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
            {isFr
              ? "Grille Tarifaire Officielle HT · Transparente & Dégressive"
              : "Official Launch Pricing (excl. VAT) · Transparent & Declining"}
          </span>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#1F2440]">
            {isFr
              ? "Une commission dégressive qui récompense la confiance prouvée"
              : "Trust-priced tiers that decline as your client relationship is proven"}
          </h1>
          <p className="text-base text-[#1F2440]/80 leading-relaxed">
            {isFr
              ? "Jusqu'à 1 000 € HT par projet, Tango Séquestre est gratuit (0 €). Au-delà, le taux baisse automatiquement dès le premier projet terminé sans litige avec un même client, et peut être réparti librement (100 % freelance, 50/50 ou 100 % client)."
              : "Up to and including €1,000 excl. VAT per project, Tango Séquestre is free (€0). Above €1,000, your rate drops automatically after your first clean completion with a client, and can be allocated flexibly (freelancer, 50/50 split, or client)."}
          </p>
        </div>

        {/* 4 Trust-Priced Tier Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              tier: isFr ? "Découverte ≤ 1 000 €" : "Discovery ≤ €1,000",
              rate: "0 €",
              tagFr: "Habitude sans friction",
              tagEn: "Zero-fee habit builder",
              desc: isFr
                ? "Tout projet dont la valeur totale d'accord est ≤ 1 000,00 €"
                : "Any agreement with total value up to and including €1,000.00",
              highlight: false,
            },
            {
              tier: "New Relationship",
              rate: isFr ? "4,9 % (min 9 €)" : "4.9% (min €9)",
              tagFr: "1re collaboration directe",
              tagEn: "1st direct engagement",
              desc: isFr
                ? "Premier séquestre avec un nouveau client direct (> 1 000 €)"
                : "First séquestre with a new direct client (> €1,000)",
              highlight: true,
            },
            {
              tier: "Proven Client",
              rate: isFr ? "2,9 %" : "2.9%",
              tagFr: "Automatique dès 1 projet clos",
              tagEn: "Auto-unlocked after 1 clean project",
              desc: isFr
                ? "Dès 1 séquestre terminé proprement sans litige avec ce client"
                : "After 1 clean completed séquestre with the same client",
              highlight: false,
            },
            {
              tier: "Trusted Client",
              rate: isFr ? "1,9 % (plafond 990 €)" : "1.9% (€990 cap)",
              tagFr: "Grands comptes & récurrence",
              tagEn: "Enterprise & repeat accounts",
              desc: isFr
                ? "Relation récurrente vérifiée à faible risque de litige (plafonné à 990 € HT)"
                : "Verified repeat relationship with low dispute risk (capped at €990 excl. VAT)",
              highlight: false,
            },
          ].map((card) => (
            <div
              key={card.tier}
              className={`p-6 rounded-sm space-y-3 flex flex-col justify-between border ${
                card.highlight
                  ? "bg-[#1F2440] text-[#FAF6F0] border-[#1F2440]"
                  : "bg-white text-[#1F2440] border-[#1F2440]/20"
              }`}
            >
              <div className="space-y-2">
                <div
                  className={`font-mono text-xs uppercase ${
                    card.highlight ? "text-[#F2B880]" : "text-[#6B7290]"
                  }`}
                >
                  {card.tier}
                </div>
                <div className="font-mono tabular-nums text-2xl font-bold">
                  {card.rate}
                </div>
                <p
                  className={`text-xs leading-relaxed ${
                    card.highlight ? "text-[#A8ADC4]" : "text-[#1F2440]/80"
                  }`}
                >
                  {card.desc}
                </p>
              </div>
              <div
                className={`pt-2.5 border-t text-[11px] font-mono ${
                  card.highlight
                    ? "border-[#6B7290]/40 text-emerald-300"
                    : "border-[#1F2440]/10 text-[#E85D3D]"
                }`}
              >
                {isFr ? card.tagFr : card.tagEn}
              </div>
            </div>
          ))}
        </div>

        <PricingCalculatorSection locale={locale} />

        {/* How Freelancers Allocate Fees in Practice */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              titleFr: "Option A · Partage symétrique 50 / 50",
              titleEn: "Option A · Symmetric 50 / 50 Split",
              bodyFr:
                "Le mode le plus naturel commercialement : freelance et client partagent à parts égales le coût d'une protection qui garantit à la fois le paiement et la livraison.",
              bodyEn:
                "The default B2B convention: freelancer and client split the fee equally since both sides gain verified protection.",
            },
            {
              titleFr: "Option B · Ligne « Paiement sécurisé » (Client)",
              titleEn: "Option B · 'Secured Payment' Line Item (Client)",
              bodyFr:
                "Intégrez les frais au devis comme option de cantonnement et garantie de remboursement, particulièrement appréciée sur les appels d'offres > 10 000 €.",
              bodyEn:
                "Pass the fee on the proposal as a ring-fenced delivery guarantee—especially effective on projects above €10,000.",
            },
            {
              titleFr: "Face au coût réel d'un impayé (15–30 %)",
              titleEn: "Compared to Recovery Agencies (15–30%)",
              bodyFr:
                "Un cabinet de recouvrement prélève 15 à 30 % des sommes récupérées après des mois d'attente. Sécuriser un nouveau client à 4,9 % élimine le risque en amont.",
              bodyEn:
                "Debt collection agencies charge 15–30% after months of stress. Securing a first-time client at 4.9% eliminates default risk before day one.",
            },
          ].map((box) => (
            <div
              key={box.titleEn}
              className="bg-white border border-[#1F2440]/20 p-6 rounded-sm space-y-2"
            >
              <h2 className="font-editorial text-2xl text-[#1F2440]">
                {isFr ? box.titleFr : box.titleEn}
              </h2>
              <p className="text-xs sm:text-sm text-[#1F2440]/80 leading-relaxed">
                {isFr ? box.bodyFr : box.bodyEn}
              </p>
            </div>
          ))}
        </div>

        {/* Upcoming Roadmap Pillar: Tango Pro & Salaire */}
        <div className="bg-[#FAF8F5] border border-[#1F2440]/20 p-6 sm:p-8 rounded-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2">
              <StatusBadge
                label={isFr ? "Feuille de route · À venir" : "Upcoming Roadmap"}
                tone="neutral"
              />
              <span className="font-mono text-xs uppercase tracking-wider text-[#6B7290]">
                Tango Pro &amp; Tango Salaire · 14–19 € / {isFr ? "mois HT" : "mo excl. VAT"}
              </span>
            </div>
            <h2 className="font-editorial text-2xl sm:text-3xl text-[#1F2440]">
              {isFr
                ? "Après la sécurisation de l'encaissement : le lissage mensuel des revenus"
                : "Beyond payment protection: automated tax reserves and monthly income smoothing"}
            </h2>
            <p className="text-sm text-[#1F2440]/80 leading-relaxed">
              {isFr
                ? "En cours de développement pour les prochaines étapes : provisionnement automatique URSSAF et TVA à chaque libération de jalon, versement d'un salaire mensuel régulier, prévisionnel à 90 jours et conformité facturation électronique 2026–2027."
                : "Planned on our upcoming roadmap: automatic URSSAF and VAT provisioning at milestone release, steady monthly payout smoothing, 90-day cashflow forecasting, and 2026–2027 French e-invoicing readiness."}
            </p>
          </div>
          <Link
            href={isFr ? "/pilote" : "/en/pilot"}
            className="tango-btn-press shrink-0 px-5 py-2.5 bg-[#1F2440] hover:bg-[#E85D3D] text-[#FAF6F0] text-xs font-mono uppercase tracking-wider rounded-sm transition-colors"
          >
            {isFr ? "Être informé en priorité →" : "Get priority updates →"}
          </Link>
        </div>
      </section>
    </PublicShell>
  );
}

// ============================================================================
// 4. PublicSecurityView (/securite and /en/security)
// ============================================================================

export function PublicSecurityView({ locale }: { locale: "fr" | "en" }) {
  const isFr = locale === "fr";
  const [selectedLayer, setSelectedLayer] = useState<number>(0);

  const defenseLayers = [
    {
      code: "LAYER 01",
      titleFr: "Client Invité (/s/[token])",
      titleEn: "Guest Client (/s/[token])",
      statusFr: "Cryptographie Active",
      statusEn: "Active Protection",
      detailFr:
        "Jetons d'accès hachés en base PostgreSQL avec SHA-256 + poivre serveur. En-têtes HTTP stricts (CSP default-src 'self', X-Frame-Options: DENY, HSTS) et zéro stockage de numéro de carte (PAN) ou d'IBAN brut sur les serveurs Tango.",
      detailEn:
        "Access tokens stored exclusively as SHA-256 + server-peppered hashes in PostgreSQL. Strict HTTP security headers (CSP default-src 'self', X-Frame-Options: DENY, HSTS) and zero raw card PAN or IBAN storage on Tango servers.",
    },
    {
      code: "LAYER 02",
      titleFr: "Cantonnement PSP Agréé UE",
      titleEn: "EU-Licensed PSP Safeguarding",
      statusFr: "Modèle Réglementé",
      statusEn: "Regulated Safeguarding",
      detailFr:
        "Conformément à l'article L. 523-1 du Code monétaire et financier, Tango n'encaisse jamais de fonds pour compte de tiers en son nom propre. Les flux réels s'opèrent via un compte de cantonnement auprès d'un PSP agréé dans l'UE au fil du déploiement de notre cohorte pilote.",
      detailEn:
        "Under French Monetary and Financial Code art. L. 523-1, Tango never collects or holds third-party funds in its own name. Live payment flows operate through segregated accounts at an EU-licensed partner PSP as we onboard our pilot cohort.",
    },
    {
      code: "LAYER 03",
      titleFr: "Grand Livre Partie Double",
      titleEn: "Double-Entry Ledger",
      statusFr: "Intégrité Comptable",
      statusEn: "Accounting Integrity",
      detailFr:
        "Comptabilité immuable en centimes entiers (égalité stricte Débits = Crédits vérifiée à chaque écriture), corrections exclusivement par écritures de contre-passation, et moteur indépendant de rapprochement des rapports de règlement PSP.",
      detailEn:
        "Immutable integer-cent journal enforcing strict Debits = Credits equality on every transaction, compensating reversals only, plus an independent PSP settlement statement reconciliation engine.",
    },
    {
      code: "LAYER 04",
      titleFr: "Arbitrage Humain & Coupe-Circuits",
      titleEn: "Human Gate & Safety Controls",
      statusFr: "Supervision Humaine",
      statusEn: "Human Oversight",
      detailFr:
        "Aucun litige ni mouvement financier n'est décidé par une intelligence artificielle. Les opérations sensibles exigent une authentification forte MFA, un double contrôle Maker/Checker et disposent de coupe-circuits préservant les remboursements supervisés.",
      detailEn:
        "Zero AI authority over funds or dispute outcomes. Sensitive operations enforce phishing-resistant MFA step-up, Maker/Checker dual control, and emergency stop controls that preserve supervised refunds.",
    },
  ] as const;

  const activeLayer = defenseLayers[selectedLayer] ?? defenseLayers[0];

  return (
    <PublicShell
      locale={locale}
      currentPath={isFr ? "/securite" : "/en/security"}
    >
      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto space-y-14">
        <div className="space-y-3 max-w-3xl">
          <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
            {isFr
              ? "Sécurité, Architecture & Conformité"
              : "Security, Architecture & Regulatory Posture"}
          </span>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#1F2440]">
            {isFr
              ? "Une architecture financière conçue pour protéger simultanément le freelance et son client"
              : "Financial infrastructure engineered to protect both the independent professional and the client"}
          </h1>
          <p className="text-base text-[#1F2440]/80 leading-relaxed">
            {isFr
              ? "Chaque accord Tango Séquestre combine preuves cryptographiques immuables, comptabilité en partie double au centime près, séparation stricte vis-à-vis de la détention des fonds et médiation humaine documentée."
              : "Every Tango Séquestre agreement combines immutable cryptographic snapshots, integer-cent double-entry accounting, strict separation from fund custody, and documented human dispute mediation."}
          </p>
        </div>

        {/* Visual Defense-in-Depth Interactive Architecture Diagram */}
        <div
          data-testid="security-architecture-diagram"
          className="bg-[#1F2440] text-[#FAF6F0] p-6 sm:p-8 rounded-sm border border-[#6B7290]/40 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#6B7290]/40 pb-4">
            <div>
              <span className="font-mono text-xs uppercase tracking-widest text-[#F2B880] block">
                {isFr
                  ? "Architecture de Défense en Profondeur (4 couches)"
                  : "Defense-in-Depth Architecture (4 layers)"}
              </span>
              <h2 className="font-editorial text-2xl sm:text-3xl mt-0.5">
                {isFr
                  ? "Flux d'une transaction sécurisée et séparation des pouvoirs"
                  : "Transaction dataflow and separation of authority"}
              </h2>
            </div>
            <span className="px-2.5 py-1 bg-[#FAF6F0]/10 border border-[#6B7290]/40 text-[11px] font-mono text-[#F2B880] rounded-sm">
              {isFr ? "HÉBERGEMENT UE · CHIFFREMENT TLS 1.3" : "EU RESIDENCY · TLS 1.3"}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            {defenseLayers.map((layer, idx) => {
              const selected = idx === selectedLayer;
              return (
                <button
                  key={layer.code}
                  type="button"
                  onClick={() => setSelectedLayer(idx)}
                  className={`p-4 text-left rounded-sm border transition-all flex flex-col justify-between gap-3 ${
                    selected
                      ? "bg-[#FAF6F0] text-[#1F2440] border-[#F2B880]"
                      : "bg-[#FAF6F0]/5 text-[#FAF6F0] border-[#6B7290]/35 hover:border-[#F2B880]/60"
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between font-mono text-[10px] uppercase">
                      <span
                        className={selected ? "text-[#E85D3D] font-bold" : "text-[#F2B880]"}
                      >
                        {layer.code}
                      </span>
                      <span>{idx < 3 ? "→" : "✓"}</span>
                    </div>
                    <div className="font-editorial text-xl">
                      {isFr ? layer.titleFr : layer.titleEn}
                    </div>
                  </div>
                  <div
                    className={`font-mono text-[10px] uppercase px-2 py-0.5 rounded-sm w-fit ${
                      selected
                        ? "bg-[#1F2440] text-[#FAF6F0]"
                        : "bg-[#FAF6F0]/10 text-[#A8ADC4]"
                    }`}
                  >
                    {isFr ? layer.statusFr : layer.statusEn}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="p-4 sm:p-5 bg-[#FAF6F0]/5 border border-[#6B7290]/40 rounded-sm space-y-1.5">
            <div className="font-mono text-xs uppercase text-[#F2B880]">
              {activeLayer.code} ·{" "}
              {isFr ? activeLayer.titleFr : activeLayer.titleEn}
            </div>
            <p className="text-sm text-[#FAF6F0]/90 leading-relaxed">
              {isFr ? activeLayer.detailFr : activeLayer.detailEn}
            </p>
          </div>
        </div>

        {/* Side-by-Side Platform Security Controls vs Regulated Rollout Posture */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="bg-white border border-[#1F2440]/20 p-6 sm:p-8 rounded-sm space-y-4">
            <StatusBadge
              label={
                isFr
                  ? "Contrôles Techniques Actifs"
                  : "Active Platform Controls"
              }
              tone="navy"
            />
            <h2 className="font-editorial text-2xl">
              {isFr
                ? "Garanties logicielles et cryptographiques intégrées"
                : "Built-In Software & Cryptographic Safeguards"}
            </h2>
            <ul className="space-y-2.5 text-sm text-[#1F2440]/85 list-disc pl-5">
              <li>
                {isFr
                  ? "Grand livre à partie double immuable en centimes entiers (égalité stricte Débits = Crédits) et rapprochement indépendant des règlements."
                  : "Immutable integer-cent double-entry ledger (strict Debits = Credits invariant) with independent settlement reconciliation."}
              </li>
              <li>
                {isFr
                  ? "Vérification cryptographique HMAC-SHA256 des événements de paiement avec traitement strictement idempotent et anti-rejeu."
                  : "HMAC-SHA256 webhook signature verification with strictly idempotent, replay-safe event application."}
              </li>
              <li>
                {isFr
                  ? "Hachage SHA-256 salé côté serveur des sessions et liens invités ; caviardage automatique des données sensibles dans les journaux."
                  : "Server-peppered SHA-256 session and guest-link hashing, plus automatic redaction of sensitive fields across structured logs."}
              </li>
              <li>
                {isFr
                  ? "Inspection documentaire avec mise en quarantaine préalable, empreinte SHA-256 des livrables et gouvernance IA sans entraînement sur vos contrats."
                  : "Pre-attachment document scanning, SHA-256 deliverable fingerprinting, and zero-training AI document governance."}
              </li>
              <li>
                {isFr
                  ? "Isolation complète des espaces Sandbox par visiteur (purge automatique à 24h) et contrôle d'accès granulaire renforcé par WebAuthn MFA."
                  : "Strict per-visitor Sandbox tenant isolation (24h auto-purge) and granular operations RBAC protected by WebAuthn MFA."}
              </li>
            </ul>
          </div>

          <div className="bg-[#1F2440] text-[#FAF6F0] p-6 sm:p-8 rounded-sm space-y-4">
            <StatusBadge
              label={
                isFr
                  ? "Cadre Réglementaire & Cohorte Pilote"
                  : "Regulatory Posture & Pilot Rollout"
              }
              tone="warning"
            />
            <h2 className="font-editorial text-2xl">
              {isFr
                ? "Cantonnement des fonds et déploiement progressif"
                : "Segregated Fund Safeguarding & Phased Onboarding"}
            </h2>
            <ul className="space-y-2.5 text-sm text-[#A8ADC4] list-disc pl-5">
              <li>
                {isFr
                  ? "Zéro détention directe : Tango n'encaisse jamais de fonds pour compte de tiers en son nom propre (Code monétaire et financier, art. L. 523-1)."
                  : "Zero direct custody: Tango never holds third-party funds on its own balance sheet (French Monetary and Financial Code art. L. 523-1)."}
              </li>
              <li>
                {isFr
                  ? "Ouverture progressive des flux réels auprès des membres invités de la cohorte pilote, adossée à un PSP agréé dans l'UE et à l'enregistrement d'agent PSP auprès de l'ACPR."
                  : "Live payment processing rolls out progressively to invited pilot members through an EU-licensed PSP partner upon ACPR PSP-agent registration."}
              </li>
              <li>
                {isFr
                  ? "Collecte hébergée : les coordonnées de paiement (CB / 3-D Secure et mandats ou virements SEPA) sont traitées directement par l'infrastructure certifiée PCI-DSS du PSP partenaire."
                  : "Hosted payment collection: card/3DS and SEPA details are captured exclusively on PCI-DSS certified partner PSP pages."}
              </li>
              <li>
                {isFr
                  ? "Préparation à la réforme française de la facturation électronique (2026–2027) en complément des factures proforma de suivi de jalons."
                  : "Roadmap alignment with the 2026–2027 French electronic invoicing mandate alongside proforma milestone documentation."}
              </li>
            </ul>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}

// ============================================================================
// 5. PublicPilotView (/pilote and /en/pilot)
// ============================================================================

export function PublicPilotView({ locale }: { locale: "fr" | "en" }) {
  const isFr = locale === "fr";
  return (
    <PublicShell locale={locale} currentPath={isFr ? "/pilote" : "/en/pilot"}>
      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto space-y-10">
        <div className="space-y-3 max-w-3xl">
          <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
            {isFr ? "Programme Pilote Tango Séquestre" : "Tango Séquestre Pilot Cohort"}
          </span>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#1F2440]">
            {isFr
              ? "Rejoindre la cohorte pilote des freelances indépendants"
              : "Join the independent freelancer pilot cohort"}
          </h1>
          <p className="text-base text-[#1F2440]/80 leading-relaxed">
            {isFr
              ? "Nous accompagnons en priorité les freelances, consultants et studios facturant leurs clients en direct (> 30 k€/an) pour sécuriser leurs prochaines missions par jalons."
              : "We onboard direct-client freelancers, consultants, and studios billing €30k+/year in curated waves to protect upcoming milestone engagements."}
          </p>
        </div>

        {/* Pilot Benefits Strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              tagFr: "Accompagnement dédié",
              tagEn: "Dedicated Onboarding",
              descFr:
                "Session de 30 minutes avec l'équipe fondatrice pour adapter nos gabarits de jalons à vos contrats clients réels.",
              descEn:
                "30-minute onboarding session with the founding team to tailor milestone templates to your real client engagements.",
            },
            {
              tagFr: "Accès prioritaire",
              tagEn: "Priority Wave Access",
              descFr:
                "Ouverture prioritaire de votre compte dès l'activation de votre vague pilote, sans aucun engagement financier à l'inscription.",
              descEn:
                "First-wave activation as new pilot slots open, with zero financial commitment required when applying today.",
            },
            {
              tagFr: "Sandbox privé immédiat",
              tagEn: "Instant Private Sandbox",
              descFr:
                "Testez dès aujourd'hui les parcours Freelance et Client Invité dans un espace Mode Test isolé pendant 24h.",
              descEn:
                "Explore the complete Freelancer and Guest Client workflows in an isolated 24h Test Mode Sandbox right away.",
            },
          ].map((b) => (
            <div
              key={b.tagEn}
              className="bg-white border border-[#1F2440]/20 p-5 rounded-sm space-y-1.5"
            >
              <div className="font-mono text-xs uppercase text-[#E85D3D] font-semibold">
                {isFr ? b.tagFr : b.tagEn}
              </div>
              <p className="text-xs text-[#1F2440]/80 leading-relaxed">
                {isFr ? b.descFr : b.descEn}
              </p>
            </div>
          ))}
        </div>

        <PilotSignupForm locale={locale} defaultSource="pilot-page" />
      </section>
    </PublicShell>
  );
}

// ============================================================================
// 6. PublicResourcesView (/ressources)
// ============================================================================

export function PublicResourcesView({
  legalSources = FALLBACK_LEGAL_SOURCES,
  locale = "fr",
}: {
  legalSources?: readonly LegalSourceEntry[];
  locale?: "fr" | "en";
}) {
  const [uiLocale, setUiLocale] = useState<"fr" | "en">(locale);
  const isFr = uiLocale === "fr";
  const [jurisdictionFilter, setJurisdictionFilter] = useState<
    "ALL" | "FR" | "EU"
  >("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const filteredSources = legalSources.filter((src) => {
    if (
      jurisdictionFilter !== "ALL" &&
      src.jurisdiction !== jurisdictionFilter
    ) {
      return false;
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      src.reference.toLowerCase().includes(q) ||
      src.titleFr.toLowerCase().includes(q) ||
      src.titleEn.toLowerCase().includes(q) ||
      src.summaryFr.toLowerCase().includes(q) ||
      src.summaryEn.toLowerCase().includes(q)
    );
  });

  return (
    <PublicShell
      locale={locale}
      currentPath={locale === "fr" ? "/ressources" : "/en/resources"}
    >
      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto space-y-12">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-3 max-w-3xl">
            <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
              {isFr
                ? "Guides Pratiques & Référentiel Juridique"
                : "Practical Guides & Curated Legal Registry"}
            </span>
            <h1 className="font-editorial text-4xl sm:text-5xl text-[#1F2440]">
              {isFr
                ? "Structurer l'acompte, les critères de recette et la prévention des retards"
                : "Structuring deposits, binary acceptance criteria, and B2B payment terms"}
            </h1>
            <p className="text-xs sm:text-sm font-mono text-[#6B7290]">
              {isFr
                ? "Note : Ces guides opérationnels et références législatives sont fournis à titre informatif et ne se substituent pas à l'avis d'un avocat."
                : "Note: These operational guides and statutory references are provided for general informational purposes and do not constitute legal advice."}
            </p>
          </div>

          <div
            role="group"
            aria-label="Content language"
            className="inline-flex border border-[#1F2440]/20 rounded-sm overflow-hidden text-xs font-mono"
          >
            <button
              type="button"
              onClick={() => setUiLocale("fr")}
              className={`px-3 py-1.5 ${
                isFr
                  ? "bg-[#1F2440] text-[#FAF6F0]"
                  : "bg-white text-[#1F2440] hover:bg-[#FAF6F0]"
              }`}
            >
              FR
            </button>
            <button
              type="button"
              onClick={() => setUiLocale("en")}
              className={`px-3 py-1.5 ${
                !isFr
                  ? "bg-[#1F2440] text-[#FAF6F0]"
                  : "bg-white text-[#1F2440] hover:bg-[#FAF6F0]"
              }`}
            >
              EN
            </button>
          </div>
        </div>

        {/* 3 Practical Operational Guides */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <article className="bg-white border border-[#1F2440]/20 p-6 rounded-sm space-y-4 flex flex-col justify-between">
            <div className="space-y-3">
              <span className="font-mono text-xs uppercase text-[#E85D3D]">
                {isFr
                  ? "Guide 01 · Acompte & Séquestre"
                  : "Guide 01 · Acompte & Milestone Top-Ups"}
              </span>
              <h2 className="font-editorial text-2xl text-[#1F2440]">
                {isFr
                  ? "Pourquoi l'acompte de 30 % protège le démarrage mais pas les jalons suivants"
                  : "Why a 30% acompte protects kickoff—but leaves the final 70% exposed"}
              </h2>
              <p className="text-sm text-[#1F2440]/80 leading-relaxed">
                {isFr
                  ? "Sur un projet de 12 000 € découpé en trois jalons (30 % / 40 % / 30 %), l'acompte initial de 3 600 € couvre intégralement le Jalon 1. Pour que les Jalons 2 (4 800 €) et 3 (3 600 €) soient également protégés, le séquestre doit être rechargé avant le début de chaque étape respective."
                  : "On a €12,000 engagement split 30% / 40% / 30%, the initial €3,600 acompte fully covers Milestone 1. To protect Milestones 2 (€4,800) and 3 (€3,600), the séquestre must be topped up prior to starting each stage."}
              </p>
            </div>
            <div className="pt-3 border-t border-[#1F2440]/10 font-mono text-[11px] text-[#6B7290]">
              {isFr
                ? "Règle Tango : Financement 100 % requis avant soumission"
                : "Tango Rule: 100% funded gate before submission"}
            </div>
          </article>

          <article className="bg-white border border-[#1F2440]/20 p-6 rounded-sm space-y-4 flex flex-col justify-between">
            <div className="space-y-3">
              <span className="font-mono text-xs uppercase text-[#E85D3D]">
                {isFr
                  ? "Guide 02 · Recette & Livrables"
                  : "Guide 02 · Binary Acceptance"}
              </span>
              <h2 className="font-editorial text-2xl text-[#1F2440]">
                {isFr
                  ? "Rédiger des critères d'acceptation binaires plutôt que subjectifs"
                  : "Writing binary acceptance criteria instead of subjective clauses"}
              </h2>
              <p className="text-sm text-[#1F2440]/80 leading-relaxed">
                {isFr
                  ? "Remplacez les formulations floues (« maquettes à satisfaction du client ») par des livrables vérifiables : nombre d'écrans, résolutions, respect de la grille de contraste WCAG AA et nombre défini de cycles de révisions consolidées (art. L. 442-1 du Code de commerce)."
                  : "Replace vague phrasing ('designs to client satisfaction') with verifiable outputs: exact screen count, responsive breakpoints, WCAG AA contrast compliance, and bounded revision rounds (French Commercial Code art. L. 442-1)."}
              </p>
            </div>
            <div className="pt-3 border-t border-[#1F2440]/10 font-mono text-[11px] text-[#6B7290]">
              {isFr
                ? "Réf. : Code de commerce, art. L. 442-1"
                : "Ref: Code de commerce, art. L. 442-1"}
            </div>
          </article>

          <article className="bg-white border border-[#1F2440]/20 p-6 rounded-sm space-y-4 flex flex-col justify-between">
            <div className="space-y-3">
              <span className="font-mono text-xs uppercase text-[#E85D3D]">
                {isFr
                  ? "Guide 03 · Délais & Cession PI"
                  : "Guide 03 · Terms & IP Assignment"}
              </span>
              <h2 className="font-editorial text-2xl text-[#1F2440]">
                {isFr
                  ? "Plafonds légaux de paiement B2B et délimitation des droits cédés"
                  : "B2B statutory payment caps and copyright assignment boundaries"}
              </h2>
              <p className="text-sm text-[#1F2440]/80 leading-relaxed">
                {isFr
                  ? "Rappel des textes de référence : plafond légal de règlement interentreprises à 60 jours nets / 45 jours fin de mois (art. L. 441-10 du Code de commerce) et mention distincte obligatoire de chaque droit d'auteur cédé (art. L. 131-3 du CPI)."
                  : "Key statutory guardrails: 60-day net / 45-day end-of-month B2B payment ceiling (Commercial Code art. L. 441-10) and mandatory explicit enumeration of assigned IP rights, territory, and duration (CPI art. L. 131-3)."}
              </p>
            </div>
            <div className="pt-3 border-t border-[#1F2440]/10 font-mono text-[11px] text-[#6B7290]">
              {isFr
                ? "Réf. : L. 441-10 C. com. & L. 131-3 CPI"
                : "Ref: L. 441-10 C. com. & L. 131-3 CPI"}
            </div>
          </article>
        </div>

        {/* Curated Legal Source Registry with Search, Jurisdiction Filter & External Links */}
        <div className="bg-[#1F2440] text-[#FAF6F0] p-6 sm:p-8 rounded-sm space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#6B7290]/40 pb-5">
            <div className="space-y-1">
              <span className="font-mono text-xs uppercase tracking-widest text-[#F2B880]">
                {isFr
                  ? "Sources utilisées par Contract Radar & Relances"
                  : "Citations Powering Contract Radar & Dunning"}
              </span>
              <h2 className="font-editorial text-2xl sm:text-3xl">
                {isFr
                  ? "Registre des sources juridiques versionnées (France & UE)"
                  : "Curated Versioned Legal Source Registry (France & EU)"}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex border border-[#6B7290]/50 rounded-sm overflow-hidden text-xs font-mono">
                {(["ALL", "FR", "EU"] as const).map((jur) => (
                  <button
                    key={jur}
                    type="button"
                    onClick={() => setJurisdictionFilter(jur)}
                    className={`px-3 py-1.5 transition-colors ${
                      jurisdictionFilter === jur
                        ? "bg-[#E85D3D] text-white"
                        : "bg-[#FAF6F0]/5 text-[#A8ADC4] hover:text-white"
                    }`}
                  >
                    {jur === "ALL" ? (isFr ? "Toutes" : "All") : jur}
                  </button>
                ))}
              </div>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isFr ? "Filtrer (ex. L. 441-10, PI...)" : "Filter statutes..."
                }
                aria-label={
                  isFr
                    ? "Rechercher dans le registre juridique"
                    : "Search legal registry"
                }
                className="px-3 py-1.5 bg-[#FAF6F0]/10 border border-[#6B7290]/50 text-xs font-mono text-white placeholder:text-[#A8ADC4] rounded-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredSources.map((src) => (
              <div
                key={src.id}
                className="p-5 bg-[#FAF6F0]/5 border border-[#6B7290]/35 rounded-sm flex flex-col justify-between gap-4 text-xs"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-mono text-[#F2B880] font-semibold">
                      {src.reference}{" "}
                      <span className="px-1.5 py-0.5 ml-1 bg-[#FAF6F0]/10 text-[#FAF6F0] text-[10px] rounded-sm">
                        {src.jurisdiction}
                      </span>
                    </div>
                    <CopyButton
                      value={`${src.reference} — ${src.url}`}
                      locale={uiLocale}
                      size="xs"
                      variant="subtle"
                    />
                  </div>
                  <div className="font-editorial text-xl text-white">
                    {isFr ? src.titleFr : src.titleEn}
                  </div>
                  <p className="text-[#A8ADC4] leading-relaxed">
                    {isFr ? src.summaryFr : src.summaryEn}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#6B7290]/30 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#A8ADC4]">
                  <span>
                    {isFr ? "Vigueur" : "Effective"}: {src.effectiveDate} ·{" "}
                    {isFr ? "Revue" : "Reviewed"}: {src.lastReviewedDate}
                  </span>
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#F2B880] hover:text-white underline underline-offset-4"
                  >
                    {src.jurisdiction === "EU"
                      ? isFr
                        ? "Consulter sur EUR-Lex ↗"
                        : "Open on EUR-Lex ↗"
                      : isFr
                        ? "Consulter sur Légifrance ↗"
                        : "Open on Légifrance ↗"}
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </PublicShell>
  );
}

// ============================================================================
// 7. PublicFaqView (/faq) — Interactive Category Filter + Smooth Accordion
// ============================================================================

type FaqCategoryId = "ALL" | "FUNDS" | "CLIENT" | "PRICING" | "AI_LEGAL";

interface FaqEntry {
  id: string;
  category: Exclude<FaqCategoryId, "ALL">;
  qFr: string;
  qEn: string;
  aFr: string;
  aEn: string;
}

const FAQ_ENTRIES: readonly FaqEntry[] = [
  {
    id: "faq-custody",
    category: "FUNDS",
    qFr: "Qui détient les fonds lors d'une mission Tango Séquestre ?",
    qEn: "Who holds the funds during a Tango Séquestre engagement?",
    aFr: "Tango n'encaisse et ne détient jamais de fonds pour compte de tiers en son nom propre (Code monétaire et financier, art. L. 523-1). Notre architecture s'appuie sur le cantonnement des fonds auprès d'un prestataire de services de paiement (PSP) agréé dans l'Union européenne, dont l'activation en flux réels s'effectue progressivement auprès des membres de la cohorte pilote au fil de l'enregistrement d'agent PSP auprès de l'ACPR.",
    aEn: "Tango never collects or holds third-party funds in its own name (French Monetary and Financial Code art. L. 523-1). Our architecture relies on segregated safeguarding accounts at an EU-licensed Payment Service Provider (PSP), with live payment activation rolling out progressively to pilot cohort members upon ACPR PSP-agent registration.",
  },
  {
    id: "faq-acompte-30",
    category: "FUNDS",
    qFr: "Comment fonctionne l'acompte de 30 % sur un projet à plusieurs jalons ?",
    qEn: "How does the 30% acompte work across a multi-milestone project?",
    aFr: "En mode Acompte 30 %, le premier versement correspond à 30 % de la valeur totale de l'accord et est alloué aux jalons par ordre d'affichage. Par exemple, sur 12 000 € répartis en 30 / 40 / 30, les 3 600 € initiaux financent intégralement le Jalon 1. Les Jalons 2 (4 800 €) et 3 (3 600 €) font l'objet d'appels de fonds automatiques distincts avant leur démarrage respectif.",
    aEn: "In 30% acompte mode, initial funding equals 30% of total agreement value and allocates sequentially across milestones. On a €12,000 mission split 30 / 40 / 30, the initial €3,600 fully covers Milestone 1. Milestones 2 (€4,800) and 3 (€3,600) trigger automated top-up requests before work starts on each stage.",
  },
  {
    id: "faq-client-guest",
    category: "CLIENT",
    qFr: "Mon client doit-il créer un compte utilisateur pour accepter et régler un jalon ?",
    qEn: "Does my client need to create an account to accept and fund a milestone?",
    aFr: "Non. Votre client accède directement à l'accord via un lien invité sécurisé (/s/[token]), consulte le périmètre et les critères de recette, accepte la version active du contrat, finance chaque jalon par carte ou virement SEPA et valide vos livrables sans création de compte ni mot de passe.",
    aEn: "No. Your client opens a secure scoped guest link (/s/[token]), reviews the scope and binary acceptance criteria, accepts the active agreement version, funds milestones via Card or SEPA, and approves deliverables with zero account registration required.",
  },
  {
    id: "faq-client-trust",
    category: "CLIENT",
    qFr: "Proposer un séquestre risque-t-il de braquer un nouveau client B2B ?",
    qEn: "Will proposing a séquestre make my corporate client feel distrusted?",
    aFr: "C'est l'inverse : lorsqu'une entreprise engage un freelance hors plateforme, sa direction financière redoute de verser un acompte sans garantie de livraison. Tango transforme cet acompte en un jalon structuré sur critères objectifs, avec droit de recours humain et justificatif comptable exportable.",
    aEn: "Quite the opposite: when hiring off-platform independents, corporate finance teams worry about wiring unprotected deposits. Tango frames the acompte as a mutual delivery guarantee tied to binary criteria, human mediation, and exportable accounting records.",
  },
  {
    id: "faq-disputes",
    category: "PRICING",
    qFr: "Que se passe-t-il en cas de désaccord ou de litige sur un livrable ?",
    qEn: "What happens if there is a disagreement or dispute over a deliverable?",
    aFr: "Le client peut d'abord demander des modifications motivées. En cas de blocage persistant, l'ouverture d'un litige gèle la libération ordinaire du jalon concerné, enregistre son état antérieur et transmet le dossier à notre équipe de médiation humaine — aucun arbitrage financier n'est confié à une IA.",
    aEn: "Clients can first submit structured revision requests. If deadlock persists, opening a dispute freezes ordinary milestone release and routes the case to human mediation across 5 documented resolution outcomes—never automated by AI.",
  },
  {
    id: "faq-pricing-tiers",
    category: "PRICING",
    qFr: "Comment les paliers tarifaires (0 €, 4,9 %, 2,9 %, 1,9 % HT) sont-ils appliqués ?",
    qEn: "How do the trust-priced fee tiers (€0, 4.9%, 2.9%, 1.9% excl. VAT) work?",
    aFr: "Tout accord jusqu'à 1 000,00 € HT inclus est gratuit (0 €). Au-delà : 4,9 % HT (min. 9 €) pour une première collaboration (New), 2,9 % HT dès 1 séquestre terminé sans litige avec ce même client (Proven), et 1,9 % HT plafonné à 990 € pour les clients récurrents vérifiés (Trusted). Les frais peuvent être pris en charge par le freelance, le client ou partagés à 50/50.",
    aEn: "Agreements up to and including €1,000.00 excl. VAT are free (€0). Above €1,000: 4.9% (min €9) on a first relationship (New), 2.9% after 1 clean completed séquestre with the same client (Proven), and 1.9% capped at €990 for verified repeat accounts (Trusted). Fees can be borne by the freelancer, the client, or split 50/50.",
  },
  {
    id: "faq-ai-privacy",
    category: "AI_LEGAL",
    qFr: "Mes contrats sont-ils utilisés pour entraîner des modèles d'IA externes ?",
    qEn: "Are uploaded contracts used to train external AI models?",
    aFr: "Jamais. Vos documents contractuels ne sont jamais utilisés pour l'entraînement de modèles tiers. Contract Radar cite exclusivement notre registre juridique français et européen vérifié, et chaque brouillon de relance exige votre relecture et validation explicite avant tout envoi.",
    aEn: "Never. Customer contracts are never used to train third-party models. Contract Radar cites exclusively our curated French and EU legal source registry, and every payment reminder requires your explicit human review and approval before dispatch.",
  },
  {
    id: "faq-einvoicing",
    category: "AI_LEGAL",
    qFr: "Comment Tango s'articule-t-il avec la réforme française de la facturation électronique 2026–2027 ?",
    qEn: "How does Tango align with the 2026–2027 French electronic invoicing mandate?",
    aFr: "Tango génère aujourd'hui des factures proforma et états de jalons synchronisés avec votre séquestre pour faciliter votre facturation habituelle. La connexion native au réseau des Plateformes Agréées (Factur-X / UBL / CII) fait partie de notre feuille de route Tango Pro selon le calendrier réglementaire 2026–2027.",
    aEn: "Tango currently generates milestone proforma invoices synchronized with your séquestre schedule to streamline your accounting workflow. Native Plateforme Agréée connectivity (Factur-X / UBL / CII) is scheduled on our Tango Pro roadmap ahead of the 2026–2027 statutory emission calendar.",
  },
] as const;

export function PublicFaqView({
  locale = "fr",
}: {
  locale?: "fr" | "en";
} = {}) {
  const [uiLocale, setUiLocale] = useState<"fr" | "en">(locale);
  const isFr = uiLocale === "fr";
  const [category, setCategory] = useState<FaqCategoryId>("ALL");
  const [openIds, setOpenIds] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const item of FAQ_ENTRIES) {
      initial[item.id] = true;
    }
    return initial;
  });

  const categories: Array<{
    id: FaqCategoryId;
    labelFr: string;
    labelEn: string;
  }> = [
    { id: "ALL", labelFr: "Toutes (8)", labelEn: "All (8)" },
    { id: "FUNDS", labelFr: "Séquestre & Fonds", labelEn: "Séquestre & Funds" },
    { id: "CLIENT", labelFr: "Expérience Client", labelEn: "Client Experience" },
    { id: "PRICING", labelFr: "Tarifs & Litiges", labelEn: "Pricing & Disputes" },
    { id: "AI_LEGAL", labelFr: "IA, RGPD & Factures", labelEn: "AI, GDPR & Invoices" },
  ];

  const visibleFaqs = FAQ_ENTRIES.filter(
    (f) => category === "ALL" || f.category === category
  );

  const toggleItem = (id: string) => {
    setOpenIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const setAllOpen = (open: boolean) => {
    const next: Record<string, boolean> = {};
    for (const item of FAQ_ENTRIES) {
      next[item.id] = open;
    }
    setOpenIds(next);
  };

  return (
    <PublicShell
      locale={locale}
      currentPath={locale === "fr" ? "/faq" : "/en/faq"}
    >
      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto space-y-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
              {isFr
                ? "Questions Fréquentes · Freelances & Clients"
                : "Frequently Asked Questions · Freelancers & Clients"}
            </span>
            <h1 className="font-editorial text-4xl sm:text-5xl text-[#1F2440]">
              {isFr
                ? "Tout comprendre sur Tango Séquestre"
                : "Everything you need to know about Tango Séquestre"}
            </h1>
          </div>

          <div
            role="group"
            aria-label="FAQ language"
            className="inline-flex border border-[#1F2440]/20 rounded-sm overflow-hidden text-xs font-mono"
          >
            <button
              type="button"
              onClick={() => setUiLocale("fr")}
              className={`px-3 py-1.5 ${
                isFr
                  ? "bg-[#1F2440] text-[#FAF6F0]"
                  : "bg-white text-[#1F2440] hover:bg-[#FAF6F0]"
              }`}
            >
              FR
            </button>
            <button
              type="button"
              onClick={() => setUiLocale("en")}
              className={`px-3 py-1.5 ${
                !isFr
                  ? "bg-[#1F2440] text-[#FAF6F0]"
                  : "bg-white text-[#1F2440] hover:bg-[#FAF6F0]"
              }`}
            >
              EN
            </button>
          </div>
        </div>

        {/* Category Filter Pills + Expand/Collapse Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F2440]/15 pb-4">
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  data-testid={`faq-filter-${cat.id.toLowerCase()}`}
                  onClick={() => setCategory(cat.id)}
                  className={`px-3 py-1.5 text-xs font-mono rounded-sm border transition-colors ${
                    active
                      ? "bg-[#1F2440] text-[#FAF6F0] border-[#1F2440]"
                      : "bg-white text-[#1F2440] border-[#1F2440]/20 hover:border-[#1F2440]"
                  }`}
                >
                  {isFr ? cat.labelFr : cat.labelEn}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-xs font-mono text-[#6B7290]">
            <button
              type="button"
              onClick={() => setAllOpen(true)}
              className="hover:text-[#1F2440] underline underline-offset-2"
            >
              {isFr ? "Tout déplier" : "Expand all"}
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => setAllOpen(false)}
              className="hover:text-[#1F2440] underline underline-offset-2"
            >
              {isFr ? "Tout replier" : "Collapse all"}
            </button>
          </div>
        </div>

        {/* Accordion Items */}
        <div className="space-y-3">
          {visibleFaqs.map((item) => {
            const isOpen = Boolean(openIds[item.id]);
            return (
              <div
                key={item.id}
                className="bg-white border border-[#1F2440]/20 rounded-sm overflow-hidden transition-colors"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggleItem(item.id)}
                  className="w-full p-5 sm:p-6 text-left flex items-start justify-between gap-4 hover:bg-[#FAF6F0]/50 transition-colors"
                >
                  <h2 className="font-editorial text-xl sm:text-2xl text-[#1F2440]">
                    {isFr ? item.qFr : item.qEn}
                  </h2>
                  <span
                    aria-hidden="true"
                    className="font-mono text-lg text-[#E85D3D] shrink-0 mt-0.5"
                  >
                    {isOpen ? "−" : "+"}
                  </span>
                </button>
                {isOpen && (
                  <div className="px-5 sm:px-6 pb-6 pt-1 border-t border-[#1F2440]/10">
                    <p className="text-sm text-[#1F2440]/85 leading-relaxed">
                      {isFr ? item.aFr : item.aEn}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Bottom Help CTA */}
        <div className="bg-[#1F2440] text-[#FAF6F0] p-6 sm:p-8 rounded-sm flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-editorial text-2xl">
              {isFr
                ? "Envie de tester Tango Séquestre par vous-même ?"
                : "Want to explore Tango Séquestre hands-on?"}
            </h3>
            <p className="text-xs text-[#A8ADC4]">
              {isFr
                ? "Lancez un espace Sandbox Mode Test privé en 1 clic ou simulez vos frais."
                : "Launch a private Test Mode Sandbox workspace in 1 click or calculate fees."}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={isFr ? "/sandbox" : "/en/sandbox"}
              className="px-4 py-2 bg-[#E85D3D] hover:bg-[#d14c2d] text-white text-xs font-mono uppercase tracking-wider rounded-sm"
            >
              {isFr ? "Lancer le Sandbox →" : "Launch Sandbox →"}
            </Link>
            <Link
              href={isFr ? "/tarifs" : "/en/pricing"}
              className="px-4 py-2 border border-[#6B7290] hover:border-white text-white text-xs font-mono uppercase tracking-wider rounded-sm"
            >
              {isFr ? "Simulateur de frais" : "Fee calculator"}
            </Link>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
