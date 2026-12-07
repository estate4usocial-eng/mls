import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Eyebrow } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Button";
import { sellingImage } from "@/lib/home/contentSections";
import { isOptimizableImage } from "@/lib/api/homeMappers";
import { textOf } from "@/lib/site/read";

/**
 * Seller tools: each card opens one of the /sell features directly. The CMA
 * and enquiry forms are dialogs on /sell, opened by its #cma / #enquiry links.
 */
const SELL_TOOLS: {
  href: string;
  tag: string;
  title: string;
  body: string;
  cta: string;
  icon: ReactNode;
}[] = [
  {
    href: "/home-evaluation",
    tag: "Free · 2 minutes",
    title: "Instant home evaluation",
    body: "See what your home is worth today, from recent sales on your street. No phone call needed.",
    cta: "Get my estimate",
    icon: (
      <path
        d="M3 17V9.5L10 4l7 5.5V17M7.5 17v-4.5h5V17M6 11.5l2.5-2 2 1.5 3.5-3"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
  },
  {
    href: "/sell#cma",
    tag: "Realtor reviewed",
    title: "Professional market analysis",
    body: "A HomeAtlas Realtor studies comparable homes and calls you with a firmer, defensible price.",
    cta: "Request my analysis",
    icon: (
      <path
        d="M4 16V9m4 7V5m4 11v-5m4 5V7M3 16.5h14"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
  },
  {
    href: "/sell/list",
    tag: "Free listing",
    title: "List your assignment",
    body: "Selling a pre-construction contract? Submit it in minutes; our team reviews it before buyers see it.",
    cta: "List my assignment",
    icon: (
      <path
        d="M6 3.5h6l3.5 3.5v9.5H6zM12 3.5V7h3.5M8.5 10.5h4.5M8.5 13.5h3"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
  },
  {
    href: "/sell#enquiry",
    tag: "Reply in 1 business day",
    title: "Sell your assignment",
    body: "Selling a pre-construction contract before closing? Share the details and an advisor will follow up.",
    cta: "Start an assignment enquiry",
    icon: (
      <path
        d="M4 5.5h12v8H9l-3.5 3v-3H4zM7 9h6M7 11.5h3.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
  },
];

const PROMISES = ["No obligation", "Free to list", "Reviewed by our team"];

/**
 * "Thinking of Selling?" — the editable split call-to-action, plus four
 * seller-tool cards that lead straight into the /sell features.
 */
export function ThinkingOfSelling({ content }: { content?: Record<string, unknown> }) {
  const image = textOf(content, "imageUrl", sellingImage);
  return (
    <section className="bg-surface py-10 sm:py-14 lg:py-16">
      <div className="container-page">
        <div className="relative grid overflow-hidden rounded-surface bg-ink lg:min-h-[26rem] lg:grid-cols-[1.1fr_1fr]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-gold/15 blur-3xl"
          />
          <div className="relative flex flex-col justify-center p-8 sm:p-12 lg:pb-24">
            <Eyebrow>{textOf(content, "eyebrow", "Maximize your value")}</Eyebrow>
            <h2 className="mt-4 text-display text-white">
              {textOf(content, "title", "Thinking of Selling?")}
            </h2>
            <p className="mt-4 max-w-md text-body text-white/70">
              {textOf(
                content,
                "description",
                "Get a free home valuation in minutes. Our GTA specialists combine market data with local knowledge to get you the best possible price.",
              )}
            </p>
            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2">
              {PROMISES.map((item) => (
                <li key={item} className="flex items-center gap-2 text-caption font-medium text-white/80">
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-gold text-ink">
                    <svg width="9" height="9" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                      <path
                        d="m2.5 6.5 2.2 2.2 4.8-5.2"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  {item}
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <LinkButton href={textOf(content, "primaryHref", "/home-evaluation")} variant="accent" size="lg">
                {textOf(content, "primaryLabel", "Get Free Valuation")}
              </LinkButton>
              <LinkButton
                href={textOf(content, "secondaryHref", "/sell")}
                variant="ghost"
                size="lg"
                className="border border-white/30 text-white hover:border-white/60 hover:bg-transparent hover:text-white"
              >
                {textOf(content, "secondaryLabel", "Learn More")}
              </LinkButton>
            </div>
          </div>
          <div className="relative hidden lg:block">
            <Image
              src={image}
              alt={textOf(content, "imageAlt", "A bright living room")}
              unoptimized={!isOptimizableImage(image)}
              fill
              sizes="(min-width: 1024px) 45vw, 0px"
              className="object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-y-0 left-0 w-1/2 bg-linear-to-r from-ink via-ink/40 to-transparent"
            />
          </div>
        </div>

        {/* Seller tools overlap the panel's lower edge on large screens. */}
        <div className="relative mt-5 lg:-mt-16 lg:px-8">
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SELL_TOOLS.map((tool, index) => (
              <li key={tool.href} className="h-full">
                <Link
                  href={tool.href}
                  className="group relative flex h-full flex-col rounded-surface border border-line bg-surface p-5 shadow-card transition-all duration-200 hover:-translate-y-1 hover:border-gold/60 hover:shadow-card-hover"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy text-gold transition-colors group-hover:bg-gold group-hover:text-ink">
                      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                        {tool.icon}
                      </svg>
                    </span>
                    <span className="text-[11px] font-semibold tabular-nums text-ink-subtle">
                      0{index + 1}
                    </span>
                  </div>
                  <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.1em] text-gold-deep">
                    {tool.tag}
                  </p>
                  <h3 className="mt-1.5 text-h3 text-ink">{tool.title}</h3>
                  <p className="mt-2 text-caption leading-relaxed text-ink-muted">{tool.body}</p>
                  <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-small font-semibold text-navy transition-colors group-hover:text-gold-deep">
                    {tool.cta}
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 16 16"
                      fill="none"
                      aria-hidden="true"
                      className="transition-transform group-hover:translate-x-0.5"
                    >
                      <path
                        d="M3 8h10m-4-4 4 4-4 4"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
