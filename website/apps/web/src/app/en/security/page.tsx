import type { Metadata } from "next";
import { PublicSecurityView } from "@/components/PublicMarketingContent";

export const metadata: Metadata = {
  title: "Security, Ledger Architecture & Regulatory Posture — Tango Séquestre",
  description:
    "Defense-in-depth architecture: server-peppered SHA-256 tokens, idempotent HMAC webhooks, integer-cent double-entry ledger, and EU-licensed PSP safeguarding model.",
};

export default function EnSecurityPage() {
  return <PublicSecurityView locale="en" />;
}
