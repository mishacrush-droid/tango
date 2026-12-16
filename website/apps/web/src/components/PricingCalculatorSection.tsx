"use client";

import React, { useState } from "react";
import {
  calculateProvisionalPricing,
  type FeeBearer,
  type RelationshipTier,
} from "@tango/domain";
import { formatEurCents } from "@tango/ui";

type MilestoneStructureId = "30_40_30" | "50_50" | "40_30_30";

interface MilestoneStructureOption {
  id: MilestoneStructureId;
  label: string;
  subtitleFr: string;
  subtitleEn: string;
  splitsBps: readonly number[];
  milestoneNamesFr: readonly string[];
  milestoneNamesEn: readonly string[];
}

const MILESTONE_STRUCTURES: readonly [
  MilestoneStructureOption,
  ...MilestoneStructureOption[],
] = [
  {
    id: "30_40_30",
    label: "30 / 40 / 30",
    subtitleFr: "Standard · 3 jalons",
    subtitleEn: "Standard · 3 milestones",
    splitsBps: [3000, 4000, 3000],
    milestoneNamesFr: [
      "J1 · Cadrage & Direction (30 %)",
      "J2 · Production principale (40 %)",
      "J3 · Recette & Sources (30 %)",
    ],
    milestoneNamesEn: [
      "M1 · Discovery & Direction (30%)",
      "M2 · Core Production (40%)",
      "M3 · Sign-off & Handover (30%)",
    ],
  },
  {
    id: "50_50",
    label: "50 / 50",
    subtitleFr: "Démarrage & Solde",
    subtitleEn: "Deposit & Final",
    splitsBps: [5000, 5000],
    milestoneNamesFr: [
      "J1 · Ouverture & Prototype (50 %)",
      "J2 · Livraison finale (50 %)",
    ],
    milestoneNamesEn: [
      "M1 · Kickoff & Prototype (50%)",
      "M2 · Final Delivery (50%)",
    ],
  },
  {
    id: "40_30_30",
    label: "40 / 30 / 30",
    subtitleFr: "Amorce renforcée",
    subtitleEn: "Front-loaded start",
    splitsBps: [4000, 3000, 3000],
    milestoneNamesFr: [
      "J1 · Architecture & Socle (40 %)",
      "J2 · Itération fonctionnelle (30 %)",
      "J3 · Mise en conformité (30 %)",
    ],
    milestoneNamesEn: [
      "M1 · Architecture & Core (40%)",
      "M2 · Functional Iteration (30%)",
      "M3 · Final QA & Delivery (30%)",
    ],
  },
] as const;

function computeMilestoneTranches(
  totalCents: number,
  splitsBps: readonly number[],
  initialFundingCents: number
): Array<{
  amountCents: number;
  fundedInitiallyCents: number;
  topUpCents: number;
}> {
  const amounts: number[] = [];
  let allocated = 0;
  for (let i = 0; i < splitsBps.length; i += 1) {
    if (i === splitsBps.length - 1) {
      amounts.push(Math.max(0, totalCents - allocated));
    } else {
      const bps = splitsBps[i] ?? 0;
      const part = Math.round((totalCents * bps) / 10_000);
      amounts.push(part);
      allocated += part;
    }
  }

  let remainingInitial = initialFundingCents;
  return amounts.map((amountCents) => {
    const fundedInitiallyCents = Math.min(amountCents, remainingInitial);
    remainingInitial = Math.max(0, remainingInitial - fundedInitiallyCents);
    return {
      amountCents,
      fundedInitiallyCents,
      topUpCents: amountCents - fundedInitiallyCents,
    };
  });
}

export function PricingCalculatorSection({
  locale = "fr",
}: {
  locale?: "fr" | "en";
}) {
  const isFr = locale === "fr";

  const [amountInput, setAmountInput] = useState<string>("12000");
  const [tier, setTier] = useState<RelationshipTier>("NEW");
  const [fundingMode, setFundingMode] = useState<"ACOMPTE_30" | "FULL_AMOUNT">(
    "ACOMPTE_30"
  );
  const [feeBearer, setFeeBearer] = useState<FeeBearer>("SPLIT_50_50");
  const [milestoneStructure, setMilestoneStructure] =
    useState<MilestoneStructureId>("30_40_30");

  const parsedAmount = Number(amountInput);
  const safeAmountEur =
    amountInput.trim() !== "" && Number.isFinite(parsedAmount) && parsedAmount > 0
      ? Math.min(parsedAmount, 500000)
      : 100;
  const totalAgreementCents = Math.round(safeAmountEur * 100);
  const initialFundingBps = fundingMode === "ACOMPTE_30" ? 3000 : 10000;

  const result = calculateProvisionalPricing({
    totalAgreementCents,
    relationshipTier: tier,
    feeBearer,
    initialFundingBps,
  });

  // Reference comparison against NEW tier to surface relationship trust savings
  const newTierComparison = calculateProvisionalPricing({
    totalAgreementCents,
    relationshipTier: "NEW",
    feeBearer,
    initialFundingBps,
  });
  const trustSavingsCents = Math.max(
    0,
    newTierComparison.estimatedFeeCents - result.estimatedFeeCents
  );

  const selectedStructure =
    MILESTONE_STRUCTURES.find((s) => s.id === milestoneStructure) ??
    MILESTONE_STRUCTURES[0];

  const tranches = computeMilestoneTranches(
    result.totalAgreementCents,
    selectedStructure.splitsBps,
    result.initialFundingPrincipalCents
  );

  const netFreelancerEstimateCents = Math.max(
    0,
    result.totalAgreementCents - result.freelancerFeeShareCents
  );
  const grossClientEstimateCents =
    result.totalAgreementCents + result.clientFeeShareCents;

  // Visual bar ratios
  const totalVisualBase = Math.max(
    1,
    result.totalAgreementCents + result.estimatedFeeCents
  );
  const netPrincipalPct = Math.max(
    80,
    Math.min(
      100,
      ((result.totalAgreementCents - result.freelancerFeeShareCents) /
        totalVisualBase) *
        100
    )
  );
  const freelancerFeePct =
    result.estimatedFeeCents === 0
      ? 0
      : Math.max(
          result.freelancerFeeShareCents > 0 ? 3 : 0,
          (result.freelancerFeeShareCents / totalVisualBase) * 100
        );
  const clientFeePct =
    result.estimatedFeeCents === 0
      ? 0
      : Math.max(
          result.clientFeeShareCents > 0 ? 3 : 0,
          100 - netPrincipalPct - freelancerFeePct
        );

  const initialFundedPct = Math.round(
    (result.initialFundingPrincipalCents / result.totalAgreementCents) * 100
  );

  const applyPreset = (params: {
    eur: number;
    tier: RelationshipTier;
    mode: "ACOMPTE_30" | "FULL_AMOUNT";
    bearer: FeeBearer;
    structure?: MilestoneStructureId;
  }) => {
    setAmountInput(String(params.eur));
    setTier(params.tier);
    setFundingMode(params.mode);
    setFeeBearer(params.bearer);
    if (params.structure) {
      setMilestoneStructure(params.structure);
    }
  };

  const presets: Array<{
    testId: string;
    labelFr: string;
    labelEn: string;
    eur: number;
    tier: RelationshipTier;
    mode: "ACOMPTE_30" | "FULL_AMOUNT";
    bearer: FeeBearer;
    structure: MilestoneStructureId;
  }> = [
    {
      testId: "preset-free-950",
      labelFr: "950 € Audit (Gratuit ≤ 1 000 €)",
      labelEn: "€950 Audit (Free ≤ €1,000)",
      eur: 950,
      tier: "NEW",
      mode: "FULL_AMOUNT",
      bearer: "FREELANCER",
      structure: "50_50",
    },
    {
      testId: "preset-2500-identite",
      labelFr: "2 500 € Identité",
      labelEn: "€2,500 Brand Identity",
      eur: 2500,
      tier: "NEW",
      mode: "ACOMPTE_30",
      bearer: "SPLIT_50_50",
      structure: "50_50",
    },
    {
      testId: "preset-6000-site",
      labelFr: "6 000 € Site & Design",
      labelEn: "€6,000 Web & Design",
      eur: 6000,
      tier: "PROVEN",
      mode: "ACOMPTE_30",
      bearer: "SPLIT_50_50",
      structure: "30_40_30",
    },
    {
      testId: "preset-12k-acompte",
      labelFr: "12 000 € Produit 30/40/30",
      labelEn: "€12,000 Product 30/40/30",
      eur: 12000,
      tier: "NEW",
      mode: "ACOMPTE_30",
      bearer: "SPLIT_50_50",
      structure: "30_40_30",
    },
    {
      testId: "preset-24k-refonte",
      labelFr: "24 000 € Refonte",
      labelEn: "€24,000 Platform Redesign",
      eur: 24000,
      tier: "PROVEN",
      mode: "ACOMPTE_30",
      bearer: "CLIENT",
      structure: "40_30_30",
    },
    {
      testId: "preset-trusted-cap",
      labelFr: "60 000 € Plafond Trusted (990 €)",
      labelEn: "€60,000 Trusted Cap (€990)",
      eur: 60000,
      tier: "TRUSTED",
      mode: "ACOMPTE_30",
      bearer: "CLIENT",
      structure: "30_40_30",
    },
  ];

  return (
    <section
      aria-labelledby="pricing-calculator-heading"
      data-testid="pricing-calculator"
      className="bg-white border border-[#1F2440]/20 p-6 sm:p-8 lg:p-10 rounded-sm shadow-sm"
    >
      {/* Header & Mission Presets */}
      <div className="border-b border-[#1F2440]/15 pb-6 mb-8 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D] block">
              {isFr
                ? "Grille Tarifaire Officielle HT · Simulation Instantanée"
                : "Official Launch Rate Card (excl. VAT) · Instant Breakdown"}
            </span>
            <h2
              id="pricing-calculator-heading"
              className="font-editorial text-3xl sm:text-4xl text-[#1F2440]"
            >
              {isFr
                ? "Simulateur de frais & jalons Tango Séquestre"
                : "Tango Séquestre Fee & Milestone Calculator"}
            </h2>
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#FAF6F0] border border-[#1F2440]/20 rounded-sm text-xs font-mono text-[#1F2440]">
            <span className="w-2 h-2 rounded-full bg-emerald-600" />
            <span>
              {isFr
                ? "Gratuit ≤ 1 000,00 € · Plafonné à 990,00 € HT (Trusted)"
                : "Free ≤ €1,000.00 · Capped at €990.00 excl. VAT (Trusted)"}
            </span>
          </div>
        </div>

        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-[#6B7290] mb-2">
            {isFr
              ? "Scénarios types en 1 clic :"
              : "1-click mission scenarios:"}
          </div>
          <div className="flex flex-wrap gap-2">
            {presets.map((preset) => {
              const isActive =
                amountInput.trim() === String(preset.eur) &&
                tier === preset.tier &&
                fundingMode === preset.mode &&
                feeBearer === preset.bearer;
              return (
                <button
                  key={preset.testId}
                  type="button"
                  data-testid={preset.testId}
                  onClick={() =>
                    applyPreset({
                      eur: preset.eur,
                      tier: preset.tier,
                      mode: preset.mode,
                      bearer: preset.bearer,
                      structure: preset.structure,
                    })
                  }
                  className={`px-3 py-1.5 text-xs font-mono tabular-nums border rounded-sm transition-all ${
                    isActive
                      ? "bg-[#1F2440] text-[#FAF6F0] border-[#1F2440] shadow-sm"
                      : "bg-[#FAF6F0] text-[#1F2440] border-[#1F2440]/25 hover:border-[#1F2440] hover:bg-[#E0D7C9]/40"
                  }`}
                >
                  {isFr ? preset.labelFr : preset.labelEn}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Controls Column */}
        <div className="lg:col-span-6 space-y-6">
          {/* 1. Mission Amount + Slider */}
          <div className="bg-[#FAF6F0] border border-[#1F2440]/15 p-4 sm:p-5 rounded-sm space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="calc-amount-eur"
                className="block text-xs font-mono uppercase tracking-wider text-[#1F2440] font-semibold"
              >
                {isFr
                  ? "1. Montant total de l'accord HT (€)"
                  : "1. Total agreement value (€)"}
              </label>
              {result.isFreeTier && (
                <span className="px-2 py-0.5 bg-emerald-950/10 text-emerald-900 border border-emerald-700/30 text-[11px] font-mono uppercase rounded-sm">
                  {isFr ? "Palier Découverte 0 €" : "€0 Free Tier"}
                </span>
              )}
            </div>

            <div className="relative">
              <input
                id="calc-amount-eur"
                data-testid="calc-amount-input"
                type="number"
                min={10}
                max={500000}
                step={50}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                onBlur={() => {
                  if (
                    amountInput.trim() === "" ||
                    !Number.isFinite(Number(amountInput)) ||
                    Number(amountInput) <= 0
                  ) {
                    setAmountInput("100");
                  } else {
                    setAmountInput(String(Math.min(500000, Number(amountInput))));
                  }
                }}
                placeholder="12000"
                className="w-full px-3.5 py-2.5 pr-12 bg-white border border-[#1F2440]/30 focus:border-[#1F2440] font-mono tabular-nums text-xl font-bold text-[#1F2440] rounded-sm"
              />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 font-mono text-sm text-[#6B7290] pointer-events-none">
                EUR
              </span>
            </div>

            <input
              type="range"
              aria-label={
                isFr
                  ? "Curseur du montant de la mission"
                  : "Mission amount slider"
              }
              min={500}
              max={65000}
              step={250}
              value={Math.min(65000, Math.max(500, safeAmountEur))}
              onChange={(e) => setAmountInput(e.target.value)}
              className="w-full accent-[#E85D3D] cursor-pointer"
            />
            <div className="flex justify-between text-[11px] font-mono tabular-nums text-[#6B7290]">
              <span>{isFr ? "500 €" : "€500"}</span>
              <span>{isFr ? "1 000 € (Gratuit)" : "€1,000 (Free)"}</span>
              <span>{isFr ? "12 000 €" : "€12,000"}</span>
              <span>{isFr ? "65 000 €+" : "€65,000+"}</span>
            </div>
          </div>

          {/* 2. Relationship Trust Tier */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-mono uppercase tracking-wider text-[#1F2440] font-semibold">
                {isFr
                  ? "2. Palier de confiance relationnelle"
                  : "2. Relationship trust tier"}
              </span>
              {trustSavingsCents > 0 && (
                <span className="text-[11px] font-mono tabular-nums text-emerald-800 bg-emerald-950/10 px-2 py-0.5 rounded-sm border border-emerald-700/20">
                  {isFr
                    ? `Économie fidélité : -${formatEurCents(trustSavingsCents, locale)}`
                    : `Trust savings: -${formatEurCents(trustSavingsCents, locale)}`}
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  {
                    id: "NEW",
                    titleFr: "New · 4,9 %",
                    titleEn: "New · 4.9%",
                    subFr: "1er séquestre · min 9 €",
                    subEn: "1st séquestre · min €9",
                    badgeFr: "Nouveau client",
                    badgeEn: "First project",
                  },
                  {
                    id: "PROVEN",
                    titleFr: "Proven · 2,9 %",
                    titleEn: "Proven · 2.9%",
                    subFr: "Dès 1 projet sans litige",
                    subEn: "≥ 1 clean completion",
                    badgeFr: "-41 % sur le taux",
                    badgeEn: "-41% lower rate",
                  },
                  {
                    id: "TRUSTED",
                    titleFr: "Trusted · 1,9 %",
                    titleEn: "Trusted · 1.9%",
                    subFr: "Plafonné à 990 € max",
                    subEn: "Capped at €990 max",
                    badgeFr: "Client récurrent",
                    badgeEn: "Repeat client",
                  },
                ] as const
              ).map((opt) => {
                const selected = tier === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`tier-${opt.id.toLowerCase()}`}
                    aria-pressed={selected}
                    onClick={() => setTier(opt.id)}
                    className={`p-3.5 text-left border rounded-sm transition-all ${
                      selected
                        ? "bg-[#1F2440] text-[#FAF6F0] border-[#1F2440] shadow-sm"
                        : "bg-white text-[#1F2440] border-[#1F2440]/20 hover:border-[#1F2440]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono tabular-nums text-xs font-bold">
                        {isFr ? opt.titleFr : opt.titleEn}
                      </span>
                    </div>
                    <div
                      className={`text-[11px] mt-1 ${
                        selected ? "text-[#F2B880]" : "text-[#6B7290]"
                      }`}
                    >
                      {isFr ? opt.subFr : opt.subEn}
                    </div>
                    <div
                      className={`text-[10px] font-mono uppercase mt-2 pt-1.5 border-t ${
                        selected
                          ? "border-[#6B7290]/40 text-[#A8ADC4]"
                          : "border-[#1F2440]/10 text-[#6B7290]"
                      }`}
                    >
                      {isFr ? opt.badgeFr : opt.badgeEn}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Milestone Split Structure */}
          <div>
            <span className="block text-xs font-mono uppercase tracking-wider text-[#1F2440] font-semibold mb-2">
              {isFr
                ? "3. Architecture des jalons de mission"
                : "3. Mission milestone structure"}
            </span>
            <div className="grid grid-cols-3 gap-2">
              {MILESTONE_STRUCTURES.map((struct) => {
                const active = milestoneStructure === struct.id;
                return (
                  <button
                    key={struct.id}
                    type="button"
                    data-testid={`structure-${struct.id}`}
                    aria-pressed={active}
                    onClick={() => setMilestoneStructure(struct.id)}
                    className={`p-2.5 text-left border rounded-sm transition-colors ${
                      active
                        ? "bg-[#FAF6F0] border-[#E85D3D] ring-1 ring-[#E85D3D]/40 text-[#1F2440]"
                        : "bg-white border-[#1F2440]/20 text-[#1F2440] hover:border-[#1F2440]"
                    }`}
                  >
                    <div className="font-mono tabular-nums text-xs font-bold">
                      {struct.label}
                    </div>
                    <div className="text-[11px] text-[#6B7290] mt-0.5">
                      {isFr ? struct.subtitleFr : struct.subtitleEn}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Funding Mode & Fee Bearer */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <label
                htmlFor="calc-funding-mode"
                className="block text-xs font-mono uppercase tracking-wider text-[#1F2440] font-semibold mb-1.5"
              >
                {isFr ? "4. Provisionnement" : "4. Funding schedule"}
              </label>
              <select
                id="calc-funding-mode"
                data-testid="calc-funding-mode"
                value={fundingMode}
                onChange={(e) =>
                  setFundingMode(
                    e.target.value as "ACOMPTE_30" | "FULL_AMOUNT"
                  )
                }
                className="w-full px-3 py-2.5 bg-white border border-[#1F2440]/30 text-sm text-[#1F2440] rounded-sm"
              >
                <option value="ACOMPTE_30">
                  {isFr
                    ? "Acompte initial 30 % + appels par jalon"
                    : "30% initial acompte + milestone top-ups"}
                </option>
                <option value="FULL_AMOUNT">
                  {isFr
                    ? "Provisionnement intégral (100 %)"
                    : "Full upfront funding (100%)"}
                </option>
              </select>
            </div>

            <div>
              <label
                htmlFor="calc-fee-bearer"
                className="block text-xs font-mono uppercase tracking-wider text-[#1F2440] font-semibold mb-1.5"
              >
                {isFr ? "5. Répartition des frais" : "5. Fee allocation"}
              </label>
              <select
                id="calc-fee-bearer"
                data-testid="calc-fee-bearer"
                value={feeBearer}
                onChange={(e) => setFeeBearer(e.target.value as FeeBearer)}
                className="w-full px-3 py-2.5 bg-white border border-[#1F2440]/30 text-sm text-[#1F2440] rounded-sm"
              >
                <option value="SPLIT_50_50">
                  {isFr ? "Partagé 50 / 50 (Recommandé)" : "50 / 50 Split (Recommended)"}
                </option>
                <option value="FREELANCER">
                  {isFr ? "100 % Freelance" : "100% Freelancer"}
                </option>
                <option value="CLIENT">
                  {isFr ? "100 % Client (« Paiement sécurisé »)" : "100% Client ('Secured payment')"}
                </option>
              </select>
            </div>
          </div>

          {/* Quick Fee-Bearer Toggle Pills */}
          <div className="bg-[#FAF6F0] border border-[#1F2440]/15 p-3.5 rounded-sm space-y-2">
            <div className="text-[11px] font-mono uppercase text-[#6B7290]">
              {isFr
                ? "Aperçu rapide de répartition de la commission :"
                : "Quick fee-allocation preview:"}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  {
                    id: "SPLIT_50_50",
                    labelFr: "50 / 50 Symétrique",
                    labelEn: "50 / 50 Shared",
                  },
                  {
                    id: "FREELANCER",
                    labelFr: "100 % Freelance",
                    labelEn: "100% Freelancer",
                  },
                  {
                    id: "CLIENT",
                    labelFr: "100 % Client",
                    labelEn: "100% Client",
                  },
                ] as const
              ).map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setFeeBearer(b.id)}
                  className={`px-2.5 py-1.5 text-xs font-mono rounded-sm border transition-colors ${
                    feeBearer === b.id
                      ? "bg-[#1F2440] text-[#FAF6F0] border-[#1F2440]"
                      : "bg-white text-[#1F2440] border-[#1F2440]/20 hover:border-[#1F2440]"
                  }`}
                >
                  {isFr ? b.labelFr : b.labelEn}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Live Vault Receipt Column */}
        <div className="lg:col-span-6 bg-[#1F2440] text-[#FAF6F0] p-6 sm:p-7 rounded-sm border border-[#6B7290]/40 flex flex-col justify-between space-y-6">
          <div className="space-y-5">
            {/* Top Principal & Estimated Fee */}
            <div className="flex items-center justify-between border-b border-[#6B7290]/40 pb-3.5">
              <div>
                <span className="text-xs font-mono uppercase text-[#A8ADC4] block">
                  {isFr
                    ? "Sous-total du projet (Principal HT)"
                    : "Project subtotal (Principal)"}
                </span>
                <span className="text-[11px] text-[#A8ADC4]/80">
                  {isFr
                    ? `Architecture ${selectedStructure.label}`
                    : `${selectedStructure.label} milestone split`}
                </span>
              </div>
              <span
                data-testid="calc-total-principal"
                className="font-mono tabular-nums text-2xl font-bold text-white"
              >
                {formatEurCents(result.totalAgreementCents, locale)}
              </span>
            </div>

            <div className="flex items-center justify-between border-b border-[#6B7290]/40 pb-3.5">
              <div>
                <span className="text-xs font-mono uppercase text-[#F2B880] block">
                  {isFr
                    ? "Estimation provisoire des frais Tango (HT)"
                    : "Provisional Tango fee estimate (excl. VAT)"}
                </span>
                <span className="text-[11px] font-mono tabular-nums text-[#A8ADC4]">
                  {result.isFreeTier
                    ? isFr
                      ? "Palier gratuit jusqu'à 1 000,00 € inclus"
                      : "Free tier up to and including €1,000.00"
                    : `${(result.rateBps / 100).toFixed(1)}% (${
                        result.relationshipTier
                      })${
                        result.minimumApplied
                          ? isFr
                            ? " · Minimum 9,00 € appliqué"
                            : " · €9.00 minimum applied"
                          : ""
                      }${
                        result.capApplied
                          ? isFr
                            ? " · Plafond 990,00 € appliqué"
                            : " · €990.00 cap applied"
                          : ""
                      }`}
                </span>
              </div>
              <span
                data-testid="calc-estimated-fee"
                className="font-mono tabular-nums text-2xl font-bold text-[#F2B880]"
              >
                {formatEurCents(result.estimatedFeeCents, locale)}
              </span>
            </div>

            {/* Proportional Visual Bar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono text-[#A8ADC4]">
                <span>
                  {isFr
                    ? "Ratio Net Freelance vs Commission provisoire"
                    : "Net Freelancer Principal vs Provisional Fee"}
                </span>
                <span className="tabular-nums text-[#F2B880]">
                  {result.isFreeTier
                    ? "100% Principal"
                    : `${(
                        100 -
                        (result.estimatedFeeCents / result.totalAgreementCents) *
                          100
                      ).toFixed(1)}% / ${(
                        (result.estimatedFeeCents / result.totalAgreementCents) *
                        100
                      ).toFixed(1)}%`}
                </span>
              </div>
              <div
                className="h-3 w-full rounded-sm overflow-hidden flex bg-[#FAF6F0]/10 border border-[#6B7290]/40"
                aria-hidden="true"
              >
                <div
                  style={{ width: `${netPrincipalPct}%` }}
                  className="bg-emerald-400/85 transition-all duration-300"
                />
                {freelancerFeePct > 0 && (
                  <div
                    style={{ width: `${freelancerFeePct}%` }}
                    className="bg-[#F2B880] transition-all duration-300"
                  />
                )}
                {clientFeePct > 0 && (
                  <div
                    style={{ width: `${clientFeePct}%` }}
                    className="bg-[#E85D3D] transition-all duration-300"
                  />
                )}
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[10px] font-mono text-[#A8ADC4]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400/85" />
                  {isFr ? "Net Freelance" : "Freelancer Net"}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#F2B880]" />
                  {isFr ? "Part Freelance" : "Freelancer Fee"}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#E85D3D]" />
                  {isFr ? "Part Client" : "Client Fee"}
                </span>
              </div>
            </div>

            {/* Bilateral Shares + Net/Gross Receipt */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono tabular-nums">
              <div className="bg-[#FAF6F0]/5 p-3.5 border border-[#6B7290]/30 rounded-sm space-y-1">
                <span className="text-[#A8ADC4] block text-[11px] uppercase">
                  {isFr ? "Côté Freelance (HT)" : "Freelancer Side (excl. VAT)"}
                </span>
                <div className="flex items-baseline justify-between">
                  <span className="text-[#A8ADC4]">
                    {isFr ? "Part frais :" : "Fee share:"}
                  </span>
                  <span
                    data-testid="calc-freelancer-share"
                    className="text-sm font-semibold text-[#F2B880]"
                  >
                    {formatEurCents(result.freelancerFeeShareCents, locale)}
                  </span>
                </div>
                <div className="flex items-baseline justify-between pt-1 border-t border-[#6B7290]/25">
                  <span className="text-emerald-300">
                    {isFr ? "Net estimé :" : "Est. net:"}
                  </span>
                  <span className="text-sm font-bold text-white">
                    {formatEurCents(netFreelancerEstimateCents, locale)}
                  </span>
                </div>
              </div>

              <div className="bg-[#FAF6F0]/5 p-3.5 border border-[#6B7290]/30 rounded-sm space-y-1">
                <span className="text-[#A8ADC4] block text-[11px] uppercase">
                  {isFr ? "Côté Client (HT)" : "Client Side (excl. VAT)"}
                </span>
                <div className="flex items-baseline justify-between">
                  <span className="text-[#A8ADC4]">
                    {isFr ? "Part frais :" : "Fee share:"}
                  </span>
                  <span
                    data-testid="calc-client-share"
                    className="text-sm font-semibold text-[#F2B880]"
                  >
                    {formatEurCents(result.clientFeeShareCents, locale)}
                  </span>
                </div>
                <div className="flex items-baseline justify-between pt-1 border-t border-[#6B7290]/25">
                  <span className="text-[#A8ADC4]">
                    {isFr ? "Total HT :" : "Est. total:"}
                  </span>
                  <span className="text-sm font-bold text-white">
                    {formatEurCents(grossClientEstimateCents, locale)}
                  </span>
                </div>
              </div>
            </div>

            {/* Live Milestone Schedule Breakdown */}
            <div className="bg-[#FAF6F0]/5 border border-[#6B7290]/30 p-3.5 rounded-sm space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-mono uppercase">
                <span className="text-[#F2B880]">
                  {isFr
                    ? `Calendrier des jalons (${initialFundedPct} % financés à l'ouverture)`
                    : `Milestone schedule (${initialFundedPct}% funded at start)`}
                </span>
                <span className="text-[#A8ADC4]">
                  {fundingMode === "ACOMPTE_30"
                    ? isFr
                      ? "Mode Acompte 30 %"
                      : "30% Acompte Mode"
                    : isFr
                      ? "Mode Intégral 100 %"
                      : "100% Upfront Mode"}
                </span>
              </div>

              <div className="space-y-1.5">
                {tranches.map((tranche, idx) => {
                  const fullyFundedAtStart = tranche.topUpCents === 0;
                  const partiallyFundedAtStart =
                    tranche.fundedInitiallyCents > 0 && tranche.topUpCents > 0;
                  const title = isFr
                    ? selectedStructure.milestoneNamesFr[idx]
                    : selectedStructure.milestoneNamesEn[idx];
                  return (
                    <div
                      key={title}
                      className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums py-1.5 px-2.5 bg-[#1F2440]/60 border border-[#6B7290]/25 rounded-sm"
                    >
                      <span className="text-[#FAF6F0]">{title}</span>
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded-sm ${
                            fullyFundedAtStart
                              ? "bg-emerald-950/60 text-emerald-300 border border-emerald-500/30"
                              : partiallyFundedAtStart
                                ? "bg-[#F2B880]/15 text-[#F2B880] border border-[#F2B880]/30"
                                : "bg-[#FAF6F0]/5 text-[#A8ADC4] border border-[#6B7290]/30"
                          }`}
                        >
                          {fullyFundedAtStart
                            ? isFr
                              ? "Couvert au J1"
                              : "Funded Day 1"
                            : partiallyFundedAtStart
                              ? isFr
                                ? `${formatEurCents(tranche.fundedInitiallyCents, locale)} J1 + appel`
                                : `${formatEurCents(tranche.fundedInitiallyCents, locale)} D1 + top-up`
                              : isFr
                                ? "Appel avant jalon"
                                : "Pre-milestone top-up"}
                        </span>
                        <span className="font-bold text-white">
                          {formatEurCents(tranche.amountCents, locale)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Funding Principal Summary */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#A8ADC4]">
                  {fundingMode === "ACOMPTE_30"
                    ? isFr
                      ? "Principal appelé au démarrage (Acompte 30 %)"
                      : "Initial funding principal (30% acompte)"
                    : isFr
                      ? "Principal appelé au démarrage (100 %)"
                      : "Initial funding principal (100%)"}
                </span>
                <span
                  data-testid="calc-initial-principal"
                  className="font-mono tabular-nums font-bold text-[#FAF6F0]"
                >
                  {formatEurCents(result.initialFundingPrincipalCents, locale)}
                </span>
              </div>

              {result.remainingUnfundedPrincipalCents > 0 && (
                <div className="flex items-center justify-between text-xs text-[#A8ADC4]">
                  <span>
                    {isFr
                      ? "Principal restant (appelé avant chaque jalon suivant)"
                      : "Remaining principal (requested before subsequent milestones)"}
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatEurCents(
                      result.remainingUnfundedPrincipalCents,
                      locale
                    )}
                  </span>
                </div>
              )}
            </div>
          </div>

          <p className="text-[11px] text-[#A8ADC4] leading-relaxed border-t border-[#6B7290]/30 pt-3">
            {isFr
              ? "Barème exprimé hors taxes (HT), calculé sur la valeur totale de l'accord quelle que soit la cadence d'appel de fonds (acompte 30 % ou financement intégral). Sur un projet de 12 000 € HT (nouvelle relation 4,9 %), la commission Tango s'élève à 588,00 € HT et l'acompte initial appelle 3 600,00 € de principal."
              : "All fees are quoted excluding applicable VAT, calculated against total agreement value regardless of funding cadence (30% acompte or 100% upfront). On a €12,000 agreement (New relationship at 4.9%), the Tango fee is €588.00 excl. VAT while the 30% acompte calls €3,600.00 in initial milestone principal."}
          </p>
        </div>
      </div>
    </section>
  );
}
