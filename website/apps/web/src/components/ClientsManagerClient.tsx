"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Search, X } from "lucide-react";
import { TrustTierService, type RelationshipTier } from "@tango/domain";
import { formatEurCents, StatusBadge } from "@tango/ui";
import { CopyButton, InlineToastBanner, useToast } from "@/components/ui";

export interface ClientItem {
  id: string;
  name: string;
  companyName: string;
  email: string;
  cleanCompletedCount: number;
  injectedTrustedTier: boolean;
  notes: string;
  agreementCount?: number;
  totalVolumeCents?: number;
}

export function ClientsManagerClient({
  initialClients,
  locale = "fr",
}: {
  initialClients: ClientItem[];
  locale?: "fr" | "en";
}) {
  const router = useRouter();
  const toast = useToast();
  const isFr = locale !== "en";

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [injectedTrustedTier, setInjectedTrustedTier] = useState(false);

  const [query, setQuery] = useState("");
  const [tierFilter, setTierFilter] = useState<"ALL" | RelationshipTier>("ALL");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const startEdit = (c: ClientItem) => {
    setEditingId(c.id);
    setName(c.name);
    setCompanyName(c.companyName);
    setEmail(c.email);
    setNotes(c.notes);
    setInjectedTrustedTier(c.injectedTrustedTier);
    setError(null);
    setSavedBanner(null);
  };

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setCompanyName("");
    setEmail("");
    setNotes("");
    setInjectedTrustedTier(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedBanner(null);
    try {
      const res = await fetch("/api/app/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingId ?? undefined,
          name: name.trim(),
          companyName: companyName.trim(),
          email: email.trim(),
          notes: notes.trim(),
          injectedTrustedTier,
        }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !data.ok) {
        const errMsg = data.error ?? "Impossible d'enregistrer le client";
        setError(errMsg);
        toast.error(isFr ? "Échec d'enregistrement" : "Save failed", errMsg);
      } else {
        const msg = editingId
          ? isFr
            ? `Fiche client « ${companyName.trim()} » mise à jour.`
            : `Client "${companyName.trim()}" updated.`
          : isFr
            ? `Nouveau client « ${companyName.trim()} » ajouté.`
            : `Client "${companyName.trim()}" added.`;
        setSavedBanner(msg);
        toast.success(isFr ? "Client enregistré" : "Client saved", msg);
        resetForm();
        router.refresh();
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Erreur réseau";
      setError(errMsg);
      toast.error(isFr ? "Erreur réseau" : "Network error", errMsg);
    } finally {
      setSaving(false);
    }
  };

  const clientsWithTier = useMemo(
    () =>
      initialClients.map((c) => ({
        ...c,
        tier: TrustTierService.resolveTier({
          cleanCompletedCount: c.cleanCompletedCount,
          injectedTrustedOverride: c.injectedTrustedTier,
        }),
      })),
    [initialClients]
  );

  const tierCounts = useMemo(() => {
    const counts = {
      ALL: clientsWithTier.length,
      NEW: 0,
      PROVEN: 0,
      TRUSTED: 0,
    };
    for (const c of clientsWithTier) {
      counts[c.tier] += 1;
    }
    return counts;
  }, [clientsWithTier]);

  const filteredClients = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clientsWithTier.filter((c) => {
      const matchesTier = tierFilter === "ALL" || c.tier === tierFilter;
      const matchesSearch =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.companyName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.notes.toLowerCase().includes(q);
      return matchesTier && matchesSearch;
    });
  }, [clientsWithTier, query, tierFilter]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left Form Card */}
      <div className="lg:col-span-5 tango-bento-card p-6 space-y-4 lg:sticky lg:top-24">
        <div>
          <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
            {editingId
              ? isFr
                ? "Modifier le client"
                : "Edit client"
              : isFr
                ? "Nouveau client direct"
                : "New direct client"}
          </span>
          <h2 className="font-editorial text-2xl mt-1 text-[#1F2440]">
            {editingId
              ? isFr
                ? "Mettre à jour la fiche client"
                : "Update client record"
              : isFr
                ? "Ajouter un client"
                : "Add a counterparty"}
          </h2>
        </div>

        {error && (
          <InlineToastBanner
            tone="error"
            message={error}
            onDismiss={() => setError(null)}
          />
        )}

        {savedBanner && (
          <InlineToastBanner
            tone="success"
            message={savedBanner}
            onDismiss={() => setSavedBanner(null)}
          />
        )}

        <form
          onSubmit={handleSubmit}
          data-testid="client-form"
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="client-name"
              className="block text-xs font-mono uppercase text-[#6B7290] mb-1"
            >
              {isFr ? "Nom du contact décisionnaire *" : "Decision-maker name *"}
            </label>
            <input
              id="client-name"
              data-testid="client-name-input"
              required
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Antoine Mercier"
              className="w-full px-3.5 py-2.5 border border-[#141833]/20 text-sm rounded-xl"
            />
          </div>

          <div>
            <label
              htmlFor="client-company"
              className="block text-xs font-mono uppercase text-[#6B7290] mb-1"
            >
              {isFr ? "Société / Structure cliente *" : "Client company *"}
            </label>
            <input
              id="client-company"
              data-testid="client-company-input"
              required
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Maison Lumière SAS"
              className="w-full px-3.5 py-2.5 border border-[#141833]/20 text-sm rounded-xl"
            />
          </div>

          <div>
            <label
              htmlFor="client-email"
              className="block text-xs font-mono uppercase text-[#6B7290] mb-1"
            >
              {isFr
                ? "E-mail du signataire / payeur *"
                : "Signatory / payer email *"}
            </label>
            <input
              id="client-email"
              data-testid="client-email-input"
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="antoine.mercier@maison-lumiere.fr"
              className="w-full px-3.5 py-2.5 border border-[#141833]/20 text-sm rounded-xl"
            />
          </div>

          <div>
            <label
              htmlFor="client-notes"
              className="block text-xs font-mono uppercase text-[#6B7290] mb-1"
            >
              {isFr ? "Notes relationnelles" : "Relationship notes"}
            </label>
            <textarea
              id="client-notes"
              data-testid="client-notes-input"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-[#141833]/20 text-sm rounded-xl"
            />
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[#5E6687] p-3.5 bg-[#FFF6ED] border border-[#EFE7DA] rounded-xl cursor-pointer">
            <input
              type="checkbox"
              checked={injectedTrustedTier}
              onChange={(e) => setInjectedTrustedTier(e.target.checked)}
              className="mt-0.5 accent-[#E85D3D]"
            />
            <span>
              {isFr ? (
                <>
                  Marquer comme{" "}
                  <strong className="text-[#1F2440]">client récurrent vérifié</strong>{" "}
                  (badge d&apos;historique uniquement — tarif fixe 4,9 % HT)
                </>
              ) : (
                <>
                  Mark as{" "}
                  <strong className="text-[#1F2440]">verified repeat client</strong>{" "}
                  (history badge only — flat 4.9% excl. VAT applies)
                </>
              )}
            </span>
          </label>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              data-testid="client-save-btn"
              disabled={saving}
              className="tango-btn-coral px-5 py-2.5 disabled:opacity-50 text-sm font-medium rounded-full"
            >
              {saving
                ? isFr
                  ? "Enregistrement..."
                  : "Saving..."
                : editingId
                  ? isFr
                    ? "Enregistrer les modifications"
                    : "Save changes"
                  : isFr
                    ? "Ajouter le client"
                    : "Add client"}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="px-4 py-2.5 text-xs font-mono border border-[#141833]/20 hover:bg-[#FFF6ED] rounded-full"
              >
                {isFr ? "Annuler" : "Cancel"}
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Right Directory + Search & Quick-Filter */}
      <div className="lg:col-span-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-editorial text-2xl text-[#1F2440]">
            {isFr
              ? `Répertoire clients & Historique (${initialClients.length})`
              : `Client Directory & History (${initialClients.length})`}
          </h2>
        </div>

        {/* Search + Tier Filter Strip */}
        <div className="tango-bento-card p-4 space-y-3">
          <div className="relative">
            <Search
              className="w-4 h-4 text-[#6B7290] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              data-testid="clients-search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                isFr
                  ? "Rechercher par société, nom ou e-mail..."
                  : "Search by company, contact name, or email..."
              }
              className="w-full pl-9 pr-8 py-2 border border-[#141833]/20 text-sm rounded-full"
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

          <div className="flex flex-wrap gap-2">
            {(
              [
                {
                  id: "ALL",
                  label: isFr ? "Tous" : "All",
                  count: tierCounts.ALL,
                },
                {
                  id: "NEW",
                  label: isFr ? "Nouveau" : "New",
                  count: tierCounts.NEW,
                },
                {
                  id: "PROVEN",
                  label: isFr ? "1+ mission close" : "1+ clean project",
                  count: tierCounts.PROVEN,
                },
                {
                  id: "TRUSTED",
                  label: isFr ? "Récurrent vérifié" : "Verified repeat",
                  count: tierCounts.TRUSTED,
                },
              ] as const
            ).map((pill) => {
              const active = tierFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setTierFilter(pill.id)}
                  className={`tango-btn-press inline-flex items-center gap-1.5 px-3 py-1 text-xs font-mono tabular-nums rounded-full border transition-colors ${
                    active
                      ? "bg-[#141833] text-white border-[#141833]"
                      : "bg-white text-[#141833] border-[#141833]/15 hover:border-[#141833]/45"
                  }`}
                >
                  <span>{pill.label}</span>
                  <span
                    className={`text-[10px] px-1.5 rounded-sm ${
                      active
                        ? "bg-white/15 text-[#F2B880]"
                        : "bg-[#FAF6F0] text-[#6B7290]"
                    }`}
                  >
                    {pill.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {filteredClients.length === 0 ? (
          <div className="bg-white border border-dashed border-[#1F2440]/25 p-8 rounded-sm text-center text-sm text-[#6B7290]">
            {isFr
              ? "Aucun client ne correspond à votre filtre actuel."
              : "No client matches your current filter."}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredClients.map((c) => {
              const rateBadge = isFr ? "4,9 % HT / jalon" : "4.9% HT / milestone";
              const historyLabel =
                c.tier === "TRUSTED"
                  ? isFr
                    ? "Récurrent vérifié"
                    : "Verified repeat"
                  : c.tier === "PROVEN"
                    ? isFr
                      ? "Historique prouvé"
                      : "Proven history"
                    : isFr
                      ? "Nouveau client"
                      : "New client";

              return (
                <div
                  key={c.id}
                  data-testid={`client-row-${c.email}`}
                  className={`tango-bento-card p-5 transition-colors space-y-3 ${
                    editingId === c.id
                      ? "border-[#FF5436] ring-2 ring-[#FF5436]/15"
                      : "hover:border-[#141833]/35"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-editorial text-xl text-[#1F2440]">
                          {c.companyName}
                        </span>
                        <StatusBadge
                          label={historyLabel}
                          tone={
                            c.tier === "TRUSTED"
                              ? "success"
                              : c.tier === "PROVEN"
                                ? "info"
                                : "warning"
                          }
                        />
                        <span className="font-mono tabular-nums text-[11px] text-[#6B7290]">
                          {rateBadge}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B7290]">
                        <span>
                          Contact :{" "}
                          <strong className="text-[#1F2440]">{c.name}</strong> (
                          <span className="font-mono">{c.email}</span>)
                        </span>
                        <CopyButton
                          value={c.email}
                          size="xs"
                          variant="ghost"
                          locale={locale}
                          iconOnly={true}
                          ariaLabel={`Copier ${c.email}`}
                        />
                      </div>
                      {c.notes && (
                        <p className="text-xs text-[#1F2440]/80 italic pt-0.5">
                          {c.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => startEdit(c)}
                        className="tango-btn-press px-3.5 py-1.5 text-xs font-mono border border-[#141833]/20 hover:border-[#141833] hover:bg-[#FFF6ED] rounded-full"
                      >
                        {isFr ? "Modifier" : "Edit"}
                      </button>
                      <Link
                        href={`/app/sequestres/new?clientId=${encodeURIComponent(c.id)}`}
                        className="tango-btn-press inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-mono uppercase bg-[#141833] hover:bg-[#FF5436] text-white rounded-full transition-colors"
                      >
                        <Plus className="w-3 h-3" aria-hidden="true" />
                        <span>{isFr ? "Séquestre" : "New Séquestre"}</span>
                      </Link>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-[#1F2440]/10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[#6B7290]">
                    <span>
                      {c.cleanCompletedCount}{" "}
                      {isFr
                        ? "séquestre(s) terminé(s) sans litige"
                        : "clean completed agreement(s)"}
                    </span>
                    {c.agreementCount !== undefined && c.agreementCount > 0 && (
                      <span>
                        {c.agreementCount}{" "}
                        {isFr ? "dossier(s) · Cumul :" : "agreement(s) · Volume:"}{" "}
                        <strong className="text-[#1F2440]">
                          {formatEurCents(c.totalVolumeCents ?? 0, locale)}
                        </strong>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
