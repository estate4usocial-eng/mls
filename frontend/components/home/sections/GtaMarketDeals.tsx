"use client";

import Link from "next/link";
import { curatedTotal } from "@/components/homes/CuratedResults";
import { Badge } from "@/components/ui/Badge";
import { Section } from "@/components/ui/Section";
import { Skeleton } from "@/components/ui/States";
import { getPublishedCuratedPages } from "@/lib/api/home";
import { marketDeals, type MarketDeal } from "@/lib/home/staticSections";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { CURATED_PAGES, curatedPath, getCuratedPage } from "@/lib/seo/curatedPages";
import { textOf } from "@/lib/site/read";
import { formatNumber } from "@/lib/utils/format";
import { DealGlyph } from "./sectionIcons";

type DealCard = MarketDeal & { link: string; total: number | null };

/**
 * "GTA Market Deals" — HomeAtlasUI HomePage L540-612 ("DEALS SECTION").
 *
 * Each keyword card is tied to a Studio keyword search (Studio → Keywords) by
 * slug: it opens that search's `/homes/...` page and shows its live listing
 * count, counted the same way the page counts. When an admin changes the
 * search's keywords or filters, the page and this count follow; a search
 * that is disabled or deleted takes its card off the homepage. Cards without
 * a slug (Just Sold) keep their fixed link.
 */
export function GtaMarketDeals({ content }: { content?: Record<string, unknown> }) {
  const { data, isPending } = useMlsQuery<DealCard[] | null>(
    ["home", "market-deals"],
    async () => {
      const pages = (await getPublishedCuratedPages()) ?? CURATED_PAGES;
      const cards = await Promise.all(
        marketDeals.map(async (deal): Promise<DealCard | null> => {
          if (!deal.slug) return deal.href ? { ...deal, link: deal.href, total: null } : null;
          const page = getCuratedPage(deal.slug, pages);
          if (!page) return null;
          const total = await curatedTotal(page).catch(() => null);
          return { ...deal, link: curatedPath(page), total };
        }),
      );
      return cards.filter((card): card is DealCard => card !== null);
    },
    null,
  );

  const cards = data ?? [];
  if (!isPending && cards.length === 0) return null;

  return (
    <Section
      tone="alt"
      eyebrow={textOf(content, "eyebrow", "Below-Market Deals")}
      title={textOf(content, "title", "GTA Market Deals")}
    >
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {isPending
          ? marketDeals.map((deal) => <Skeleton key={deal.title} className="h-56 rounded-surface" />)
          : cards.map((deal) => (
              <Link
                key={deal.title}
                href={deal.link}
                className="group flex flex-col rounded-surface border border-line bg-surface p-6 transition-all hover:border-gold/30 hover:shadow-card-hover"
              >
                <div className="mb-4 flex items-start justify-between">
                  <DealGlyph icon={deal.icon} className="h-8 w-8 text-gold" />
                  <Badge tone={deal.badgeTone} className="text-eyebrow font-bold">
                    {deal.badge}
                  </Badge>
                </div>
                <h3 className="mb-2 text-h3 text-ink">{deal.title}</h3>
                <p className="mb-4 flex-1 text-small text-ink-muted">{deal.desc}</p>
                <div className="flex items-center justify-between">
                  <span className="text-caption font-semibold text-navy">{countLabel(deal)}</span>
                  <span className="text-small font-medium text-ink transition-colors group-hover:text-gold">
                    Browse →
                  </span>
                </div>
              </Link>
            ))}
      </div>
    </Section>
  );
}

function countLabel(deal: DealCard): string {
  if (!deal.slug) return deal.count ?? "";
  if (deal.total === null) return "View listings";
  return `${formatNumber(deal.total)} ${deal.total === 1 ? "listing" : "listings"}`;
}
