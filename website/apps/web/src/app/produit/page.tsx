import type { Metadata } from "next";
import { PublicProductView } from "@/components/PublicMarketingContent";

export const metadata: Metadata = {
  title: "Produit · Fonctionnement de Tango Séquestre en 6 étapes",
  description:
    "Découvrez le fonctionnement symétrique de Tango Séquestre : accord versionné SHA-256, lien invité client sans compte, jalons financés à 100 % et arbitrage humain.",
};

export default function ProduitPage() {
  return <PublicProductView locale="fr" />;
}
