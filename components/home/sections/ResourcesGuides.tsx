"use client";

import Link from "next/link";
import { ResourceCard } from "@/components/resources/ResourceCard";
import { Section } from "@/components/ui/Section";
import { Skeleton } from "@/components/ui/States";
import { getResources, type SiteResource } from "@/lib/api/resources";
import { guides } from "@/lib/home/contentSections";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { listOf, textOf } from "@/lib/site/read";
import { BookGlyph } from "./contentIcons";
import { ArrowGlyph } from "./sectionIcons";

const HOMEPAGE_CARDS = 4;

/**
 * "Resources & Guides" — the first four resources from Studio → Resources
 * (files and links), with View All opening /resources. The guide cards saved
 * in the homepage editor only show if no resource is published yet.
 */
export function ResourcesGuides({ content }: { content?: Record<string, unknown> }) {
  const { data: resources, isPending } = useMlsQuery<SiteResource[] | null>(
    ["home", "resources", HOMEPAGE_CARDS],
    () => getResources(HOMEPAGE_CARDS),
    null,
  );
  const fallback = listOf<{ tag: string; title: string; description?: string; desc?: string; href: string }>(
    content,
    "items",
    guides.map((guide) => ({ tag: guide.tag, title: guide.title, description: guide.desc, href: guide.href })),
  );
  // Older homepage drafts pointed View All at /blog; resources have their own page now.
  const savedHref = textOf(content, "actionHref", "/resources");
  const actionHref = savedHref === "/blog" ? "/resources" : savedHref;

  return (
    <Section
      eyebrow={textOf(content, "eyebrow", "Learn more")}
      title={textOf(content, "title", "Resources & Guides")}
      action={{ label: textOf(content, "actionLabel", "View All"), href: actionHref }}
    >
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {isPending && !resources ? (
          Array.from({ length: HOMEPAGE_CARDS }).map((_, index) => (
            <li key={index}>
              <Skeleton className="h-64" />
            </li>
          ))
        ) : resources && resources.length > 0 ? (
          resources.slice(0, HOMEPAGE_CARDS).map((resource) => (
            <li key={resource.id}>
              <ResourceCard resource={resource} />
            </li>
          ))
        ) : (
          fallback.map((guide) => (
            <li key={guide.title}>
              <Link
                href={guide.href}
                className="group flex h-full flex-col rounded-control border border-line bg-surface p-5 transition-shadow hover:shadow-card-hover"
              >
                <div className="mb-4 flex h-25 items-center justify-center rounded-control bg-surface-alt transition-colors group-hover:bg-gold-soft">
                  <BookGlyph className="text-gold" />
                </div>
                <p className="text-eyebrow uppercase text-gold">{guide.tag}</p>
                <h3 className="mt-2 text-body font-semibold text-ink">{guide.title}</h3>
                <p className="mt-2 text-small text-ink-muted">{guide.description || guide.desc}</p>
                <span className="mt-auto flex items-center gap-1 pt-3 text-small font-medium text-ink transition-colors group-hover:text-gold">
                  Read More <ArrowGlyph />
                </span>
              </Link>
            </li>
          ))
        )}
      </ul>
    </Section>
  );
}
