"use client";

import { PreconCard } from "@/components/precon/PreconCard";
import { Section } from "@/components/ui/Section";
import { HOME_RAIL_LIMIT } from "@/lib/home/rails";
import { getPreconDeals, type PreconProject } from "@/lib/api/preconstruction";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { transactionActionHref } from "@/lib/site/navLinks";
import { textOf } from "@/lib/site/read";

/**
 * Homepage "New pre-construction projects" rail.
 * GET /api/mls/precon-properties/deals/?personalize=0: projects pinned in
 * Studio (Feature on the homepage, by position) lead, then the newest
 * published projects. View all opens Homes with Preconstruction selected.
 */
export function NewPrecon({ content }: { content?: Record<string, unknown> }) {
  const { data, isPending } = useMlsQuery<PreconProject[] | null>(
    ["home", "precon-new"],
    async () => {
      const feed = await getPreconDeals({
        limit: HOME_RAIL_LIMIT,
        fill: true,
        personalize: false,
        cache: "no-store",
      }).catch(() => null);
      return feed?.items.length ? feed.items : null;
    },
    null,
  );

  if (isPending && data === undefined) return null;
  if (!data || data.length === 0) return null;

  return (
    <Section
      eyebrow={textOf(content, "eyebrow", "Invest ahead")}
      title={textOf(content, "title", "New Preconstruction Projects")}
      action={{
        label: textOf(content, "actionLabel", "View all"),
        href: transactionActionHref(textOf(content, "actionHref", ""), "precon"),
      }}
    >
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {data.slice(0, HOME_RAIL_LIMIT).map((project) => (
          <li key={project.id} className="h-full">
            <PreconCard project={project} />
          </li>
        ))}
      </ul>
    </Section>
  );
}
