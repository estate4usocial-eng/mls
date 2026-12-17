"use client";

import { SafeImage } from "@/components/ui/SafeImage";
import Link from "next/link";
import { Section } from "@/components/ui/Section";
import { ResearchCard } from "@/components/resources/ResearchCard";
import { getResources, type SiteResource } from "@/lib/api/resources";
import { researchCards } from "@/lib/home/contentSections";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { listOf, textOf } from "@/lib/site/read";

/**
 * "Research & Insights" — the first three cards from Studio → Research (photo
 * + link), three at most. View All opens /research, which lists
 * every card. The cards saved in the homepage editor only show if none is published.
 */
const HOMEPAGE_CARDS = 3;

export function ResearchInsights({
  content,
}: {
  content?: Record<string, unknown>;
}) {
  const { data: cards } = useMlsQuery<SiteResource[] | null>(
    ["home", "research-cards", HOMEPAGE_CARDS],
    () => getResources(HOMEPAGE_CARDS, "research"),
    null,
  );

  return (
    <Section
      tone="alt"
      eyebrow={textOf(content, "eyebrow", "Data & research")}
      title={textOf(content, "title", "Research & Insights")}
      description={textOf(
        content,
        "description",
        "Explore useful real estate insights and data for the GTA",
      )}
      action={{ label: "View All", href: "/research" }}
    >
      {cards && cards.length > 0 ? (
        <ul className="grid gap-6 sm:grid-cols-3">
          {cards.slice(0, HOMEPAGE_CARDS).map((item) => (
            <li key={item.id}>
              <ResearchCard item={item} />
            </li>
          ))}
        </ul>
      ) : (
        <ul className="grid gap-6 sm:grid-cols-3">
          {listOf<{
            title: string;
            description?: string;
            desc?: string;
            imageUrl?: string;
            img?: string;
            imageAlt?: string;
            href: string;
          }>(
            content,
            "items",
            researchCards.map((item) => ({
              title: item.title,
              description: item.desc,
              imageUrl: item.img,
              href: item.href,
            })),
          )
            .slice(0, HOMEPAGE_CARDS)
            .map((item) => (
              <li key={item.title}>
                <Link
                  href={item.href}
                  className="group block h-full overflow-hidden rounded-control border border-line bg-surface transition-shadow hover:shadow-card-hover"
                >
                  <div className="relative h-45 overflow-hidden">
                    <SafeImage
                      src={item.imageUrl || item.img}
                      alt={item.imageAlt || ""}
                      fill
                      sizes="(min-width: 640px) 33vw, 100vw"
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="p-5">
                    <h3 className="flex items-center gap-2 text-h3 text-ink">
                      {item.title}{" "}
                      <span aria-hidden="true" className="text-gold">
                        →
                      </span>
                    </h3>
                    <p className="mt-1 text-small text-ink-muted">
                      {item.description || item.desc}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
        </ul>
      )}
    </Section>
  );
}
