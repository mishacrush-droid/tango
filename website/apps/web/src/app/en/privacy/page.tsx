import type { Metadata } from "next";
import { PrivacyPolicyView } from "@/components/LegalDocumentViews";

export const metadata: Metadata = {
  title: "Privacy Policy & EU GDPR — Tango Séquestre",
  description:
    "Data protection, strict minimization, 24-hour Sandbox tenant isolation, AI confidentiality governance, and GDPR portability and erasure rights.",
};

export default function EnglishPrivacyPolicyPage() {
  return <PrivacyPolicyView locale="en" />;
}
