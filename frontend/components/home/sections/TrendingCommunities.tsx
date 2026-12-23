"use client";

import Link from "next/link";
import { communityImage, PhotoCredit } from "@/components/communities/CommunityCard";
import { SafeImage } from "@/components/ui/SafeImage";
import { ScrollRail } from "@/components/ui/ScrollRail";
import { Section } from "@/components/ui/Section";
import { Skeleton } from "@/components/ui/States";
import { getCommunityPhotos } from "@/lib/api/home";
import { getSiteCommunityStats } from "@/lib/api/market";
import type { CityCatalogStat } from "@/lib/types/domain";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { orderCommunities, readCityOrder } from "@/lib/home/communityOrder";
import { textOf } from "@/lib/site/read";
import { formatNumber, formatPrice } from "@/lib/utils/format";

const SECTION = {
  tone: "alt" as const,
  eyebrow: "Discover the GTA",
  title: "Trending Cities",
  action: { label: "View All", href: "/communities" },
};

const RAIL =
  "flex snap-x snap-mandatory gap-5 overflow-x-auto pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

type CommunitiesPayload = {
  rows: CityCatalogStat[];
  communityImages: Record<string, string>;
  credits: Record<string, string>;
};

export function TrendingCommunities({ content }: { content?: Record<string, unknown> }) {
  const empty: CommunitiesPayload = { rows: [], communityImages: {}, credits: {} };
  const { data, isPending } = useMlsQuery<CommunitiesPayload>(
    ["home", "communities", "site"],
    async () => {
      const [rows, photos] = await Promise.all([
        // The 86 communities on the Communities page, never the whole catalogue.
        getSiteCommunityStats().catch(() => [] as CityCatalogStat[]),
        getCommunityPhotos().catch(() => null),
      ]);
      return { rows, communityImages: photos?.images ?? {}, credits: photos?.credits ?? {} };
    },
    empty,
  );

  const rows = data?.rows ?? [];
  if (isPending && rows.length === 0) {
    return <TrendingCommunitiesSkeleton />;
  }

  // Studio order leads; the rest stay most-active-first.
  const trending = orderCommunities(rows, readCityOrder(content));

  if (trending.length === 0) return null;

  const communityImages = data?.communityImages ?? {};
  const credits = data?.credits ?? {};

  return (
    <Section
      tone={SECTION.tone}
      eyebrow={textOf(content, "eyebrow", SECTION.eyebrow)}
      title={textOf(content, "title", SECTION.title)}
      action={{
        label: textOf(content, "actionLabel", SECTION.action.label),
        href: textOf(content, "actionHref", SECTION.action.href),
      }}
    >
      <ScrollRail label="Trending cities" listClassName="gap-5 pb-2">
        {trending.map((row) => {
          const image = communityImage(row.city, communityImages);
          const credit = credits[row.city.toLowerCase()];
          return (
            <li key={row.city} className="shrink-0 snap-start">
              <Link
                href={`/listings?city=${encodeURIComponent(row.city)}`}
                className="group relative flex h-72 w-48 flex-col justify-end overflow-hidden rounded-control bg-linear-to-br from-navy to-navy-deep p-5 focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-navy/40"
              >
                <SafeImage
                  src={image}
                  alt=""
                  fill
                  sizes="192px"
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <span
                  aria-hidden="true"
                  className="absolute inset-0 bg-ink/45 transition-colors group-hover:bg-ink/35"
                />
                {credit && image ? <PhotoCredit credit={credit} /> : null}
                <span className="relative text-h2 text-white">{row.city}</span>
                <span className="relative mt-1 text-caption text-white/75">
                  {formatNumber(row.activeCount)}{" "}
                  {row.activeCount === 1 ? "listing" : "listings"}
                </span>
                {row.medianListPrice ? (
                  <span className="relative text-caption text-white/75">
                    {formatPrice(row.medianListPrice)} median
                  </span>
                ) : null}
                <span
                  aria-hidden="true"
                  className="absolute bottom-5 right-5 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-ink opacity-0 transition-opacity group-hover:opacity-100"
                >
                  <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
                    <path
                      d="M5.83333 14.1667L14.1667 5.83333M14.1667 5.83333H5.83333M14.1667 5.83333V14.1667"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.67"
                    />
                  </svg>
                </span>
              </Link>
            </li>
          );
        })}
      </ScrollRail>
    </Section>
  );
}

export function TrendingCommunitiesSkeleton() {
  return (
    <Section {...SECTION}>
      <div className={RAIL} role="status" aria-label="Loading trending cities">
        {Array.from({ length: 8 }).map((_, index) => (
          <Skeleton key={index} className="h-72 w-48 shrink-0" />
        ))}
      </div>
    </Section>
  );
}
