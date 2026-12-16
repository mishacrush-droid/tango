import type { Metadata } from "next";
import { PublicPricingView } from "@/components/PublicMarketingContent";

export const metadata: Metadata = {
  title: "Pricing & Interactive Fee Calculator — Tango Séquestre",
  description:
    "Free up to €1,000. Trust-priced tiers declining from 4.9% (New) to 2.9% (Proven) and 1.9% capped at €990 (Trusted).",
};

export default function EnPricingPage() {
  return <PublicPricingView locale="en" />;
}
