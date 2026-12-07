"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import {
  ChartNoAxesColumnIncreasing,
  ChevronLeft,
  ChevronRight,
  Handshake,
  Megaphone,
  Plus,
} from "lucide-react";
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
    help: "An instant estimate from recent nearby sales. No phone call needed.",
    emphasized: true,
  },
  {
    id: "cma",
    kind: "enquiry",
    title: "Get a market analysis from a professional Realtor",
    help: "Planning to sell or rent out your home? A Realtor reviews comparable homes nearby and calls you with a price or rent range.",
  },
  {
    id: "general",
    kind: "enquiry",
    title: "Talk to us about selling your assignment",
    help: "Not ready to list yet? Share your pre-construction contract details and an advisor will call you.",
  },
  {
    id: "list",
    kind: "link",
    href: "/sell/list",
    title: "List your assignment free",
    help: "Post your pre-construction assignment with photos and pricing. Our team reviews it before it goes live.",
  },
];

const WHY_POINTS = [
  {
    icon: ChartNoAxesColumnIncreasing,
    title: "Know what your home is really worth",
    body: "Get a market-based property evaluation using comparable sales, current competition and local market trends. Make informed pricing decisions, not decisions based on inflated promises.",
  },
  {
    icon: Megaphone,
    title: "More ways to reach the right buyers",
    body: "Combine MLS® exposure, HomeAtlas online visibility, digital marketing and our buyer network to put your property in front of potential buyers.",
  },
  {
    icon: Handshake,
    title: "Expert advice. Personal attention.",
    body: "From choosing your selling strategy to marketing, showings, offers and negotiations, experienced real estate professionals guide you through every step.",
  },
] as const;

const HOW_STEPS = [
  {
    title: "Tell us about your property",
    body: "Share your property details and selling goals. Request a home evaluation or speak directly with a real estate advisor.",
  },
  {
    title: "Get your personalized selling strategy",
    body: "We assess your home's market position, recommend a pricing strategy and map out how to market it to potential buyers.",
  },
  {
    title: "Go to market with confidence",
    body: "Once you approve the plan, we bring your property to market, manage buyer enquiries and showings, negotiate offers and guide you through closing.",
  },
] as const;

/**
 * Seller quotes. Add only real, attributable client reviews; the section
 * stays hidden while this list is empty.
 */
const TESTIMONIALS: ReadonlyArray<{ quote: string; author: string; place: string }> = [];

const FAQS = [
  {
    question: "How is my home's value calculated?",
    answer:
      "We compare your home with similar properties that recently sold nearby, then adjust for size, bedrooms, condition, current competition and local market trends. A Realtor market analysis adds an advisor's review of those comparables.",
  },
  {
    question: "Do I have to list my property after the evaluation?",
    answer:
      "No. The evaluation is free and comes with no obligation to list. Use it to plan, and talk to an advisor only when you are ready.",
  },
  {
    question: "What are the fees to sell with HomeAtlas?",
    answer:
      "The evaluation costs nothing. Selling fees depend on your property and the services you choose, and your advisor sets them out clearly before you sign anything.",
  },
  {
    question: "How long does it take to sell a home?",
    answer:
      "It depends on price, location, property type and the market at the time. Your selling strategy includes what recent comparable homes in your area have taken to sell, and you can check days on market by city on our market trends page.",
  },
] as const;

/*
 * Deep links: /sell#cma opens the Realtor market analysis form and
 * /sell#enquiry the assignment enquiry (used by the homepage seller showcase).
 */
const HASH_ENQUIRY: Record<string, SellEnquiryKind> = { "#cma": "cma", "#enquiry": "general" };

function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}
const readHash = () => window.location.hash;
const noHash = () => "";

/**
 * Seller conversion landing: four paths (evaluation, sale/rent market analysis,
 * assignment enquiry, assignment listing), then why HomeAtlas, how it works, FAQs and a closing call to action.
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
            Start with a free evaluation, ask a Realtor for a sale or rental market analysis, or sell
            your pre-construction assignment.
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
          <Eyebrow className="!text-gold-ink">Why sellers choose HomeAtlas</Eyebrow>
          <h2 className="mt-2 max-w-2xl text-h2 text-ink">Your home deserves more than a listing.</h2>
          <p className="mt-3 max-w-2xl text-body leading-relaxed text-ink-soft">
            It deserves a smarter selling strategy. The right price. The right exposure. The right advice.
            HomeAtlas brings together local market expertise, modern marketing and personalized real estate
            guidance to help you make the most of your sale.
          </p>
          <ul className="mt-8 grid gap-px overflow-hidden rounded-surface border border-line bg-line sm:grid-cols-3">
            {WHY_POINTS.map(({ icon: Icon, title, body }) => (
              <li key={title} className="bg-surface p-6 sm:p-7">
                <Icon className="size-6 text-ink" strokeWidth={1.75} aria-hidden />
                <h3 className="mt-5 text-body font-semibold text-ink">{title}</h3>
                <p className="mt-2 text-small leading-relaxed text-ink-soft">{body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-t border-line bg-surface-alt py-12 sm:py-16">
        <div className="container-page">
          <h2 className="max-w-2xl text-h2 text-ink">How selling with us works</h2>
          <ol className="mt-8 grid gap-6 sm:grid-cols-3 sm:gap-8">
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
                  <p className="mt-1.5 text-small leading-relaxed text-ink-soft">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-t border-line bg-surface py-12 sm:py-16">
        <div className="container-page space-y-12">
          {TESTIMONIALS.length ? <SellerQuotes /> : null}

          <div>
            <h2 className="text-h2 text-ink">Frequently asked questions</h2>
            <div className="mt-6 grid items-start gap-3 md:grid-cols-2">
              {FAQS.map((faq) => (
                <details
                  key={faq.question}
                  className="group rounded-control border border-line bg-surface shadow-card open:border-navy/25"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-small font-semibold text-ink marker:hidden [&::-webkit-details-marker]:hidden">
                    {faq.question}
                    <Plus
                      className="size-4 shrink-0 text-ink-muted transition-transform group-open:rotate-45"
                      aria-hidden
                    />
                  </summary>
                  <p className="px-5 pb-5 text-small leading-relaxed text-ink-soft">{faq.answer}</p>
                </details>
              ))}
            </div>
            <p className="mt-5 text-small text-ink-soft">
              Curious what homes nearby have sold for?{" "}
              <Link href="/recently-sold" className="font-medium text-navy underline-offset-2 hover:underline">
                See recent solds nearby →
              </Link>
            </p>
          </div>

          <div className="flex flex-col gap-6 rounded-surface bg-ink px-6 py-8 sm:px-10 sm:py-10 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <Eyebrow>Ready to sell?</Eyebrow>
              <h2 className="mt-2 max-w-2xl text-h2 text-white">Let&rsquo;s get your home in front of the right buyers.</h2>
              <p className="mt-2 max-w-xl text-small text-white/70">
                Start with a free evaluation or speak with a HomeAtlas expert today.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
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
                className="border border-white/40 text-white hover:border-white/70 hover:bg-transparent hover:text-white"
              >
                Free evaluation
              </LinkButton>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

function SellerQuotes() {
  const [index, setIndex] = useState(0);
  const quote = TESTIMONIALS[index % TESTIMONIALS.length];
  const step = (delta: number) =>
    setIndex((current) => (current + delta + TESTIMONIALS.length) % TESTIMONIALS.length);
  return (
    <figure className="flex flex-col gap-5 rounded-surface bg-surface-alt px-6 py-7 sm:flex-row sm:items-center sm:gap-8 sm:px-10">
      <h2 className="shrink-0 text-h3 text-ink sm:w-52">What our sellers say</h2>
      <div className="flex min-w-0 flex-1 gap-4">
        <span className="font-serif text-[3rem] leading-none text-gold" aria-hidden>
          &ldquo;
        </span>
        <div aria-live="polite">
          <blockquote className="text-small italic leading-relaxed text-ink">&ldquo;{quote.quote}&rdquo;</blockquote>
          <figcaption className="mt-2 text-caption text-ink-soft">
            — {quote.author}, {quote.place}
          </figcaption>
        </div>
      </div>
      {TESTIMONIALS.length > 1 ? (
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={() => step(-1)}
            aria-label="Previous review"
            className="grid size-9 place-items-center rounded-full border border-line bg-surface text-ink hover:border-navy/40"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => step(1)}
            aria-label="Next review"
            className="grid size-9 place-items-center rounded-full border border-line bg-surface text-ink hover:border-navy/40"
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>
      ) : null}
    </figure>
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
          : "border-line-strong bg-surface text-ink shadow-card hover:border-navy/25 hover:shadow-card-hover",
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
        <span className={cn("mt-2 block text-small", emphasized ? "text-white/75" : "text-ink-soft")}>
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
          : "border-line-strong bg-surface shadow-card hover:border-navy/25 hover:shadow-card-hover",
      )}
    >
      <span>
        <span className="block text-body font-semibold leading-snug text-ink group-hover:text-navy">
          {title}
        </span>
        <span className="mt-2 block text-small text-ink-soft">{help}</span>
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
