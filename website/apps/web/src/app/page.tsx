import type { Metadata } from "next";
import { PublicHomeView } from "@/components/PublicMarketingContent";

export const metadata: Metadata = {
  title: "Tango Séquestre — Sécurisez vos revenus freelances par jalons",
  description:
    "Transformez l'acompte français de 30 % en séquestre structuré par jalons. Protection bilatérale freelance & client, grand livre équilibré et Copilote IA.",
};

export default function HomePage() {
  return <PublicHomeView locale="fr" />;
}
