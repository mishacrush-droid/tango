import type { Metadata } from "next";
import { SAMPLE_LEGAL_SOURCE_REGISTRY } from "@tango/config";
import { PublicResourcesView } from "@/components/PublicMarketingContent";

export const metadata: Metadata = {
  title: "Resources & Curated Legal Source Registry — Tango Séquestre",
  description:
    "Practical guides on structuring 30% deposits, binary acceptance criteria, and curated French and EU statutory references.",
};

export default function EnglishResourcesPage() {
  return (
    <PublicResourcesView
      legalSources={SAMPLE_LEGAL_SOURCE_REGISTRY}
      locale="en"
    />
  );
}
