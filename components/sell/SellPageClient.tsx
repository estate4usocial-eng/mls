"use client";

import Link from "next/link";
import { LinkButton } from "@/components/ui/Button";
import { Eyebrow } from "@/components/ui/Badge";

/**
 * Seller hub — two intents only:
 * 1. Get a home value → /home-evaluation
 * 2. List a home or assignment → /sell/list
 *
 * Lead forms and the listing wizard live on those destinations, not here.
 */
export function SellPageClient() {
  return (
    <>
      <section className="relative overflow-hidden bg-navy">
        <div
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            background:
              "radial-gradient(ellipse 80% 60% at 20% 0%, rgba(212,175,55,0.25), transparent 55%), radial-gradient(ellipse 60% 50% at 90% 80%, rgba(255,255,255,0.08), transparent 50%)",
          }}
          aria-hidden
        />
        <div className="container-page relative py-16 sm:py-20 lg:py-24">
          <Eyebrow className="text-gold">Sell with HomeAtlas</Eyebrow>
          <h1 className="mt-4 max-w-2xl text-display text-white">
            Know your value. List with confidence.
          </h1>
          <p className="mt-4 max-w-xl text-body text-white/75">
            Get a data-backed estimate of your home, or submit a listing for our team to review
            before it goes live.
          </p>
        </div>
      </section>

      <section className="bg-surface-alt py-12 sm:py-16">
        <div className="container-page">
          <div className="mx-auto grid max-w-4xl gap-4 sm:grid-cols-2 sm:gap-5">
            <IntentCard
              href="/home-evaluation"
              eyebrow="Get a value"
              title="Free home evaluation"
              body="Instant estimate from nearby sold comps. Request a human CMA if you want a firmer number."
              cta="Get my home’s value"
              primary
            />
            <IntentCard
              href="/sell/list"
              eyebrow="List with us"
              title="List a property"
              body="Sale or rental — about five minutes. Every submission is reviewed before it publishes."
              cta="Start a listing"
            />
          </div>

          <div className="mx-auto mt-4 max-w-4xl">
            <Link
              href="/sell/list?purpose=assignment"
              className="group flex flex-col gap-2 rounded-surface border border-line bg-surface px-5 py-4 shadow-card transition hover:border-navy/25 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/15 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-6"
            >
              <div>
                <p className="text-caption font-semibold uppercase tracking-wide text-ink-muted">
                  Preconstruction
                </p>
                <p className="mt-1 text-body font-semibold text-ink group-hover:text-navy">
                  List a preconstruction assignment
                </p>
                <p className="mt-1 text-small text-ink-muted">
                  Opens the listing wizard with assignment already selected.
                </p>
              </div>
              <span className="shrink-0 text-small font-medium text-navy">
                Continue →
              </span>
            </Link>
          </div>
        </div>
      </section>

      <section className="border-t border-line bg-surface py-12 sm:py-16">
        <div className="container-page">
          <div className="mx-auto max-w-3xl text-center">
            <h2 className="text-h2 text-ink">Why sellers choose HomeAtlas</h2>
            <p className="mt-2 text-small text-ink-muted">
              Full MLS® exposure, advisor support, and a clear path from estimate to live listing.
            </p>
          </div>
          <ul className="mx-auto mt-8 grid max-w-4xl gap-4 sm:grid-cols-3">
            {[
              {
                title: "Data-backed pricing",
                body: "Start with an AVM, then deepen with a free advisor CMA when you are ready.",
              },
              {
                title: "Reviewed listings",
                body: "Homes and assignments go through staff review before buyers see them.",
              },
              {
                title: "Neighbourhood proof",
                body: "Browse recent solds nearby, then jump into evaluation or listing when it fits.",
              },
            ].map((item) => (
              <li
                key={item.title}
                className="rounded-surface border border-line bg-surface-alt px-5 py-5"
              >
                <h3 className="text-body font-semibold text-ink">{item.title}</h3>
                <p className="mt-2 text-small leading-relaxed text-ink-muted">{item.body}</p>
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <LinkButton href="/recently-sold" variant="secondary">
              Browse recent solds
            </LinkButton>
            <LinkButton href="/home-evaluation" variant="primary">
              Evaluate my home
            </LinkButton>
          </div>
        </div>
      </section>
    </>
  );
}

function IntentCard({
  href,
  eyebrow,
  title,
  body,
  cta,
  primary,
}: {
  href: string;
  eyebrow: string;
  title: string;
  body: string;
  cta: string;
  primary?: boolean;
}) {
  return (
    <Link
      href={href}
      className="group flex h-full flex-col rounded-surface border border-line bg-surface p-6 shadow-card transition hover:border-navy/25 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/15 sm:p-7"
    >
      <p className="text-caption font-semibold uppercase tracking-wide text-ink-muted">{eyebrow}</p>
      <h2 className="mt-2 text-h3 text-ink group-hover:text-navy">{title}</h2>
      <p className="mt-2 flex-1 text-small leading-relaxed text-ink-muted">{body}</p>
      <span
        className={
          primary
            ? "mt-6 inline-flex h-11 items-center justify-center rounded-control bg-navy px-5 text-small font-medium text-white"
            : "mt-6 inline-flex h-11 items-center justify-center rounded-control border border-line bg-surface px-5 text-small font-medium text-ink group-hover:border-navy group-hover:text-navy"
        }
      >
        {cta}
      </span>
    </Link>
  );
}
