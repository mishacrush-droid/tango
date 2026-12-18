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
 * Official Tango Brand Mark (Option C — Ascending 3-Step Milestone T-Arch).
 * - Coral gradient crossbar = locked bilateral agreement
 * - Three rounded milestone pillars (30 / 40 / 30): Electric Iris, Midnight/Pearl, Emerald Mint
 */
export function TangoLoopMark({
  className = "w-9 h-9",
  variant = "light",
  withBadge = false,
}: {
  className?: string;
  variant?: "dark" | "light";
  withBadge?: boolean;
}) {
  const uid = React.useId().replace(/:/g, "");
  const gradId = `tango-crossbar-${uid}`;
  const centerPillarFill = variant === "dark" ? "#FFFDF9" : "#141833";
  const leftPillarFill = variant === "dark" ? "#818CF8" : "#635BFF";

  return (
    <svg
      viewBox="0 0 56 56"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={gradId}
          x1="8"
          y1="10"
          x2="48"
          y2="20"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FF5436" />
          <stop offset="100%" stopColor="#FF9F5A" />
        </linearGradient>
      </defs>
      {withBadge && (
        <rect
          x="2"
          y="2"
          width="52"
          height="52"
          rx="15"
          fill={variant === "dark" ? "#1C224C" : "#141833"}
        />
      )}
      {/* Top T Crossbar (Agreement Lock) */}
      <rect
        x="8"
        y="9"
        width="40"
        height="8.5"
        rx="4.25"
        fill={`url(#${gradId})`}
      />
      {/* 3 Milestone Pillars (30 / 40 / 30) */}
      <rect
        x="11.5"
        y="22.5"
        width="8.5"
        height="15"
        rx="4.25"
        fill={leftPillarFill}
      />
      <rect
        x="23.75"
        y="20.5"
        width="8.5"
        height="26.5"
        rx="4.25"
        fill={withBadge ? "#FFFDF9" : centerPillarFill}
      />
      <rect
        x="36"
        y="22.5"
        width="8.5"
        height="20.5"
        rx="4.25"
        fill="#10B981"
      />
    </svg>
  );
}

/**
 * Full Tango Brand Lockup (3-Step Milestone T-Arch + clean geometric wordmark).
 */
export function TangoLogo({
  variant = "light",
  subtitle,
  size = "md",
  className = "",
}: {
  variant?: "dark" | "light";
  subtitle?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const iconSizes = {
    sm: "w-7 h-7",
    md: "w-9 h-9",
    lg: "w-11 h-11",
  };
  const textSizes = {
    sm: "text-lg",
    md: "text-2xl",
    lg: "text-3xl",
  };
  const wordColor = variant === "dark" ? "text-[#FFFDF9]" : "text-[#141833]";
  const pillClasses =
    variant === "dark"
      ? "text-[#FFB067] bg-white/10 border-white/15"
      : "text-[#635BFF] bg-[#635BFF]/[0.08] border-[#635BFF]/20";

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <TangoLoopMark
        variant={variant}
        className={`${iconSizes[size]} transition-transform duration-300 group-hover:scale-105 group-hover:-rotate-2`}
      />
      <span className="inline-flex items-center gap-2">
        <span
          className={`font-sans font-extrabold tracking-tight leading-none ${textSizes[size]} ${wordColor}`}
        >
          tango
        </span>
        {subtitle && (
          <span
            className={`hidden sm:inline-flex items-center px-2 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-wider border rounded-full ${pillClasses}`}
          >
            {subtitle}
          </span>
        )}
      </span>
    </span>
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
      className="bg-gradient-to-r from-[#141833] via-[#1C224D] to-[#141833] text-[#FFFDF9] border-b border-white/10 px-4 py-1.5 text-xs font-mono tracking-wide flex flex-wrap items-center justify-between gap-2"
    >
      <div className="flex items-center gap-2.5">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#FF5436] to-[#FF8A4C] text-white text-[10px] font-bold uppercase tracking-wider shadow-sm">
          <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
          {locale === "fr" ? "Mode Test" : "Test Mode"}
        </span>
        <span className="text-[#FFFDF9]/90">
          {locale === "fr"
            ? "Sandbox isolé — données fictives et paiements simulés."
            : "Isolated Sandbox — sample data and simulated payments."}
        </span>
      </div>
      <span className="px-2 py-0.5 rounded-full bg-white/10 text-[#FFB067] text-[10px] uppercase">
        Sandbox · 24h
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
    neutral: "bg-[#141833]/[0.06] text-[#141833] border-[#141833]/15",
    success: "bg-[#10B981]/15 text-[#065F46] border-[#10B981]/35",
    warning: "bg-[#FF9F5A]/20 text-[#9A3412] border-[#FF9F5A]/45",
    danger: "bg-[#FF5436]/15 text-[#B91C1C] border-[#FF5436]/35",
    info: "bg-[#635BFF]/12 text-[#4338CA] border-[#635BFF]/30",
    navy: "bg-[#141833] text-[#FFFDF9] border-[#141833]",
  };
  const dotColors: Record<string, string> = {
    neutral: "bg-[#5E6687]",
    success: "bg-[#10B981]",
    warning: "bg-[#FF8C42]",
    danger: "bg-[#FF5436]",
    info: "bg-[#635BFF]",
    navy: "bg-[#FFB067]",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-mono font-medium uppercase tracking-wider border rounded-full ${
        styles[tone] ?? styles.neutral
      }`}
    >
      <span
        aria-hidden="true"
        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
          dotColors[tone] ?? dotColors.neutral
        }`}
      />
      <span>{label}</span>
    </span>
  );
}
