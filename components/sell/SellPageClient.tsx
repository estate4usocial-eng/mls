"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import {
  SellEnquiryDialog,
  type SellEnquiryKind,
} from "@/components/sell/SellEnquiryDialog";
import { Eyebrow } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Button";
import { isOptimizableImage } from "@/lib/api/homeMappers";
import { sellingImage } from "@/lib/home/contentSections";
import { cn } from "@/lib/utils/cn";

type PathCard =
  | {
      id: string;
      kind: "link";
      href: string;
      title: string;
      help: string;
      emphasized?: boolean;
    }
  | {
      id: SellEnquiryKind;
      kind: "enquiry";
      title: string;
      help: string;
    };

const PATHS: PathCard[] = [
  {
    id: "evaluation",
    kind: "link",
    href: "/home-evaluation",
    title: "Get a free home evaluation",
    help: "Instant estimate from nearby solds — no phone call required.",
    emphasized: true,
  },
  {
    id: "cma",
    kind: "enquiry",
    title: "Get a comparative market analysis of your home from a professional Realtor",
    help: "A HomeAtlas advisor reviews comps and calls you with a firmer number.",
  },
  {
    id: "general",
    kind: "enquiry",
    title: "Send an enquiry to sell",
    help: "Sale, rent, or assignment — choose the type in the form and we’ll follow up.",
  },
  {
    id: "list",
    kind: "link",
    href: "/sell/list",
    title: "List your property free",
    help: "Sale, rental, or assignment — pick the type in the listing form for staff review.",
  },
];

const WHY_POINTS = [
  {
    title: "Full MLS® exposure",
    body: "Approved listings reach buyers across the GTA with live market data behind every decision.",
  },
  {
    title: "Advisor support",
    body: "From instant estimates to a professional market analysis, specialists stay with you through the sale.",
  },
  {
    title: "Reviewed before live",
    body: "Homes and assignments are checked by our team before buyers see them — so leads stay serious.",
  },
] as const;

const HOW_STEPS = [
  {
    title: "Pick a path",
    body: "Evaluate, request a Realtor analysis, send an enquiry, or start a listing.",
  },
  {
    title: "We estimate or review",
    body: "Get an instant value, a call from an advisor, or a staff review of your submission.",
  },
  {
    title: "Go live or get a call",
    body: "Approved listings publish to buyers; enquiry paths get a follow-up within one business day.",
  },
] as const;

/*
 * Deep links: /sell#cma opens the Realtor market analysis form and
 * /sell#enquiry the selling enquiry (used by the homepage seller showcase).
 */
const HASH_ENQUIRY: Record<string, SellEnquiryKind> = { "#cma": "cma", "#enquiry": "general" };

function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}
const readHash = () => window.location.hash;
const noHash = () => "";

/**
 * Seller conversion landing: four paths (evaluation, CMA, combined enquiry,
 * combined listing) plus below-fold promotion.
 */
export function SellPageClient() {
  const [chosenEnquiry, setActiveEnquiry] = useState<SellEnquiryKind | null>(null);
  const hash = useSyncExternalStore(subscribeHash, readHash, noHash);
  const [dismissedHash, setDismissedHash] = useState<string | null>(null);
  const hashEnquiry = hash !== dismissedHash ? (HASH_ENQUIRY[hash] ?? null) : null;
  const activeEnquiry = chosenEnquiry ?? hashEnquiry;

  const closeEnquiry = () => {
    setActiveEnquiry(null);
    if (HASH_ENQUIRY[window.location.hash]) {
      setDismissedHash(window.location.hash);
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  };

  return (
    <>
      {activeEnquiry && <SellEnquiryDialog kind={activeEnquiry} onClose={closeEnquiry} />}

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
        <div className="container-page relative py-8 sm:py-10 lg:py-12">
          <Eyebrow>Sell with HomeAtlas</Eyebrow>
          <h1 className="mt-2 max-w-xl text-h1 text-white">Ready to sell?</h1>
          <p className="mt-2 max-w-lg text-small text-white/80">
            Free evaluation, a Realtor market analysis, a quick enquiry, or a full listing — choose
            how you want to start.
          </p>
        </div>
      </section>

      <section id="sell-paths" className="relative z-10 scroll-mt-24 bg-surface-alt pb-4 pt-6 sm:pt-8">
        <div className="container-page">
          <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4">
            {PATHS.map((path) => {
              if (path.kind === "link") {
                return (
                  <li key={path.id}>
                    <LinkPathCard
                      href={path.href}
                      title={path.title}
                      help={path.help}
                      emphasized={path.emphasized}
                    />
                  </li>
                );
              }
              return (
                <li key={path.id}>
                  <EnquiryPathCard
                    title={path.title}
                    help={path.help}
                    active={activeEnquiry === path.id}
                    onSelect={() => setActiveEnquiry(path.id)}
                  />
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className="border-t border-line bg-surface py-12 sm:py-16">
        <div className="container-page">
          <h2 className="max-w-2xl text-h2 text-ink">Why sellers choose HomeAtlas</h2>
          <p className="mt-2 max-w-xl text-small text-ink-muted">
            Clear paths, real market data, and a team that reviews every listing before buyers see it.
          </p>
          <ul className="mt-8 grid gap-6 sm:grid-cols-3">
            {WHY_POINTS.map((point) => (
              <li key={point.title}>
                <h3 className="text-body font-semibold text-ink">{point.title}</h3>
                <p className="mt-2 text-small leading-relaxed text-ink-muted">{point.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-t border-line bg-surface-alt py-12 sm:py-16">
        <div className="container-page">
          <h2 className="max-w-2xl text-h2 text-ink">How selling with us works</h2>
          <ol className="mt-8 grid gap-6 sm:grid-cols-3">
            {HOW_STEPS.map((step, index) => (
              <li key={step.title} className="flex gap-4">
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy text-caption font-semibold text-white"
                  aria-hidden
                >
                  {index + 1}
                </span>
                <div>
                  <h3 className="text-body font-semibold text-ink">{step.title}</h3>
                  <p className="mt-1.5 text-small leading-relaxed text-ink-muted">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-t border-line bg-surface py-10 sm:py-12">
        <div className="container-page text-center sm:text-left">
          <p className="text-body text-ink-muted">
            Curious what homes nearby have sold for?{" "}
            <Link
              href="/recently-sold"
              className="font-medium text-navy underline-offset-2 hover:underline"
            >
              See recent solds nearby →
            </Link>
          </p>
        </div>
      </section>

      <section className="border-t border-line bg-ink py-12 sm:py-14">
        <div className="container-page flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Eyebrow>Next step</Eyebrow>
            <h2 className="mt-3 max-w-lg text-h2 text-white">Ready when you are</h2>
            <p className="mt-2 max-w-md text-small text-white/70">
              Pick an option above — evaluation, Realtor analysis, enquiry, or a full listing.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <LinkButton
              href="#sell-paths"
              variant="accent"
              size="lg"
              onClick={(event) => {
                event.preventDefault();
                document.getElementById("sell-paths")?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            >
              See my options
            </LinkButton>
            <LinkButton
              href="/home-evaluation"
              variant="ghost"
              size="lg"
              className="border border-white/30 text-white hover:border-white/60 hover:bg-transparent hover:text-white"
            >
              Free evaluation
            </LinkButton>
          </div>
        </div>
      </section>
    </>
  );
}

function LinkPathCard({
  href,
  title,
  help,
  emphasized,
}: {
  href: string;
  title: string;
  help: string;
  emphasized?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group flex h-full min-h-[4.5rem] flex-col justify-between gap-4 rounded-surface border p-5 transition-shadow sm:min-h-28 sm:p-6",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/20",
        emphasized
          ? "border-navy bg-navy text-white shadow-card hover:shadow-card-hover"
          : "border-line bg-surface text-ink shadow-card hover:border-navy/25 hover:shadow-card-hover",
      )}
    >
      <span>
        <span
          className={cn(
            "block text-body font-semibold leading-snug",
            emphasized ? "text-white" : "text-ink group-hover:text-navy",
          )}
        >
          {title}
        </span>
        <span className={cn("mt-2 block text-small", emphasized ? "text-white/75" : "text-ink-muted")}>
          {help}
        </span>
      </span>
      <span
        className={cn(
          "inline-flex items-center gap-1 text-small font-medium transition-transform group-hover:translate-x-0.5",
          emphasized ? "text-gold" : "text-navy",
        )}
      >
        Continue
        <ChevronIcon />
      </span>
    </Link>
  );
}

function EnquiryPathCard({
  title,
  help,
  active,
  onSelect,
}: {
  title: string;
  help: string;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={cn(
        "group flex h-full min-h-[4.5rem] w-full flex-col justify-between gap-4 rounded-surface border p-5 text-left transition-shadow sm:min-h-28 sm:p-6",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/20",
        active
          ? "border-navy bg-navy-tint shadow-card"
          : "border-line bg-surface shadow-card hover:border-navy/25 hover:shadow-card-hover",
      )}
    >
      <span>
        <span className="block text-body font-semibold leading-snug text-ink group-hover:text-navy">
          {title}
        </span>
        <span className="mt-2 block text-small text-ink-muted">{help}</span>
      </span>
      <span className="inline-flex items-center gap-1 text-small font-medium text-navy transition-transform group-hover:translate-x-0.5">
        {active ? "Form open" : "Request a call"}
        <ChevronIcon />
      </span>
    </button>
  );
}

function ChevronIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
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
