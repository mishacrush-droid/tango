import type { Metadata } from "next";
import { PublicPricingView } from "@/components/PublicMarketingContent";

export const metadata: Metadata = {
  title: "Pricing & Interactive Fee Calculator — Tango Séquestre",
  description:
    "No subscription (€0/mo) and no free tier. Flat 4.9% excl. VAT per milestone tranche (min €9 excl. VAT, no cap) + 20% VAT, with MVP AI workflow tools included.",
};

export default function EnPricingPage() {
  return <PublicPricingView locale="en" />;
}
