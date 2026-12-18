import type { Metadata } from "next";
import { TermsOfServiceView } from "@/components/LegalDocumentViews";

export const metadata: Metadata = {
  title: "Conditions générales d'utilisation (CGU) — Tango Séquestre",
  description:
    "Projet de CGU B2B Tango Séquestre : commission unique 4,9 % HT par jalon (min. 9 € HT) + 20 % TVA, exigibilité à la libération et remboursement déduction faite des frais PSP réels.",
};

export default function CguPage() {
  return <TermsOfServiceView locale="fr" />;
}
