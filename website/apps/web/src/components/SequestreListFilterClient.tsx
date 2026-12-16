"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ExternalLink, Search, X } from "lucide-react";
import { formatEurCents, StatusBadge } from "@tango/ui";
import { CopyButton } from "@/components/ui";

export interface SequestreListEntry {
  id: string;
  title: string;
  clientCompany: string;
  clientName: string;
  totalAmountCents: number;
  estimatedFeeCents: number;
  fundingMode: string;
  relationshipTier: string;
  status: string;
  fundingProjection: string;
  isDisputed: boolean;
  currentVersion: number;
  milestoneTotalCount?: number;
  milestoneFundedCount?: number;
  milestoneReleasedCount?: number;
  updatedAtIso?: string;
  demoClientToken: string | null;
}

type SortKey = "RECENT" | "AMOUNT_DESC" | "AMOUNT_ASC";

export function SequestreListFilterClient({
  items,
  locale,
}: {
  items: SequestreListEntry[];
  locale: "fr" | "en";
}) {
  const isFr = locale !== "en";
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState<SortKey>("RECENT");

  const matchesFilterTab = (item: SequestreListEntry, tabId: string) => {
    if (tabId === "ALL") return true;
    if (tabId === "DISPUTED") return item.isDisputed;
    return item.status === tabId || item.fundingProjection === tabId;
  };

  const tabDefinitions = useMemo(
    () => [
      { id: "ALL", label: isFr ? "Tous" : "All" },
      { id: "DRAFT", label: isFr ? "Brouillons" : "Drafts" },
      {
        id: "AWAITING_ACCEPTANCE",
        label: isFr ? "Attente acceptation" : "Awaiting sign-off",
      },
      { id: "ACTIVE", label: isFr ? "Actifs" : "Active" },
      {
        id: "PARTIALLY_FUNDED",
        label: isFr ? "Financés partiellement" : "Partially funded",
      },
      {
        id: "FULLY_FUNDED",
        label: isFr ? "Financés 100 %" : "100% funded",
      },
      { id: "DISPUTED", label: isFr ? "En litige" : "Disputed" },
      { id: "COMPLETED", label: isFr ? "Terminés" : "Completed" },
      { id: "REFUNDED", label: isFr ? "Remboursés" : "Refunded" },
    ],
    [isFr]
  );

  const countsByTab = useMemo(() => {
    const map: Record<string, number> = {};
    for (const t of tabDefinitions) {
      map[t.id] = items.filter((item) => matchesFilterTab(item, t.id)).length;
    }
    return map;
  }, [items, tabDefinitions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = items.filter((item) => {
      const matchesSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.clientCompany.toLowerCase().includes(q) ||
        item.clientName.toLowerCase().includes(q);
      return matchesSearch && matchesFilterTab(item, statusFilter);
    });

    if (sortBy === "AMOUNT_DESC") {
      return [...base].sort((a, b) => b.totalAmountCents - a.totalAmountCents);
    }
    if (sortBy === "AMOUNT_ASC") {
      return [...base].sort((a, b) => a.totalAmountCents - b.totalAmountCents);
    }
    return base;
  }, [items, query, statusFilter, sortBy]);

  const filteredTotalCents = useMemo(
    () => filtered.reduce((acc, item) => acc + item.totalAmountCents, 0),
    [filtered]
  );

  return (
    <div className="space-y-5">
      {/* Search, Sort & Status Filter Bar */}
      <div className="bg-white border border-[#1F2440]/20 p-4 rounded-sm space-y-3.5 shadow-sm">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-[#6B7290] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              data-testid="sequestre-search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                isFr
                  ? "Rechercher par titre de projet ou client..."
                  : "Search by project title or client..."
              }
              className="w-full pl-9 pr-8 py-2 border border-[#1F2440]/30 text-sm rounded-sm"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label={isFr ? "Effacer la recherche" : "Clear search"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7290] hover:text-[#1F2440]"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
            <span className="text-xs font-mono tabular-nums text-[#6B7290]">
              {filtered.length}/{items.length} ·{" "}
              <strong className="text-[#1F2440]">
                {formatEurCents(filteredTotalCents, locale)}
              </strong>
            </span>
            <select
              aria-label={isFr ? "Trier les séquestres" : "Sort agreements"}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="px-3 py-2 border border-[#1F2440]/25 text-xs font-mono bg-white rounded-sm"
            >
              <option value="RECENT">
                {isFr ? "Tri : Activité récente" : "Sort: Recent activity"}
              </option>
              <option value="AMOUNT_DESC">
                {isFr ? "Tri : Montant décroissant" : "Sort: Highest amount"}
              </option>
              <option value="AMOUNT_ASC">
                {isFr ? "Tri : Montant croissant" : "Sort: Lowest amount"}
              </option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-2 border-t border-[#1F2440]/10">
          {tabDefinitions.map((tab) => {
            const count = countsByTab[tab.id] ?? 0;
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`tango-btn-press inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono tabular-nums rounded-sm border transition-colors ${
                  active
                    ? "bg-[#1F2440] text-[#FAF6F0] border-[#1F2440]"
                    : count === 0 && tab.id !== "ALL"
                      ? "bg-[#FAF6F0]/60 text-[#6B7290] border-[#1F2440]/10 hover:border-[#1F2440]/30"
                      : "bg-white text-[#1F2440] border-[#1F2440]/20 hover:border-[#1F2440]"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-sm ${
                    active
                      ? "bg-white/15 text-[#F2B880]"
                      : "bg-[#FAF6F0] text-[#6B7290]"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-dashed border-[#1F2440]/25 p-8 rounded-sm text-center space-y-3">
          <p className="text-sm text-[#6B7290]">
            {isFr
              ? "Aucun séquestre ne correspond à votre recherche ou filtre actuel."
              : "No séquestre agreement matches your current search or filter."}
          </p>
          {(query || statusFilter !== "ALL") && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setStatusFilter("ALL");
              }}
              className="px-3.5 py-1.5 text-xs font-mono uppercase border border-[#1F2440]/30 rounded-sm hover:bg-[#FAF6F0]"
            >
              {isFr ? "Réinitialiser les filtres" : "Reset filters"}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const totalMs = Math.max(1, item.milestoneTotalCount ?? 1);
            const fundedMs = item.milestoneFundedCount ?? 0;
            const releasedMs = item.milestoneReleasedCount ?? 0;
            const pctFunded = Math.round((fundedMs / totalMs) * 100);

            return (
              <div
                key={item.id}
                className="bg-white border border-[#1F2440]/20 hover:border-[#1F2440]/45 p-5 rounded-sm shadow-sm transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge
                      label={item.status}
                      tone={
                        item.status === "COMPLETED"
                          ? "success"
                          : item.status === "ACTIVE"
                            ? "navy"
                            : "neutral"
                      }
                    />
                    <StatusBadge
                      label={item.fundingProjection}
                      tone={
                        item.fundingProjection === "FULLY_FUNDED"
                          ? "success"
                          : item.fundingProjection === "PARTIALLY_FUNDED"
                            ? "warning"
                            : "neutral"
                      }
                    />
                    {item.isDisputed && (
                      <StatusBadge label="DISPUTED" tone="danger" />
                    )}
                    <span className="font-mono tabular-nums text-xs text-[#6B7290]">
                      v{item.currentVersion} ·{" "}
                      {item.fundingMode === "ACOMPTE_30"
                        ? isFr
                          ? "Acompte 30 %"
                          : "30% Deposit"
                        : isFr
                          ? "100 % Intégral"
                          : "100% Upfront"}
                    </span>
                  </div>

                  <Link
                    href={`/app/sequestres/${item.id}`}
                    className="font-editorial text-xl sm:text-2xl hover:text-[#E85D3D] transition-colors block truncate text-[#1F2440]"
                  >
                    {item.title}
                  </Link>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6B7290]">
                    <span>
                      Client :{" "}
                      <strong className="text-[#1F2440]">
                        {item.clientCompany}
                      </strong>{" "}
                      ({item.clientName})
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {isFr
                        ? `Palier ${item.relationshipTier}`
                        : `Tier ${item.relationshipTier}`}
                    </span>
                    {item.milestoneTotalCount !== undefined && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {releasedMs}/{item.milestoneTotalCount}{" "}
                          {isFr ? "libérés" : "released"}
                        </span>
                      </>
                    )}
                  </div>

                  {item.milestoneTotalCount !== undefined && (
                    <div className="flex items-center gap-3 pt-0.5 max-w-sm">
                      <div className="flex-1 h-1.5 bg-[#FAF6F0] border border-[#1F2440]/10 rounded-full overflow-hidden">
                        <div
                          style={{ width: `${pctFunded}%` }}
                          className={`h-full ${
                            item.isDisputed
                              ? "bg-[#E85D3D]"
                              : item.status === "COMPLETED"
                                ? "bg-emerald-600"
                                : "bg-[#1F2440]"
                          }`}
                        />
                      </div>
                      <span className="font-mono tabular-nums text-[11px] text-[#6B7290]">
                        {fundedMs}/{item.milestoneTotalCount}{" "}
                        {isFr ? "financés" : "funded"}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 pt-3 lg:pt-0 border-t lg:border-t-0 border-[#1F2440]/10 shrink-0">
                  <div className="lg:text-right">
                    <div className="font-mono tabular-nums text-lg font-bold text-[#1F2440]">
                      {formatEurCents(item.totalAmountCents, locale)}
                    </div>
                    <div className="font-mono tabular-nums text-[11px] text-[#6B7290]">
                      {isFr ? "Estimation frais :" : "Est. fee:"}{" "}
                      {formatEurCents(item.estimatedFeeCents, locale)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {item.demoClientToken && (
                      <>
                        <CopyButton
                          value={`/s/${item.demoClientToken}`}
                          resolveOrigin={true}
                          size="sm"
                          variant="subtle"
                          locale={locale}
                          label={isFr ? "Copier lien" : "Copy link"}
                          copiedLabel={isFr ? "Lien copié !" : "Copied!"}
                        />
                        <Link
                          href={`/s/${item.demoClientToken}`}
                          className="tango-btn-press inline-flex items-center gap-1 px-3 py-2 text-xs font-mono border border-[#1F2440]/30 hover:border-[#1F2440] hover:bg-[#FAF6F0] rounded-sm"
                        >
                          <span>{isFr ? "Lien Client" : "Client Link"}</span>
                          <ExternalLink
                            className="w-3 h-3"
                            aria-hidden="true"
                          />
                        </Link>
                      </>
                    )}
                    <Link
                      href={`/app/sequestres/${item.id}`}
                      className="tango-btn-press px-4 py-2 bg-[#1F2440] hover:bg-[#E85D3D] text-[#FAF6F0] text-xs font-mono uppercase rounded-sm transition-colors"
                    >
                      {isFr ? "Détail →" : "Open →"}
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
