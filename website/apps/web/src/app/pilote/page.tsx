import type { Metadata } from "next";
import { PublicPilotView } from "@/components/PublicMarketingContent";

export const metadata: Metadata = {
  title: "Programme Pilote Indépendants & Studios — Tango Séquestre",
  description:
    "Postulez à la cohorte pilote Tango Séquestre pour les freelances et studios facturant en direct en France et en Europe.",
};

export default function PilotePage() {
  return <PublicPilotView locale="fr" />;
}
