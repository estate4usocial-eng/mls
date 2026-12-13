"use client";

import { SafeImage } from "@/components/ui/SafeImage";
import { WhatsappLink } from "@/components/providers/WhatsappProvider";
import { connectionIconFor, type Partner } from "@/lib/api/homeMappers";
import { ConnectionGlyph } from "@/components/home/sections/contentIcons";

/** One trusted-partner card (homepage strip and /partners). */
export function PartnerCard({
  partner,
  withMedia,
}: {
  partner: Partner;
  /** Keep media slots even when this card has no logo. */
  withMedia: boolean;
}) {
  const icon = connectionIconFor(partner.category);
  const message = `Hi, I'd like to be connected with ${partner.name}.`;

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-control border border-line transition-all hover:border-gold/30 hover:shadow-card-hover">
      {withMedia && !partner.logoUrl ? (
        <div className="grid aspect-[16/9] shrink-0 place-items-center bg-linear-to-br from-surface-alt to-gold/10">
          <ConnectionGlyph icon={icon} className="size-12 text-gold" />
        </div>
      ) : null}
      {partner.logoUrl ? (
        <div className="relative aspect-[16/9] shrink-0 overflow-hidden bg-surface-alt">
          <SafeImage
            src={partner.logoUrl}
            alt=""
            fill
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
          <span className="absolute bottom-3 left-3 grid size-11 place-items-center rounded-control bg-surface/95 shadow-card">
            <ConnectionGlyph icon={icon} className="size-6 text-gold" />
          </span>
        </div>
      ) : null}
      <div className="flex flex-1 flex-col p-6">
        {withMedia ? null : <ConnectionGlyph icon={icon} className="text-gold" />}
        <p className={withMedia ? "text-eyebrow uppercase text-ink-subtle" : "mt-4 text-eyebrow uppercase text-ink-subtle"}>
          {partner.category}
        </p>
        <h3 className="mt-1 text-h3 text-ink">{partner.name}</h3>
        {partner.description ? <p className="mt-2 text-small text-ink-muted">{partner.description}</p> : null}
        {partner.websiteUrl ? (
          <a
            href={partner.websiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 self-start text-caption font-medium text-ink-muted underline-offset-2 hover:text-navy hover:underline"
          >
            Visit website
            <span className="sr-only">
              {" "}
              of {partner.name} (opens in a new tab)
            </span>
          </a>
        ) : null}
        <WhatsappLink
          message={message}
          className="mt-4 self-start text-small font-medium text-navy transition-colors hover:text-gold"
        >
          Connect Now →
          <span className="sr-only">
            {" "}
            with {partner.name} (opens WhatsApp)
          </span>
        </WhatsappLink>
      </div>
    </article>
  );
}

export function partnersWithMedia(partners: Partner[]): boolean {
  return partners.some((partner) => Boolean(partner.logoUrl));
}
