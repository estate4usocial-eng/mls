"use client";

import Link from "next/link";
import { Eyebrow } from "@/components/ui/Badge";
import { PartnerCard } from "@/components/partners/PartnerCard";
import { getPartners } from "@/lib/api/home";
import {
  HOME_PARTNERS_LIMIT,
  partnersWithMedia,
  selectHomePartners,
  type Partner,
} from "@/lib/api/homeMappers";
import { trustedConnections } from "@/lib/home/contentSections";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { headingLines, textOf } from "@/lib/site/read";

/**
 * Homepage trusted partners — up to three cards pinned in Studio → Partners.
 * Remaining partners live on /partners. View all only when more than three exist.
 */
export function TrustedConnections({ content }: { content?: Record<string, unknown> }) {
  const { data: partners } = useMlsQuery(["home", "partners"], () => getPartners(), null);

  const live = partners && partners.length > 0 ? selectHomePartners(partners) : null;
  const fallback: Partner[] = trustedConnections.slice(0, HOME_PARTNERS_LIMIT).map((c, index) => ({
    id: c.title,
    name: c.title,
    category: c.category,
    description: c.desc,
    logoUrl: null,
    websiteUrl: null,
    displayOrder: index + 1,
  }));
  const items = (live && live.length > 0 ? live : fallback).slice(0, HOME_PARTNERS_LIMIT);
  const withMedia = partnersWithMedia(items);
  const total = partners?.length ?? 0;
  const viewAllHref = textOf(content, "actionHref", "/partners");
  const viewAllLabel = textOf(content, "actionLabel", "View all partners");
  const showViewAll = total > HOME_PARTNERS_LIMIT;

  return (
    <section className="bg-surface py-5 sm:py-6 lg:py-6">
      <div className="container-page">
        <div className="mb-5 text-center sm:mb-6">
          <Eyebrow>{textOf(content, "eyebrow", "Your real estate network")}</Eyebrow>
          <h2 className="mt-3 text-display text-ink">
            {headingLines(textOf(content, "title", "Trusted Connections for\nYour Journey")).map((line, index) => (
              <span key={line}>
                {index > 0 && <br />}
                {line}
              </span>
            ))}
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-body text-ink-muted">
            {textOf(
              content,
              "description",
              "We connect you with top-tier professionals to ensure every aspect of your real estate experience is seamless, secure, and exceptional.",
            )}
          </p>
        </div>
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((partner) => (
            <li key={partner.id}>
              <PartnerCard partner={partner} withMedia={withMedia} />
            </li>
          ))}
        </ul>
        {showViewAll ? (
          <div className="mt-8 flex justify-center">
            <Link
              href={viewAllHref}
              className="text-small font-semibold text-navy underline-offset-4 hover:underline"
            >
              {viewAllLabel} ({total}) →
            </Link>
          </div>
        ) : null}
      </div>
    </section>
  );
}
