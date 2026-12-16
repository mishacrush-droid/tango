import type { Metadata } from "next";
import { SAMPLE_LEGAL_SOURCE_REGISTRY } from "@tango/config";
import { PublicResourcesView } from "@/components/PublicMarketingContent";

export const metadata: Metadata = {
  title: "Ressources & Registre Juridique — Tango Séquestre",
  description:
    "Guides pratiques sur l'acompte de 30 %, les critères d'acceptation binaires et registre versionné des sources juridiques françaises et européennes.",
};

export default function RessourcesPage() {
  return <PublicResourcesView legalSources={SAMPLE_LEGAL_SOURCE_REGISTRY} />;
}
