import type { Metadata } from "next";
import { PublicFaqView } from "@/components/PublicMarketingContent";

export const metadata: Metadata = {
  title: "FAQ — Understanding Tango Séquestre",
  description:
    "Frequently asked questions about Tango Séquestre: EU-licensed PSP safeguarding model, 30% acompte milestone schedules, guest client portal, and human dispute mediation.",
};

export default function EnglishFaqPage() {
  return <PublicFaqView locale="en" />;
}
