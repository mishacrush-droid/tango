"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

export interface CopyButtonProps {
  /** Exact text to copy to clipboard */
  value: string;
  /** Visible label before copying (defaults to "Copier" / "Copy") */
  label?: string;
  /** Visible label after copying (defaults to "Copié !" / "Copied!") */
  copiedLabel?: string;
  /** Hide visible text label and render as compact icon button */
  iconOnly?: boolean;
  /** Language for default labels and screen-reader announcement */
  locale?: "fr" | "en";
  /** Visual style variant aligned with Tango brand palette */
  variant?: "default" | "navy" | "coral" | "ghost" | "subtle";
  /** Control density */
  size?: "xs" | "sm" | "md";
  /** If true and value starts with "/", prepends window.location.origin before copying */
  resolveOrigin?: boolean;
  /** Callback fired once value is copied */
  onCopied?: (copiedValue: string) => void;
  /** Additional classes */
  className?: string;
  /** Accessible button label override */
  ariaLabel?: string;
  /** Optional Playwright test identifier */
  "data-testid"?: string;
}

export function CopyButton({
  value,
  label,
  copiedLabel,
  iconOnly = false,
  locale = "fr",
  variant = "default",
  size = "sm",
  resolveOrigin = false,
  onCopied,
  className = "",
  ariaLabel,
  "data-testid": dataTestId,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const isFr = locale === "fr";
  const defaultLabel = label ?? (isFr ? "Copier" : "Copy");
  const defaultCopiedLabel = copiedLabel ?? (isFr ? "Copié !" : "Copied!");
  const liveAnnouncement = copied
    ? isFr
      ? "Copié dans le presse-papiers"
      : "Copied to clipboard"
    : "";

  const handleCopy = useCallback(async () => {
    const textToCopy =
      resolveOrigin &&
      typeof window !== "undefined" &&
      value.startsWith("/")
        ? `${window.location.origin}${value}`
        : value;

    let ok = false;
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {
      try {
        await navigator.clipboard.writeText(textToCopy);
        ok = true;
      } catch {
        ok = false;
      }
    }

    if (!ok && typeof document !== "undefined") {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = textToCopy;
        textarea.setAttribute("readonly", "true");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        textarea.style.pointerEvents = "none";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
        ok = true;
      } catch {
        ok = false;
      }
    }

    if (ok) {
      setCopied(true);
      onCopied?.(textToCopy);
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(() => {
        setCopied(false);
      }, 2200);
    }
  }, [value, resolveOrigin, onCopied]);

  const sizeStyles: Record<NonNullable<CopyButtonProps["size"]>, string> = {
    xs: iconOnly ? "p-1.5 text-[11px]" : "px-2 py-1 text-[11px] gap-1.5",
    sm: iconOnly ? "p-2 text-xs" : "px-3 py-1.5 text-xs gap-1.5",
    md: iconOnly ? "p-2.5 text-sm" : "px-4 py-2 text-xs gap-2",
  };

  const iconSizes: Record<NonNullable<CopyButtonProps["size"]>, string> = {
    xs: "w-3 h-3",
    sm: "w-3.5 h-3.5",
    md: "w-4 h-4",
  };

  const variantStyles: Record<NonNullable<CopyButtonProps["variant"]>, string> =
    {
      default: copied
        ? "bg-emerald-950/10 border-emerald-700/40 text-emerald-900"
        : "bg-white border-[#1F2440]/25 text-[#1F2440] hover:border-[#1F2440] hover:bg-[#FAF6F0]",
      navy: copied
        ? "bg-emerald-800 border-emerald-700 text-[#FAF6F0]"
        : "bg-[#1F2440] border-[#1F2440] text-[#FAF6F0] hover:bg-[#2a3156]",
      coral: copied
        ? "bg-emerald-800 border-emerald-700 text-[#FAF6F0]"
        : "bg-[#E85D3D] border-[#E85D3D] text-[#FAF6F0] hover:bg-[#d14c2d]",
      subtle: copied
        ? "bg-emerald-950/10 border-emerald-700/35 text-emerald-900"
        : "bg-[#FAF6F0] border-[#E0D7C9] text-[#1F2440] hover:border-[#1F2440]/40 hover:bg-[#E0D7C9]/35",
      ghost: copied
        ? "bg-emerald-950/10 border-transparent text-emerald-900"
        : "bg-transparent border-transparent text-[#6B7290] hover:text-[#1F2440] hover:bg-[#1F2440]/5",
    };

  return (
    <button
      type="button"
      onClick={handleCopy}
      data-testid={dataTestId}
      data-copied={copied ? "true" : "false"}
      aria-label={
        ariaLabel ??
        (copied ? defaultCopiedLabel : `${defaultLabel}`)
      }
      title={copied ? defaultCopiedLabel : defaultLabel}
      className={`tango-btn-press inline-flex items-center justify-center font-mono uppercase tracking-wider border rounded-sm transition-all duration-150 select-none ${sizeStyles[size]} ${variantStyles[variant]} ${className}`}
    >
      <span className="relative inline-flex items-center justify-center shrink-0">
        {copied ? (
          <Check
            className={`${iconSizes[size]} transition-transform duration-150 scale-105`}
            aria-hidden="true"
            strokeWidth={2.5}
          />
        ) : (
          <Copy
            className={`${iconSizes[size]} transition-transform duration-150`}
            aria-hidden="true"
          />
        )}
      </span>
      {!iconOnly && (
        <span>{copied ? defaultCopiedLabel : defaultLabel}</span>
      )}
      <span role="status" aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </span>
    </button>
  );
}
