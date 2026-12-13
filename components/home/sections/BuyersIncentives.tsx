"use client";

import { Section } from "@/components/ui/Section";
import { IncentiveCard } from "@/components/incentives/IncentiveCard";
import { getIncentives } from "@/lib/api/home";
import { HOME_INCENTIVES_LIMIT, selectHomeIncentives, type Incentive } from "@/lib/api/homeMappers";
import { WhatsappLink } from "@/components/providers/WhatsappProvider";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { textOf } from "@/lib/site/read";
import { buyerIncentives } from "@/lib/home/staticSections";
import { WhatsAppGlyph } from "./sectionIcons";

/**
 * Homepage buyer's incentives — up to three cards pinned in Studio.
 * Remaining programs live on /incentives. View all sits in the section header.
 */

const CTA_MESSAGE = "Hi, I'd like to know which buyer incentives I qualify for.";

function sampleIncentives(): Incentive[] {
  return buyerIncentives.slice(0, HOME_INCENTIVES_LIMIT).map((item, index) => ({
    id: item.title,
    title: item.title,
    label: item.label,
    icon: item.icon,
    amountText: item.amount,
    description: item.desc,
    sourceUrl: null,
    reviewedAt: null,
    displayOrder: index + 1,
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

  const items = (
    live && live.length > 0 ? selectHomeIncentives(live) : samples
  ).slice(0, HOME_INCENTIVES_LIMIT);
  const total = live?.length ?? 0;
  const viewAllHref = textOf(content, "actionHref", "/incentives");
  const viewAllLabel = textOf(content, "actionLabel", "View all");
  const showViewAll = total > HOME_INCENTIVES_LIMIT;

  return (
    <Section
      eyebrow={textOf(content, "eyebrow", "Maximize your savings")}
      title={textOf(content, "title", "Buyer's Incentives")}
      description={textOf(
        content,
        "description",
        "Explore government programs and financial incentives available to GTA homebuyers. Choose from multiple options that apply to your situation.",
      )}
      action={showViewAll ? { label: viewAllLabel, href: viewAllHref } : undefined}
    >
      <p className="mb-5 text-caption text-ink-subtle">
        Program amounts change — confirm eligibility with an agent.
      </p>

      <ul className="mb-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <li key={item.id}>
            <IncentiveCard incentive={item} />
          </li>
        ))}
      </ul>

      <div className="flex justify-center">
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
