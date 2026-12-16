import type { Metadata } from "next";
import { Suspense } from "react";
import {
  CommunityGrid,
  CommunitiesSkeleton,
} from "@/components/communities/CommunityGrid";
import { Eyebrow } from "@/components/ui/Badge";

export const metadata: Metadata = {
  title: "Cities",
  description:
    "Explore 86 Ontario cities: active inventory, asking prices and recent sold activity.",
  alternates: { canonical: "/communities" },
};

export const revalidate = 1800;


export default function CommunitiesPage() {
  return (
    <>
      <header className="border-b border-line bg-surface-alt py-8 sm:py-12">
        <div className="container-page">
          <Eyebrow>Where to live</Eyebrow>
          <h1 className="mt-3 text-h1 text-ink">Cities</h1>
          <p className="mt-2 max-w-2xl text-small text-ink-muted">
            86 cities across the GTA and beyond: homes for sale and for rent, asking prices and the last 90 days of sales.
          </p>
        </div>
      </header>

      <div className="container-page py-10">
        <Suspense fallback={<CommunitiesSkeleton />}>
          <CommunityGrid />
        </Suspense>

        <aside
          aria-label="About these figures"
          className="mt-10 rounded-lg border border-line bg-surface-alt px-4 py-3 text-caption leading-relaxed text-ink-muted sm:px-5 sm:py-4"
        >
          <p>
            <span className="font-semibold text-ink">About these figures.</span> Listing counts, median prices and
            sales on this page are calculated only from the listings available on HomeAtlas, which come from the MLS®
            feeds we receive and are refreshed daily. They may not include every property on the market in a city,
            so totals can differ from those published by real estate boards or other websites. They are provided for
            general information, are not an appraisal or market valuation, and are deemed reliable but not
            guaranteed. Please confirm details with a licensed REALTOR® before making any decision.
          </p>
        </aside>
      </div>
    </>
  );
}
