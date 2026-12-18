"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Sparkles, ShieldCheck, Layers } from "lucide-react";
import {
  calculateMinimumMilestonePrincipalCents,
  calculateProvisionalPricing,
  FLAT_RATE_BPS,
  type FeeBearer,
} from "@tango/domain";
import { formatEurCents } from "@tango/ui";
import {
  AnimatedCurrency,
  AnimatedSegmentedTabs,
  motion,
} from "@/components/ui/MotionPrimitives";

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
    subtitleFr: "3 jalons standard",
    subtitleEn: "Standard 3 milestones",
    splitsBps: [3000, 4000, 3000],
    milestoneNamesFr: [
      "J1 · Cadrage (30 %)",
      "J2 · Production (40 %)",
      "J3 · Livraison (30 %)",
    ],
    milestoneNamesEn: [
      "M1 · Discovery (30%)",
      "M2 · Production (40%)",
      "M3 · Handover (30%)",
    ],
  },
  {
    id: "50_50",
    label: "50 / 50",
    subtitleFr: "Ouverture & Solde",
    subtitleEn: "Kickoff & Final",
    splitsBps: [5000, 5000],
    milestoneNamesFr: ["J1 · Démarrage (50 %)", "J2 · Finalisation (50 %)"],
    milestoneNamesEn: ["M1 · Kickoff (50%)", "M2 · Final Delivery (50%)"],
  },
  {
    id: "40_30_30",
    label: "40 / 30 / 30",
    subtitleFr: "Amorce renforcée",
    subtitleEn: "Front-loaded start",
    splitsBps: [4000, 3000, 3000],
    milestoneNamesFr: [
      "J1 · Socle (40 %)",
      "J2 · Itération (30 %)",
      "J3 · Recette (30 %)",
    ],
    milestoneNamesEn: [
      "M1 · Core Setup (40%)",
      "M2 · Iteration (30%)",
      "M3 · Final QA (30%)",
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
      : 50;
  const totalAgreementCents = Math.max(100, Math.round(safeAmountEur * 100));
  const initialFundingBps = fundingMode === "ACOMPTE_30" ? 3000 : 10000;

  const selectedStructure =
    MILESTONE_STRUCTURES.find((s) => s.id === milestoneStructure) ??
    MILESTONE_STRUCTURES[0];

  const initialPrincipalPreviewCents = Math.round(
    (totalAgreementCents * initialFundingBps) / 10_000
  );
  const tranches = computeMilestoneTranches(
    totalAgreementCents,
    selectedStructure.splitsBps,
    initialPrincipalPreviewCents
  );

  const result = calculateProvisionalPricing({
    totalAgreementCents,
    milestoneAmountsCents: tranches.map((t) => t.amountCents),
    feeBearer,
    initialFundingBps,
  });

  const minMilestoneRequiredCents =
    calculateMinimumMilestonePrincipalCents(feeBearer);
  const hasBelowMinMilestone = result.tranches.some(
    (t) => t.netFreelancerPayoutCents <= 0
  );

  const netFreelancerEstimateCents = Math.max(0, result.netFreelancerTotalCents);
  const grossClientEstimateTtcCents = result.grossClientTotalTtcCents;
  const effectiveRatePct =
    (result.estimatedFeeHtCents / result.totalAgreementCents) * 100;

  const totalVisualBase = Math.max(
    1,
    result.totalAgreementCents + result.estimatedFeeTtcCents
  );
  const netPrincipalPct = Math.max(
    65,
    Math.min(100, (netFreelancerEstimateCents / totalVisualBase) * 100)
  );
  const freelancerFeePct =
    result.freelancerFeeShareTtcCents === 0
      ? 0
      : Math.max(
          3,
          (result.freelancerFeeShareTtcCents / totalVisualBase) * 100
        );
  const clientFeePct =
    result.clientFeeShareTtcCents === 0
      ? 0
      : Math.max(3, 100 - netPrincipalPct - freelancerFeePct);

  const initialFundedPct = Math.round(
    (result.initialFundingPrincipalCents / result.totalAgreementCents) * 100
  );

  const applyPreset = (params: {
    eur: number;
    mode: "ACOMPTE_30" | "FULL_AMOUNT";
    bearer: FeeBearer;
    structure?: MilestoneStructureId;
  }) => {
    setAmountInput(String(params.eur));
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
    mode: "ACOMPTE_30" | "FULL_AMOUNT";
    bearer: FeeBearer;
    structure: MilestoneStructureId;
  }> = [
    {
      testId: "preset-min-300",
      labelFr: "300 € Mini",
      labelEn: "€300 Small",
      eur: 300,
      mode: "FULL_AMOUNT",
      bearer: "CLIENT",
      structure: "50_50",
    },
    {
      testId: "preset-1000-audit",
      labelFr: "1 000 € Audit",
      labelEn: "€1,000 Audit",
      eur: 1000,
      mode: "FULL_AMOUNT",
      bearer: "SPLIT_50_50",
      structure: "50_50",
    },
    {
      testId: "preset-2500-identite",
      labelFr: "2 500 € Identité",
      labelEn: "€2,500 Brand",
      eur: 2500,
      mode: "FULL_AMOUNT",
      bearer: "SPLIT_50_50",
      structure: "50_50",
    },
    {
      testId: "preset-12k-acompte",
      labelFr: "12 000 € · 30/40/30",
      labelEn: "€12,000 · 30/40/30",
      eur: 12000,
      mode: "ACOMPTE_30",
      bearer: "SPLIT_50_50",
      structure: "30_40_30",
    },
    {
      testId: "preset-24k-refonte",
      labelFr: "24 000 € Refonte",
      labelEn: "€24,000 Redesign",
      eur: 24000,
      mode: "ACOMPTE_30",
      bearer: "CLIENT",
      structure: "40_30_30",
    },
    {
      testId: "preset-60k-uncapped",
      labelFr: "60 000 € Grand projet",
      labelEn: "€60,000 Enterprise",
      eur: 60000,
      mode: "ACOMPTE_30",
      bearer: "CLIENT",
      structure: "30_40_30",
    },
  ];

  return (
    <section
      aria-labelledby="pricing-calculator-heading"
      data-testid="pricing-calculator"
      className="tango-bento-card p-6 sm:p-8 lg:p-10"
    >
      {/* Compact Header & 1-Click Scenario Pills */}
      <div className="border-b border-[#141833]/10 pb-6 mb-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#FF5436]">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              {isFr
                ? "4,9 % HT / Jalon · 0 € / Mois · Outils IA inclus"
                : "4.9% Excl. VAT / Milestone · €0 / Month · AI Included"}
            </span>
            <h2
              id="pricing-calculator-heading"
              className="font-editorial text-3xl sm:text-4xl text-[#141833]"
            >
              {isFr
                ? "Simulez votre mission en direct"
                : "Simulate your project in seconds"}
            </h2>
          </div>

          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-[#10B981]/10 border border-[#10B981]/30 rounded-full text-xs font-mono font-medium text-[#065F46]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" aria-hidden="true" />
            <span>
              {isFr
                ? "Acquise uniquement à la libération"
                : "Earned strictly on release"}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-mono uppercase tracking-wider text-[#5E6687] mr-1">
            {isFr ? "Exemples :" : "Presets:"}
          </span>
          {presets.map((preset) => {
            const isActive =
              amountInput.trim() === String(preset.eur) &&
              fundingMode === preset.mode &&
              feeBearer === preset.bearer &&
              milestoneStructure === preset.structure;
            return (
              <button
                key={preset.testId}
                type="button"
                data-testid={preset.testId}
                onClick={() =>
                  applyPreset({
                    eur: preset.eur,
                    mode: preset.mode,
                    bearer: preset.bearer,
                    structure: preset.structure,
                  })
                }
                className={`px-3.5 py-1.5 text-xs font-mono tabular-nums border rounded-full transition-all ${
                  isActive
                    ? "bg-[#141833] text-[#FFFDF9] border-[#141833] shadow-sm"
                    : "bg-[#FFFDF9] text-[#141833] border-[#141833]/15 hover:border-[#635BFF]/50 hover:bg-[#635BFF]/[0.05]"
                }`}
              >
                {isFr ? preset.labelFr : preset.labelEn}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Tactile Controls Column */}
        <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
          {/* 1. Mission Amount + Gradient Range Slider */}
          <div className="tango-surface-warm p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="calc-amount-eur"
                className="text-xs font-mono uppercase tracking-wider text-[#141833] font-semibold"
              >
                {isFr ? "Budget total HT (€)" : "Total project budget (€)"}
              </label>
              {result.minimumApplied && (
                <span className="px-2.5 py-0.5 bg-[#FF9F5A]/25 text-[#9A3412] border border-[#FF9F5A]/50 text-[11px] font-mono uppercase rounded-full">
                  {`Min 9 € HT × ${result.minimumAppliedCount}`}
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
                    setAmountInput("50");
                  } else {
                    setAmountInput(String(Math.min(500000, Number(amountInput))));
                  }
                }}
                placeholder="12000"
                className="w-full px-4 py-3 pr-14 bg-white border border-[#141833]/15 focus:border-[#635BFF] font-mono tabular-nums text-2xl font-bold text-[#141833] rounded-xl shadow-sm"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 font-mono text-sm font-semibold text-[#5E6687] pointer-events-none">
                EUR
              </span>
            </div>

            <div className="space-y-2 pt-1">
              <input
                type="range"
                aria-label={
                  isFr
                    ? "Curseur du montant de la mission"
                    : "Mission amount slider"
                }
                min={100}
                max={65000}
                step={100}
                value={Math.min(65000, Math.max(100, safeAmountEur))}
                onChange={(e) => setAmountInput(e.target.value)}
                className="tango-slider w-full cursor-pointer"
              />
              <div className="flex justify-between text-[11px] font-mono tabular-nums text-[#5E6687]">
                <span>100 €</span>
                <span>2 500 €</span>
                <span>12 000 €</span>
                <span>65 000 €+</span>
              </div>
            </div>
          </div>

          {/* 2. Visual Milestone Architecture Cards */}
          <div className="space-y-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#141833] font-semibold">
              <Layers className="w-3.5 h-3.5 text-[#635BFF]" aria-hidden="true" />
              {isFr ? "Découpage des jalons" : "Milestone split"}
            </span>
            <div className="grid grid-cols-3 gap-2.5">
              {MILESTONE_STRUCTURES.map((struct) => {
                const active = milestoneStructure === struct.id;
                return (
                  <button
                    key={struct.id}
                    type="button"
                    data-testid={`structure-${struct.id}`}
                    aria-pressed={active}
                    onClick={() => setMilestoneStructure(struct.id)}
                    className={`p-3 text-left border rounded-xl transition-all ${
                      active
                        ? "bg-[#141833] text-[#FFFDF9] border-[#141833] shadow-md"
                        : "bg-white border-[#141833]/12 text-[#141833] hover:border-[#635BFF]/45"
                    }`}
                  >
                    <div className="font-mono tabular-nums text-xs sm:text-sm font-bold">
                      {struct.label}
                    </div>
                    <div
                      className={`text-[11px] mt-0.5 ${
                        active ? "text-[#FFB067]" : "text-[#5E6687]"
                      }`}
                    >
                      {isFr ? struct.subtitleFr : struct.subtitleEn}
                    </div>
                    {/* Visual Mini Split Bar */}
                    <div className="flex gap-1 mt-2.5 h-1.5">
                      {struct.splitsBps.map((bps, i) => (
                        <span
                          key={`${struct.id}-${i}`}
                          style={{ width: `${bps / 100}%` }}
                          className={`rounded-full ${
                            i === 0
                              ? "bg-[#10B981]"
                              : i === 1
                                ? "bg-[#635BFF]"
                                : "bg-[#FF5436]"
                          }`}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Funding Mode & Fee Bearer Controls */}
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="calc-funding-mode"
                  className="block text-xs font-mono uppercase tracking-wider text-[#141833] font-semibold mb-1.5"
                >
                  {isFr ? "Calendrier d'appel" : "Funding mode"}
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
                  className="w-full px-3.5 py-2.5 bg-white border border-[#141833]/15 text-sm text-[#141833] rounded-xl"
                >
                  <option value="ACOMPTE_30">
                    {isFr
                      ? "Acompte 30 % + recharges jalons"
                      : "30% acompte + milestone top-ups"}
                  </option>
                  <option value="FULL_AMOUNT">
                    {isFr ? "Intégral 100 % au départ" : "100% upfront funding"}
                  </option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="calc-fee-bearer"
                  className="block text-xs font-mono uppercase tracking-wider text-[#141833] font-semibold mb-1.5"
                >
                  {isFr ? "Qui paie les frais ?" : "Who pays the fee?"}
                </label>
                <select
                  id="calc-fee-bearer"
                  data-testid="calc-fee-bearer"
                  value={feeBearer}
                  onChange={(e) => setFeeBearer(e.target.value as FeeBearer)}
                  className="w-full px-3.5 py-2.5 bg-white border border-[#141833]/15 text-sm text-[#141833] rounded-xl"
                >
                  <option value="SPLIT_50_50">
                    {isFr ? "Partagé 50 / 50 (Recommandé)" : "50 / 50 Split (Recommended)"}
                  </option>
                  <option value="FREELANCER">
                    {isFr ? "100 % Freelance" : "100% Freelancer"}
                  </option>
                  <option value="CLIENT">
                    {isFr ? "100 % Client" : "100% Client"}
                  </option>
                </select>
              </div>
            </div>

            <AnimatedSegmentedTabs
              layoutId="calc-bearer-tabs"
              value={feeBearer}
              onChange={(next) => setFeeBearer(next)}
              className="w-full justify-between"
              options={[
                {
                  id: "SPLIT_50_50",
                  label: isFr ? "50 / 50 Symétrique" : "50 / 50 Split",
                },
                {
                  id: "FREELANCER",
                  label: "100 % Freelance",
                },
                {
                  id: "CLIENT",
                  label: "100 % Client",
                },
              ]}
            />
          </div>
        </div>

        {/* Right Midnight Aurora Live Receipt */}
        <div className="lg:col-span-6 tango-aurora-card p-6 sm:p-7 flex flex-col justify-between space-y-6">
          <div className="space-y-5">
            {/* Principal & Fee Headline */}
            <div className="grid grid-cols-2 gap-3 pb-4 border-b border-white/12">
              <div className="p-3.5 rounded-2xl bg-white/[0.06] border border-white/10">
                <span className="text-[11px] font-mono uppercase text-[#A5AED0] block">
                  {isFr ? "Principal sécurisé" : "Escrow principal"}
                </span>
                <AnimatedCurrency
                  cents={result.totalAgreementCents}
                  locale={locale}
                  data-testid="calc-total-principal"
                  className="font-mono text-2xl font-bold text-white block mt-1"
                />
                <span className="text-[11px] font-mono text-[#6EE7B7] mt-0.5 block">
                  {selectedStructure.label}
                </span>
              </div>

              <div className="p-3.5 rounded-2xl bg-white/[0.06] border border-white/10">
                <span className="text-[11px] font-mono uppercase text-[#FFB067] block">
                  {isFr
                    ? `Frais Tango (${(FLAT_RATE_BPS / 100).toFixed(1)} % HT)`
                    : `Tango Fee (${(FLAT_RATE_BPS / 100).toFixed(1)}% HT)`}
                </span>
                <span
                  data-testid="calc-estimated-fee"
                  className="font-mono tabular-nums text-2xl font-bold text-[#FFB067] block mt-1"
                >
                  {formatEurCents(result.estimatedFeeHtCents, locale)} HT
                </span>
                <span
                  data-testid="calc-estimated-fee-ttc"
                  className="text-[11px] font-mono tabular-nums text-white/80 block mt-0.5"
                >
                  {formatEurCents(result.estimatedFeeTtcCents, locale)}{" "}
                  {isFr ? "TTC" : "incl. VAT"} ({effectiveRatePct.toFixed(1)}%)
                </span>
              </div>
            </div>

            {hasBelowMinMilestone && (
              <div className="p-3 bg-[#FF5436]/20 border border-[#FF5436]/45 rounded-xl text-xs text-[#FFD2C9] font-mono">
                {isFr
                  ? `Seuil minimum conseillé par jalon : ${formatEurCents(minMilestoneRequiredCents, locale)}.`
                  : `Minimum milestone amount required: ${formatEurCents(minMilestoneRequiredCents, locale)}.`}
              </div>
            )}

            {/* Animated Visual Distribution Bar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono text-[#C3CAE8]">
                <span>
                  {isFr ? "Répartition visuelle des flux" : "Visual flow breakdown"}
                </span>
                <span className="text-[#6EE7B7] font-semibold">
                  {`${(
                    100 -
                    (result.estimatedFeeTtcCents / result.totalAgreementCents) *
                      100
                  ).toFixed(1)}% Net`}
                </span>
              </div>
              <div
                className="h-3.5 w-full rounded-full overflow-hidden flex bg-white/10 p-0.5 gap-0.5"
                aria-hidden="true"
              >
                <motion.div
                  animate={{ width: `${netPrincipalPct}%` }}
                  transition={{ type: "spring", stiffness: 260, damping: 28 }}
                  className="bg-gradient-to-r from-[#10B981] to-[#34D399] rounded-l-full"
                />
                {freelancerFeePct > 0 && (
                  <motion.div
                    animate={{ width: `${freelancerFeePct}%` }}
                    transition={{ type: "spring", stiffness: 260, damping: 28 }}
                    className="bg-[#FFB067]"
                  />
                )}
                {clientFeePct > 0 && (
                  <motion.div
                    animate={{ width: `${clientFeePct}%` }}
                    transition={{ type: "spring", stiffness: 260, damping: 28 }}
                    className="bg-[#FF5436] rounded-r-full"
                  />
                )}
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-[#C3CAE8]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" />
                  {isFr ? "Net Freelance" : "Freelancer Net"}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FFB067]" />
                  {isFr ? "Frais Freelance" : "Freelancer Fee"}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FF5436]" />
                  {isFr ? "Frais Client" : "Client Fee"}
                </span>
              </div>
            </div>

            {/* Side-by-Side Net Payout vs Client Deposit Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono tabular-nums">
              <div className="p-3.5 rounded-2xl bg-white/[0.06] border border-white/10 space-y-1.5">
                <span className="text-[#6EE7B7] block text-[11px] uppercase font-semibold">
                  {isFr ? "Freelance encaisse" : "Freelancer receives"}
                </span>
                <AnimatedCurrency
                  cents={netFreelancerEstimateCents}
                  locale={locale}
                  className="text-lg font-bold text-white block"
                />
                <div className="flex items-center justify-between text-[11px] text-[#A5AED0] pt-1 border-t border-white/10">
                  <span>{isFr ? "Part frais HT" : "Fee HT"}</span>
                  <span data-testid="calc-freelancer-share" className="text-[#FFB067]">
                    {formatEurCents(result.freelancerFeeShareHtCents, locale)}
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-white/[0.06] border border-white/10 space-y-1.5">
                <span className="text-[#A5B4FC] block text-[11px] uppercase font-semibold">
                  {isFr ? "Client provisionne (TTC)" : "Client funds (incl. VAT)"}
                </span>
                <AnimatedCurrency
                  cents={grossClientEstimateTtcCents}
                  locale={locale}
                  className="text-lg font-bold text-white block"
                />
                <div className="flex items-center justify-between text-[11px] text-[#A5AED0] pt-1 border-t border-white/10">
                  <span>{isFr ? "Part frais HT" : "Fee HT"}</span>
                  <span data-testid="calc-client-share" className="text-[#FFB067]">
                    {formatEurCents(result.clientFeeShareHtCents, locale)}
                  </span>
                </div>
              </div>
            </div>

            {/* Visual Milestone Tranches */}
            <div className="p-3.5 rounded-2xl bg-white/[0.05] border border-white/10 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono uppercase">
                <span className="text-[#FFB067]">
                  {isFr
                    ? `Appel J1 (${initialFundedPct} %) : `
                    : `Day-1 call (${initialFundedPct}%): `}
                  <strong
                    data-testid="calc-initial-principal"
                    className="text-white"
                  >
                    {formatEurCents(result.initialFundingPrincipalCents, locale)}
                  </strong>
                </span>
                {result.remainingUnfundedPrincipalCents > 0 && (
                  <span className="text-[#A5AED0]">
                    +{" "}
                    {formatEurCents(
                      result.remainingUnfundedPrincipalCents,
                      locale
                    )}{" "}
                    {isFr ? "ensuite" : "later"}
                  </span>
                )}
              </div>

              <div className="space-y-1.5">
                {tranches.map((tranche, idx) => {
                  const fullyFundedAtStart = tranche.topUpCents === 0;
                  const title = isFr
                    ? selectedStructure.milestoneNamesFr[idx]
                    : selectedStructure.milestoneNamesEn[idx];
                  return (
                    <div
                      key={title}
                      className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums py-2 px-3 bg-[#141833]/65 border border-white/10 rounded-xl"
                    >
                      <span className="text-white truncate">{title}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full ${
                            fullyFundedAtStart
                              ? "bg-[#10B981]/20 text-[#6EE7B7] border border-[#10B981]/35"
                              : "bg-[#635BFF]/20 text-[#C7D2FE] border border-[#635BFF]/35"
                          }`}
                        >
                          {fullyFundedAtStart
                            ? isFr
                              ? "Financé J1"
                              : "Day-1"
                            : isFr
                              ? "Recharge auto"
                              : "Auto top-up"}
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
          </div>

          <p className="text-[11px] text-[#A5AED0] leading-relaxed border-t border-white/10 pt-3">
            {isFr ? (
              <>
                4,9 % HT / jalon (min. 9 € HT) + TVA 20 % récupérable en B2B. En cas de
                remboursement client, Tango restitue 100 % de sa commission non acquise (hors
                frais PSP réels).{" "}
                <Link
                  href="/cgu"
                  className="underline underline-offset-2 text-[#FFB067] hover:text-white"
                >
                  CGU
                </Link>
                .
              </>
            ) : (
              <>
                4.9% excl. VAT / milestone (min €9) + reclaimable 20% VAT. On refund, Tango
                returns 100% of its unearned fee (minus actual PSP costs).{" "}
                <Link
                  href="/en/terms"
                  className="underline underline-offset-2 text-[#FFB067] hover:text-white"
                >
                  Terms
                </Link>
                .
              </>
            )}
          </p>
        </div>
      </div>
    </section>
  );
}
