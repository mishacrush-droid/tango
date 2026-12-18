"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  AlertTriangle,
  Plus,
  Sparkles,
  Trash2,
  Wand2,
  Scale,
  ShieldCheck,
} from "lucide-react";
import {
  runScopeToSequestreBetaExtraction,
  type ScopeToSequestreProposal,
} from "@tango/ai";
import {
  buildDefault304030Template,
  calculateMinimumMilestonePrincipalCents,
  calculateProvisionalPricing,
  TrustTierService,
  type FeeBearer,
  type FundingMode,
} from "@tango/domain";
import { formatEurCents, StatusBadge } from "@tango/ui";
import {
  InlineToastBanner,
  MilestoneStepper,
  useToast,
  type MilestoneStepItem,
} from "@/components/ui";
import type { ClientItem } from "./ClientsManagerClient";

type PresetId = "30_40_30" | "50_50" | "40_30_30" | "100" | "CUSTOM";

interface MilestoneFormItem {
  label: string;
  description: string;
  amountInput: string;
  dueRule: string;
  dueDate: string;
  criteriaText: string;
}

function splitCentsByBps(totalCents: number, weightsBps: number[]): number[] {
  if (weightsBps.length === 0) return [];
  if (weightsBps.length === 1) return [totalCents];
  const out: number[] = [];
  let allocated = 0;
  for (let i = 0; i < weightsBps.length - 1; i += 1) {
    const share = Math.round((totalCents * weightsBps[i]!) / 10_000);
    out.push(share);
    allocated += share;
  }
  out.push(Math.max(1, totalCents - allocated));
  return out;
}

function centsToInputStr(cents: number): string {
  const euros = cents / 100;
  return Number.isInteger(euros) ? String(euros) : euros.toFixed(2);
}

function parseEuroInputToCents(raw: string): number {
  const normalized = raw.replace(",", ".").trim();
  if (!normalized) return 0;
  const parsed = Number.parseFloat(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.round(parsed * 100);
}

const SAMPLE_BRIEF_FR = `Refonte Plateforme Web & Design System — Atelier Horizon
Budget convenu : 15 000 € HT avec acompte de 30 % au démarrage.
Livrables : architecture UX, système de composants Figma accessibles WCAG AA, gabarits responsives desktop/mobile et handoff front-end complet.`;

export function CreateSequestreWizard({
  clients,
  initialClientId,
  locale = "fr",
  freelancerBusinessName,
}: {
  clients: ClientItem[];
  initialClientId?: string;
  locale?: "fr" | "en";
  freelancerBusinessName?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const isFr = locale !== "en";

  const step1Ref = useRef<HTMLDivElement | null>(null);
  const step2Ref = useRef<HTMLDivElement | null>(null);
  const step3Ref = useRef<HTMLDivElement | null>(null);

  const [clientOptions, setClientOptions] = useState<ClientItem[]>(clients);
  const resolvedInitialClient =
    initialClientId && clients.some((c) => c.id === initialClientId)
      ? initialClientId
      : clients[0]?.id ?? "NEW_INLINE";

  const [selectedClientId, setSelectedClientId] = useState<string>(
    resolvedInitialClient
  );
  const [newClientName, setNewClientName] = useState("");
  const [newClientCompany, setNewClientCompany] = useState("");
  const [newClientEmail, setNewClientEmail] = useState("");

  const [title, setTitle] = useState("Refonte Identité & Système Design");
  const [description, setDescription] = useState(
    "Conception de l'identité visuelle, de la bibliothèque de composants et des gabarits web."
  );
  const [deliverableScope, setDeliverableScope] = useState(
    "Fichiers vectoriels SVG/PDF, librairie Figma structurée et documentation d'intégration."
  );
  const [totalAmountInput, setTotalAmountInput] = useState<string>("12000");
  const [fundingMode, setFundingMode] = useState<FundingMode>("ACOMPTE_30");
  const [feeBearer, setFeeBearer] = useState<FeeBearer>("SPLIT_50_50");
  const [activePreset, setActivePreset] = useState<PresetId>("30_40_30");

  // Scope-to-Séquestre Controlled Beta state
  const [showScopeAssistant, setShowScopeAssistant] = useState(false);
  const [briefText, setBriefText] = useState(SAMPLE_BRIEF_FR);
  const [scopeProposal, setScopeProposal] =
    useState<ScopeToSequestreProposal | null>(null);
  const [scopeError, setScopeError] = useState<string | null>(null);

  const [milestones, setMilestones] = useState<MilestoneFormItem[]>([
    {
      label: "Jalon 1 — Direction artistique & Logotype (30 %)",
      description:
        "Pistes créatives, logotype vectoriel et charte typographique.",
      amountInput: "3600",
      dueRule: "J+14 après acompte",
      dueDate: "2026-11-25",
      criteriaText:
        "Exports vectoriels SVG/PDF validés\nGrille de contraste WCAG AA respectée",
    },
    {
      label: "Jalon 2 — Design System & Maquettes UI (40 %)",
      description: "Composants Figma et écrans principaux desktop/mobile.",
      amountInput: "4800",
      dueRule: "J+28 après Jalon 1",
      dueDate: "2026-12-15",
      criteriaText:
        "Fichier Figma avec variables et composants\nMaquettes responsives validées",
    },
    {
      label: "Jalon 3 — Handoff & Transfert des sources (30 %)",
      description:
        "Documentation développeur et cession des fichiers sources.",
      amountInput: "3600",
      dueRule: "J+10 après Jalon 2",
      dueDate: "2026-12-28",
      criteriaText:
        "Archive complète des assets optimisés\nTransfert de propriété du fichier Figma",
    },
  ]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rawTotalCents = parseEuroInputToCents(totalAmountInput);
  const totalAmountCents = Math.max(100, rawTotalCents);
  const milestoneCentsList = useMemo(
    () => milestones.map((m) => parseEuroInputToCents(m.amountInput)),
    [milestones]
  );
  const milestoneSumCents = milestoneCentsList.reduce((acc, c) => acc + c, 0);
  const deltaCents = totalAmountCents - milestoneSumCents;
  const sumMatches =
    rawTotalCents >= 100 &&
    milestoneSumCents === totalAmountCents &&
    milestoneCentsList.every((c) => c > 0);

  const selectedClient = clientOptions.find((c) => c.id === selectedClientId);
  const relationshipTier = selectedClient
    ? TrustTierService.resolveTier({
        cleanCompletedCount: selectedClient.cleanCompletedCount,
        injectedTrustedOverride: selectedClient.injectedTrustedTier,
      })
    : "NEW";

  const minMilestoneRequiredCents =
    calculateMinimumMilestonePrincipalCents(feeBearer);
  const hasBelowMinMilestone =
    sumMatches && milestoneCentsList.some((c) => c < minMilestoneRequiredCents);

  const pricing = calculateProvisionalPricing({
    totalAgreementCents: totalAmountCents,
    milestoneAmountsCents: sumMatches ? milestoneCentsList : undefined,
    relationshipTier,
    feeBearer,
    initialFundingBps: fundingMode === "ACOMPTE_30" ? 3000 : 10000,
  });

  const buildPresetMilestones = (
    preset: Exclude<PresetId, "CUSTOM">,
    targetTotalCents: number
  ): MilestoneFormItem[] => {
    if (preset === "30_40_30") {
      const [c1, c2, c3] = buildDefault304030Template(targetTotalCents);
      return [
        {
          label: isFr
            ? "Jalon 1 — Cadrage & Direction artistique (30 %)"
            : "Milestone 1 — Discovery & Creative Direction (30%)",
          description: isFr ? "Livrables de phase 1." : "Phase 1 deliverables.",
          amountInput: centsToInputStr(c1),
          dueRule: "J+14",
          dueDate: "2026-11-25",
          criteriaText: isFr
            ? "Validation écrite des livrables du Jalon 1\nRespect du périmètre de cadrage"
            : "Written approval of Milestone 1 deliverables",
        },
        {
          label: isFr
            ? "Jalon 2 — Production principale & Maquettes (40 %)"
            : "Milestone 2 — Core Design & Production (40%)",
          description: isFr ? "Livrables de phase 2." : "Phase 2 deliverables.",
          amountInput: centsToInputStr(c2),
          dueRule: "J+28",
          dueDate: "2026-12-15",
          criteriaText: isFr
            ? "Validation écrite des livrables du Jalon 2\nConformité aux gabarits convenus"
            : "Written approval of Milestone 2 deliverables",
        },
        {
          label: isFr
            ? "Jalon 3 — Finalisation & Remise des sources (30 %)"
            : "Milestone 3 — Final Handoff & Source Files (30%)",
          description: isFr ? "Livrables finaux." : "Final deliverables.",
          amountInput: centsToInputStr(c3),
          dueRule: "J+40",
          dueDate: "2026-12-28",
          criteriaText: isFr
            ? "Remise des fichiers sources finaux\nDocumentation d'implémentation livrée"
            : "Delivery of complete final source files",
        },
      ];
    }

    if (preset === "50_50") {
      const [c1, c2] = splitCentsByBps(targetTotalCents, [5000, 5000]);
      return [
        {
          label: isFr
            ? "Jalon 1 — Acompte de démarrage & Architecture (50 %)"
            : "Milestone 1 — Kickoff Deposit & Architecture (50%)",
          description: isFr
            ? "Cadrage, prototypes initiaux et validation de l'orientation."
            : "Kickoff, initial prototypes, and direction sign-off.",
          amountInput: centsToInputStr(c1!),
          dueRule: "J+15",
          dueDate: "2026-11-28",
          criteriaText: isFr
            ? "Architecture et maquettes clés validées\nPérimètre d'exécution gelé"
            : "Core architecture and key layouts approved",
        },
        {
          label: isFr
            ? "Jalon 2 — Solde de livraison finale & Sources (50 %)"
            : "Milestone 2 — Final Delivery & Source Handover (50%)",
          description: isFr
            ? "Livraison intégrale des livrables finaux et transfert des actifs."
            : "Complete final deliverables and asset transfer.",
          amountInput: centsToInputStr(c2!),
          dueRule: "J+35",
          dueDate: "2026-12-20",
          criteriaText: isFr
            ? "Ensemble des fichiers sources finaux remis\nRecette binaire validée sans réserve"
            : "All final source files delivered and accepted",
        },
      ];
    }

    if (preset === "40_30_30") {
      const [c1, c2, c3] = splitCentsByBps(targetTotalCents, [
        4000, 3000, 3000,
      ]);
      return [
        {
          label: isFr
            ? "Jalon 1 — Démarrage renforcé & Fondations (40 %)"
            : "Milestone 1 — Front-Loaded Foundations (40%)",
          description: isFr
            ? "Mobilisation initiale, recherche, architecture et fondations."
            : "Initial mobilization, research, and system foundations.",
          amountInput: centsToInputStr(c1!),
          dueRule: "J+14",
          dueDate: "2026-11-25",
          criteriaText: isFr
            ? "Socle technique ou créatif livré et validé"
            : "Foundational deliverable approved",
        },
        {
          label: isFr
            ? "Jalon 2 — Développement & Itérations (30 %)"
            : "Milestone 2 — Core Build & Iterations (30%)",
          description: isFr
            ? "Exécution des écrans/modules intermédiaires."
            : "Intermediate screens and modules execution.",
          amountInput: centsToInputStr(c2!),
          dueRule: "J+28",
          dueDate: "2026-12-12",
          criteriaText: isFr
            ? "Modules intermédiaires conformes au cahier des charges"
            : "Intermediate modules matching specification",
        },
        {
          label: isFr
            ? "Jalon 3 — Recette finale & Remise des livrables (30 %)"
            : "Milestone 3 — Final QA & Handover (30%)",
          description: isFr
            ? "Finalisation, recette et transfert des sources."
            : "Final QA and source files handover.",
          amountInput: centsToInputStr(c3!),
          dueRule: "J+42",
          dueDate: "2026-12-28",
          criteriaText: isFr
            ? "Archive finale complète livrée et vérifiée"
            : "Complete final archive delivered and verified",
        },
      ];
    }

    return [
      {
        label: isFr
          ? "Jalon Unique — Livraison intégrale (100 %)"
          : "Single Milestone — Full Delivery (100%)",
        description: isFr
          ? "Ensemble des livrables du projet."
          : "Complete project deliverables.",
        amountInput: centsToInputStr(targetTotalCents),
        dueRule: "J+15",
        dueDate: "2026-12-01",
        criteriaText: isFr
          ? "Livraison complète des fichiers finaux\nRespect du cahier des charges"
          : "Complete delivery of final files\nCompliance with specification",
      },
    ];
  };

  const applyPreset = (preset: Exclude<PresetId, "CUSTOM">) => {
    setActivePreset(preset);
    setMilestones(buildPresetMilestones(preset, totalAmountCents));
  };

  const handleTotalAmountChange = (nextVal: string) => {
    setTotalAmountInput(nextVal);
    const parsedCents = parseEuroInputToCents(nextVal);
    if (parsedCents >= 100 && activePreset !== "CUSTOM") {
      setMilestones(buildPresetMilestones(activePreset, parsedCents));
    }
  };

  const handleAutoBalanceLastMilestone = () => {
    if (milestones.length === 0) return;
    const prevSumCents = milestones
      .slice(0, -1)
      .reduce((acc, m) => acc + parseEuroInputToCents(m.amountInput), 0);
    const remainderCents = totalAmountCents - prevSumCents;
    if (remainderCents >= 100) {
      const updated = [...milestones];
      const last = updated[updated.length - 1]!;
      updated[updated.length - 1] = {
        ...last,
        amountInput: centsToInputStr(remainderCents),
      };
      setMilestones(updated);
      return;
    }
    // Fallback: split evenly across all current milestones
    const evenWeights = milestones.map(() =>
      Math.floor(10_000 / milestones.length)
    );
    const shares = splitCentsByBps(totalAmountCents, evenWeights);
    setMilestones(
      milestones.map((m, idx) => ({
        ...m,
        amountInput: centsToInputStr(shares[idx] ?? 100),
      }))
    );
  };

  const handleRunScopeExtraction = () => {
    setScopeError(null);
    try {
      const proposal = runScopeToSequestreBetaExtraction({
        databaseJobId: `ui-scope-beta-${Date.now()}`,
        briefText,
        fallbackBudgetCents: totalAmountCents,
      });
      setScopeProposal(proposal);
    } catch (err) {
      setScopeError(
        err instanceof Error
          ? err.message
          : "Impossible d'analyser ce brief projet"
      );
    }
  };

  const handleApplyScopeProposal = () => {
    if (!scopeProposal) return;
    setTitle(scopeProposal.extractedTitle);
    setDeliverableScope(scopeProposal.extractedScopeSummary);
    setTotalAmountInput(
      centsToInputStr(scopeProposal.deterministicSchedule.totalAmountCents)
    );
    setFundingMode(scopeProposal.deterministicSchedule.fundingMode);
    setActivePreset("30_40_30");
    setMilestones(
      scopeProposal.deterministicSchedule.milestones.map((m, idx) => ({
        label: m.label,
        description: isFr
          ? `Phase ${idx + 1} extraite du brief et validée par le freelance.`
          : `Phase ${idx + 1} extracted from brief and approved by freelancer.`,
        amountInput: centsToInputStr(m.amountCents),
        dueRule: `J+${(idx + 1) * 14}`,
        dueDate: idx === 0 ? "2026-11-25" : idx === 1 ? "2026-12-15" : "2026-12-28",
        criteriaText: m.acceptanceCriteria.join("\n"),
      }))
    );
    setShowScopeAssistant(false);
    toast.success(
      isFr
        ? "Structure Scope-to-Séquestre appliquée"
        : "Scope-to-Séquestre structure applied",
      isFr
        ? "Vérifiez et ajustez librement les jalons avant création."
        : "Review and customize milestones before creating Version 1."
    );
  };

  const clientReady =
    selectedClientId !== "NEW_INLINE" ||
    Boolean(
      newClientName.trim() && newClientCompany.trim() && newClientEmail.trim()
    );
  const scopeReady = Boolean(
    title.trim().length >= 3 &&
      description.trim().length >= 3 &&
      deliverableScope.trim().length >= 3 &&
      rawTotalCents >= 100
  );

  const wizardSteps: MilestoneStepItem[] = [
    {
      id: "client",
      label: isFr ? "01 · Client & Palier" : "01 · Client & Tier",
      sublabel:
        selectedClientId === "NEW_INLINE"
          ? newClientCompany || (isFr ? "Nouveau client direct" : "New client")
          : selectedClient?.companyName ?? "Client",
      meta: relationshipTier,
      status: clientReady ? "completed" : "current",
    },
    {
      id: "scope",
      label: isFr ? "02 · Mission & Acompte" : "02 · Scope & Deposit",
      sublabel:
        fundingMode === "ACOMPTE_30"
          ? isFr
            ? "Acompte 30 % + rechargements"
            : "30% deposit + top-ups"
          : isFr
            ? "Financement intégral 100 %"
            : "100% upfront funding",
      meta: formatEurCents(totalAmountCents, locale),
      status: scopeReady ? "completed" : "current",
    },
    {
      id: "milestones",
      label: isFr ? "03 · Jalons & Équilibre" : "03 · Milestones & Balance",
      sublabel: sumMatches
        ? isFr
          ? `${milestones.length} jalon(s) équilibré(s)`
          : `${milestones.length} balanced milestone(s)`
        : isFr
          ? "Somme des jalons à équilibrer"
          : "Milestone sum needs balancing",
      meta: sumMatches ? "✓ 100 %" : "Δ",
      status: sumMatches ? "current" : "warning",
    },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sumMatches) {
      setError(
        isFr
          ? `La somme des jalons (${formatEurCents(
              milestoneSumCents,
              locale
            )}) doit être strictement égale au montant total (${formatEurCents(
              totalAmountCents,
              locale
            )}).`
          : `Milestone sum (${formatEurCents(
              milestoneSumCents,
              locale
            )}) must strictly equal total agreement amount (${formatEurCents(
              totalAmountCents,
              locale
            )}).`
      );
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      let targetClientId = selectedClientId;

      if (selectedClientId === "NEW_INLINE") {
        const clientRes = await fetch("/api/app/clients", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: newClientName.trim(),
            companyName: newClientCompany.trim(),
            email: newClientEmail.trim(),
          }),
        });
        const clientData = (await clientRes.json()) as {
          ok: boolean;
          client?: { id: string };
          error?: string;
        };
        if (!clientRes.ok || !clientData.ok || !clientData.client) {
          throw new Error(
            clientData.error ?? "Impossible de créer le client"
          );
        }
        targetClientId = clientData.client.id;
        // Persist newly created client into options & selection so retries never create duplicates
        const createdClient: ClientItem = {
          id: targetClientId,
          name: newClientName.trim(),
          companyName: newClientCompany.trim(),
          email: newClientEmail.trim(),
          cleanCompletedCount: 0,
          injectedTrustedTier: false,
          notes: "",
        };
        setClientOptions((prev) => [createdClient, ...prev]);
        setSelectedClientId(targetClientId);
      }

      const seqRes = await fetch("/api/app/sequestres", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: targetClientId,
          title: title.trim(),
          description: description.trim(),
          deliverableScope: deliverableScope.trim(),
          totalAmountCents,
          fundingMode,
          depositBps: fundingMode === "ACOMPTE_30" ? 3000 : 10000,
          feeBearer,
          milestones: milestones.map((m, idx) => ({
            label: m.label.trim(),
            description: m.description.trim() || m.label.trim(),
            amountCents: milestoneCentsList[idx] ?? 0,
            dueRule: m.dueRule.trim() || `J+${(idx + 1) * 14}`,
            dueDate: m.dueDate || null,
            acceptanceCriteria: m.criteriaText
              .split("\n")
              .map((line) => line.trim())
              .filter(Boolean),
          })),
        }),
      });

      const seqData = (await seqRes.json()) as {
        ok: boolean;
        sequestreId?: string;
        error?: string;
      };

      if (!seqRes.ok || !seqData.ok || !seqData.sequestreId) {
        throw new Error(seqData.error ?? "Erreur lors de la création");
      }

      toast.success(
        isFr ? "Séquestre créé (Version 1)" : "Séquestre created (Version 1)",
        isFr
          ? "Vous pouvez maintenant générer le lien invité sécurisé pour votre client."
          : "You can now generate the secure guest link for your client."
      );
      router.push(`/app/sequestres/${seqData.sequestreId}`);
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erreur réseau";
      setError(msg);
      toast.error(isFr ? "Création impossible" : "Creation failed", msg);
    } finally {
      setSubmitting(false);
    }
  };

  const progressRatio = Math.min(
    100,
    Math.round((milestoneSumCents / Math.max(1, totalAmountCents)) * 100)
  );

  return (
    <div className="space-y-6">
      {/* Top Interactive Step Indicator + Scope-to-Séquestre Beta Trigger */}
      <div className="space-y-3">
        <MilestoneStepper
          steps={wizardSteps}
          ariaLabel={isFr ? "Étapes de création du séquestre" : "Wizard steps"}
          onStepClick={(idx) => {
            const target =
              idx === 0
                ? step1Ref.current
                : idx === 1
                  ? step2Ref.current
                  : step3Ref.current;
            target?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
        />

        {/* Scope-to-Séquestre Beta Assistant Bar */}
        <div className="tango-bento-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-[#635BFF]/10 border border-[#635BFF]/20 text-[#635BFF] inline-flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#141833]">
                    {isFr
                      ? "Assistant Scope-to-Séquestre"
                      : "Scope-to-Séquestre Assistant"}
                  </span>
                  <StatusBadge
                    label={
                      isFr ? "Inclus · Déterministe" : "Included · Deterministic"
                    }
                    tone="info"
                  />
                </div>
                <p className="text-xs text-[#5E6687]">
                  {isFr
                    ? "Collez un brief : extrait le budget et calcule un découpage 30/40/30 exact."
                    : "Paste a brief: extracts budget and computes an exact 30/40/30 schedule."}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowScopeAssistant((v) => !v)}
              className="tango-btn-press inline-flex items-center gap-1.5 px-4 py-2 text-xs font-mono uppercase tracking-wider border border-[#141833]/20 hover:border-[#141833] bg-[#FFF6ED] text-[#141833] rounded-full"
            >
              <Wand2 className="w-3.5 h-3.5 text-[#FF5436]" aria-hidden="true" />
              <span>
                {showScopeAssistant
                  ? isFr
                    ? "Masquer l'assistant"
                    : "Hide assistant"
                  : isFr
                    ? "Pré-remplir depuis un brief →"
                    : "Prefill from brief →"}
              </span>
            </button>
          </div>

          {showScopeAssistant && (
            <div className="pt-3 border-t border-[#1F2440]/10 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="scope-beta-brief"
                  className="text-xs font-mono uppercase text-[#6B7290]"
                >
                  {isFr
                    ? "Texte du brief ou proposition commerciale (minimisation PII active)"
                    : "Raw project brief or quote notes (PII minimization active)"}
                </label>
                <button
                  type="button"
                  onClick={() => setBriefText(SAMPLE_BRIEF_FR)}
                  className="text-[11px] font-mono underline text-[#E85D3D] hover:text-[#1F2440]"
                >
                  {isFr ? "Charger l'exemple 15 000 €" : "Load €15,000 sample"}
                </button>
              </div>

              <textarea
                id="scope-beta-brief"
                rows={3}
                value={briefText}
                onChange={(e) => setBriefText(e.target.value)}
                className="w-full px-3 py-2 bg-[#FAF6F0] border border-[#1F2440]/25 text-xs font-mono rounded-xl"
              />

              {scopeError && (
                <InlineToastBanner
                  tone="error"
                  message={scopeError}
                  onDismiss={() => setScopeError(null)}
                />
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleRunScopeExtraction}
                  className="tango-btn-press px-4 py-2 bg-[#1F2440] hover:bg-[#E85D3D] text-[#FAF6F0] text-xs font-mono uppercase tracking-wider rounded-xl transition-colors"
                >
                  {isFr
                    ? "Analyser & Calculer les jalons →"
                    : "Extract & Compute Milestones →"}
                </button>
                <span className="text-[11px] font-mono text-[#6B7290]">
                  {isFr
                    ? "Consultatif uniquement : aucune donnée n'est envoyée au client sans votre validation."
                    : "Advisory only: nothing is sent to the client without your explicit review."}
                </span>
              </div>

              {scopeProposal && (
                <div className="p-4 bg-[#FAF6F0] border border-[#1F2440]/20 rounded-xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="font-mono text-[11px] uppercase text-[#E85D3D] font-semibold">
                        {isFr
                          ? "Proposition déterministe prête à appliquer"
                          : "Deterministic proposal ready to apply"}
                      </div>
                      <div className="font-medium text-sm text-[#1F2440]">
                        {scopeProposal.extractedTitle} ·{" "}
                        <span className="font-mono tabular-nums font-bold">
                          {formatEurCents(
                            scopeProposal.deterministicSchedule
                              .totalAmountCents,
                            locale
                          )}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleApplyScopeProposal}
                      className="tango-btn-press px-4 py-2 bg-[#E85D3D] hover:bg-[#d14c2d] text-[#FAF6F0] text-xs font-mono uppercase tracking-wider rounded-xl"
                    >
                      {isFr
                        ? "Appliquer au formulaire ✓"
                        : "Apply to wizard ✓"}
                    </button>
                  </div>

                  {scopeProposal.evidenceSpans.length > 0 && (
                    <div className="flex flex-wrap gap-2 text-[11px] font-mono">
                      {scopeProposal.evidenceSpans.map((span, idx) => (
                        <span
                          key={`${span.field}-${idx}`}
                          className="px-2 py-0.5 bg-white border border-[#E0D7C9] rounded-xl text-[#1F2440]"
                        >
                          <strong>{span.field}:</strong> « {span.quote} »
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        data-testid="create-sequestre-form"
        className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
      >
        <div className="lg:col-span-8 space-y-6">
          {error && (
            <InlineToastBanner
              tone="error"
              title={
                isFr ? "Vérification requise" : "Validation error"
              }
              message={error}
              onDismiss={() => setError(null)}
            />
          )}

          {/* Step 1: Client */}
          <div
            ref={step1Ref}
            className="tango-bento-card p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
                  {isFr ? "01 · Client & Relation" : "01 · Client & Relationship"}
                </div>
                <h2 className="font-editorial text-2xl text-[#1F2440] mt-0.5">
                  {isFr
                    ? "Destinataire de l'accord"
                    : "Counterparty & History"}
                </h2>
              </div>
              <StatusBadge
                label={
                  relationshipTier === "TRUSTED"
                    ? isFr
                      ? "Récurrent vérifié"
                      : "Verified repeat"
                    : relationshipTier === "PROVEN"
                      ? isFr
                        ? "Historique prouvé"
                        : "Proven history"
                      : isFr
                        ? "Nouveau client"
                        : "New client"
                }
                tone={
                  relationshipTier === "TRUSTED"
                    ? "success"
                    : relationshipTier === "PROVEN"
                      ? "info"
                      : "warning"
                }
              />
            </div>

            <div>
              <label
                htmlFor="seq-client-select"
                className="block text-xs font-mono uppercase text-[#6B7290] mb-1.5"
              >
                {isFr
                  ? "Sélectionner un client existant ou créer un contact direct"
                  : "Select an existing client or add a new counterparty"}
              </label>
              <select
                id="seq-client-select"
                data-testid="seq-client-select"
                value={selectedClientId}
                onChange={(e) => setSelectedClientId(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-[#1F2440]/30 text-sm bg-white rounded-xl"
              >
                {clientOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName} — {c.name} ({c.email})
                  </option>
                ))}
                <option value="NEW_INLINE">
                  {isFr
                    ? "+ Créer un nouveau client..."
                    : "+ Add a new client inline..."}
                </option>
              </select>
            </div>

            {selectedClient && selectedClientId !== "NEW_INLINE" && (
              <div className="p-3 bg-[#FAF6F0] border border-[#E0D7C9] rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#6B7290]">
                  {isFr ? "Signataire :" : "Signatory:"}{" "}
                  <strong className="text-[#1F2440]">
                    {selectedClient.name}
                  </strong>{" "}
                  · <span className="font-mono">{selectedClient.email}</span>
                </span>
                <span className="font-mono tabular-nums text-[11px] text-[#1F2440]">
                  {selectedClient.cleanCompletedCount}{" "}
                  {isFr
                    ? "séquestre(s) clôturé(s) sans litige"
                    : "clean completed séquestre(s)"}
                </span>
              </div>
            )}

            {selectedClientId === "NEW_INLINE" && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-[#1F2440]/10">
                <div>
                  <label className="block text-[11px] font-mono uppercase text-[#6B7290] mb-1">
                    {isFr ? "Nom du contact *" : "Contact name *"}
                  </label>
                  <input
                    type="text"
                    required
                    data-testid="inline-client-name"
                    value={newClientName}
                    onChange={(e) => setNewClientName(e.target.value)}
                    placeholder="Antoine Mercier"
                    className="w-full px-3 py-2 border border-[#1F2440]/30 text-sm rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase text-[#6B7290] mb-1">
                    {isFr ? "Société *" : "Company *"}
                  </label>
                  <input
                    type="text"
                    required
                    data-testid="inline-client-company"
                    value={newClientCompany}
                    onChange={(e) => setNewClientCompany(e.target.value)}
                    placeholder="Maison Lumière SAS"
                    className="w-full px-3 py-2 border border-[#1F2440]/30 text-sm rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase text-[#6B7290] mb-1">
                    {isFr ? "E-mail signataire *" : "Signatory email *"}
                  </label>
                  <input
                    type="email"
                    required
                    data-testid="inline-client-email"
                    value={newClientEmail}
                    onChange={(e) => setNewClientEmail(e.target.value)}
                    placeholder="email@client.fr"
                    className="w-full px-3 py-2 border border-[#1F2440]/30 text-sm rounded-xl"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Step 2: Scope & Funding Mode */}
          <div
            ref={step2Ref}
            className="tango-bento-card p-6 space-y-4"
          >
            <div>
              <div className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
                {isFr
                  ? "02 · Périmètre, Montant & Mode d'Acompte"
                  : "02 · Scope, Budget & Deposit Mode"}
              </div>
              <h2 className="font-editorial text-2xl text-[#1F2440] mt-0.5">
                {isFr
                  ? "Cadre contractuel & financier"
                  : "Contractual Scope & Terms"}
              </h2>
            </div>

            <div>
              <label
                htmlFor="seq-title"
                className="block text-xs font-mono uppercase text-[#6B7290] mb-1"
              >
                {isFr ? "Titre du projet *" : "Project title *"}
              </label>
              <input
                id="seq-title"
                data-testid="seq-title-input"
                required
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3.5 py-2 border border-[#1F2440]/30 text-sm rounded-xl"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="seq-desc"
                  className="block text-xs font-mono uppercase text-[#6B7290] mb-1"
                >
                  {isFr ? "Description de la mission *" : "Mission summary *"}
                </label>
                <textarea
                  id="seq-desc"
                  data-testid="seq-desc-input"
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-[#1F2440]/30 text-sm rounded-xl"
                />
              </div>

              <div>
                <label
                  htmlFor="seq-scope"
                  className="block text-xs font-mono uppercase text-[#6B7290] mb-1"
                >
                  {isFr
                    ? "Périmètre des livrables attendus *"
                    : "Expected deliverable scope *"}
                </label>
                <textarea
                  id="seq-scope"
                  data-testid="seq-scope-input"
                  required
                  rows={3}
                  value={deliverableScope}
                  onChange={(e) => setDeliverableScope(e.target.value)}
                  className="w-full px-3 py-2 border border-[#1F2440]/30 text-sm rounded-xl"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
              <div>
                <label
                  htmlFor="seq-amount-eur"
                  className="block text-xs font-mono uppercase text-[#6B7290] mb-1"
                >
                  {isFr ? "Montant total EUR (€) *" : "Total budget EUR (€) *"}
                </label>
                <input
                  id="seq-amount-eur"
                  data-testid="seq-amount-input"
                  required
                  type="number"
                  min={10}
                  step="0.01"
                  value={totalAmountInput}
                  onChange={(e) => handleTotalAmountChange(e.target.value)}
                  className="w-full px-3 py-2 border border-[#1F2440]/30 font-mono tabular-nums text-sm rounded-xl"
                />
              </div>

              <div>
                <label
                  htmlFor="seq-funding-mode"
                  className="block text-xs font-mono uppercase text-[#6B7290] mb-1"
                >
                  {isFr ? "Mode de financement" : "Funding schedule"}
                </label>
                <select
                  id="seq-funding-mode"
                  data-testid="seq-funding-mode"
                  value={fundingMode}
                  onChange={(e) =>
                    setFundingMode(e.target.value as FundingMode)
                  }
                  className="w-full px-3 py-2 border border-[#1F2440]/30 text-sm bg-white rounded-xl"
                >
                  <option value="ACOMPTE_30">
                    {isFr
                      ? "Acompte 30 % + rechargements jalons"
                      : "30% Deposit + milestone top-ups"}
                  </option>
                  <option value="FULL_AMOUNT">
                    {isFr
                      ? "Financement intégral 100 %"
                      : "100% Upfront funding"}
                  </option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="seq-fee-bearer"
                  className="block text-xs font-mono uppercase text-[#6B7290] mb-1"
                >
                  {isFr
                    ? "Répartition frais estimés"
                    : "Estimated fee split"}
                </label>
                <select
                  id="seq-fee-bearer"
                  data-testid="seq-fee-bearer"
                  value={feeBearer}
                  onChange={(e) => setFeeBearer(e.target.value as FeeBearer)}
                  className="w-full px-3 py-2 border border-[#1F2440]/30 text-sm bg-white rounded-xl"
                >
                  <option value="SPLIT_50_50">
                    {isFr ? "Partagé 50 / 50" : "Split 50 / 50"}
                  </option>
                  <option value="FREELANCER">100 % Freelance</option>
                  <option value="CLIENT">100 % Client</option>
                </select>
              </div>
            </div>
          </div>

          {/* Step 3: Milestones & 1-Click Presets */}
          <div
            ref={step3Ref}
            className="tango-bento-card p-6 space-y-5"
          >
            <div className="space-y-3">
              <div>
                <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
                  {isFr
                    ? "03 · Jalons & Critères d'Acceptation Binaires"
                    : "03 · Milestones & Binary Acceptance Criteria"}
                </span>
                <h3 className="font-editorial text-2xl text-[#1F2440] mt-0.5">
                  {isFr
                    ? "Découpage des jalons (calcul exact au centime)"
                    : "Milestone breakdown (exact cent math)"}
                </h3>
              </div>

              {/* 4 One-Click Milestone Structure Presets */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
                <button
                  type="button"
                  data-testid="apply-304030-btn"
                  onClick={() => applyPreset("30_40_30")}
                  className={`tango-btn-press p-2.5 text-left border rounded-xl transition-colors ${
                    activePreset === "30_40_30"
                      ? "bg-[#1F2440] text-[#FAF6F0] border-[#1F2440]"
                      : "bg-[#FAF6F0] text-[#1F2440] border-[#1F2440]/20 hover:border-[#1F2440]"
                  }`}
                >
                  <div className="font-mono tabular-nums text-xs font-bold">
                    30 % / 40 % / 30 %
                  </div>
                  <div
                    className={`text-[11px] ${
                      activePreset === "30_40_30"
                        ? "text-[#F2B880]"
                        : "text-[#6B7290]"
                    }`}
                  >
                    {isFr ? "Standard · 3 jalons" : "Standard · 3 milestones"}
                  </div>
                </button>

                <button
                  type="button"
                  data-testid="apply-5050-btn"
                  onClick={() => applyPreset("50_50")}
                  className={`tango-btn-press p-2.5 text-left border rounded-xl transition-colors ${
                    activePreset === "50_50"
                      ? "bg-[#1F2440] text-[#FAF6F0] border-[#1F2440]"
                      : "bg-[#FAF6F0] text-[#1F2440] border-[#1F2440]/20 hover:border-[#1F2440]"
                  }`}
                >
                  <div className="font-mono tabular-nums text-xs font-bold">
                    50 % / 50 %
                  </div>
                  <div
                    className={`text-[11px] ${
                      activePreset === "50_50"
                        ? "text-[#F2B880]"
                        : "text-[#6B7290]"
                    }`}
                  >
                    {isFr ? "Acompte + Solde" : "Deposit + Final"}
                  </div>
                </button>

                <button
                  type="button"
                  data-testid="apply-403030-btn"
                  onClick={() => applyPreset("40_30_30")}
                  className={`tango-btn-press p-2.5 text-left border rounded-xl transition-colors ${
                    activePreset === "40_30_30"
                      ? "bg-[#1F2440] text-[#FAF6F0] border-[#1F2440]"
                      : "bg-[#FAF6F0] text-[#1F2440] border-[#1F2440]/20 hover:border-[#1F2440]"
                  }`}
                >
                  <div className="font-mono tabular-nums text-xs font-bold">
                    40 % / 30 % / 30 %
                  </div>
                  <div
                    className={`text-[11px] ${
                      activePreset === "40_30_30"
                        ? "text-[#F2B880]"
                        : "text-[#6B7290]"
                    }`}
                  >
                    {isFr ? "Démarrage renforcé" : "Front-loaded kickoff"}
                  </div>
                </button>

                <button
                  type="button"
                  data-testid="apply-single-milestone-btn"
                  onClick={() => applyPreset("100")}
                  className={`tango-btn-press p-2.5 text-left border rounded-xl transition-colors ${
                    activePreset === "100"
                      ? "bg-[#1F2440] text-[#FAF6F0] border-[#1F2440]"
                      : "bg-[#FAF6F0] text-[#1F2440] border-[#1F2440]/20 hover:border-[#1F2440]"
                  }`}
                >
                  <div className="font-mono tabular-nums text-xs font-bold">
                    100 %
                  </div>
                  <div
                    className={`text-[11px] ${
                      activePreset === "100"
                        ? "text-[#F2B880]"
                        : "text-[#6B7290]"
                    }`}
                  >
                    {isFr ? "1 Jalon unique" : "Single milestone"}
                  </div>
                </button>
              </div>
            </div>

            {/* Real-Time Sum Equilibrium Bar */}
            <div
              className={`p-3.5 rounded-xl border space-y-2 ${
                sumMatches
                  ? "bg-emerald-950/[0.06] border-emerald-700/35"
                  : "bg-[#F2B880]/20 border-[#E85D3D]/50"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
                <div className="flex items-center gap-2">
                  {sumMatches ? (
                    <CheckCircle2
                      className="w-4 h-4 text-emerald-700 shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <AlertTriangle
                      className="w-4 h-4 text-[#E85D3D] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <span className="text-[#1F2440]">
                    {isFr ? "Total des jalons :" : "Milestones total:"}{" "}
                    <strong
                      className={
                        sumMatches ? "text-emerald-900" : "text-[#9e2a10]"
                      }
                    >
                      {formatEurCents(milestoneSumCents, locale)}
                    </strong>{" "}
                    / {formatEurCents(totalAmountCents, locale)}{" "}
                    {sumMatches ? "✓" : ""}
                  </span>
                </div>

                {!sumMatches ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[#9e2a10] font-semibold">
                      {deltaCents > 0
                        ? isFr
                          ? `Reste à allouer : +${formatEurCents(deltaCents, locale)}`
                          : `Remaining: +${formatEurCents(deltaCents, locale)}`
                        : isFr
                          ? `Excédent : ${formatEurCents(Math.abs(deltaCents), locale)}`
                          : `Excess: ${formatEurCents(Math.abs(deltaCents), locale)}`}
                    </span>
                    <button
                      type="button"
                      onClick={handleAutoBalanceLastMilestone}
                      className="tango-btn-press inline-flex items-center gap-1 px-2.5 py-1 bg-[#1F2440] hover:bg-[#E85D3D] text-[#FAF6F0] rounded-xl text-[11px] uppercase"
                    >
                      <Scale className="w-3 h-3" aria-hidden="true" />
                      <span>
                        {isFr ? "Rééquilibrer auto" : "Auto-balance"}
                      </span>
                    </button>
                  </div>
                ) : (
                  <span className="text-emerald-900 font-semibold">
                    {isFr ? "Équilibré au centime près" : "Exact cent match"}
                  </span>
                )}
              </div>

              <div className="h-1.5 w-full rounded-full bg-white/80 overflow-hidden border border-[#1F2440]/10">
                <div
                  style={{ width: `${progressRatio}%` }}
                  className={`h-full transition-all ${
                    sumMatches ? "bg-emerald-600" : "bg-[#E85D3D]"
                  }`}
                />
              </div>
            </div>

            {/* Milestone Cards */}
            <div className="space-y-4">
              {milestones.map((ms, idx) => {
                const msCents = milestoneCentsList[idx] ?? 0;
                const sharePct =
                  totalAmountCents > 0
                    ? ((msCents / totalAmountCents) * 100).toFixed(
                        msCents % Math.max(1, Math.round(totalAmountCents / 100)) === 0
                          ? 0
                          : 1
                      )
                    : "0";
                const criteriaCount = ms.criteriaText
                  .split("\n")
                  .map((l) => l.trim())
                  .filter(Boolean).length;

                return (
                  <div
                    key={idx}
                    className="p-4 bg-[#FAF6F0] border border-[#1F2440]/15 rounded-xl space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono tabular-nums text-xs font-bold uppercase px-2 py-0.5 bg-[#1F2440] text-[#FAF6F0] rounded-xl">
                          {isFr ? `Jalon #${idx + 1}` : `Milestone #${idx + 1}`}
                        </span>
                        <span className="font-mono tabular-nums text-xs text-[#6B7290]">
                          {sharePct} % · {formatEurCents(msCents, locale)}
                        </span>
                        <span className="font-mono text-[11px] text-[#6B7290] hidden sm:inline">
                          · {criteriaCount}{" "}
                          {isFr ? "critère(s) binaire(s)" : "binary criterion"}
                        </span>
                      </div>

                      {milestones.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            setActivePreset("CUSTOM");
                            setMilestones(
                              milestones.filter((_, i) => i !== idx)
                            );
                          }}
                          className="inline-flex items-center gap-1 text-xs font-mono text-[#E85D3D] hover:underline"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                          <span>{isFr ? "Supprimer" : "Remove"}</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-mono uppercase text-[#6B7290] mb-1">
                          {isFr ? "Intitulé du jalon *" : "Milestone label *"}
                        </label>
                        <input
                          type="text"
                          required
                          value={ms.label}
                          onChange={(e) => {
                            const copy = [...milestones];
                            copy[idx] = { ...ms, label: e.target.value };
                            setMilestones(copy);
                          }}
                          className="w-full px-3 py-1.5 bg-white border border-[#1F2440]/30 text-sm rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-mono uppercase text-[#6B7290] mb-1">
                          {isFr ? "Montant (€) *" : "Amount (€) *"}
                        </label>
                        <input
                          type="number"
                          required
                          min={1}
                          step="0.01"
                          value={ms.amountInput}
                          onChange={(e) => {
                            setActivePreset("CUSTOM");
                            const copy = [...milestones];
                            copy[idx] = {
                              ...ms,
                              amountInput: e.target.value,
                            };
                            setMilestones(copy);
                          }}
                          className="w-full px-3 py-1.5 bg-white border border-[#1F2440]/30 font-mono tabular-nums text-sm rounded-xl"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-mono uppercase text-[#6B7290] mb-1">
                          {isFr
                            ? "Livrables de ce jalon"
                            : "Deliverable description"}
                        </label>
                        <input
                          type="text"
                          value={ms.description}
                          onChange={(e) => {
                            const copy = [...milestones];
                            copy[idx] = { ...ms, description: e.target.value };
                            setMilestones(copy);
                          }}
                          className="w-full px-3 py-1.5 bg-white border border-[#1F2440]/30 text-xs rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-mono uppercase text-[#6B7290] mb-1">
                          {isFr ? "Échéance cible" : "Target due date"}
                        </label>
                        <input
                          type="date"
                          value={ms.dueDate}
                          onChange={(e) => {
                            const copy = [...milestones];
                            copy[idx] = { ...ms, dueDate: e.target.value };
                            setMilestones(copy);
                          }}
                          className="w-full px-3 py-1.5 bg-white border border-[#1F2440]/30 font-mono tabular-nums text-xs rounded-xl"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-mono uppercase text-[#6B7290] mb-1">
                        {isFr
                          ? "Critères d'acceptation binaires (1 par ligne — vérifiables Oui/Non) *"
                          : "Binary acceptance criteria (1 per line — verifiable Yes/No) *"}
                      </label>
                      <textarea
                        rows={2}
                        required
                        value={ms.criteriaText}
                        onChange={(e) => {
                          const copy = [...milestones];
                          copy[idx] = { ...ms, criteriaText: e.target.value };
                          setMilestones(copy);
                        }}
                        className="w-full px-3 py-1.5 bg-white border border-[#1F2440]/30 text-xs font-mono rounded-xl"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1F2440]/15">
              <button
                type="button"
                onClick={() => {
                  setActivePreset("CUSTOM");
                  const remainingEuros =
                    deltaCents > 0 ? centsToInputStr(deltaCents) : "500";
                  setMilestones([
                    ...milestones,
                    {
                      label: isFr
                        ? `Jalon ${milestones.length + 1} — Livrables complémentaires`
                        : `Milestone ${milestones.length + 1} — Additional deliverables`,
                      description: isFr
                        ? "Livrables complémentaires"
                        : "Additional deliverables",
                      amountInput: remainingEuros,
                      dueRule: "J+30",
                      dueDate: "2026-12-30",
                      criteriaText: isFr
                        ? "Validation écrite des livrables du jalon"
                        : "Written sign-off on milestone deliverables",
                    },
                  ]);
                }}
                className="tango-btn-press inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono uppercase tracking-wider border border-[#1F2440]/30 hover:border-[#1F2440] hover:bg-[#FAF6F0] rounded-xl"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {isFr ? "+ Ajouter un jalon" : "+ Add milestone"}
                </span>
              </button>

              <span className="text-[11px] font-mono text-[#6B7290]">
                {isFr
                  ? "Aucun livrable ne pourra être soumis tant que son jalon n'est pas financé à 100 %."
                  : "Deliverables remain gated until their milestone is 100% funded."}
              </span>
            </div>
          </div>
        </div>

        {/* Right Sticky Live Agreement v1 Preview & Receipt */}
        <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-24">
          <div className="tango-aurora-card p-6 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs uppercase tracking-widest text-[#FFB067] font-semibold">
                {isFr
                  ? "Aperçu Immuable · Version 1"
                  : "Immutable Preview · Version 1"}
              </span>
              <ShieldCheck
                className="w-4 h-4 text-[#FFB067]"
                aria-hidden="true"
              />
            </div>

            <div className="space-y-1 border-b border-[#6B7290]/35 pb-4">
              <div className="font-editorial text-xl text-white leading-snug break-words">
                {title || (isFr ? "Projet sans titre" : "Untitled project")}
              </div>
              <div className="text-xs text-[#A8ADC4]">
                {freelancerBusinessName ? `${freelancerBusinessName} ↔ ` : ""}
                <strong className="text-[#FAF6F0]">
                  {selectedClientId === "NEW_INLINE"
                    ? newClientCompany ||
                      (isFr ? "Nouveau client" : "New client")
                    : selectedClient?.companyName ?? "Client"}
                </strong>
              </div>
            </div>

            {/* Financial & Fee Breakdown */}
            <div className="space-y-2.5 text-xs font-mono tabular-nums border-b border-[#6B7290]/35 pb-4">
              <div className="flex justify-between items-baseline">
                <span className="text-[#A8ADC4]">
                  {isFr ? "Montant total accord :" : "Total agreement:"}
                </span>
                <span className="text-lg font-bold text-white">
                  {formatEurCents(totalAmountCents, locale)}
                </span>
              </div>

              <div className="flex justify-between">
                <span className="text-[#A8ADC4]">
                  {isFr ? "Appel initial client :" : "Initial client funding:"}
                </span>
                <span className="text-[#F2B880] font-semibold">
                  {formatEurCents(pricing.initialFundingPrincipalCents, locale)}
                </span>
              </div>

              {pricing.remainingUnfundedPrincipalCents > 0 && (
                <div className="flex justify-between">
                  <span className="text-[#A8ADC4]">
                    {isFr ? "Rechargements suivants :" : "Subsequent top-ups:"}
                  </span>
                  <span>
                    {formatEurCents(
                      pricing.remainingUnfundedPrincipalCents,
                      locale
                    )}
                  </span>
                </div>
              )}

              <div className="pt-2 border-t border-[#6B7290]/25 flex justify-between">
                <span className="text-[#A8ADC4]">
                  {isFr ? "Barème unique :" : "Flat rate:"}
                </span>
                <span className="text-[#F2B880]">
                  {isFr ? "4,9 % HT / jalon (min. 9 €)" : "4.9% HT / milestone (min €9)"}
                </span>
              </div>

              <div className="flex justify-between">
                <span className="text-[#A8ADC4]">
                  {isFr ? "Frais totaux HT :" : "Total fee (excl. VAT):"}
                </span>
                <span>{formatEurCents(pricing.estimatedFeeHtCents, locale)}</span>
              </div>

              <div className="flex justify-between text-[11px] text-[#A8ADC4]">
                <span>{isFr ? "TVA 20 % / Total TTC :" : "20% VAT / Total TTC:"}</span>
                <span>
                  {formatEurCents(pricing.estimatedVatCents, locale)} /{" "}
                  <strong className="text-[#FAF6F0]">
                    {formatEurCents(pricing.estimatedFeeTtcCents, locale)}
                  </strong>
                </span>
              </div>

              <div className="flex justify-between text-[11px] text-[#A8ADC4]">
                <span>
                  {isFr
                    ? "Part Freelance / Client TTC :"
                    : "Freelancer / Client TTC:"}
                </span>
                <span>
                  {formatEurCents(pricing.freelancerFeeShareTtcCents, locale)} /{" "}
                  {formatEurCents(pricing.clientFeeShareTtcCents, locale)}
                </span>
              </div>

              {pricing.minimumApplied && (
                <div className="text-[11px] text-amber-300 pt-0.5">
                  {isFr
                    ? `Minimum 9,00 € HT appliqué sur ${pricing.minimumAppliedCount} jalon${pricing.minimumAppliedCount > 1 ? "s" : ""}.`
                    : `€9.00 HT minimum applied on ${pricing.minimumAppliedCount} milestone${pricing.minimumAppliedCount > 1 ? "s" : ""}.`}
                </div>
              )}

              {hasBelowMinMilestone && (
                <div className="p-2 bg-amber-950/70 border border-amber-400/40 rounded-xl text-[11px] text-amber-200">
                  {isFr
                    ? `Chaque jalon doit être ≥ ${formatEurCents(minMilestoneRequiredCents, locale)} pour ce mode de répartition.`
                    : `Each milestone must be ≥ ${formatEurCents(minMilestoneRequiredCents, locale)} for this fee bearer.`}
                </div>
              )}
            </div>

            {/* Live Schedule Preview */}
            <div className="space-y-2">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#A8ADC4]">
                {isFr
                  ? `Échéancier (${milestones.length} jalon${milestones.length > 1 ? "s" : ""})`
                  : `Schedule (${milestones.length} milestone${milestones.length > 1 ? "s" : ""})`}
              </div>
              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                {milestones.map((m, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums bg-white/5 px-2.5 py-1.5 rounded-xl"
                  >
                    <span className="truncate text-[#FAF6F0]/90">
                      J{i + 1} · {m.label}
                    </span>
                    <span className="shrink-0 text-[#F2B880] font-semibold">
                      {formatEurCents(milestoneCentsList[i] ?? 0, locale)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <p className="text-[11px] text-[#A8ADC4] leading-relaxed">
              {isFr ? (
                <>
                  La création fige l&apos;empreinte <strong>SHA-256</strong> de la{" "}
                  <strong>Version 1</strong> et ouvre les comptes miroirs à partie double.
                  Commission acquise uniquement à la libération ; en cas de remboursement,
                  seuls les frais PSP réels non remboursables sont déduits (
                  <Link
                    href="/cgu"
                    className="underline underline-offset-2 text-[#F2B880] hover:text-white"
                  >
                    CGU
                  </Link>
                  ).
                </>
              ) : (
                <>
                  Creating locks the <strong>SHA-256</strong> snapshot of{" "}
                  <strong>Version 1</strong> and initializes double-entry mirror accounts.
                  Fee is earned strictly on release; refunds deduct only actual
                  non-refundable PSP fees (
                  <Link
                    href="/en/terms"
                    className="underline underline-offset-2 text-[#F2B880] hover:text-white"
                  >
                    Terms
                  </Link>
                  ).
                </>
              )}
            </p>

            <button
              type="submit"
              data-testid="create-sequestre-submit"
              disabled={submitting || !sumMatches || hasBelowMinMilestone}
              className="tango-btn-coral w-full py-3 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium rounded-full"
            >
              {submitting
                ? isFr
                  ? "Création du séquestre..."
                  : "Creating séquestre..."
                : isFr
                  ? "Créer le séquestre (Version 1) →"
                  : "Create séquestre (Version 1) →"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
