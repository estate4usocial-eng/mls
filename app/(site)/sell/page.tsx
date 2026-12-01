import type { Metadata } from "next";
import { SellPageClient } from "@/components/sell/SellPageClient";

export const metadata: Metadata = {
  title: "Sell your home",
  description:
    "Ready to sell? Get a free home estimate, list a home or rental, or submit a preconstruction assignment with HomeAtlas.",
};

/** Seller destination — choose value, list a home, or list an assignment. */
export default function SellPage() {
  return <SellPageClient />;
}
