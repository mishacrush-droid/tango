"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from "lucide-react";

export type ToastTone = "success" | "error" | "warning" | "info";

export interface ToastInput {
  title: string;
  description?: string;
  tone?: ToastTone;
  /** Auto-dismiss timeout in milliseconds (default 4200ms; pass 0 for persistent) */
  durationMs?: number;
}

export interface ToastItem extends Required<Pick<ToastInput, "title" | "tone">> {
  id: string;
  description?: string;
  durationMs: number;
}

export interface ToastContextValue {
  toasts: ToastItem[];
  toast: (input: ToastInput | string) => string;
  success: (title: string, description?: string) => string;
  error: (title: string, description?: string) => string;
  warning: (title: string, description?: string) => string;
  info: (title: string, description?: string) => string;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TONE_ICON: Record<ToastTone, React.ComponentType<{ className?: string }>> = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
};

const TONE_CARD_STYLES: Record<ToastTone, string> = {
  success:
    "bg-[#1F2440] text-[#FAF6F0] border-emerald-500/50 shadow-lg shadow-[#1F2440]/15",
  error:
    "bg-[#1F2440] text-[#FAF6F0] border-[#E85D3D] shadow-lg shadow-[#1F2440]/15",
  warning:
    "bg-[#1F2440] text-[#FAF6F0] border-[#F2B880] shadow-lg shadow-[#1F2440]/15",
  info:
    "bg-[#1F2440] text-[#FAF6F0] border-[#6B7290]/60 shadow-lg shadow-[#1F2440]/15",
};

const TONE_ACCENT_STYLES: Record<ToastTone, string> = {
  success: "text-emerald-400",
  error: "text-[#E85D3D]",
  warning: "text-[#F2B880]",
  info: "text-[#A8ADC4]",
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );
  const counterRef = useRef(0);

  const dismiss = useCallback((id: string) => {
    const existing = timersRef.current.get(id);
    if (existing) {
      clearTimeout(existing);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const toast = useCallback(
    (input: ToastInput | string): string => {
      counterRef.current += 1;
      const id = `tango-toast-${counterRef.current}-${Date.now()}`;
      const normalized: ToastItem =
        typeof input === "string"
          ? { id, title: input, tone: "info", durationMs: 4200 }
          : {
              id,
              title: input.title,
              description: input.description,
              tone: input.tone ?? "info",
              durationMs: input.durationMs ?? 4200,
            };

      setToasts((prev) => [...prev.slice(-3), normalized]);

      if (normalized.durationMs > 0) {
        const timer = setTimeout(() => {
          dismiss(id);
        }, normalized.durationMs);
        timersRef.current.set(id, timer);
      }

      return id;
    },
    [dismiss]
  );

  const success = useCallback(
    (title: string, description?: string) =>
      toast({ title, description, tone: "success" }),
    [toast]
  );

  const error = useCallback(
    (title: string, description?: string) =>
      toast({ title, description, tone: "error", durationMs: 5500 }),
    [toast]
  );

  const warning = useCallback(
    (title: string, description?: string) =>
      toast({ title, description, tone: "warning", durationMs: 5000 }),
    [toast]
  );

  const info = useCallback(
    (title: string, description?: string) =>
      toast({ title, description, tone: "info" }),
    [toast]
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      toasts,
      toast,
      success,
      error,
      warning,
      info,
      dismiss,
    }),
    [toasts, toast, success, error, warning, info, dismiss]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toasts.length > 0 && (
        <div
          aria-label="Notifications"
          className="fixed bottom-4 right-4 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)] pointer-events-none print:hidden"
        >
          {toasts.map((item) => {
            const Icon = TONE_ICON[item.tone];
            const isAlert = item.tone === "error";
            return (
              <div
                key={item.id}
                role={isAlert ? "alert" : "status"}
                aria-live={isAlert ? "assertive" : "polite"}
                className={`tango-toast-enter pointer-events-auto border-l-4 border rounded-sm p-3.5 flex items-start gap-3 ${TONE_CARD_STYLES[item.tone]}`}
              >
                <Icon
                  className={`w-4 h-4 mt-0.5 shrink-0 ${TONE_ACCENT_STYLES[item.tone]}`}
                />
                <div className="flex-1 min-w-0 space-y-0.5">
                  <p className="text-xs font-mono font-semibold tracking-wide text-[#FAF6F0] break-words">
                    {item.title}
                  </p>
                  {item.description && (
                    <p className="text-xs text-[#A8ADC4] leading-relaxed break-words">
                      {item.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(item.id)}
                  aria-label="Fermer la notification"
                  className="text-[#A8ADC4] hover:text-white p-0.5 rounded-sm transition-colors shrink-0"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </ToastContext.Provider>
  );
}

const FALLBACK_CONTEXT: ToastContextValue = {
  toasts: [],
  toast: () => "noop",
  success: () => "noop",
  error: () => "noop",
  warning: () => "noop",
  info: () => "noop",
  dismiss: () => undefined,
};

/**
 * Access global non-blocking toast notifications anywhere inside RootLayout.
 * Safe no-op fallback if rendered in an isolated unit test without ToastProvider.
 */
export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  return ctx ?? FALLBACK_CONTEXT;
}

export interface InlineToastBannerProps {
  message: React.ReactNode;
  title?: string;
  tone?: ToastTone;
  onDismiss?: () => void;
  action?: React.ReactNode;
  className?: string;
  "data-testid"?: string;
}

const INLINE_BANNER_STYLES: Record<ToastTone, string> = {
  success: "bg-emerald-50/90 border-emerald-700/35 text-emerald-950",
  error: "bg-[#E85D3D]/10 border-[#E85D3D]/60 text-[#1F2440]",
  warning: "bg-[#F2B880]/25 border-[#E85D3D]/40 text-[#1F2440]",
  info: "bg-white border-[#1F2440]/20 text-[#1F2440]",
};

const INLINE_ICON_STYLES: Record<ToastTone, string> = {
  success: "text-emerald-800",
  error: "text-[#E85D3D]",
  warning: "text-[#b84627]",
  info: "text-[#1F2440]",
};

/**
 * Smooth inline feedback banner with ARIA role/live region and data-testid pass-through.
 * Ideal when E2E tests assert inline feedback banners (e.g. sequestre-feedback-banner).
 */
export function InlineToastBanner({
  message,
  title,
  tone = "success",
  onDismiss,
  action,
  className = "",
  "data-testid": dataTestId,
}: InlineToastBannerProps) {
  const Icon = TONE_ICON[tone];
  const isError = tone === "error";

  return (
    <div
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      data-testid={dataTestId}
      className={`tango-toast-enter border rounded-sm px-4 py-3 flex items-start justify-between gap-3 ${INLINE_BANNER_STYLES[tone]} ${className}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <Icon
          className={`w-4 h-4 mt-0.5 shrink-0 ${INLINE_ICON_STYLES[tone]}`}
        />
        <div className="text-xs font-mono leading-relaxed min-w-0 break-words">
          {title && <strong className="block font-semibold mb-0.5">{title}</strong>}
          <div>{message}</div>
        </div>
      </div>
      {(action || onDismiss) && (
        <div className="flex items-center gap-2 shrink-0">
          {action}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Fermer le message"
              className="p-1 text-current opacity-65 hover:opacity-100 rounded-sm transition-opacity"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
