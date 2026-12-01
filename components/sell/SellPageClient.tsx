"use client";

import Image from "next/image";
import Link from "next/link";
import { Eyebrow } from "@/components/ui/Badge";
import { isOptimizableImage } from "@/lib/api/homeMappers";
import { sellingImage } from "@/lib/home/contentSections";
import { cn } from "@/lib/utils/cn";

const PATHS = [
  {
    href: "/home-evaluation",
    title: "Know my home’s value",
    help: "Free estimate from nearby solds",
    emphasized: true,
  },
  {
    href: "/sell/list",
    title: "List my home or rental",
    help: "Submit for review in about five minutes",
    emphasized: false,
  },
  {
    href: "/sell/list?purpose=assignment",
    title: "List an assignment",
    help: "Preconstruction contract before closing",
    emphasized: false,
  },
] as const;

/**
 * Dedicated seller destination: full-bleed hero + three outcome paths.
 * Forms live on /home-evaluation and /sell/list.
 */
export function SellPageClient() {
  return (
    <>
      <section className="relative isolate overflow-hidden bg-navy">
        <Image
          src={sellingImage}
          alt="Bright living room interior"
          fill
          priority
          sizes="100vw"
          quality={85}
          unoptimized={!isOptimizableImage(sellingImage)}
          className="-z-10 object-cover object-[60%_center]"
        />
        <div className="absolute inset-0 -z-10 bg-ink/55" aria-hidden="true" />
        <div
          className="absolute inset-0 -z-10 bg-linear-to-r from-navy-deep/85 via-navy-deep/45 to-navy-deep/20"
          aria-hidden="true"
        />

        <div className="container-page relative flex min-h-[220px] flex-col justify-end pb-6 pt-16 sm:min-h-[280px] sm:pb-8 sm:pt-20 lg:min-h-[340px] lg:pb-10 lg:pt-24">
          <Eyebrow>Sell with HomeAtlas</Eyebrow>
          <h1 className="mt-3 max-w-xl text-display text-white">Ready to sell?</h1>
          <p className="mt-3 max-w-lg text-body text-white/80">
            Get a free estimate of your home’s value, or submit a listing for our team to review
            before it goes live.
          </p>
        </div>
      </section>

      <section className="relative z-10 -mt-4 bg-transparent sm:-mt-6">
        <div className="container-page">
          <ul className="grid gap-3 sm:gap-4 lg:grid-cols-3">
            {PATHS.map((path) => (
              <li key={path.href}>
                <PathCard {...path} />
              </li>
            ))}
          </ul>

          <p className="mt-8 pb-12 text-center sm:mt-10 sm:pb-14">
            <Link
              href="/recently-sold"
              className="text-small font-medium text-ink-muted underline-offset-2 transition hover:text-navy hover:underline"
            >
              See recent solds nearby →
            </Link>
          </p>
        </div>
      </section>
    </>
  );
}

function PathCard({
  href,
  title,
  help,
  emphasized,
}: {
  href: string;
  title: string;
  help: string;
  emphasized: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group flex min-h-[4.5rem] items-center gap-4 rounded-surface border px-5 py-4 transition-shadow sm:min-h-20 sm:px-6 sm:py-5",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/20",
        emphasized
          ? "border-navy bg-navy text-white shadow-card hover:shadow-card-hover"
          : "border-line bg-surface text-ink shadow-card hover:border-navy/25 hover:shadow-card-hover",
      )}
    >
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block text-body font-semibold",
            emphasized ? "text-white" : "text-ink group-hover:text-navy",
          )}
        >
          {title}
        </span>
        <span
          className={cn(
            "mt-1 block text-small",
            emphasized ? "text-white/75" : "text-ink-muted",
          )}
        >
          {help}
        </span>
      </span>
      <span
        className={cn(
          "shrink-0 transition-transform group-hover:translate-x-0.5",
          emphasized ? "text-gold" : "text-ink-muted group-hover:text-navy",
        )}
        aria-hidden
      >
        <ChevronIcon />
      </span>
    </Link>
  );
}

function ChevronIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M9 18l6-6-6-6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
