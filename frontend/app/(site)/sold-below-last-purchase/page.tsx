import type { Metadata } from "next";
import { SoldBelowLastPurchaseBrowse } from "@/components/home/RailBrowse";
import { getHomepageDocument } from "@/lib/site/load";

export const metadata: Metadata = {
  title: "Sold Below Last Purchase",
  description:
    "Properties that recently sold below their previous purchase price across the GTA.",
  alternates: { canonical: "/sold-below-last-purchase" },
};

/** Dedicated View All for the homepage Sold Below Last Purchase rail. */
export default async function SoldBelowLastPurchasePage() {
  const document = await getHomepageDocument();
  const content = document?.sections.find((section) => section.id === "soldBelow")?.content;
  return <SoldBelowLastPurchaseBrowse content={content} />;
}
