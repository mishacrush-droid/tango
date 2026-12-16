import type { Metadata } from "next";
import { PublicPricingView } from "@/components/PublicMarketingContent";

export const metadata: Metadata = {
  title: "Tarifs & Simulateur de Frais — Tango Séquestre",
  description:
    "Gratuit jusqu'à 1 000 €. Tarification dégressive récompensant la confiance prouvée (4,9 % New, 2,9 % Proven, 1,9 % Trusted plafonné à 990 €).",
};

export default function TarifsPage() {
  return <PublicPricingView locale="fr" />;
}
