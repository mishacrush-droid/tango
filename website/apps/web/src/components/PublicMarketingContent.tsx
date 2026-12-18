"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  FileSearch,
  GitBranch,
  Lock,
  Scale,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
  Zap,
} from "lucide-react";
import type { LegalSourceEntry } from "@tango/config";
import { formatEurCents, StatusBadge, TangoLoopMark } from "@tango/ui";
import {
  AnimatedCurrency,
  AnimatedSegmentedTabs,
  AnimatePresence,
  BentoHoverCard,
  CopyButton,
  MilestoneStepper,
  motion,
  RevealOnScroll,
  type MilestoneStepItem,
} from "@/components/ui";
import { PublicShell } from "./PublicShell";
import { PricingCalculatorSection } from "./PricingCalculatorSection";
import { PilotSignupForm } from "./PilotSignupForm";

const FALLBACK_LEGAL_SOURCES: readonly LegalSourceEntry[] = [
  {
    id: "FR-CCOM-L441-10",
    titleFr: "Délais de paiement B2B & indemnité forfaitaire de 40 €",
    titleEn: "B2B statutory payment terms & €40 recovery indemnity",
    reference: "Code de commerce, art. L. 441-10 & D. 441-5",
    url: "https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000038414427",
    jurisdiction: "FR",
    effectiveDate: "2019-04-26",
    lastReviewedDate: "2026-09-25",
    reviewRequired: true,
    summaryFr:
      "Plafonne les délais B2B à 60 jours nets (ou 45 jours fin de mois) et fixe l'indemnité forfaitaire de recouvrement à 40 €.",
    summaryEn:
      "Caps B2B payment terms at 60 net days (or 45 days end-of-month) and sets a €40 fixed recovery indemnity.",
  },
  {
    id: "FR-CPI-L131-3",
    titleFr: "Délimitation obligatoire des cessions de droits d'auteur",
    titleEn: "Specificity requirements for copyright assignment",
    reference: "Code de la propriété intellectuelle, art. L. 131-3",
    jurisdiction: "FR",
    url: "https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000032856338",
    effectiveDate: "2016-07-08",
    lastReviewedDate: "2026-09-25",
    reviewRequired: true,
    summaryFr:
      "Chaque droit cédé doit être mentionné distinctement et délimité quant à son étendue, sa destination, son lieu et sa durée.",
    summaryEn:
      "Each assigned right must be listed separately and bounded in scope, purpose, territory, and duration.",
  },
  {
    id: "FR-CCOM-L442-1",
    titleFr: "Déséquilibre significatif dans les contrats commerciaux",
    titleEn: "Significant imbalance in B2B commercial obligations",
    reference: "Code de commerce, art. L. 442-1",
    jurisdiction: "FR",
    url: "https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000038414459",
    effectiveDate: "2019-04-26",
    lastReviewedDate: "2026-09-25",
    reviewRequired: true,
    summaryFr:
      "Sanctionne les clauses créant un déséquilibre manifeste (ex. révisions illimitées sans contrepartie).",
    summaryEn:
      "Prohibits clauses creating a significant imbalance (e.g., unlimited unpaid revisions).",
  },
  {
    id: "EU-AI-ACT-ART50",
    titleFr: "Transparence et supervision humaine des systèmes d'IA",
    titleEn: "Transparency and human oversight for AI systems",
    reference: "Règlement (UE) 2024/1689 (AI Act), art. 50",
    jurisdiction: "EU",
    url: "https://eur-lex.europa.eu/eli/reg/2024/1689/oj",
    effectiveDate: "2026-08-02",
    lastReviewedDate: "2026-09-25",
    reviewRequired: true,
    summaryFr:
      "Impose un étiquetage explicite des contenus assistés par IA et le maintien d'une validation humaine.",
    summaryEn:
      "Requires explicit labeling of AI-assisted drafts and human approval before action.",
  },
];

// ============================================================================
// Interactive Hero Séquestre Flow Visualizer
// ============================================================================

function HeroInteractiveVaultCard({ locale }: { locale: "fr" | "en" }) {
  const isFr = locale === "fr";
  const [selectedIdx, setSelectedIdx] = useState<number>(0);

  const heroMilestones = [
    {
      code: "J1",
      titleFr: "Direction artistique",
      titleEn: "Art Direction",
      pct: "30 %",
      cents: 360_000,
      statusFr: "Financé · Prêt",
      statusEn: "Funded · Active",
      pillClass: "bg-[#10B981]/20 text-[#6EE7B7] border-[#10B981]/40",
      barColor: "bg-[#10B981]",
    },
    {
      code: "J2",
      titleFr: "Design System Figma",
      titleEn: "Figma Design System",
      pct: "40 %",
      cents: 480_000,
      statusFr: "Appel auto avant J2",
      statusEn: "Auto top-up pre-M2",
      pillClass: "bg-[#635BFF]/25 text-[#C7D2FE] border-[#635BFF]/40",
      barColor: "bg-[#635BFF]",
    },
    {
      code: "J3",
      titleFr: "Handoff & Sources",
      titleEn: "Handover & Sources",
      pct: "30 %",
      cents: 360_000,
      statusFr: "Appel auto avant J3",
      statusEn: "Auto top-up pre-M3",
      pillClass: "bg-[#FF9F5A]/20 text-[#FCD34D] border-[#FF9F5A]/40",
      barColor: "bg-[#FF9F5A]",
    },
  ] as const;

  const activeMs = heroMilestones[selectedIdx] ?? heroMilestones[0];

  return (
    <div className="tango-aurora-card p-6 sm:p-7 space-y-5 relative overflow-hidden">
      {/* Top Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <TangoLoopMark variant="dark" withBadge className="w-10 h-10" />
          <div>
            <div className="font-mono text-[11px] uppercase tracking-wider text-[#FFB067]">
              Maison Lumière ↔ Studio Moreau
            </div>
            <div className="font-editorial text-xl text-white">
              12 000,00 € · 30 / 40 / 30
            </div>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#10B981]/20 border border-[#10B981]/40 text-[11px] font-mono font-semibold text-[#6EE7B7]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
          {isFr ? "v1 Scellé" : "v1 Locked"}
        </span>
      </div>

      {/* Animated SVG Money-Flow Conduit (Client -> EU PSP Vault -> Freelancer) */}
      <div className="p-3.5 rounded-2xl bg-white/[0.06] border border-white/10">
        <svg
          viewBox="0 0 360 66"
          className="w-full h-16"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* Animated Flow Lines */}
          <path
            d="M78 33 H142"
            stroke="#FF9F5A"
            strokeWidth="2.5"
            className="tango-flow-dash"
          />
          <path
            d="M218 33 H282"
            stroke="#10B981"
            strokeWidth="2.5"
            className="tango-flow-dash"
          />
          {/* Left Node: Client */}
          <rect
            x="6"
            y="11"
            width="72"
            height="44"
            rx="12"
            fill="rgba(255,255,255,0.08)"
            stroke="rgba(255,159,90,0.45)"
          />
          <text
            x="42"
            y="30"
            textAnchor="middle"
            fill="#FFFDF9"
            fontSize="10"
            fontWeight="700"
            fontFamily="monospace"
          >
            CLIENT
          </text>
          <text
            x="42"
            y="44"
            textAnchor="middle"
            fill="#FFB067"
            fontSize="9"
            fontFamily="monospace"
          >
            CB · SEPA
          </text>

          {/* Center Node: PSP Vault */}
          <rect
            x="142"
            y="7"
            width="76"
            height="52"
            rx="14"
            fill="rgba(99,91,255,0.26)"
            stroke="#818CF8"
            strokeWidth="1.5"
          />
          <text
            x="180"
            y="29"
            textAnchor="middle"
            fill="#FFFDF9"
            fontSize="10"
            fontWeight="700"
            fontFamily="monospace"
          >
            PSP UE
          </text>
          <text
            x="180"
            y="44"
            textAnchor="middle"
            fill="#C7D2FE"
            fontSize="9"
            fontFamily="monospace"
          >
            3 600 € J1
          </text>

          {/* Right Node: Freelancer */}
          <rect
            x="282"
            y="11"
            width="72"
            height="44"
            rx="12"
            fill="rgba(16,185,129,0.16)"
            stroke="rgba(16,185,129,0.5)"
          />
          <text
            x="318"
            y="30"
            textAnchor="middle"
            fill="#FFFDF9"
            fontSize="10"
            fontWeight="700"
            fontFamily="monospace"
          >
            FREELANCE
          </text>
          <text
            x="318"
            y="44"
            textAnchor="middle"
            fill="#6EE7B7"
            fontSize="9"
            fontFamily="monospace"
          >
            {activeMs.code} · {activeMs.pct}
          </text>
        </svg>
      </div>

      {/* Interactive Milestone Selector Cards */}
      <div className="space-y-2">
        {heroMilestones.map((m, idx) => {
          const active = idx === selectedIdx;
          return (
            <button
              key={m.code}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className={`w-full flex items-center justify-between gap-2 p-3 rounded-xl border text-left transition-all font-mono text-xs tabular-nums ${
                active
                  ? "bg-white/[0.13] border-white/35 shadow-sm"
                  : "bg-white/[0.05] border-white/10 hover:bg-white/[0.09]"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-6 h-6 rounded-lg ${m.barColor} text-[#141833] font-bold inline-flex items-center justify-center text-[11px] shrink-0`}
                >
                  {m.code}
                </span>
                <span className="text-white font-medium truncate">
                  {isFr ? m.titleFr : m.titleEn}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`hidden sm:inline-block px-2 py-0.5 rounded-full border text-[10px] ${m.pillClass}`}
                >
                  {isFr ? m.statusFr : m.statusEn}
                </span>
                <span className="font-bold text-white">
                  {formatEurCents(m.cents, locale)}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Milestone Live Readout */}
      <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs font-mono">
        <span className="text-[#C3CAE8]">
          {isFr ? `Tranche ${activeMs.code} sélectionnée` : `Selected ${activeMs.code} tranche`}
        </span>
        <AnimatedCurrency
          cents={activeMs.cents}
          locale={locale}
          className="text-[#6EE7B7] font-bold text-sm"
        />
      </div>
    </div>
  );
}

// ============================================================================
// Interactive Dual-Perspective Studio (Freelancer <-> Guest Client)
// ============================================================================

interface WalkthroughStageData {
  index: number;
  stepTitleFr: string;
  stepTitleEn: string;
  stepSubFr: string;
  stepSubEn: string;
  badge: string;
  securedCents: number;
  releasedCents: number;
  freelancerHeadlineFr: string;
  freelancerHeadlineEn: string;
  freelancerSubFr: string;
  freelancerSubEn: string;
  clientHeadlineFr: string;
  clientHeadlineEn: string;
  clientSubFr: string;
  clientSubEn: string;
  milestones: Array<{
    nameFr: string;
    nameEn: string;
    amountCents: number;
    statusFr: string;
    statusEn: string;
    tone: "emerald" | "amber" | "slate";
  }>;
  journalLines: Array<{
    direction: "DEBIT" | "CREDIT";
    account: string;
    amountCents: number;
  }>;
}

const WALKTHROUGH_STAGES: readonly [
  WalkthroughStageData,
  ...WalkthroughStageData[],
] = [
  {
    index: 0,
    stepTitleFr: "1. Accord v1",
    stepTitleEn: "1. Scope v1",
    stepSubFr: "Scellé SHA-256",
    stepSubEn: "SHA-256 locked",
    badge: "ACCEPTED · v1",
    securedCents: 0,
    releasedCents: 0,
    freelancerHeadlineFr: "Périmètre verrouillé avant le premier coup de crayon",
    freelancerHeadlineEn: "Scope locked before a single hour of work",
    freelancerSubFr:
      "3 jalons objectifs scellés. Tout changement futur générera une v2 soumise au client.",
    freelancerSubEn:
      "3 binary milestones sealed. Any scope change later creates v2 for fresh client consent.",
    clientHeadlineFr: "Validation en 1 clic, sans création de compte",
    clientHeadlineEn: "1-click approval with zero forced signup",
    clientSubFr:
      "Votre client ouvre son lien privé /s/[token], vérifie les livrables et valide la v1.",
    clientSubEn:
      "Your buyer opens /s/[token], reviews clear deliverables, and approves v1 in seconds.",
    milestones: [
      {
        nameFr: "J1 · Direction artistique (30 %)",
        nameEn: "M1 · Art Direction (30%)",
        amountCents: 360_000,
        statusFr: "Appel acompte 3 600 €",
        statusEn: "Awaiting €3,600 acompte",
        tone: "amber",
      },
      {
        nameFr: "J2 · Design System (40 %)",
        nameEn: "M2 · Design System (40%)",
        amountCents: 480_000,
        statusFr: "Planifié",
        statusEn: "Scheduled",
        tone: "slate",
      },
      {
        nameFr: "J3 · Sources finales (30 %)",
        nameEn: "M3 · Final Sources (30%)",
        amountCents: 360_000,
        statusFr: "Planifié",
        statusEn: "Scheduled",
        tone: "slate",
      },
    ],
    journalLines: [],
  },
  {
    index: 1,
    stepTitleFr: "2. Acompte financé",
    stepTitleEn: "2. Acompte Funded",
    stepSubFr: "3 600 € sécurisés",
    stepSubEn: "€3,600 ring-fenced",
    badge: "FUNDED · J1",
    securedCents: 360_000,
    releasedCents: 0,
    freelancerHeadlineFr: "Feu vert : vous démarrez sur fonds 100 % vérifiés",
    freelancerHeadlineEn: "Green light: work begins on 100% verified funds",
    freelancerSubFr:
      "Le Jalon 1 est intégralement financé par carte ou SEPA ; le dépôt de livrable s'active.",
    freelancerSubEn:
      "Milestone 1 is fully funded via Card or SEPA, unlocking deliverable handover.",
    clientHeadlineFr: "Votre acompte est affecté au Jalon 1, jamais à découvert",
    clientHeadlineEn: "Your deposit stays ring-fenced to Milestone 1",
    clientSubFr:
      "Les fonds restent cantonnés jusqu'à la livraison conforme du jalon ou médiation humaine.",
    clientSubEn:
      "Funds remain safeguarded until compliant delivery or human dispute resolution.",
    milestones: [
      {
        nameFr: "J1 · Direction artistique (30 %)",
        nameEn: "M1 · Art Direction (30%)",
        amountCents: 360_000,
        statusFr: "100 % Financé · Actif",
        statusEn: "100% Funded · Active",
        tone: "emerald",
      },
      {
        nameFr: "J2 · Design System (40 %)",
        nameEn: "M2 · Design System (40%)",
        amountCents: 480_000,
        statusFr: "Recharge auto pré-J2",
        statusEn: "Auto top-up pre-M2",
        tone: "slate",
      },
      {
        nameFr: "J3 · Sources finales (30 %)",
        nameEn: "M3 · Final Sources (30%)",
        amountCents: 360_000,
        statusFr: "Recharge auto pré-J3",
        statusEn: "Auto top-up pre-M3",
        tone: "slate",
      },
    ],
    journalLines: [
      {
        direction: "DEBIT",
        account: "PSP_SAFEGUARDED_FUNDS",
        amountCents: 360_000,
      },
      {
        direction: "CREDIT",
        account: "SEQUESTRE_OBLIGATION",
        amountCents: 360_000,
      },
    ],
  },
  {
    index: 2,
    stepTitleFr: "3. Livrable soumis",
    stepTitleEn: "3. Deliverable Sent",
    stepSubFr: "Preuves jointes",
    stepSubEn: "Checklist matched",
    badge: "IN_REVIEW · J1",
    securedCents: 360_000,
    releasedCents: 0,
    freelancerHeadlineFr: "Preuves horodatées face à chaque critère convenu",
    freelancerHeadlineEn: "Timestamped files matched to every agreed criterion",
    freelancerSubFr:
      "Zéro flou artistique : fichiers scannés et liens Figma rattachés à la checklist.",
    freelancerSubEn:
      "Zero ambiguity: scanned files and Figma links attached directly to the checklist.",
    clientHeadlineFr: "Revue claire : approuver ou demander un ajustement précis",
    clientHeadlineEn: "Clear review: approve or request specific revisions",
    clientSubFr:
      "Consultez chaque preuve face aux critères initiaux avant de débloquer le jalon.",
    clientSubEn:
      "Inspect every deliverable against the agreed criteria before releasing funds.",
    milestones: [
      {
        nameFr: "J1 · Direction artistique (30 %)",
        nameEn: "M1 · Art Direction (30%)",
        amountCents: 360_000,
        statusFr: "En revue client",
        statusEn: "In client review",
        tone: "amber",
      },
      {
        nameFr: "J2 · Design System (40 %)",
        nameEn: "M2 · Design System (40%)",
        amountCents: 480_000,
        statusFr: "Après J1",
        statusEn: "Next up",
        tone: "slate",
      },
      {
        nameFr: "J3 · Sources finales (30 %)",
        nameEn: "M3 · Final Sources (30%)",
        amountCents: 360_000,
        statusFr: "Planifié",
        statusEn: "Scheduled",
        tone: "slate",
      },
    ],
    journalLines: [],
  },
  {
    index: 3,
    stepTitleFr: "4. Fonds libérés",
    stepTitleEn: "4. Funds Released",
    stepSubFr: "J1 payé + appel J2",
    stepSubEn: "M1 paid + M2 call",
    badge: "RELEASED · J1",
    securedCents: 0,
    releasedCents: 360_000,
    freelancerHeadlineFr: "3 600 € libérés et appel automatique lancé pour le Jalon 2",
    freelancerHeadlineEn: "€3,600 released and Milestone 2 top-up automatically triggered",
    freelancerSubFr:
      "Zéro relance manuelle : la validation client déclenche le paiement et prépare la suite.",
    freelancerSubEn:
      "Zero awkward chasing: client sign-off triggers payout and queues the next tranche.",
    clientHeadlineFr: "Justificatif comptable prêt et passage fluide au Jalon 2",
    clientHeadlineEn: "Accounting receipt exported and smooth transition to Milestone 2",
    clientSubFr:
      "Synthèse horodatée téléchargeable pour votre comptabilité en un clic.",
    clientSubEn:
      "Timestamped receipt ready for Finance download in one click.",
    milestones: [
      {
        nameFr: "J1 · Direction artistique (30 %)",
        nameEn: "M1 · Art Direction (30%)",
        amountCents: 360_000,
        statusFr: "Libéré · 3 600 €",
        statusEn: "Released · €3,600",
        tone: "emerald",
      },
      {
        nameFr: "J2 · Design System (40 %)",
        nameEn: "M2 · Design System (40%)",
        amountCents: 480_000,
        statusFr: "Appel 4 800 € ouvert",
        statusEn: "€4,800 call open",
        tone: "amber",
      },
      {
        nameFr: "J3 · Sources finales (30 %)",
        nameEn: "M3 · Final Sources (30%)",
        amountCents: 360_000,
        statusFr: "Planifié",
        statusEn: "Scheduled",
        tone: "slate",
      },
    ],
    journalLines: [
      {
        direction: "DEBIT",
        account: "SEQUESTRE_OBLIGATION",
        amountCents: 360_000,
      },
      {
        direction: "CREDIT",
        account: "PSP_SAFEGUARDED_FUNDS",
        amountCents: 360_000,
      },
    ],
  },
] as const;

function InteractiveSequestreWalkthrough({ locale }: { locale: "fr" | "en" }) {
  const isFr = locale === "fr";
  const [activeStage, setActiveStage] = useState<number>(1);
  const [perspective, setPerspective] = useState<"freelancer" | "client">(
    "freelancer"
  );
  const [showLedger, setShowLedger] = useState<boolean>(false);

  const stage = WALKTHROUGH_STAGES[activeStage] ?? WALKTHROUGH_STAGES[0];
  const stepperItems: MilestoneStepItem[] = WALKTHROUGH_STAGES.map((s, idx) => ({
    id: `walkthrough-step-${idx}`,
    label: isFr ? s.stepTitleFr : s.stepTitleEn,
    sublabel: isFr ? s.stepSubFr : s.stepSubEn,
    status:
      idx < activeStage
        ? "completed"
        : idx === activeStage
          ? "current"
          : "upcoming",
  }));

  return (
    <div
      data-testid="interactive-sequestre-walkthrough"
      className="tango-bento-card overflow-hidden"
    >
      {/* Top Bar */}
      <div className="p-6 sm:p-8 border-b border-[#141833]/10 space-y-5 bg-gradient-to-b from-[#FFFDF9] to-[#FFF7EE]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#635BFF]">
              {isFr ? "Parcours Interactif" : "Interactive Studio"}
            </span>
            <h3 className="font-editorial text-2xl sm:text-3xl text-[#141833]">
              {isFr
                ? "Un même accord, deux expériences limpides"
                : "One agreement, two effortless experiences"}
            </h3>
          </div>

          <AnimatedSegmentedTabs
            layoutId="walkthrough-perspective-pill"
            value={perspective}
            onChange={(next) => setPerspective(next)}
            options={[
              {
                id: "freelancer",
                label: isFr ? "Vue Freelance" : "Freelancer View",
              },
              {
                id: "client",
                label: isFr ? "Vue Client Invité" : "Guest Client View",
              },
            ]}
          />
        </div>

        <MilestoneStepper
          steps={stepperItems}
          size="sm"
          onStepClick={(idx) => setActiveStage(idx)}
          ariaLabel={isFr ? "Étapes du séquestre" : "Escrow stages"}
        />
      </div>

      {/* Split Workspace + Aurora Vault */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-7 p-6 sm:p-8 space-y-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${activeStage}-${perspective}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`px-3 py-1 rounded-full text-xs font-mono font-semibold ${
                    perspective === "freelancer"
                      ? "bg-[#635BFF]/12 text-[#4338CA]"
                      : "bg-[#FF5436]/12 text-[#C23014]"
                  }`}
                >
                  {perspective === "freelancer"
                    ? "Studio Moreau Design"
                    : "Maison Lumière SAS (/s/token)"}
                </span>
                <CopyButton
                  value="sha256:8f4d9c40e12b9b71c8044e39d10a21a7"
                  locale={locale}
                  size="xs"
                  variant="subtle"
                  label="SHA-256"
                />
              </div>

              <h4 className="font-editorial text-2xl sm:text-3xl text-[#141833]">
                {perspective === "freelancer"
                  ? isFr
                    ? stage.freelancerHeadlineFr
                    : stage.freelancerHeadlineEn
                  : isFr
                    ? stage.clientHeadlineFr
                    : stage.clientHeadlineEn}
              </h4>
              <p className="text-sm text-[#5E6687] leading-relaxed">
                {perspective === "freelancer"
                  ? isFr
                    ? stage.freelancerSubFr
                    : stage.freelancerSubEn
                  : isFr
                    ? stage.clientSubFr
                    : stage.clientSubEn}
              </p>
            </motion.div>
          </AnimatePresence>

          <div className="space-y-2">
            {stage.milestones.map((m) => {
              const pillStyle =
                m.tone === "emerald"
                  ? "bg-[#10B981]/15 text-[#065F46] border-[#10B981]/35"
                  : m.tone === "amber"
                    ? "bg-[#FF9F5A]/25 text-[#9A3412] border-[#FF9F5A]/45"
                    : "bg-[#141833]/[0.05] text-[#5E6687] border-[#141833]/10";
              return (
                <div
                  key={m.nameEn}
                  className="flex flex-wrap items-center justify-between gap-2 p-3.5 bg-[#FFFDF9] border border-[#141833]/10 rounded-xl text-xs font-mono tabular-nums"
                >
                  <span className="font-semibold text-[#141833]">
                    {isFr ? m.nameFr : m.nameEn}
                  </span>
                  <div className="flex items-center gap-2.5">
                    <span className="text-[#5E6687]">
                      {formatEurCents(m.amountCents, locale)}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 border rounded-full text-[11px] font-medium ${pillStyle}`}
                    >
                      {isFr ? m.statusFr : m.statusEn}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              disabled={activeStage === 0}
              onClick={() => setActiveStage((p) => Math.max(0, p - 1))}
              className="px-4 py-2 text-xs font-mono border border-[#141833]/15 disabled:opacity-35 hover:border-[#141833]/40 rounded-full"
            >
              ← {isFr ? "Précédent" : "Previous"}
            </button>
            <span className="text-xs font-mono text-[#5E6687]">
              {activeStage + 1} / {WALKTHROUGH_STAGES.length}
            </span>
            <button
              type="button"
              disabled={activeStage === WALKTHROUGH_STAGES.length - 1}
              onClick={() =>
                setActiveStage((p) =>
                  Math.min(WALKTHROUGH_STAGES.length - 1, p + 1)
                )
              }
              className="px-4 py-2 text-xs font-mono bg-[#141833] text-[#FFFDF9] disabled:opacity-35 hover:bg-[#FF5436] rounded-full"
            >
              {isFr ? "Suivant" : "Next"} →
            </button>
          </div>
        </div>

        {/* Right Aurora Balance Summary + Optional Accounting Proof Drawer */}
        <div className="lg:col-span-5 tango-aurora-section p-6 sm:p-8 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs uppercase tracking-wider text-[#FFB067]">
                {stage.badge}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#10B981]/20 border border-[#10B981]/35 text-[#6EE7B7] text-[11px] font-mono">
                {isFr ? "✓ Équilibré" : "✓ Balanced"}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 font-mono">
              <div className="p-4 rounded-2xl bg-white/[0.07] border border-white/10">
                <div className="text-[11px] uppercase text-[#A5AED0]">
                  {isFr ? "Cantonné" : "Safeguarded"}
                </div>
                <AnimatedCurrency
                  cents={stage.securedCents}
                  locale={locale}
                  className="text-xl font-bold text-[#FFB067] block mt-1"
                />
              </div>
              <div className="p-4 rounded-2xl bg-white/[0.07] border border-white/10">
                <div className="text-[11px] uppercase text-[#A5AED0]">
                  {isFr ? "Libéré" : "Released"}
                </div>
                <AnimatedCurrency
                  cents={stage.releasedCents}
                  locale={locale}
                  className="text-xl font-bold text-[#6EE7B7] block mt-1"
                />
              </div>
            </div>

            {/* Optional Technical Accounting Proof Drawer */}
            <div className="rounded-2xl bg-white/[0.05] border border-white/10 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowLedger((s) => !s)}
                className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-mono text-[#C3CAE8] hover:text-white"
              >
                <span>
                  {isFr
                    ? "Preuve comptable partie double"
                    : "Double-entry ledger proof"}
                </span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${
                    showLedger ? "rotate-180" : ""
                  }`}
                />
              </button>
              {showLedger && (
                <div className="px-4 pb-3.5 pt-1 border-t border-white/10 space-y-1.5 font-mono text-[11px]">
                  {stage.journalLines.length === 0 ? (
                    <p className="text-[#A5AED0]">
                      {isFr
                        ? "Aucune écriture avant confirmation webhook PSP."
                        : "Zero journal entries prior to signed PSP webhook."}
                    </p>
                  ) : (
                    stage.journalLines.map((line) => (
                      <div
                        key={`${line.direction}-${line.account}`}
                        className="flex items-center justify-between gap-2 py-1"
                      >
                        <span
                          className={
                            line.direction === "DEBIT"
                              ? "text-[#FFB067]"
                              : "text-[#6EE7B7]"
                          }
                        >
                          {line.direction} · {line.account}
                        </span>
                        <span className="text-white font-bold">
                          {formatEurCents(line.amountCents, locale)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          <Link
            href={isFr ? "/sandbox" : "/en/sandbox"}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-mono uppercase tracking-wider text-white transition-colors"
          >
            <span>
              {isFr ? "Tester en direct dans le Sandbox" : "Try live in Sandbox"}
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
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
    ? "Je vous propose Tango Séquestre pour cette mission : l'acompte de 30 % est affecté au Jalon 1 sans création de compte requise, et chaque jalon n'est libéré qu'à votre validation."
    : "Let's use Tango Séquestre for this project: the 30% deposit is ring-fenced to Milestone 1 with no signup needed on your side, and funds release milestone by milestone upon your approval.";

  return (
    <PublicShell locale={locale} currentPath={isFr ? "/" : "/en"}>
      {/* 1. Kinetic Hero */}
      <section className="tango-pearl-mesh border-b border-[#141833]/10 py-14 sm:py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <RevealOnScroll className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#635BFF]/25 shadow-sm text-xs font-mono font-medium text-[#141833]">
              <span className="w-2 h-2 rounded-full bg-[#FF5436]" />
              <span>
                {isFr
                  ? "Séquestre B2B par jalons · La confiance se danse à deux"
                  : "B2B Milestone Escrow · Trust takes two"}
              </span>
            </div>

            <h1 className="font-editorial text-4xl sm:text-6xl leading-[1.06] tracking-tight text-[#141833]">
              {isFr ? (
                <>
                  Sécurisez l&apos;acompte.{" "}
                  <span className="bg-gradient-to-r from-[#FF5436] via-[#E03518] to-[#635BFF] bg-clip-text text-transparent">
                    Soyez payé à chaque jalon.
                  </span>
                </>
              ) : (
                <>
                  Secure the deposit.{" "}
                  <span className="bg-gradient-to-r from-[#FF5436] via-[#E03518] to-[#635BFF] bg-clip-text text-transparent">
                    Get paid every milestone.
                  </span>
                </>
              )}
            </h1>

            <p className="text-base sm:text-lg text-[#5E6687] max-w-xl leading-relaxed">
              {isFr
                ? "Transformez l'acompte français de 30 % en protection mutuelle : fonds vérifiés avant de travailler, validation client en 1 clic sans compte."
                : "Turn the customary French 30% acompte into mutual protection: verified funds before you start, 1-click guest approval for your client."}
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <Link
                href={isFr ? "/pilote" : "/en/pilot"}
                data-testid="hero-join-pilot"
                className="tango-btn-press tango-btn-coral inline-flex items-center gap-2 px-6 py-3.5 font-semibold text-sm !rounded-full"
              >
                <span>{isFr ? "Rejoindre le pilote" : "Join the pilot"}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href={isFr ? "/sandbox" : "/en/sandbox"}
                data-testid="hero-explore-demo"
                className="tango-btn-press inline-flex items-center gap-2 px-6 py-3.5 bg-[#141833] hover:bg-[#1E2554] text-[#FFFDF9] font-semibold text-sm rounded-full shadow-sm"
              >
                <Sparkles className="w-4 h-4 text-[#FFB067]" />
                <span>
                  {isFr ? "Tester le Sandbox" : "Try Interactive Sandbox"}
                </span>
              </Link>
            </div>

            {/* Compact Trust Pills */}
            <div className="flex flex-wrap items-center gap-3 pt-2 text-xs font-mono text-[#5E6687]">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 border border-[#141833]/10">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
                {isFr ? "0 € / mois" : "€0 / month"}
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 border border-[#141833]/10">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#635BFF]" />
                {isFr ? "4,9 % HT / jalon" : "4.9% HT / milestone"}
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 border border-[#141833]/10">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#FF5436]" />
                {isFr ? "Outils IA inclus" : "AI tools included"}
              </span>
            </div>
          </RevealOnScroll>

          <RevealOnScroll delay={0.08} className="lg:col-span-5">
            <HeroInteractiveVaultCard locale={locale} />
          </RevealOnScroll>
        </div>
      </section>

      {/* 2. Compact Visual Metric Strip */}
      <section className="tango-aurora-section py-8 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              stat: "82 %",
              bar: "w-4/5 bg-[#FF5436]",
              labelFr: "des entreprises FR touchées par les retards",
              labelEn: "of French businesses hit by late payments",
            },
            {
              stat: "42 j",
              bar: "w-3/5 bg-[#FF9F5A]",
              labelFr: "de retard moyen subi par les indépendants",
              labelEn: "average payment delay for independents",
            },
            {
              stat: "4,9 % HT",
              bar: "w-1/2 bg-[#635BFF]",
              labelFr: "taux fixe par jalon, acquis à la libération",
              labelEn: "flat milestone fee, earned on release",
            },
            {
              stat: "0 € / mois",
              bar: "w-full bg-[#10B981]",
              labelFr: "zéro abonnement, Copilote IA inclus",
              labelEn: "zero subscription, AI Copilot included",
            },
          ].map((item) => (
            <div
              key={item.stat}
              className="p-4 rounded-2xl bg-white/[0.06] border border-white/10 space-y-2"
            >
              <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-white">
                {item.stat}
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div className={`h-full rounded-full ${item.bar}`} />
              </div>
              <p className="text-xs text-[#C3CAE8] leading-snug">
                {isFr ? item.labelFr : item.labelEn}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. 5-Tile Asymmetric Bento Grid (Visual UI Miniatures instead of text walls) */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 border-b border-[#141833]/10">
        <div className="max-w-7xl mx-auto space-y-10">
          <RevealOnScroll className="max-w-2xl space-y-2">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#FF5436]">
              {isFr ? "Pourquoi Tango change tout" : "Why Tango Changes the Game"}
            </span>
            <h2 className="font-editorial text-3xl sm:text-5xl text-[#141833]">
              {isFr
                ? "Toute la protection d'un grand compte, en deux minutes."
                : "Enterprise-grade payment certainty in two minutes."}
            </h2>
          </RevealOnScroll>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            {/* Tile 1 (7 cols, Aurora): 30% Acompte + Auto Milestone Top-Ups */}
            <BentoHoverCard dark className="md:col-span-7 p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#10B981]/20 text-[#6EE7B7] text-[11px] font-mono">
                  <Zap className="w-3.5 h-3.5" />
                  {isFr ? "Acompte 30 % intelligent" : "Smart 30% Acompte"}
                </span>
                <h3 className="font-editorial text-2xl sm:text-3xl text-white">
                  {isFr
                    ? "Plus jamais les 70 % finaux livrés à découvert"
                    : "Never deliver the final 70% unprotected again"}
                </h3>
                <p className="text-sm text-[#C3CAE8]">
                  {isFr
                    ? "L'acompte couvre le Jalon 1 ; Tango appelle automatiquement chaque jalon suivant avant son démarrage."
                    : "Your 30% deposit covers Milestone 1; Tango automatically calls each next tranche before work begins."}
                </p>
              </div>

              {/* Visual 3-Tranche Animated Bar */}
              <div className="p-4 rounded-2xl bg-white/[0.07] border border-white/10 space-y-3 font-mono text-xs">
                <div className="grid grid-cols-3 gap-2">
                  <div className="p-2.5 rounded-xl bg-[#10B981]/20 border border-[#10B981]/40">
                    <div className="text-[10px] text-[#6EE7B7]">J1 · 30 %</div>
                    <div className="font-bold text-white mt-0.5">3 600 €</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#635BFF]/25 border border-[#635BFF]/40">
                    <div className="text-[10px] text-[#C7D2FE]">J2 · 40 %</div>
                    <div className="font-bold text-white mt-0.5">4 800 €</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#FF9F5A]/20 border border-[#FF9F5A]/40">
                    <div className="text-[10px] text-[#FCD34D]">J3 · 30 %</div>
                    <div className="font-bold text-white mt-0.5">3 600 €</div>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#6EE7B7]">
                  <span>✓ {isFr ? "100 % financé avant chaque remise" : "100% funded before handover"}</span>
                  <span>CB · SEPA</span>
                </div>
              </div>
            </BentoHoverCard>

            {/* Tile 2 (5 cols, Warm Pearl): Frictionless Guest Client Portal + 1-Click Pitch */}
            <BentoHoverCard className="md:col-span-5 p-6 sm:p-7 flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FF5436]/12 text-[#D9381A] text-[11px] font-mono font-semibold">
                  <Users className="w-3.5 h-3.5" />
                  {isFr ? "Zéro compte client requis" : "Zero Client Signup"}
                </span>
                <h3 className="font-editorial text-2xl text-[#141833]">
                  {isFr
                    ? "Un lien invité que les DAF adorent"
                    : "A guest link corporate buyers welcome"}
                </h3>
                <p className="text-sm text-[#5E6687]">
                  {isFr
                    ? "Validation en 2 minutes sur /s/[token] avec garantie de remboursement et reçu comptable."
                    : "2-minute sign-off at /s/[token] with a clear delivery guarantee and Finance receipt."}
                </p>
              </div>

              {/* Miniature Browser Bar + Ready-to-Paste Pitch */}
              <div className="p-3.5 rounded-2xl bg-[#FFF6ED] border border-[#FF5436]/20 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#141833]">
                    {isFr ? "Phrase prête pour vos devis" : "1-click proposal wording"}
                  </span>
                  <CopyButton
                    value={clientPitchSnippet}
                    locale={locale}
                    size="xs"
                    variant="coral"
                  />
                </div>
                <p className="text-xs text-[#5E6687] italic line-clamp-2">
                  « {clientPitchSnippet} »
                </p>
              </div>
            </BentoHoverCard>

            {/* Tile 3 (4 cols): SHA-256 Scope Versioning v1 -> v2 */}
            <BentoHoverCard className="md:col-span-4 p-6 flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#635BFF]/12 text-[#4338CA] text-[11px] font-mono font-semibold">
                  <GitBranch className="w-3.5 h-3.5" />
                  SHA-256 v1 → v2
                </span>
                <h3 className="font-editorial text-2xl text-[#141833]">
                  {isFr ? "Fini le hors-périmètre gratuit" : "End unpaid scope creep"}
                </h3>
              </div>
              <div className="p-3.5 rounded-xl bg-[#141833]/[0.04] border border-[#141833]/10 space-y-2 font-mono text-xs">
                <div className="flex items-center justify-between text-[#5E6687]">
                  <span>v1 · 6 écrans</span>
                  <span className="line-through">10 800 €</span>
                </div>
                <div className="flex items-center justify-between text-[#141833] font-bold">
                  <span className="text-[#635BFF]">v2 · + Mobile</span>
                  <span className="text-[#059669]">12 000 € ✓</span>
                </div>
              </div>
            </BentoHoverCard>

            {/* Tile 4 (4 cols): Copilot Contract Radar Included */}
            <BentoHoverCard className="md:col-span-4 p-6 flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FF9F5A]/25 text-[#9A3412] text-[11px] font-mono font-semibold">
                  <FileSearch className="w-3.5 h-3.5" />
                  {isFr ? "Copilot IA inclus" : "AI Copilot Included"}
                </span>
                <h3 className="font-editorial text-2xl text-[#141833]">
                  {isFr ? "Contract Radar & Relances" : "Contract Radar & Reminders"}
                </h3>
              </div>
              <div className="space-y-1.5 font-mono text-[11px]">
                <div className="px-3 py-2 rounded-xl bg-[#FF5436]/10 border border-[#FF5436]/25 text-[#B91C1C] flex items-center justify-between">
                  <span>{isFr ? "⚠ Délai 90 j (> 60 j max)" : "⚠ 90d term (> 60d cap)"}</span>
                  <span className="font-bold">L.441-10</span>
                </div>
                <div className="px-3 py-2 rounded-xl bg-[#FF9F5A]/20 border border-[#FF9F5A]/35 text-[#9A3412] flex items-center justify-between">
                  <span>{isFr ? "⚠ Cession PI globale" : "⚠ Broad IP clause"}</span>
                  <span className="font-bold">L.131-3</span>
                </div>
              </div>
            </BentoHoverCard>

            {/* Tile 5 (4 cols): EU PSP Safeguarding & 100% Human Mediation */}
            <BentoHoverCard className="md:col-span-4 p-6 flex flex-col justify-between gap-5 bg-gradient-to-br from-[#ECFDF5] to-[#FFFDF9]">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#10B981]/18 text-[#065F46] text-[11px] font-mono font-semibold">
                  <Scale className="w-3.5 h-3.5" />
                  {isFr ? "Cantonnement & Humain" : "Safeguarded & Human"}
                </span>
                <h3 className="font-editorial text-2xl text-[#141833]">
                  {isFr ? "Fonds cantonnés, 0 arbitrage IA" : "Segregated funds, 0 AI rulings"}
                </h3>
              </div>
              <div className="p-3.5 rounded-xl bg-white border border-[#10B981]/25 flex items-center justify-between font-mono text-xs">
                <span className="text-[#065F46] font-semibold">
                  {isFr ? "PSP agréé ACPR (UE)" : "EU-licensed PSP"}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#10B981]/15 text-[#065F46] text-[10px]">
                  CMF L.523-1
                </span>
              </div>
            </BentoHoverCard>
          </div>
        </div>
      </section>

      {/* 4. Interactive Dual-Perspective Studio */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 border-b border-[#141833]/10 bg-[#FAF7F2]">
        <div className="max-w-7xl mx-auto">
          <RevealOnScroll>
            <InteractiveSequestreWalkthrough locale={locale} />
          </RevealOnScroll>
        </div>
      </section>

      {/* 5. Tactile Pricing Calculator */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 border-b border-[#141833]/10">
        <div className="max-w-7xl mx-auto">
          <RevealOnScroll>
            <PricingCalculatorSection locale={locale} />
          </RevealOnScroll>
        </div>
      </section>

      {/* 6. Pilot Conversion */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 tango-pearl-mesh">
        <div className="max-w-4xl mx-auto">
          <RevealOnScroll>
            <PilotSignupForm locale={locale} defaultSource="homepage" />
          </RevealOnScroll>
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
  const steps = [
    {
      num: "01",
      color: "bg-[#635BFF]",
      titleFr: "Accord v1 scellé",
      titleEn: "Sealed v1 Agreement",
      descFr: "Budget, jalons 30/40/30 et checklist binaire verrouillés en SHA-256.",
      descEn: "Budget, 30/40/30 splits, and binary checklist sealed with SHA-256.",
    },
    {
      num: "02",
      color: "bg-[#FF5436]",
      titleFr: "Lien invité /s/[token]",
      titleEn: "Guest Link /s/[token]",
      descFr: "Votre client accepte en 1 clic sans créer de compte ni mot de passe.",
      descEn: "Your client accepts in 1 click without creating an account.",
    },
    {
      num: "03",
      color: "bg-[#FF9F5A]",
      titleFr: "Acompte 30 % ou 100 %",
      titleEn: "30% Acompte or 100%",
      descFr: "Le Jalon 1 est financé dès le départ ; recharges auto avant J2 et J3.",
      descEn: "Milestone 1 funded upfront; automated top-ups before M2 and M3.",
    },
    {
      num: "04",
      color: "bg-[#10B981]",
      titleFr: "Preuves & Checklist",
      titleEn: "Evidence Handover",
      descFr: "Fichiers scannés et URLs rattachés aux critères uniquement sur jalon financé.",
      descEn: "Scanned files and links attached once the milestone is 100% funded.",
    },
    {
      num: "05",
      color: "bg-[#141833]",
      titleFr: "Libération immédiate",
      titleEn: "Balanced Release",
      descFr: "L'approbation client libère les fonds et génère le reçu comptable.",
      descEn: "Client approval releases funds and generates an accounting receipt.",
    },
    {
      num: "06",
      color: "bg-[#635BFF]",
      titleFr: "Médiation 100 % humaine",
      titleEn: "Human-Only Mediation",
      descFr: "En cas de blocage, gel du jalon et arbitrage humain documenté (0 IA).",
      descEn: "If disputed, funds freeze for documented human review (zero AI).",
    },
  ];

  return (
    <PublicShell locale={locale} currentPath={isFr ? "/produit" : "/en/product"}>
      <section className="py-14 sm:py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-14">
        <RevealOnScroll className="max-w-3xl space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF5436]/12 text-[#D9381A] font-mono text-xs font-semibold uppercase">
            {isFr ? "Cycle en 6 étapes" : "6-Step Workflow"}
          </span>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#141833]">
            {isFr
              ? "Conçu à parts égales pour le freelance et son client."
              : "Designed equally for the freelancer and the funding client."}
          </h1>
        </RevealOnScroll>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {steps.map((item) => (
            <BentoHoverCard key={item.num} className="p-6 space-y-3">
              <div className="flex items-center justify-between">
                <span
                  className={`w-8 h-8 rounded-xl ${item.color} text-white font-mono text-xs font-bold inline-flex items-center justify-center`}
                >
                  {item.num}
                </span>
                <span className="h-px flex-1 ml-3 bg-[#141833]/10" />
              </div>
              <h2 className="font-editorial text-2xl text-[#141833]">
                {isFr ? item.titleFr : item.titleEn}
              </h2>
              <p className="text-sm text-[#5E6687] leading-relaxed">
                {isFr ? item.descFr : item.descEn}
              </p>
            </BentoHoverCard>
          ))}
        </div>

        <InteractiveSequestreWalkthrough locale={locale} />

        {/* Visual Two-Sided Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <BentoHoverCard className="p-7 space-y-4">
            <StatusBadge
              label={isFr ? "Côté Freelance" : "For Freelancers"}
              tone="info"
            />
            <h2 className="font-editorial text-2xl sm:text-3xl text-[#141833]">
              {isFr ? "Travaillez sur fonds vérifiés" : "Work on verified funds"}
            </h2>
            <ul className="space-y-2.5 text-sm text-[#5E6687]">
              {[
                isFr
                  ? "Acompte 30 % + recharges auto avant chaque jalon"
                  : "30% acompte + auto top-ups before every milestone",
                isFr
                  ? "Verrouillage 100 % financé avant remise des fichiers"
                  : "100% funded gate before official file handover",
                isFr
                  ? "Contract Radar & brouillons de relance inclus"
                  : "Contract Radar & human-approved reminder drafts included",
              ].map((line) => (
                <li key={line} className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </BentoHoverCard>

          <BentoHoverCard dark className="p-7 space-y-4">
            <StatusBadge
              label={isFr ? "Côté Client" : "For Clients"}
              tone="success"
            />
            <h2 className="font-editorial text-2xl sm:text-3xl text-white">
              {isFr
                ? "Payez uniquement ce qui est livré"
                : "Release funds only when delivered"}
            </h2>
            <ul className="space-y-2.5 text-sm text-[#C3CAE8]">
              {[
                isFr
                  ? "Portail invité /s/[token] bilingue FR/EN sans mot de passe"
                  : "Passwordless bilingual FR/EN guest portal (/s/[token])",
                isFr
                  ? "Tout avenant crée une v2 soumise à votre accord"
                  : "Every scope edit creates v2 requiring fresh sign-off",
                isFr
                  ? "Garantie de remboursement et justificatif comptable PDF/JSON"
                  : "Structured refund path and downloadable accounting records",
              ].map((line) => (
                <li key={line} className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#6EE7B7] shrink-0" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </BentoHoverCard>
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
    <PublicShell locale={locale} currentPath={isFr ? "/tarifs" : "/en/pricing"}>
      <section className="py-14 sm:py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-12">
        <RevealOnScroll className="max-w-3xl space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#635BFF]/12 text-[#4338CA] font-mono text-xs font-semibold uppercase">
            {isFr ? "Tarif Unique · Zéro Abonnement" : "Flat Pricing · Zero Subscription"}
          </span>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#141833]">
            {isFr
              ? "4,9 % HT par jalon. 0 € par mois."
              : "4.9% excl. VAT per milestone. €0 per month."}
          </h1>
          <p className="text-base text-[#5E6687]">
            {isFr
              ? "Acquise uniquement à la libération du jalon, répartie librement (50/50, freelance ou client), avec tous les outils IA inclus."
              : "Earned strictly on milestone release, split flexibly (50/50, freelancer, or client), with all AI workflow tools included."}
          </p>
        </RevealOnScroll>

        {/* 4 Visual Pill Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              tier: isFr ? "Abonnement" : "Subscription",
              rate: isFr ? "0 € / mois" : "€0 / mo",
              tag: isFr ? "Zéro frais fixe" : "Zero fixed cost",
              desc: isFr
                ? "Créez vos clients et brouillons d'accords librement."
                : "Create clients and draft agreements with zero monthly fee.",
              dark: false,
            },
            {
              tier: isFr ? "Commission Séquestre" : "Escrow Fee",
              rate: "4,9 % HT",
              tag: isFr ? "Min. 9 € HT / jalon · +TVA 20 %" : "Min €9 HT / milestone · +20% VAT",
              desc: isFr
                ? "Facturée au prorata et acquise uniquement au déblocage."
                : "Billed pro-rata and earned strictly upon release.",
              dark: true,
            },
            {
              tier: isFr ? "Copilote IA" : "AI Copilot",
              rate: isFr ? "Inclus" : "Included",
              tag: isFr ? "Sans option payante" : "No paid add-on",
              desc: isFr
                ? "Contract Radar, brief → jalons et brouillons de relance."
                : "Contract Radar, scope drafting, and reminder drafts.",
              dark: false,
            },
            {
              tier: isFr ? "Remboursement" : "Refund Rule",
              rate: "100 %",
              tag: isFr ? "Hors frais PSP réels" : "Minus actual PSP cost",
              desc: isFr
                ? "Tango restitue l'intégralité de sa commission non acquise."
                : "Tango returns 100% of its unearned commission on refund.",
              dark: false,
            },
          ].map((card) => (
            <BentoHoverCard
              key={card.tier}
              dark={card.dark}
              className="p-6 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div
                  className={`font-mono text-xs uppercase ${
                    card.dark ? "text-[#FFB067]" : "text-[#635BFF]"
                  }`}
                >
                  {card.tier}
                </div>
                <div className="font-mono tabular-nums text-3xl font-bold">
                  {card.rate}
                </div>
                <p
                  className={`text-xs leading-relaxed ${
                    card.dark ? "text-[#C3CAE8]" : "text-[#5E6687]"
                  }`}
                >
                  {card.desc}
                </p>
              </div>
              <div
                className={`pt-2.5 border-t text-[11px] font-mono ${
                  card.dark
                    ? "border-white/15 text-[#6EE7B7]"
                    : "border-[#141833]/10 text-[#FF5436]"
                }`}
              >
                {card.tag}
              </div>
            </BentoHoverCard>
          ))}
        </div>

        <PricingCalculatorSection locale={locale} />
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
      code: "01",
      icon: Lock,
      titleFr: "Accès Invité Haché",
      titleEn: "Hashed Guest Tokens",
      statusFr: "SHA-256 + Poivre",
      statusEn: "SHA-256 + Pepper",
      detailFr:
        "Jetons hachés en base, en-têtes CSP stricts (default-src 'self', HSTS) et zéro carte ou IBAN stocké chez Tango.",
      detailEn:
        "Peppered SHA-256 token hashes, strict CSP/HSTS headers, and zero raw card or IBAN data stored by Tango.",
    },
    {
      code: "02",
      icon: Wallet,
      titleFr: "Cantonnement PSP UE",
      titleEn: "EU PSP Safeguarding",
      statusFr: "CMF art. L. 523-1",
      statusEn: "CMF art. L. 523-1",
      detailFr:
        "Tango ne détient jamais vos fonds : cantonnement ségrégué auprès d'un établissement de paiement agréé dans l'UE.",
      detailEn:
        "Tango never holds your money: segregated safeguarding via an EU-licensed payment institution.",
    },
    {
      code: "03",
      icon: ShieldCheck,
      titleFr: "Partie Double Immuable",
      titleEn: "Double-Entry Ledger",
      statusFr: "Débits = Crédits",
      statusEn: "Debits = Credits",
      detailFr:
        "Écritures immuables au centime près déclenchées par webhooks HMAC signés et rapprochées quotidiennement.",
      detailEn:
        "Immutable integer-cent journals triggered by signed HMAC webhooks and independently reconciled.",
    },
    {
      code: "04",
      icon: Scale,
      titleFr: "Supervision Humaine",
      titleEn: "Human Authority",
      statusFr: "WebAuthn MFA",
      statusEn: "WebAuthn MFA",
      detailFr:
        "Zéro décision financière prise par IA. Double contrôle Maker/Checker, MFA fort et coupe-circuit d'urgence.",
      detailEn:
        "Zero AI authority over money or disputes. Maker/Checker dual control, WebAuthn MFA, and emergency stop.",
    },
  ] as const;

  const activeLayer = defenseLayers[selectedLayer] ?? defenseLayers[0];

  return (
    <PublicShell
      locale={locale}
      currentPath={isFr ? "/securite" : "/en/security"}
    >
      <section className="py-14 sm:py-20 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto space-y-12">
        <RevealOnScroll className="max-w-3xl space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#10B981]/15 text-[#065F46] font-mono text-xs font-semibold uppercase">
            {isFr ? "Sécurité & Conformité UE" : "Security & EU Compliance"}
          </span>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#141833]">
            {isFr
              ? "Quatre couches de défense entre l'acompte et la libération."
              : "Four defense layers from initial deposit to payout."}
          </h1>
        </RevealOnScroll>

        {/* Interactive 4-Layer Visual Shield */}
        <div
          data-testid="security-architecture-diagram"
          className="tango-aurora-card p-6 sm:p-8 space-y-6"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {defenseLayers.map((layer, idx) => {
              const selected = idx === selectedLayer;
              const Icon = layer.icon;
              return (
                <button
                  key={layer.code}
                  type="button"
                  onClick={() => setSelectedLayer(idx)}
                  className={`p-4 text-left rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                    selected
                      ? "bg-[#FFFDF9] text-[#141833] border-white shadow-lg"
                      : "bg-white/[0.06] text-white border-white/12 hover:bg-white/[0.11]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`w-8 h-8 rounded-xl inline-flex items-center justify-center ${
                        selected
                          ? "bg-[#FF5436] text-white"
                          : "bg-white/10 text-[#FFB067]"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="font-mono text-xs opacity-65">
                      {layer.code}
                    </span>
                  </div>
                  <div>
                    <div className="font-editorial text-xl">
                      {isFr ? layer.titleFr : layer.titleEn}
                    </div>
                    <div
                      className={`font-mono text-[11px] mt-1 ${
                        selected ? "text-[#635BFF]" : "text-[#6EE7B7]"
                      }`}
                    >
                      {isFr ? layer.statusFr : layer.statusEn}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="p-5 rounded-2xl bg-white/[0.07] border border-white/12 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="font-mono text-xs uppercase text-[#FFB067]">
                {activeLayer.code} ·{" "}
                {isFr ? activeLayer.titleFr : activeLayer.titleEn}
              </div>
              <p className="text-sm text-[#FFFDF9]/90 leading-relaxed">
                {isFr ? activeLayer.detailFr : activeLayer.detailEn}
              </p>
            </div>
            <span className="shrink-0 px-3 py-1.5 rounded-full bg-[#10B981]/20 border border-[#10B981]/35 text-[#6EE7B7] font-mono text-xs">
              TLS 1.3 · Paris (UE)
            </span>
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
      <section className="py-14 sm:py-20 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto space-y-10">
        <RevealOnScroll className="space-y-3 max-w-2xl">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF5436]/12 text-[#D9381A] font-mono text-xs font-semibold uppercase">
            {isFr ? "Cohorte Pilote" : "Pilot Cohort"}
          </span>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#141833]">
            {isFr
              ? "Sécurisez vos prochaines missions en avant-première."
              : "Protect your next client projects with early pilot access."}
          </h1>
        </RevealOnScroll>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              tagFr: "Onboarding 30 min",
              tagEn: "30-min Setup",
              descFr: "Calibrage de vos jalons types avec l'équipe fondatrice.",
              descEn: "Tailor your milestone templates directly with the founders.",
            },
            {
              tagFr: "0 € d'engagement",
              tagEn: "€0 Commitment",
              descFr: "Inscription gratuite, ouverture prioritaire par vagues.",
              descEn: "Free application, priority wave onboarding.",
            },
            {
              tagFr: "Sandbox immédiat",
              tagEn: "Instant Sandbox",
              descFr: "Testez l'espace Freelance et Client Invité dès maintenant.",
              descEn: "Try the Freelancer & Guest Client flows right away.",
            },
          ].map((b) => (
            <BentoHoverCard key={b.tagEn} className="p-5 space-y-1.5">
              <div className="font-mono text-xs uppercase text-[#635BFF] font-semibold">
                {isFr ? b.tagFr : b.tagEn}
              </div>
              <p className="text-xs text-[#5E6687] leading-relaxed">
                {isFr ? b.descFr : b.descEn}
              </p>
            </BentoHoverCard>
          ))}
        </div>

        <PilotSignupForm locale={locale} defaultSource="pilot-page" />
      </section>
    </PublicShell>
  );
}

// ============================================================================
// 6. PublicResourcesView (/ressources and /en/resources)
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
      <section className="py-14 sm:py-20 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto space-y-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#635BFF]/12 text-[#4338CA] font-mono text-xs font-semibold uppercase">
              {isFr ? "Guides & Droit B2B" : "Guides & B2B Statutes"}
            </span>
            <h1 className="font-editorial text-4xl sm:text-5xl text-[#141833]">
              {isFr
                ? "Acompte, critères binaires & délais légaux."
                : "Deposits, binary acceptance & statutory payment caps."}
            </h1>
          </div>

          <AnimatedSegmentedTabs
            layoutId="resources-lang-pill"
            value={uiLocale}
            onChange={(next) => setUiLocale(next)}
            options={[
              { id: "fr", label: "FR" },
              { id: "en", label: "EN" },
            ]}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              badge: "01 · Acompte 30 %",
              titleFr: "Protéger aussi les 70 % restants",
              titleEn: "Protecting the remaining 70%",
              bodyFr:
                "Sur 12 000 €, l'acompte de 3 600 € couvre J1. Les recharges automatiques sécurisent J2 et J3 avant livraison.",
              bodyEn:
                "On €12,000, the €3,600 deposit covers M1. Auto top-ups secure M2 and M3 before handover.",
            },
            {
              badge: "02 · L. 442-1 C. com.",
              titleFr: "Écrire des critères binaires",
              titleEn: "Writing binary criteria",
              bodyFr:
                "Remplacez « à satisfaction » par des livrables mesurables : nombre d'écrans, formats et cycles de retours.",
              bodyEn:
                "Replace 'to satisfaction' with verifiable deliverables: screen count, formats, and revision rounds.",
            },
            {
              badge: "03 · L. 441-10 & CPI",
              titleFr: "Plafond 60 jours & cession PI",
              titleEn: "60-day cap & IP boundaries",
              bodyFr:
                "Délai B2B plafonné à 60 j nets (ou 45 j fin de mois) et délimitation explicite des droits cédés.",
              bodyEn:
                "60-day net B2B payment cap and explicit scope, territory, and duration for IP transfers.",
            },
          ].map((g) => (
            <BentoHoverCard key={g.badge} className="p-6 space-y-2.5">
              <span className="font-mono text-xs font-semibold text-[#FF5436]">
                {g.badge}
              </span>
              <h2 className="font-editorial text-2xl text-[#141833]">
                {isFr ? g.titleFr : g.titleEn}
              </h2>
              <p className="text-sm text-[#5E6687] leading-relaxed">
                {isFr ? g.bodyFr : g.bodyEn}
              </p>
            </BentoHoverCard>
          ))}
        </div>

        {/* Legal Registry */}
        <div className="tango-aurora-card p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-editorial text-2xl sm:text-3xl text-white">
              {isFr
                ? "Référentiel juridique vérifié (France & UE)"
                : "Verified Legal Source Registry (France & EU)"}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {(["ALL", "FR", "EU"] as const).map((jur) => (
                <button
                  key={jur}
                  type="button"
                  onClick={() => setJurisdictionFilter(jur)}
                  className={`px-3 py-1.5 text-xs font-mono rounded-full transition-colors ${
                    jurisdictionFilter === jur
                      ? "bg-[#FF5436] text-white"
                      : "bg-white/10 text-[#C3CAE8] hover:text-white"
                  }`}
                >
                  {jur === "ALL" ? (isFr ? "Toutes" : "All") : jur}
                </button>
              ))}
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isFr ? "Rechercher..." : "Filter..."}
                aria-label={isFr ? "Filtrer les textes" : "Filter statutes"}
                className="px-3.5 py-1.5 bg-white/10 border border-white/15 text-xs font-mono text-white placeholder:text-[#A5AED0] rounded-full"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredSources.map((src) => (
              <div
                key={src.id}
                className="p-5 rounded-2xl bg-white/[0.06] border border-white/12 flex flex-col justify-between gap-3 text-xs"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[#FFB067] font-semibold">
                      {src.reference}
                    </span>
                    <CopyButton
                      value={`${src.reference} — ${src.url}`}
                      locale={uiLocale}
                      size="xs"
                      variant="navy"
                    />
                  </div>
                  <div className="font-editorial text-xl text-white">
                    {isFr ? src.titleFr : src.titleEn}
                  </div>
                  <p className="text-[#C3CAE8] leading-relaxed">
                    {isFr ? src.summaryFr : src.summaryEn}
                  </p>
                </div>
                <a
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-[11px] text-[#6EE7B7] hover:underline"
                >
                  {src.jurisdiction === "EU" ? "EUR-Lex ↗" : "Légifrance ↗"}
                </a>
              </div>
            ))}
          </div>
        </div>
      </section>
    </PublicShell>
  );
}

// ============================================================================
// 7. PublicFaqView (/faq and /en/faq)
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
    qFr: "Qui détient les fonds pendant la mission ?",
    qEn: "Who holds the funds during a project?",
    aFr: "Tango n'encaisse jamais de fonds en son nom propre (CMF art. L. 523-1). Les fonds sont cantonnés auprès d'un établissement de paiement (PSP) agréé dans l'UE au fil de l'ouverture de la cohorte pilote.",
    aEn: "Tango never holds funds on its own balance sheet (CMF art. L. 523-1). Funds sit in segregated safeguarding accounts at an EU-licensed PSP as pilot waves roll out.",
  },
  {
    id: "faq-acompte-30",
    category: "FUNDS",
    qFr: "Comment fonctionne l'acompte de 30 % sur 3 jalons ?",
    qEn: "How does the 30% acompte work across 3 milestones?",
    aFr: "Sur 12 000 € en 30/40/30, les 3 600 € initiaux financent le Jalon 1. Tango déclenche ensuite automatiquement les appels de fonds des Jalons 2 (4 800 €) et 3 (3 600 €) avant leur démarrage.",
    aEn: "On a €12,000 project split 30/40/30, the initial €3,600 funds Milestone 1. Tango automatically requests top-ups for Milestones 2 (€4,800) and 3 (€3,600) before each begins.",
  },
  {
    id: "faq-client-guest",
    category: "CLIENT",
    qFr: "Mon client doit-il créer un compte Tango ?",
    qEn: "Does my client have to create a Tango account?",
    aFr: "Non. Il ouvre un lien invité sécurisé (/s/[token]), accepte la version v1, règle par CB ou SEPA et valide vos livrables sans mot de passe.",
    aEn: "No. Your client opens a secure guest link (/s/[token]), accepts v1, funds via Card or SEPA, and approves deliverables password-free.",
  },
  {
    id: "faq-pricing-tiers",
    category: "PRICING",
    qFr: "Quel est le tarif exact de Tango Séquestre ?",
    qEn: "What is Tango Séquestre's exact fee?",
    aFr: "0 €/mois d'abonnement et 4,9 % HT par jalon (min. 9 € HT / jalon, sans plafond) + TVA 20 %, répartis librement (50/50, freelance ou client) et acquis uniquement à la libération.",
    aEn: "€0/month subscription and a flat 4.9% excl. VAT per milestone (min €9 HT / milestone, uncapped) + 20% VAT, split flexibly and earned strictly upon release.",
  },
  {
    id: "faq-refund-fees",
    category: "PRICING",
    qFr: "Que se passe-t-il en cas de litige ou de remboursement ?",
    qEn: "What happens on a dispute or refund?",
    aFr: "En cas de litige, le jalon est gelé pour médiation 100 % humaine. En cas de remboursement, Tango restitue 100 % de sa commission non acquise (hors frais PSP réels non remboursables).",
    aEn: "Disputed milestones freeze for 100% human mediation. On refund, Tango returns 100% of its unearned commission (minus actual non-refundable PSP fees).",
  },
  {
    id: "faq-ai-privacy",
    category: "AI_LEGAL",
    qFr: "Mes contrats entraînent-ils des modèles d'IA ?",
    qEn: "Are my contracts used to train AI models?",
    aFr: "Jamais. Contract Radar est purement consultatif et cite uniquement notre référentiel légal FR/UE ; aucune relance n'est envoyée sans votre validation humaine.",
    aEn: "Never. Contract Radar is strictly advisory using our verified FR/EU legal registry, and reminders require your explicit approval before sending.",
  },
];

export function PublicFaqView({
  locale = "fr",
}: {
  locale?: "fr" | "en";
} = {}) {
  const [uiLocale, setUiLocale] = useState<"fr" | "en">(locale);
  const isFr = uiLocale === "fr";
  const [category, setCategory] = useState<FaqCategoryId>("ALL");
  const [openIds, setOpenIds] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(FAQ_ENTRIES.map((i) => [i.id, true]))
  );

  const categories: Array<{
    id: FaqCategoryId;
    labelFr: string;
    labelEn: string;
  }> = [
    { id: "ALL", labelFr: "Toutes", labelEn: "All" },
    { id: "FUNDS", labelFr: "Fonds", labelEn: "Funds" },
    { id: "CLIENT", labelFr: "Client", labelEn: "Client" },
    { id: "PRICING", labelFr: "Tarifs", labelEn: "Pricing" },
    { id: "AI_LEGAL", labelFr: "IA & RGPD", labelEn: "AI & GDPR" },
  ];

  const visibleFaqs = FAQ_ENTRIES.filter(
    (f) => category === "ALL" || f.category === category
  );

  return (
    <PublicShell
      locale={locale}
      currentPath={locale === "fr" ? "/faq" : "/en/faq"}
    >
      <section className="py-14 sm:py-20 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#141833]">
            {isFr ? "Questions fréquentes" : "Frequently Asked Questions"}
          </h1>
          <AnimatedSegmentedTabs
            layoutId="faq-lang-pill"
            value={uiLocale}
            onChange={(next) => setUiLocale(next)}
            options={[
              { id: "fr", label: "FR" },
              { id: "en", label: "EN" },
            ]}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                data-testid={`faq-filter-${cat.id.toLowerCase()}`}
                onClick={() => setCategory(cat.id)}
                className={`px-3.5 py-1.5 text-xs font-mono rounded-full border transition-all ${
                  active
                    ? "bg-[#141833] text-[#FFFDF9] border-[#141833]"
                    : "bg-white text-[#141833] border-[#141833]/15 hover:border-[#635BFF]/50"
                }`}
              >
                {isFr ? cat.labelFr : cat.labelEn}
              </button>
            );
          })}
        </div>

        <div className="space-y-3">
          {visibleFaqs.map((item) => {
            const isOpen = Boolean(openIds[item.id]);
            return (
              <div key={item.id} className="tango-bento-card overflow-hidden">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() =>
                    setOpenIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                  }
                  className="w-full p-5 text-left flex items-center justify-between gap-4 hover:bg-[#141833]/[0.02]"
                >
                  <h2 className="font-editorial text-xl sm:text-2xl text-[#141833]">
                    {isFr ? item.qFr : item.qEn}
                  </h2>
                  <ChevronDown
                    className={`w-5 h-5 text-[#FF5436] shrink-0 transition-transform duration-200 ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <div className="px-5 pb-5 pt-1 border-t border-[#141833]/10 text-sm text-[#5E6687] leading-relaxed">
                        {isFr ? item.aFr : item.aEn}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </section>
    </PublicShell>
  );
}
