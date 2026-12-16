import type { Metadata } from "next";
import { CookiePolicyView } from "@/components/LegalDocumentViews";

export const metadata: Metadata = {
  title: "Cookie Policy — Tango Séquestre",
  description:
    "Strictly necessary HttpOnly authentication cookie only, with zero third-party advertising or cross-site tracking cookies.",
};

export default function EnglishCookiePolicyPage() {
  return <CookiePolicyView locale="en" />;
}
