import type { Metadata } from "next";
import { SellPageClient } from "@/components/sell/SellPageClient";

export const metadata: Metadata = {
  title: "Sell your home",
  description:
    "Get a free home evaluation, request a Realtor market analysis, sell a pre-construction assignment, or list a home, rental, or assignment with HomeAtlas.",
};

/** Seller landing — four paths plus Why HomeAtlas promotion. */
export default function SellPage() {
  return <SellPageClient />;
}
