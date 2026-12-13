"use client";

import Link from "next/link";
import { Eyebrow } from "@/components/ui/Badge";
import { Section } from "@/components/ui/Section";
import { IncentiveCard } from "@/components/incentives/IncentiveCard";
import { getIncentives } from "@/lib/api/home";
import { selectHomeIncentives, type Incentive } from "@/lib/api/homeMappers";
import { WhatsappLink } from "@/components/providers/WhatsappProvider";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { textOf } from "@/lib/site/read";
import { buyerIncentives } from "@/lib/home/staticSections";
import { WhatsAppGlyph } from "./sectionIcons";

/**
 * Homepage buyer's incentives — up to three cards, ordered by Studio
 * `display_order`. Remaining programs live on /incentives.
 */

const CTA_MESSAGE = "Hi, I'd like to know which buyer incentives I qualify for.";

function sampleIncentives(): Incentive[] {
  return buyerIncentives.slice(0, 3).map((item, index) => ({
    id: item.title,
    title: item.title,
    label: item.label,
    icon: item.icon,
    amountText: item.amount,
    description: item.desc,
    sourceUrl: null,
    reviewedAt: null,
    displayOrder: index,
  }));
}

export function BuyersIncentives({ content }: { content?: Record<string, unknown> }) {
  const samples = sampleIncentives();
  const { data: live = null } = useMlsQuery<Incentive[] | null>(
    ["home", "incentives"],
    async () => {
      const rows = await getIncentives().catch(() => null);
      return rows && rows.length > 0 ? rows : null;
    },
    null,
  );

  const items =
    live && live.length > 0 ? selectHomeIncentives(live) : samples;
  const total = live?.length ?? 0;
  const viewAllHref = textOf(content, "actionHref", "/incentives");
  const viewAllLabel = textOf(content, "actionLabel", "View all incentives");

  return (
    <Section>
      <div className="mb-8 text-center sm:mb-12">
        <Eyebrow>{textOf(content, "eyebrow", "Maximize your savings")}</Eyebrow>
        <h2 className="mt-2 text-h1 text-ink">{textOf(content, "title", "Buyer's Incentives")}</h2>
        <p className="mx-auto mt-3 max-w-xl text-body text-ink-muted">
          {textOf(
            content,
            "description",
            "Explore government programs and financial incentives available to GTA homebuyers. Choose from multiple options that apply to your situation.",
          )}
        </p>
        <p className="mt-2 text-caption text-ink-subtle">
          Program amounts change — confirm eligibility with an agent.
        </p>
      </div>

      <ul className="mb-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <li key={item.id}>
            <IncentiveCard incentive={item} />
          </li>
        ))}
      </ul>

      <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
        {total > items.length || viewAllHref ? (
          <Link
            href={viewAllHref}
            className="text-small font-semibold text-navy underline-offset-4 hover:underline"
          >
            {viewAllLabel}
            {total > items.length ? ` (${total})` : ""} →
          </Link>
        ) : null}
        <WhatsappLink
          message={CTA_MESSAGE}
          className="inline-flex h-12 items-center gap-2.5 rounded-control bg-navy px-8 text-body font-semibold text-white transition-colors hover:bg-navy-deep"
        >
          <WhatsAppGlyph />
          Ask on WhatsApp
          <span className="sr-only">(opens WhatsApp)</span>
        </WhatsappLink>
      </div>
    </Section>
  );
}
