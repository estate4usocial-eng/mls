import type { Metadata } from "next";
import { ValuationWizard } from "@/components/valuation/ValuationWizard";

export const metadata: Metadata = {
  title: "Free home evaluation",
  description:
    "Get a data-backed estimate of your home's value, built from comparable sales in your neighbourhood.",
  alternates: { canonical: "/home-evaluation" },
};

export default function HomeEvaluationPage() {
  return <ValuationWizard />;
}
