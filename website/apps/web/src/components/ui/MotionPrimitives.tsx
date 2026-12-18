"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  MotionConfig,
  useReducedMotion,
} from "framer-motion";
import { formatEurCents } from "@tango/ui";

export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

export function RevealOnScroll({
  children,
  delay = 0,
  y = 18,
  className = "",
}: {
  children: React.ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-48px" }}
      transition={{
        type: "spring",
        stiffness: 260,
        damping: 26,
        delay,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function BentoHoverCard({
  children,
  className = "",
  dark = false,
}: {
  children: React.ReactNode;
  className?: string;
  dark?: boolean;
}) {
  return (
    <motion.div
      whileHover={{ y: -3 }}
      transition={{ type: "spring", stiffness: 360, damping: 26 }}
      className={`${
        dark ? "tango-aurora-card" : "tango-bento-interactive"
      } ${className}`}
    >
      {children}
    </motion.div>
  );
}

/**
 * Smoothly interpolates tabular euro amounts over 260ms on value change while
 * rendering the exact formatted figure immediately on SSR and snapping cleanly at completion.
 */
export function AnimatedCurrency({
  cents,
  locale = "fr",
  className = "",
  "data-testid": dataTestId,
}: {
  cents: number;
  locale?: "fr" | "en";
  className?: string;
  "data-testid"?: string;
}) {
  const prefersReduced = useReducedMotion();
  const [displayCents, setDisplayCents] = useState<number>(cents);
  const currentRef = useRef<number>(cents);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (prefersReduced || currentRef.current === cents) {
      currentRef.current = cents;
      setDisplayCents(cents);
      return;
    }

    const from = currentRef.current;
    const to = cents;
    const durationMs = 260;
    const startTime = performance.now();

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
    }

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const nextVal = t >= 1 ? to : Math.round(from + (to - from) * eased);
      currentRef.current = nextVal;
      setDisplayCents(nextVal);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [cents, prefersReduced]);

  return (
    <span data-testid={dataTestId} className={`tabular-nums ${className}`}>
      {formatEurCents(displayCents, locale)}
    </span>
  );
}

export interface SegmentedTabOption<T extends string> {
  id: T;
  label: string;
  badge?: string;
  testId?: string;
}

export function AnimatedSegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  dark = false,
  className = "",
}: {
  options: ReadonlyArray<SegmentedTabOption<T>>;
  value: T;
  onChange: (next: T) => void;
  layoutId: string;
  dark?: boolean;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={`inline-flex flex-wrap items-center p-1 rounded-xl border ${
        dark
          ? "bg-white/[0.07] border-white/15"
          : "bg-[#141833]/[0.05] border-[#141833]/10"
      } ${className}`}
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            data-testid={opt.testId}
            onClick={() => onChange(opt.id)}
            className={`relative px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-colors select-none ${
              active
                ? dark
                  ? "text-[#141833]"
                  : "text-[#FFFDF9]"
                : dark
                  ? "text-[#FFFDF9]/75 hover:text-[#FFFDF9]"
                  : "text-[#141833]/70 hover:text-[#141833]"
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className={`absolute inset-0 rounded-lg shadow-sm ${
                  dark ? "bg-[#FFFDF9]" : "bg-[#141833]"
                }`}
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              <span>{opt.label}</span>
              {opt.badge && (
                <span
                  className={`px-1.5 py-0.5 text-[10px] font-mono rounded-full ${
                    active
                      ? dark
                        ? "bg-[#FF5436]/15 text-[#E03518]"
                        : "bg-[#FF5436] text-white"
                      : dark
                        ? "bg-white/10 text-white/80"
                        : "bg-[#141833]/10 text-[#141833]/75"
                  }`}
                >
                  {opt.badge}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export { AnimatePresence, motion };
