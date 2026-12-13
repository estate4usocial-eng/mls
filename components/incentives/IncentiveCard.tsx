"use client";

import { WhatsappLink } from "@/components/providers/WhatsappProvider";
import { formatDay, type Incentive } from "@/lib/api/homeMappers";
import {
  ArrowGlyph,
  IncentiveGlyph,
} from "@/components/home/sections/sectionIcons";

/** One buyer-incentive card (homepage strip and /incentives). */
export function IncentiveCard({ incentive }: { incentive: Incentive }) {
  return (
    <article className="flex h-full flex-col rounded-surface border border-line p-6 transition-shadow hover:shadow-card-hover">
      <div className="mb-4 flex items-start justify-between">
        <div className="flex h-10 w-10 items-center justify-center rounded-control bg-gold-soft">
          <IncentiveGlyph icon={incentive.icon} className="h-5 w-5 text-gold-deep" />
        </div>
        {incentive.amountText ? (
          <span className="rounded-full border border-gold/30 px-2.5 py-1 text-caption font-bold text-gold-deep">
            {incentive.amountText}
          </span>
        ) : null}
      </div>
      {incentive.label ? (
        <p className="mb-1 text-eyebrow uppercase text-ink-subtle">{incentive.label}</p>
      ) : null}
      <h3 className="mb-2 text-h3 text-ink">{incentive.title}</h3>
      {incentive.description ? (
        <p className="mb-4 flex-1 text-small text-ink-muted">{incentive.description}</p>
      ) : (
        <div className="mb-4 flex-1" />
      )}
      {(incentive.reviewedAt || incentive.sourceUrl) && (
        <p className="mb-3 flex flex-wrap items-center gap-x-3 text-caption text-ink-subtle">
          {incentive.reviewedAt ? <span>Verified {formatDay(incentive.reviewedAt)}</span> : null}
          {incentive.sourceUrl ? (
            <a
              href={incentive.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-navy underline-offset-2 hover:underline"
            >
              Source
              <span className="sr-only">
                {" "}
                for {incentive.title} (opens in a new tab)
              </span>
            </a>
          ) : null}
        </p>
      )}
      <WhatsappLink
        message={`Hi, I'd like to know if I qualify for the ${incentive.title}.`}
        className="inline-flex items-center gap-1 self-start text-small font-medium text-navy transition-colors hover:text-gold-deep"
      >
        Learn if you qualify
        <ArrowGlyph />
        <span className="sr-only">(opens WhatsApp)</span>
      </WhatsappLink>
    </article>
  );
}
