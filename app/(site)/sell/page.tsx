import type { Metadata } from "next";
import { SellPageClient } from "@/components/sell/SellPageClient";

export const metadata: Metadata = {
  title: "Sell your home",
  description:
    "Get a free home evaluation or list a property or preconstruction assignment with HomeAtlas.",
};

/** Seller hub — choose value vs list. Forms live on /home-evaluation and /sell/list. */
export default function SellPage() {
  return <SellPageClient />;
}
