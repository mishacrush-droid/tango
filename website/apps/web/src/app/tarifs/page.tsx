import type { Metadata } from "next";
import { PublicPricingView } from "@/components/PublicMarketingContent";

export const metadata: Metadata = {
  title: "Tarifs & Simulateur de Frais — Tango Séquestre",
  description:
    "Sans abonnement (0 €/mois) et sans palier gratuit. Commission unique de 4,9 % HT par tranche de jalon (min. 9 € HT, sans plafond) + TVA 20 %, outils IA inclus.",
};

export default function TarifsPage() {
  return <PublicPricingView locale="fr" />;
}
