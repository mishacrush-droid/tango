import type { Metadata } from "next";
import { PublicFaqView } from "@/components/PublicMarketingContent";

export const metadata: Metadata = {
  title: "FAQ — Tout comprendre sur Tango Séquestre",
  description:
    "Questions fréquentes sur Tango Séquestre : modèle de cantonnement PSP agréé UE, fonctionnement de l'acompte de 30 %, portail client invité et médiation humaine.",
};

export default function FaqPage() {
  return <PublicFaqView locale="fr" />;
}
