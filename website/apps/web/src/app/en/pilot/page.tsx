import type { Metadata } from "next";
import { PublicPilotView } from "@/components/PublicMarketingContent";

export const metadata: Metadata = {
  title: "Join the Pilot Cohort — Tango Séquestre",
  description:
    "Apply to the Tango Séquestre pilot cohort for independent freelancers, consultants, and studios billing direct clients.",
};

export default function EnPilotPage() {
  return <PublicPilotView locale="en" />;
}
