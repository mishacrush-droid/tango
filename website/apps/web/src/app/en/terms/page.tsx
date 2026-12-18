import type { Metadata } from "next";
import { TermsOfServiceView } from "@/components/LegalDocumentViews";

export const metadata: Metadata = {
  title: "Terms of Service — Tango Séquestre",
  description:
    "Draft B2B Terms of Service for Tango Séquestre: flat 4.9% excl. VAT fee per milestone (min €9) + 20% VAT, earned on release, and refunds minus actual non-refundable PSP fees.",
};

export default function EnTermsPage() {
  return <TermsOfServiceView locale="en" />;
}
