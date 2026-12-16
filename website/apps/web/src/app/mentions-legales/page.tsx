import type { Metadata } from "next";
import { LegalNoticeView } from "@/components/LegalDocumentViews";

export const metadata: Metadata = {
  title: "Mentions légales — Tango Séquestre",
  description:
    "Informations légales de l'éditeur, hébergement au sein de l'Union européenne et cadre réglementaire des services de paiement Tango.",
};

export default function MentionsLegalesPage() {
  return <LegalNoticeView locale="fr" />;
}
