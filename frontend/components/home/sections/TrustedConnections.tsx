"use client";

import { PartnerCard } from "@/components/partners/PartnerCard";
import { Section } from "@/components/ui/Section";
import { getPartners } from "@/lib/api/home";
import { HOME_PARTNERS_LIMIT, partnersWithMedia, selectHomePartners } from "@/lib/api/homeMappers";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { textOf } from "@/lib/site/read";

/**
 * Homepage trusted partners: only what is published in Studio → Partners.
 * The cards pinned there (Order 1–3) show first; with none pinned, the first
 * three in order. No placeholder partners: with no partners, or if they can't
 * be loaded, the section is left out.
 * Remaining partners live on /partners. View all sits in the section header.
 */
export function TrustedConnections({ content }: { content?: Record<string, unknown> }) {
  const { data: partners } = useMlsQuery(["home", "partners"], () => getPartners(), null);

  const items = partners ? selectHomePartners(partners).slice(0, HOME_PARTNERS_LIMIT) : [];
  if (items.length === 0) return null;
  const withMedia = partnersWithMedia(items);
  const total = partners?.length ?? 0;
  const viewAllHref = textOf(content, "actionHref", "/partners");
  const viewAllLabel = textOf(content, "actionLabel", "View all");
  const showViewAll = total > HOME_PARTNERS_LIMIT;

  return (
    <Section
      eyebrow={textOf(content, "eyebrow", "Your real estate network")}
      title={textOf(content, "title", "Trusted Connections for Your Journey").replace(/\n/g, " ")}
      description={textOf(
        content,
        "description",
        "We connect you with top-tier professionals to ensure every aspect of your real estate experience is seamless, secure, and exceptional.",
      )}
      action={showViewAll ? { label: viewAllLabel, href: viewAllHref } : undefined}
    >
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((partner) => (
          <li key={partner.id}>
            <PartnerCard partner={partner} withMedia={withMedia} />
          </li>
        ))}
      </ul>
    </Section>
  );
}
