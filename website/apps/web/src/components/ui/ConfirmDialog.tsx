"use client";

import React, { useEffect, useId, useRef } from "react";
import { AlertTriangle, ShieldAlert, X } from "lucide-react";

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "default" | "danger" | "warning";
  busy?: boolean;
  locale?: "fr" | "en";
  /** Optional list of explicit consequences or audit notes shown inside the dialog */
  consequences?: string[];
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
  confirmTestId?: string;
  cancelTestId?: string;
  "data-testid"?: string;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone = "default",
  busy = false,
  locale = "fr",
  consequences,
  onConfirm,
  onCancel,
  confirmTestId,
  cancelTestId,
  "data-testid": dataTestId,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const isFr = locale === "fr";
  const resolvedCancelLabel = cancelLabel ?? (isFr ? "Annuler" : "Cancel");
  const resolvedConfirmLabel =
    confirmLabel ?? (isFr ? "Confirmer" : "Confirm");

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = setTimeout(() => {
      cancelBtnRef.current?.focus();
    }, 10);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) {
        event.preventDefault();
        onCancel();
        return;
      }

      if (event.key === "Tab" && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      previousFocusRef.current?.focus?.();
    };
  }, [open, busy, onCancel]);

  if (!open) return null;

  const confirmBtnStyle =
    tone === "danger"
      ? "bg-[#E85D3D] hover:bg-[#d14c2d] text-[#FAF6F0] border-[#E85D3D]"
      : tone === "warning"
        ? "bg-[#1F2440] hover:bg-[#E85D3D] text-[#FAF6F0] border-[#1F2440]"
        : "bg-[#1F2440] hover:bg-[#2a3156] text-[#FAF6F0] border-[#1F2440]";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1F2440]/60 backdrop-blur-[2px] tango-overlay-enter"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) {
          onCancel();
        }
      }}
    >
      <div
        ref={panelRef}
        role={tone === "danger" ? "alertdialog" : "dialog"}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        data-testid={dataTestId}
        className="tango-modal-enter w-full max-w-md bg-[#FAF6F0] text-[#1F2440] border-2 border-[#1F2440]/25 rounded-sm shadow-2xl p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            {tone === "danger" ? (
              <span className="w-9 h-9 rounded-sm bg-[#E85D3D]/15 border border-[#E85D3D]/40 text-[#E85D3D] inline-flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" aria-hidden="true" />
              </span>
            ) : tone === "warning" ? (
              <span className="w-9 h-9 rounded-sm bg-[#F2B880]/35 border border-[#E85D3D]/35 text-[#1F2440] inline-flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </span>
            ) : null}
            <div>
              <h2
                id={titleId}
                className="font-editorial text-2xl leading-tight text-[#1F2440]"
              >
                {title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label={resolvedCancelLabel}
            className="p-1 text-[#6B7290] hover:text-[#1F2440] rounded-sm transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div
          id={descId}
          className="text-sm text-[#1F2440]/85 leading-relaxed space-y-3"
        >
          <div>{description}</div>

          {consequences && consequences.length > 0 && (
            <ul className="bg-white border border-[#1F2440]/15 rounded-sm p-3.5 space-y-1.5 text-xs font-mono text-[#1F2440]">
              {consequences.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span className="text-[#E85D3D] font-bold" aria-hidden="true">
                    ·
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[#1F2440]/15">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={busy}
            onClick={onCancel}
            data-testid={cancelTestId}
            className="tango-btn-press px-4 py-2 text-xs font-mono uppercase tracking-wider bg-white border border-[#1F2440]/30 hover:border-[#1F2440] text-[#1F2440] rounded-sm disabled:opacity-50"
          >
            {resolvedCancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onConfirm()}
            data-testid={confirmTestId}
            className={`tango-btn-press px-4 py-2 text-xs font-mono uppercase tracking-wider border rounded-sm disabled:opacity-50 ${confirmBtnStyle}`}
          >
            {busy
              ? isFr
                ? "Traitement…"
                : "Processing…"
              : resolvedConfirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
