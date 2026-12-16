import type { Metadata } from "next";
import { PrivacyPolicyView } from "@/components/LegalDocumentViews";

export const metadata: Metadata = {
  title: "Politique de confidentialité & RGPD — Tango Séquestre",
  description:
    "Protection des données personnelles, minimisation, isolation des sessions Sandbox, gouvernance IA et droits RGPD (portabilité et effacement).",
};

export default function ConfidentialitePage() {
  return <PrivacyPolicyView locale="fr" />;
}
