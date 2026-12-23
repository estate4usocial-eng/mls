import type { Metadata } from "next";
import { SellPageClient } from "@/components/sell/SellPageClient";
import { getSellTestimonials } from "@/lib/site/load";

export const metadata: Metadata = {
  title: "Sell your home",
  description:
    "Get a free home evaluation, request a Realtor market analysis to sell or rent out your home, or sell and list your pre-construction assignment with HomeAtlas.",
};

/** Seller landing — four paths, Why HomeAtlas, and seller reviews from Studio. */
export default async function SellPage() {
  const testimonials = await getSellTestimonials();
  return <SellPageClient testimonials={testimonials} />;
}
