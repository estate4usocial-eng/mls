import type { Metadata } from "next";
import { SellPageClient } from "@/components/sell/SellPageClient";

export const metadata: Metadata = {
  title: "Sell your home",
  description:
    "Get a free home evaluation, request a Realtor market analysis to sell or rent out your home, or sell and list your pre-construction assignment with HomeAtlas.",
};

/** Seller landing — four paths plus Why HomeAtlas promotion. */
export default function SellPage() {
  return <SellPageClient />;
}
