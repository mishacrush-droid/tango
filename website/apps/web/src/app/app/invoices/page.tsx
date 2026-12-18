import React from "react";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { FileText, ShieldAlert } from "lucide-react";
import { clients, draftInvoices, sequestres } from "@tango/db";
import { formatEurCents, StatusBadge } from "@tango/ui";
import { AppShell } from "../../../components/AppShell";
import {
  getInitializedService,
  requireCurrentUser,
} from "../../../lib/server";

export const dynamic = "force-dynamic";

export default async function FreelancerInvoicesPage() {
  const user = await requireCurrentUser();
  const isFr = user.locale !== "en";
  const service = await getInitializedService();
  const db = service.db;

  const invoices = await db
    .select()
    .from(draftInvoices)
    .where(eq(draftInvoices.freelancerId, user.id))
    .orderBy(desc(draftInvoices.createdAt));

  const userSequestres = await db
    .select()
    .from(sequestres)
    .where(eq(sequestres.freelancerId, user.id));

  const userClients = await db
    .select()
    .from(clients)
    .where(eq(clients.freelancerId, user.id));

  const seqMap = new Map(userSequestres.map((s) => [s.id, s]));
  const clientMap = new Map(userClients.map((c) => [c.id, c]));

  const totalDraftHtCents = invoices.reduce(
    (acc, inv) => acc + inv.amountCents,
    0
  );

  return (
    <AppShell user={user} currentPath="/app/invoices">
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#1F2440]/15 pb-5">
          <div>
            <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
              {isFr
                ? user.isSandbox || user.isDemoPersona
                  ? "Facturation Proforma · Mode Test"
                  : "Facturation Proforma & Suivi de Jalons"
                : user.isSandbox || user.isDemoPersona
                  ? "Proforma Invoicing · Test Mode"
                  : "Proforma & Milestone Invoicing"}
            </span>
            <h1 className="font-editorial text-3xl sm:text-4xl mt-1 text-[#1F2440]">
              {isFr
                ? `Factures proforma PDF (${invoices.length})`
                : `Proforma PDF Invoices (${invoices.length})`}
            </h1>
            <p className="text-xs sm:text-sm text-[#6B7290] mt-1 max-w-2xl">
              {isFr
                ? "Aperçu, impression et téléchargement de factures proforma reliées à vos séquestres (hors flux certifié Plateforme Agréée 2026–2027)."
                : "Preview, print, and download proforma invoices synchronized with your séquestres (outside certified Plateforme Agréée e-invoicing transmission)."}
            </p>
          </div>

          <div className="bg-[#1F2440] text-[#FAF6F0] px-4 py-3 rounded-2xl font-mono tabular-nums text-xs shrink-0">
            <div className="text-[10px] uppercase text-[#F2B880]">
              {isFr ? "Volume proforma HT" : "Total proforma HT"}
            </div>
            <div className="text-lg font-bold">
              {formatEurCents(totalDraftHtCents, user.locale)}
            </div>
          </div>
        </div>

        {/* Proforma / Test Mode Disclosure */}
        <div
          data-testid="proforma-invoice-disclosure"
          className="p-4 bg-[#FAF6F0] border border-[#E85D3D]/40 rounded-2xl flex items-start gap-3 text-xs font-mono text-[#1F2440]"
        >
          <ShieldAlert
            className="w-4 h-4 text-[#E85D3D] mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <div>
            <strong>
              {isFr
                ? "Mention figurant sur chaque document proforma :"
                : "Notice printed on every generated proforma document:"}
            </strong>{" "}
            {user.isSandbox || user.isDemoPersona
              ? isFr
                ? "« FACTURE PROFORMA · MODE TEST — Document préparatoire non fiscal (hors Plateforme Agréée). »"
                : "“PROFORMA INVOICE · TEST MODE — Non-fiscal preparatory document (outside certified e-invoicing).”"
              : isFr
                ? "« FACTURE PROFORMA — Document préparatoire lié au séquestre (hors flux certifié Plateforme Agréée). »"
                : "“PROFORMA INVOICE — Preparatory milestone document (outside certified e-invoicing).”"}
          </div>
        </div>

        <div className="bg-white border border-[#1F2440]/20 rounded-2xl overflow-hidden shadow-sm">
          {invoices.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <div className="w-11 h-11 rounded-full bg-[#FAF6F0] border border-[#E0D7C9] mx-auto flex items-center justify-center text-[#E85D3D]">
                <FileText className="w-5 h-5" aria-hidden="true" />
              </div>
              <p className="text-sm text-[#6B7290] max-w-md mx-auto">
                {isFr
                  ? "Aucune facture brouillon générée pour l'instant. Ouvrez un dossier Séquestre pour générer une facture brouillon en un clic."
                  : "No draft invoice generated yet. Open any Séquestre agreement to generate a draft invoice in one click."}
              </p>
              <Link
                href="/app/sequestres"
                className="tango-btn-press inline-block px-4 py-2 bg-[#1F2440] hover:bg-[#E85D3D] text-white text-xs font-mono uppercase rounded-2xl transition-colors"
              >
                {isFr ? "Voir mes Séquestres →" : "Open Séquestres →"}
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-[#1F2440]/10">
              {invoices.map((inv) => {
                const seq = seqMap.get(inv.sequestreId);
                const client = seq ? clientMap.get(seq.clientId) : undefined;
                return (
                  <div
                    key={inv.id}
                    data-testid={`invoice-list-row-${inv.invoiceNumber}`}
                    className="p-5 hover:bg-[#FAF6F0]/40 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono tabular-nums text-sm font-bold text-[#1F2440]">
                          {inv.invoiceNumber}
                        </span>
                        <StatusBadge
                          label={
                            user.isSandbox || user.isDemoPersona
                              ? isFr
                                ? "PROFORMA · MODE TEST"
                                : "PROFORMA · TEST MODE"
                              : "PROFORMA"
                          }
                          tone="warning"
                        />
                        {client && (
                          <span className="text-xs text-[#6B7290]">
                            · {client.companyName}
                          </span>
                        )}
                      </div>
                      <div className="text-sm text-[#1F2440]">
                        Mission :{" "}
                        {seq ? (
                          <Link
                            href={`/app/sequestres/${seq.id}`}
                            className="underline font-medium hover:text-[#E85D3D]"
                          >
                            {seq.title}
                          </Link>
                        ) : (
                          inv.sequestreId
                        )}
                      </div>
                      <div className="text-xs font-mono tabular-nums text-[#6B7290]">
                        {isFr
                          ? `Émise le ${inv.issueDateIso} · Échéance ${inv.dueDateIso}`
                          : `Issued ${inv.issueDateIso} · Due ${inv.dueDateIso}`}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <div className="text-right font-mono tabular-nums mr-1">
                        <div className="text-base font-bold text-[#1F2440]">
                          {formatEurCents(inv.amountCents, user.locale)}
                        </div>
                        <div className="text-[11px] text-[#6B7290]">HT</div>
                      </div>
                      <Link
                        href={`/app/invoices/${inv.id}`}
                        data-testid={`view-invoice-${inv.invoiceNumber}`}
                        className="tango-btn-press px-3.5 py-2 border border-[#1F2440]/30 hover:border-[#1F2440] hover:bg-[#FAF6F0] text-xs font-mono uppercase rounded-2xl"
                      >
                        {isFr ? "Aperçu & Impression →" : "Preview & Print →"}
                      </Link>
                      <a
                        href={`/api/app/invoices/${inv.id}/pdf`}
                        data-testid={`pdf-invoice-${inv.invoiceNumber}`}
                        target="_blank"
                        rel="noreferrer"
                        className="tango-btn-press px-3.5 py-2 bg-[#E85D3D] hover:bg-[#d14e30] text-white text-xs font-mono uppercase rounded-2xl"
                      >
                        {isFr ? "Télécharger PDF ↗" : "Download PDF ↗"}
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
