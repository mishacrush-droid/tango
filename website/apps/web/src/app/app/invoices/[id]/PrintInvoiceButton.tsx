"use client";

import React from "react";
import { Printer } from "lucide-react";

export function PrintInvoiceButton({ locale = "fr" }: { locale?: "fr" | "en" }) {
  const isFr = locale !== "en";
  return (
    <button
      type="button"
      onClick={() => {
        if (typeof window !== "undefined") {
          window.print();
        }
      }}
      className="no-print tango-btn-press inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white border border-[#1F2440]/30 hover:border-[#1F2440] text-[#1F2440] text-xs font-mono uppercase rounded-sm"
    >
      <Printer className="w-3.5 h-3.5" aria-hidden="true" />
      <span>{isFr ? "Imprimer (A4)" : "Print (A4)"}</span>
    </button>
  );
}
