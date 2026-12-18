import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { clients, draftInvoices, sequestres, users } from "@tango/db";
import { formatEurCents, StatusBadge } from "@tango/ui";
import { AppShell } from "../../../../components/AppShell";
import { CopyButton } from "../../../../components/ui";
import {
  getInitializedService,
  requireCurrentUser,
} from "../../../../lib/server";
import { PrintInvoiceButton } from "./PrintInvoiceButton";

export const dynamic = "force-dynamic";

export default async function FreelancerInvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireCurrentUser();
  const isFr = user.locale !== "en";
  const service = await getInitializedService();
  const db = service.db;

  const [inv] = await db
    .select()
    .from(draftInvoices)
    .where(eq(draftInvoices.id, id));

  if (!inv || (inv.freelancerId !== user.id && user.role !== "OPS")) {
    notFound();
  }

  // Always resolve the actual freelancer issuer so OPS viewers see accurate issuer details
  const [issuerRow] = await db
    .select()
    .from(users)
    .where(eq(users.id, inv.freelancerId));
  const issuer = issuerRow ?? user;

  const [seq] = await db
    .select()
    .from(sequestres)
    .where(eq(sequestres.id, inv.sequestreId));

  const [client] = seq
    ? await db.select().from(clients).where(eq(clients.id, seq.clientId))
    : [null];

  return (
    <AppShell user={user} currentPath="/app/invoices">
      <div className="space-y-6 max-w-4xl mx-auto">
        {/* Top Action Bar (Hidden in @media print) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/app/invoices"
              className="text-xs font-mono uppercase text-[#6B7290] hover:text-[#1F2440]"
            >
              {isFr
                ? "← Retour aux factures proforma"
                : "← Back to proforma invoices"}
            </Link>
            {seq && (
              <Link
                href={`/app/sequestres/${seq.id}`}
                className="text-xs font-mono uppercase underline text-[#1F2440] hover:text-[#E85D3D]"
              >
                {isFr ? "Ouvrir le séquestre associé →" : "Open séquestre →"}
              </Link>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <CopyButton
              value={inv.invoiceNumber}
              size="sm"
              variant="subtle"
              locale={user.locale}
              label={isFr ? "Copier n°" : "Copy #"}
              className="no-print"
            />
            <PrintInvoiceButton locale={user.locale} />
            <a
              href={`/api/app/invoices/${inv.id}/pdf`}
              data-testid="download-invoice-pdf-detail-btn"
              target="_blank"
              rel="noreferrer"
              className="tango-btn-press px-4 py-2.5 bg-[#E85D3D] hover:bg-[#d14e30] text-white text-xs font-mono uppercase rounded-2xl"
            >
              {isFr ? "Télécharger le PDF Proforma ↗" : "Download Proforma PDF ↗"}
            </a>
          </div>
        </div>

        {/* Print-Ready A4 Invoice Document Sheet */}
        <div
          data-testid="draft-invoice-preview-sheet"
          className="bg-white border-2 border-[#1F2440]/25 p-8 md:p-12 rounded-2xl space-y-8 shadow-sm"
        >
          {/* Proforma / Test Mode Watermark Banner */}
          <div
            data-testid="draft-invoice-watermark"
            className="p-3.5 bg-[#E85D3D]/10 border border-[#E85D3D]/50 rounded-2xl text-xs font-mono font-bold text-[#1F2440] text-center uppercase tracking-wider"
          >
            {issuer.isSandbox || issuer.isDemoPersona
              ? isFr
                ? "FACTURE PROFORMA · MODE TEST — Document préparatoire non fiscal (hors Plateforme Agréée)."
                : "PROFORMA INVOICE · TEST MODE — Non-fiscal preparatory document (outside certified e-invoicing)."
              : isFr
                ? "FACTURE PROFORMA — Document préparatoire lié au séquestre (hors flux certifié Plateforme Agréée)."
                : "PROFORMA INVOICE — Preparatory milestone document (outside certified e-invoicing)."}
          </div>

          <div className="flex flex-col md:flex-row justify-between gap-6 border-b border-[#1F2440]/15 pb-6">
            <div className="space-y-1.5">
              <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
                {isFr ? "Émetteur (Freelance)" : "Issuer (Freelancer)"}
              </span>
              <div className="font-editorial text-2xl sm:text-3xl font-bold text-[#1F2440]">
                {issuer.businessName || issuer.displayName}
              </div>
              {issuer.businessName && (
                <div className="text-xs text-[#1F2440]/80">
                  {issuer.displayName}
                </div>
              )}
              <div className="text-xs font-mono tabular-nums text-[#6B7290]">
                SIRET : {issuer.siret || (isFr ? "Non renseigné" : "Not provided")}
              </div>
              <div className="text-xs text-[#6B7290]">
                {issuer.address || "France"}
              </div>
              <div className="text-xs font-mono text-[#6B7290]">
                {issuer.email}
              </div>
            </div>

            <div className="space-y-1.5 md:text-right">
              <div className="flex md:justify-end">
                <StatusBadge
                  label={
                    issuer.isSandbox || issuer.isDemoPersona
                      ? isFr
                        ? "PROFORMA · MODE TEST"
                        : "PROFORMA · TEST MODE"
                      : "PROFORMA"
                  }
                  tone="warning"
                />
              </div>
              <div className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-[#1F2440]">
                {inv.invoiceNumber}
              </div>
              <div className="text-xs font-mono tabular-nums text-[#6B7290]">
                {isFr ? "Date d'émission :" : "Issue date:"} {inv.issueDateIso}
              </div>
              <div className="text-xs font-mono tabular-nums text-[#6B7290]">
                {isFr ? "Date d'échéance :" : "Due date:"} {inv.dueDateIso}
              </div>
              {seq && (
                <div className="text-xs font-mono text-[#6B7290]">
                  Séquestre : v{seq.currentVersion} ({seq.id})
                </div>
              )}
            </div>
          </div>

          {/* Recipient & Mission Summary */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {client && (
              <div className="p-4 bg-[#FAF6F0] border border-[#1F2440]/15 rounded-2xl space-y-1">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#6B7290]">
                  {isFr ? "Destinataire (Client)" : "Bill To (Client)"}
                </span>
                <div className="font-semibold text-sm text-[#1F2440]">
                  {client.companyName}
                </div>
                <div className="text-xs text-[#1F2440]/85">{client.name}</div>
                <div className="text-xs font-mono text-[#6B7290]">
                  {client.email}
                </div>
              </div>
            )}

            {seq && (
              <div className="p-4 bg-[#FAF6F0] border border-[#1F2440]/15 rounded-2xl space-y-1">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#6B7290]">
                  {isFr ? "Référence du Séquestre" : "Agreement Reference"}
                </span>
                <div className="font-semibold text-sm text-[#1F2440]">
                  {seq.title}
                </div>
                <div className="text-xs font-mono tabular-nums text-[#6B7290]">
                  {isFr ? "Accord" : "Agreement"} v{seq.currentVersion} ·{" "}
                  {seq.fundingMode === "ACOMPTE_30"
                    ? "Acompte 30 %"
                    : "100 % Intégral"}
                </div>
              </div>
            )}
          </div>

          {/* Line Items Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b-2 border-[#1F2440]/20 text-[#6B7290] uppercase">
                  <th className="py-2.5 pr-4">
                    {isFr ? "Désignation de la prestation" : "Description"}
                  </th>
                  <th className="py-2.5 px-2 text-right">
                    {isFr ? "Qté" : "Qty"}
                  </th>
                  <th className="py-2.5 px-2 text-right">
                    {isFr ? "Prix unitaire HT" : "Unit price (excl. VAT)"}
                  </th>
                  <th className="py-2.5 pl-2 text-right">
                    {isFr ? "Total HT" : "Line total"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F2440]/10">
                {inv.lineItemsJson.map((line, idx) => (
                  <tr key={idx}>
                    <td className="py-3.5 pr-4 font-sans text-sm text-[#1F2440]">
                      {line.description}
                    </td>
                    <td className="py-3.5 px-2 text-right">{line.quantity}</td>
                    <td className="py-3.5 px-2 text-right">
                      {formatEurCents(line.unitAmountCents, user.locale)}
                    </td>
                    <td className="py-3.5 pl-2 text-right font-bold text-[#1F2440]">
                      {formatEurCents(line.totalAmountCents, user.locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[#1F2440] text-base font-bold">
                  <td colSpan={3} className="pt-4 text-right pr-4 text-[#1F2440]">
                    {isFr ? "Total HT (Brouillon)" : "Total Excl. VAT (Draft)"}
                  </td>
                  <td className="pt-4 text-right text-[#E85D3D]">
                    {formatEurCents(inv.amountCents, user.locale)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Statutory & E-Invoicing Notice Footer */}
          <div className="pt-5 border-t border-[#1F2440]/15 text-xs font-mono text-[#6B7290] space-y-2 leading-relaxed">
            {inv.notes && (
              <div>
                <strong className="text-[#1F2440]">Note :</strong> {inv.notes}
              </div>
            )}
            <div>
              <strong className="text-[#1F2440]">
                {isFr
                  ? "Cadre facturation électronique :"
                  : "E-Invoicing Regulatory Notice:"}
              </strong>{" "}
              {isFr
                ? "Ce document proforma synthétise l'échéancier de votre accord Tango Séquestre. Il ne se substitue pas à un flux certifié Factur-X / UBL / CII transmis via une Plateforme Agréée (calendrier réglementaire français 2026–2027)."
                : "This proforma statement summarizes your Tango Séquestre milestone schedule. It is not a certified Factur-X / UBL / CII transmission via a French Plateforme Agréée (2026–2027 regulatory mandate)."}
            </div>
            <div>
              {isFr
                ? "Rappel indicatif B2B (Art. L. 441-10 C. com.) : indemnité forfaitaire légale pour frais de recouvrement de 40,00 € en cas de retard sur créance commerciale réelle."
                : "Indicative French B2B statutory reference (Art. L. 441-10 C. com.): €40.00 fixed recovery indemnity applies on live commercial receivables."}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
