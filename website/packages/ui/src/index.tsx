import React from "react";

export function formatEurCents(
  amountCents: number,
  locale: "fr" | "en" = "fr"
): string {
  const euros = amountCents / 100;
  return new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-IE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(euros);
}

export function formatDateTimeLocale(
  dateInput: Date | string | null | undefined,
  locale: "fr" | "en" = "fr"
): string {
  if (!dateInput) return "—";
  if (typeof dateInput === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
    const dateOnly = new Date(`${dateInput}T00:00:00.000Z`);
    if (!Number.isNaN(dateOnly.getTime())) {
      return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", {
        dateStyle: "medium",
        timeZone: "UTC",
      }).format(dateOnly);
    }
  }
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return String(dateInput);
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Paris",
  }).format(d);
}

/**
 * Original SVG overlapping loops motif expressing money arriving (Séquestre) and lasting (Salaire).
 * "Trust takes two" — editorial geometric dance of two interlocking circles.
 */
export function TangoLoopMark({
  className = "w-8 h-8",
  variant = "dark",
}: {
  className?: string;
  variant?: "dark" | "light";
}) {
  const strokePrimary = variant === "dark" ? "#FAF6F0" : "#1F2440";
  const strokeAccent = "#E85D3D";
  const strokeWarm = "#F2B880";

  return (
    <svg
      viewBox="0 0 64 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle
        cx="23"
        cy="22"
        r="16"
        stroke={strokePrimary}
        strokeWidth="3"
      />
      <circle
        cx="41"
        cy="22"
        r="16"
        stroke={strokeAccent}
        strokeWidth="3"
      />
      <path
        d="M32 9.5C36.5 13 39 17.3 39 22C39 26.7 36.5 31 32 34.5C27.5 31 25 26.7 25 22C25 17.3 27.5 13 32 9.5Z"
        fill={strokeWarm}
        fillOpacity="0.28"
      />
    </svg>
  );
}

/**
 * Compact Stripe-style Test Mode workspace indicator rendered ONLY inside
 * isolated Sandbox workspaces (/app & /s/[token]) — never on public brand pages.
 */
export function TestModeWorkspaceBar({
  locale = "fr",
}: {
  locale?: "fr" | "en";
}) {
  return (
    <div
      role="region"
      aria-label={
        locale === "fr"
          ? "Indicateur d'espace Mode Test"
          : "Test Mode workspace indicator"
      }
      data-testid="test-mode-workspace-bar"
      className="bg-[#1F2440] text-[#FAF6F0] border-b border-[#6B7290]/40 px-4 py-1.5 text-xs font-mono tracking-wide flex flex-wrap items-center justify-between gap-2"
    >
      <div className="flex items-center gap-2">
        <span
          className="inline-flex items-center px-1.5 py-0.5 rounded-sm bg-[#E85D3D] text-white text-[10px] font-bold uppercase tracking-wider"
        >
          {locale === "fr" ? "Mode Test" : "Test Mode"}
        </span>
        <span className="text-[#FAF6F0]/90">
          {locale === "fr"
            ? "Espace Sandbox isolé — données fictives et moyens de paiement de test uniquement."
            : "Isolated Sandbox workspace — sample data and test payment methods only."}
        </span>
      </div>
      <span className="text-[#F2B880] text-[11px] uppercase">
        {locale === "fr" ? "Sandbox · 24h" : "Sandbox · 24h"}
      </span>
    </div>
  );
}

/**
 * Alias retained for internal test-mode workspace compatibility without legacy MVP copy.
 */
export function DemoEnvironmentBanner({
  locale = "fr",
}: {
  locale?: "fr" | "en";
}) {
  return <TestModeWorkspaceBar locale={locale} />;
}

export function StatusBadge({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: "neutral" | "success" | "warning" | "danger" | "info" | "navy";
}) {
  const styles: Record<string, string> = {
    neutral: "bg-[#E0D7C9]/60 text-[#1F2440] border-[#6B7290]/30",
    success: "bg-emerald-950/10 text-emerald-900 border-emerald-700/30",
    warning: "bg-[#F2B880]/30 text-[#1F2440] border-[#E85D3D]/40",
    danger: "bg-[#E85D3D]/15 text-[#9e2a10] border-[#E85D3D]/40",
    info: "bg-[#1F2440]/10 text-[#1F2440] border-[#1F2440]/25",
    navy: "bg-[#1F2440] text-[#FAF6F0] border-[#1F2440]",
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 text-[11px] font-mono uppercase tracking-wider border rounded-sm ${
        styles[tone] ?? styles.neutral
      }`}
    >
      {label}
    </span>
  );
}
