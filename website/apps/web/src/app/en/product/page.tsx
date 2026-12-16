import type { Metadata } from "next";
import { PublicProductView } from "@/components/PublicMarketingContent";

export const metadata: Metadata = {
  title: "Product · How Tango Séquestre Works in 6 Steps",
  description:
    "Two-sided payment protection for direct client work: SHA-256 versioned scope, passwordless guest client workspace, double-entry ledger, and human mediation.",
};

export default function EnProductPage() {
  return <PublicProductView locale="en" />;
}
