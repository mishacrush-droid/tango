import React from "react";
import { AlertCircle, AlertTriangle, Check } from "lucide-react";

export type StepStatus =
  | "completed"
  | "current"
  | "upcoming"
  | "warning"
  | "danger";

export interface MilestoneStepItem {
  id: string;
  label: string;
  sublabel?: string;
  /** Optional formatted amount, percentage, or version tag (rendered in tabular-nums mono) */
  meta?: string;
  status: StepStatus;
}

export interface MilestoneStepperProps {
  steps: MilestoneStepItem[];
  orientation?: "horizontal" | "vertical";
  /** Optional click handler to turn steps into interactive tabs/walkthrough triggers */
  onStepClick?: (index: number, step: MilestoneStepItem) => void;
  size?: "sm" | "md";
  ariaLabel?: string;
  className?: string;
  "data-testid"?: string;
}

function StepNodeIndicator({
  index,
  status,
  size,
}: {
  index: number;
  status: StepStatus;
  size: "sm" | "md";
}) {
  const boxSize = size === "sm" ? "w-6 h-6 text-[11px]" : "w-7 h-7 text-xs";
  const iconSize = size === "sm" ? "w-3.5 h-3.5" : "w-4 h-4";

  if (status === "completed") {
    return (
      <span
        className={`${boxSize} rounded-full bg-[#10B981] text-white border border-[#10B981] shadow-sm inline-flex items-center justify-center font-mono shrink-0 transition-colors`}
      >
        <Check className={iconSize} strokeWidth={2.5} aria-hidden="true" />
      </span>
    );
  }

  if (status === "current") {
    return (
      <span
        className={`${boxSize} rounded-full bg-gradient-to-br from-[#FF5436] to-[#FF8A4C] text-white border-2 border-[#FF5436] ring-4 ring-[#FF5436]/15 inline-flex items-center justify-center font-mono font-bold shrink-0 transition-all`}
      >
        {index + 1}
      </span>
    );
  }

  if (status === "warning") {
    return (
      <span
        className={`${boxSize} rounded-full bg-[#F2B880]/40 text-[#1F2440] border border-[#E85D3D]/60 inline-flex items-center justify-center font-mono shrink-0`}
      >
        <AlertTriangle className={iconSize} aria-hidden="true" />
      </span>
    );
  }

  if (status === "danger") {
    return (
      <span
        className={`${boxSize} rounded-full bg-[#E85D3D]/15 text-[#9e2a10] border border-[#E85D3D] inline-flex items-center justify-center font-mono shrink-0`}
      >
        <AlertCircle className={iconSize} aria-hidden="true" />
      </span>
    );
  }

  return (
    <span
      className={`${boxSize} rounded-full bg-[#FAF6F0] text-[#6B7290] border border-[#1F2440]/25 inline-flex items-center justify-center font-mono shrink-0`}
    >
      {index + 1}
    </span>
  );
}

export function MilestoneStepper({
  steps,
  orientation = "horizontal",
  onStepClick,
  size = "md",
  ariaLabel = "Progression",
  className = "",
  "data-testid": dataTestId,
}: MilestoneStepperProps) {
  const interactive = typeof onStepClick === "function";

  if (orientation === "vertical") {
    return (
      <nav aria-label={ariaLabel} data-testid={dataTestId} className={className}>
        <ol className="space-y-0">
          {steps.map((step, idx) => {
            const isLast = idx === steps.length - 1;
            const isDone = step.status === "completed";
            const isCurrent = step.status === "current";

            const content = (
              <div className="flex items-start gap-3.5 text-left w-full">
                <div className="flex flex-col items-center self-stretch">
                  <StepNodeIndicator
                    index={idx}
                    status={step.status}
                    size={size}
                  />
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className={`w-px flex-1 min-h-[1.5rem] my-1 ${
                        isDone ? "bg-[#1F2440]" : "bg-[#1F2440]/20"
                      }`}
                    />
                  )}
                </div>
                <div className={`pb-4 flex-1 min-w-0 ${isLast ? "pb-0" : ""}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`text-sm font-medium leading-snug ${
                        isCurrent
                          ? "text-[#1F2440] font-semibold"
                          : step.status === "upcoming"
                            ? "text-[#6B7290]"
                            : "text-[#1F2440]"
                      }`}
                    >
                      {step.label}
                    </span>
                    {step.meta && (
                      <span className="font-numeral text-xs text-[#6B7290] bg-[#FAF6F0] border border-[#E0D7C9] px-2 py-0.5 rounded-sm">
                        {step.meta}
                      </span>
                    )}
                  </div>
                  {step.sublabel && (
                    <p className="text-xs text-[#6B7290] mt-0.5 leading-relaxed">
                      {step.sublabel}
                    </p>
                  )}
                </div>
              </div>
            );

            return (
              <li
                key={step.id}
                aria-current={isCurrent ? "step" : undefined}
              >
                {interactive ? (
                  <button
                    type="button"
                    onClick={() => onStepClick(idx, step)}
                    className="w-full text-left rounded-sm p-1.5 -m-1.5 hover:bg-[#1F2440]/[0.03] transition-colors"
                  >
                    {content}
                  </button>
                ) : (
                  content
                )}
              </li>
            );
          })}
        </ol>
      </nav>
    );
  }

  return (
    <nav aria-label={ariaLabel} data-testid={dataTestId} className={className}>
      <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-flow-col lg:auto-cols-fr gap-3">
        {steps.map((step, idx) => {
          const isCurrent = step.status === "current";
          const isCompleted = step.status === "completed";

          const cardTone = isCurrent
            ? "bg-white border-[#FF5436] shadow-md ring-2 ring-[#FF5436]/10"
            : isCompleted
              ? "bg-white/95 border-[#10B981]/35"
              : step.status === "danger"
                ? "bg-[#FF5436]/5 border-[#FF5436]/45"
                : step.status === "warning"
                  ? "bg-[#FF9F5A]/15 border-[#FF9F5A]/45"
                  : "bg-white/60 border-[#141833]/10";

          const inner = (
            <div className="flex items-start gap-3 w-full">
              <StepNodeIndicator
                index={idx}
                status={step.status}
                size={size}
              />
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className={`block truncate ${
                      size === "sm" ? "text-xs" : "text-xs sm:text-sm"
                    } ${
                      isCurrent
                        ? "font-semibold text-[#1F2440]"
                        : step.status === "upcoming"
                          ? "font-medium text-[#6B7290]"
                          : "font-medium text-[#1F2440]"
                    }`}
                  >
                    {step.label}
                  </span>
                  {step.meta && (
                    <span className="font-numeral text-[11px] text-[#6B7290] shrink-0">
                      {step.meta}
                    </span>
                  )}
                </div>
                {step.sublabel && (
                  <p className="text-[11px] text-[#6B7290] leading-snug line-clamp-2">
                    {step.sublabel}
                  </p>
                )}
              </div>
            </div>
          );

          return (
            <li
              key={step.id}
              aria-current={isCurrent ? "step" : undefined}
              className="min-w-0"
            >
              {interactive ? (
                <button
                  type="button"
                  onClick={() => onStepClick(idx, step)}
                  className={`tango-btn-press w-full h-full text-left border rounded-xl ${
                    size === "sm" ? "p-2.5" : "p-3.5"
                  } transition-all hover:border-[#635BFF]/45 ${cardTone}`}
                >
                  {inner}
                </button>
              ) : (
                <div
                  className={`h-full border rounded-xl ${
                    size === "sm" ? "p-2.5" : "p-3.5"
                  } transition-colors ${cardTone}`}
                >
                  {inner}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
