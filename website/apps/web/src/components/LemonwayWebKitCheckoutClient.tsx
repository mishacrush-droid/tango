"use client";

import React, { useState } from "react";
import { CheckCircle2, CreditCard, Lock, ShieldCheck, XCircle } from "lucide-react";

interface Props {
  webKitToken: string;
  transactionId: number;
  escrowAccountId: string;
  totalAmountCents: number;
  locale: "fr" | "en";
}

function formatEur(cents: number, locale: "fr" | "en"): string {
  return new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-IE", {
    style: "currency",
    currency: "EUR",
  }).format(cents / 100);
}

export function LemonwayWebKitCheckoutClient({
  webKitToken,
  transactionId,
  escrowAccountId,
  totalAmountCents,
  locale,
}: Props) {
  const isFr = locale === "fr";
  const [selectedCard, setSelectedCard] = useState<
    "SUCCESS_FRICTIONLESS" | "SUCCESS_CHALLENGE_3DS" | "DECLINED_3DS"
  >("SUCCESS_FRICTIONLESS");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function submit3dsOutcome(
    outcome:
      | "SUCCESS_FRICTIONLESS"
      | "SUCCESS_CHALLENGE_3DS"
      | "DECLINED_3DS"
      | "CANCELLED"
  ) {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/lemonway-emulator/hosted-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "complete_webkit_3ds",
          webKitToken,
          outcome,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        redirectUrl?: string;
        error?: string;
      };
      if (!res.ok || !data.redirectUrl) {
        throw new Error(data.error ?? "Erreur WebKit 3DS");
      }
      window.location.assign(data.redirectUrl);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Erreur lors de la validation 3DS"
      );
      setSubmitting(false);
    }
  }

  const cardProfiles = [
    {
      id: "SUCCESS_FRICTIONLESS" as const,
      brand: "CB · VISA",
      maskedPan: "4970 •••• •••• 0000",
      exp: "12/28",
      titleFr: "Autorisation 3DS v2 Frictionless — Succès immédiat",
      titleEn: "3DS v2 Frictionless Authorization — Instant Success",
      descFr:
        "Carte de test officielle Lemonway Sandbox · Règlement confirmé + Webhook signé (Catégorie 22).",
      descEn:
        "Official Lemonway Sandbox test card · Confirmed settlement + signed Webhook (Category 22).",
      tone: "emerald",
    },
    {
      id: "SUCCESS_CHALLENGE_3DS" as const,
      brand: "MASTERCARD",
      maskedPan: "5134 •••• •••• 0019",
      exp: "09/28",
      titleFr: "Authentification forte DSP2 (Challenge OTP validé)",
      titleEn: "PSD2 Strong Customer Authentication (OTP Challenge Passed)",
      descFr:
        "Valide le parcours d'authentification forte bancaire 3D Secure 2.2 avant cantonnement.",
      descEn:
        "Simulates full PSD2 3D Secure 2.2 bank challenge verification before escrow safeguarding.",
      tone: "emerald",
    },
    {
      id: "DECLINED_3DS" as const,
      brand: "VISA TEST REFUS",
      maskedPan: "4970 •••• •••• 0002",
      exp: "12/28",
      titleFr: "Refus d'authentification 3DS / Fonds insuffisants",
      titleEn: "3DS Authentication Declined / Insufficient Funds",
      descFr:
        "Vérifie qu'aucune écriture comptable n'est enregistrée en cas de refus bancaire.",
      descEn:
        "Verifies zero ledger journal entries are posted when bank authorization is declined.",
      tone: "coral",
    },
  ];

  return (
    <div
      className="min-h-screen bg-[#0D1021] text-white flex flex-col justify-between py-10 px-4"
      data-testid="lemonway-webkit-checkout-page"
    >
      <div className="max-w-xl w-full mx-auto space-y-6">
        <div className="flex items-center justify-between border-b border-white/12 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/18 border border-emerald-400/35 text-emerald-300">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-300">
                LEMONWAY WEBKIT · SANDBOX 3DS V2
              </p>
              <p className="text-xs text-white/65">
                {isFr
                  ? "Établissement de Paiement Agréé ACPR (CIB 16568)"
                  : "ACPR-Licensed Payment Institution (CIB 16568)"}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/8 border border-white/15 px-3 py-1 font-mono text-[11px] text-white/80">
            <Lock className="h-3 w-3 text-emerald-400" />
            TLS · 3DS 2.2
          </span>
        </div>

        <div className="rounded-[20px] bg-white text-[#15182B] p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#15182B]/10 pb-5">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#5E6582]">
                {isFr ? "Marchand & Compte Cantonné" : "Merchant & Segregated Wallet"}
              </p>
              <h1 className="font-serif text-2xl text-[#15182B] mt-0.5">
                Tango Séquestre
              </h1>
              <p className="font-mono text-xs text-[#5E6582] mt-1">
                Wallet : <span className="text-[#15182B] font-semibold">{escrowAccountId}</span> · Tx #{transactionId}
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#5E6582]">
                {isFr ? "Montant à sécuriser" : "Amount to safeguard"}
              </p>
              <p
                className="font-mono text-3xl font-bold text-[#15182B] mt-0.5"
                data-testid="lw-webkit-amount"
              >
                {formatEur(totalAmountCents, locale)}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <p className="font-mono text-xs uppercase tracking-[0.1em] text-[#5E6582]">
              {isFr
                ? "Sélectionnez un profil de carte de test Sandbox (aucune donnée bancaire réelle)"
                : "Select a Sandbox test card profile (no real card credentials collected)"}
            </p>

            <div className="space-y-2.5">
              {cardProfiles.map((card) => {
                const active = selectedCard === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    data-testid={`lw-card-option-${card.id.toLowerCase()}`}
                    onClick={() => setSelectedCard(card.id)}
                    className={`w-full text-left rounded-2xl border p-4 transition-all ${
                      active
                        ? "border-[#FF5A36] bg-[#FF5A36]/6 ring-2 ring-[#FF5A36]/20"
                        : "border-[#15182B]/12 hover:border-[#15182B]/30 bg-[#FFFDF9]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-[#15182B]">
                        <CreditCard className="h-4 w-4 text-[#FF5A36]" />
                        {card.brand} · {card.maskedPan}
                      </span>
                      <span className="font-mono text-[11px] text-[#5E6582]">
                        EXP {card.exp}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[#15182B] mt-1.5">
                      {isFr ? card.titleFr : card.titleEn}
                    </p>
                    <p className="text-xs text-[#5E6582] mt-0.5">
                      {isFr ? card.descFr : card.descEn}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {errorMsg ? (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
              {errorMsg}
            </div>
          ) : null}

          <div className="space-y-3 pt-1">
            <button
              type="button"
              disabled={submitting}
              data-testid="lw-webkit-pay-success-btn"
              onClick={() => submit3dsOutcome(selectedCard)}
              className="w-full rounded-xl bg-[#FF5A36] hover:bg-[#E84D2B] disabled:opacity-60 text-white font-medium py-3.5 px-5 text-sm shadow-md transition-all flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="h-4 w-4" />
              {submitting
                ? isFr
                  ? "Traitement 3D Secure v2 & Webhook Lemonway…"
                  : "Processing 3D Secure v2 & Lemonway Webhook…"
                : isFr
                  ? `Valider le paiement Sandbox (${formatEur(totalAmountCents, locale)})`
                  : `Confirm Sandbox Payment (${formatEur(totalAmountCents, locale)})`}
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={submitting}
                data-testid="lw-webkit-pay-decline-btn"
                onClick={() => submit3dsOutcome("DECLINED_3DS")}
                className="rounded-xl border border-[#15182B]/15 hover:bg-[#15182B]/5 py-2.5 px-3 text-xs font-medium text-[#15182B] transition-colors flex items-center justify-center gap-1.5"
              >
                <XCircle className="h-3.5 w-3.5 text-red-600" />
                {isFr ? "Tester un refus 3DS" : "Test 3DS Decline"}
              </button>
              <button
                type="button"
                disabled={submitting}
                data-testid="lw-webkit-cancel-btn"
                onClick={() => submit3dsOutcome("CANCELLED")}
                className="rounded-xl border border-[#15182B]/15 hover:bg-[#15182B]/5 py-2.5 px-3 text-xs font-medium text-[#5E6582] transition-colors"
              >
                {isFr ? "Annuler et revenir" : "Cancel & Return"}
              </button>
            </div>
          </div>
        </div>

        <p className="text-center text-xs text-white/55">
          {isFr
            ? "Portail hébergé Lemonway Sandbox · Aucune carte bancaire réelle n'est collectée ni débitée."
            : "Lemonway Sandbox hosted checkout · No real payment card is collected or charged."}
        </p>
      </div>
    </div>
  );
}
