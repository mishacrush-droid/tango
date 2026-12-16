import type { Metadata } from "next";
import { PublicHomeView } from "@/components/PublicMarketingContent";

export const metadata: Metadata = {
  title: "Tango Séquestre — Milestone Payment Protection for Freelancers",
  description:
    "Productize the French 30% acompte into milestone-based payment protection. Verified funds for freelancers, structured delivery & refund guarantee for clients.",
};

export default function EnHomePage() {
  return <PublicHomeView locale="en" />;
}
