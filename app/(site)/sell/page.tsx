import type { Metadata } from "next";
import { SellPageClient } from "@/components/sell/SellPageClient";

export const metadata: Metadata = {
  title: "Sell your home",
  description:
    "Get a free home evaluation, request a Realtor market analysis, enquire about selling an assignment, list an assignment free, or list a home or rental with HomeAtlas.",
};

/** Seller landing — five clear paths plus Why HomeAtlas promotion. */
export default function SellPage() {
  return <SellPageClient />;
}
