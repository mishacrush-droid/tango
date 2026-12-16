import type { Metadata } from "next";
import { LegalNoticeView } from "@/components/LegalDocumentViews";

export const metadata: Metadata = {
  title: "Legal Notice — Tango Séquestre",
  description:
    "Statutory publisher disclosures, European Union data hosting, and payment safeguarding regulatory architecture for Tango.",
};

export default function EnglishLegalNoticePage() {
  return <LegalNoticeView locale="en" />;
}
