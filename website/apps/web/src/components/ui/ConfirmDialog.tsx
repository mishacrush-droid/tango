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
      ? "tango-btn-coral border-transparent"
      : tone === "warning"
        ? "bg-[#141833] hover:bg-[#FF5436] text-white border-[#141833]"
        : "bg-[#141833] hover:bg-[#635BFF] text-white border-[#141833]";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#141833]/65 backdrop-blur-xs tango-overlay-enter"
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
        className="tango-modal-enter w-full max-w-md bg-[#FFFDF9] text-[#141833] border border-[#141833]/15 rounded-2xl shadow-2xl p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            {tone === "danger" ? (
              <span className="w-10 h-10 rounded-xl bg-[#FF5436]/12 border border-[#FF5436]/35 text-[#FF5436] inline-flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" aria-hidden="true" />
              </span>
            ) : tone === "warning" ? (
              <span className="w-10 h-10 rounded-xl bg-[#FFB067]/30 border border-[#FF5436]/30 text-[#141833] inline-flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </span>
            ) : null}
            <div>
              <h2
                id={titleId}
                className="font-editorial text-2xl leading-tight text-[#141833]"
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
            className="p-1.5 text-[#5E6687] hover:text-[#141833] rounded-full transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div
          id={descId}
          className="text-sm text-[#141833]/85 leading-relaxed space-y-3"
        >
          <div>{description}</div>

          {consequences && consequences.length > 0 && (
            <ul className="bg-white border border-[#141833]/10 rounded-xl p-3.5 space-y-1.5 text-xs font-mono text-[#141833]">
              {consequences.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span className="text-[#FF5436] font-bold" aria-hidden="true">
                    ·
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[#141833]/10">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={busy}
            onClick={onCancel}
            data-testid={cancelTestId}
            className="tango-btn-press px-4 py-2 text-xs font-mono uppercase tracking-wider bg-white border border-[#141833]/20 hover:border-[#141833] text-[#141833] rounded-full disabled:opacity-50"
          >
            {resolvedCancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onConfirm()}
            data-testid={confirmTestId}
            className={`tango-btn-press px-5 py-2 text-xs font-mono uppercase tracking-wider border rounded-full disabled:opacity-50 ${confirmBtnStyle}`}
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
