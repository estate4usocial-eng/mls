"use client";

import Image from "next/image";
import Link from "next/link";
import { Eyebrow } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Button";
import { isOptimizableImage } from "@/lib/api/homeMappers";
import { sellingImage } from "@/lib/home/contentSections";

/**
 * Seller hub — ThinkingOfSelling-style composition: copy + photo, real CTAs.
 * Forms live on /home-evaluation and /sell/list.
 */
export function SellPageClient() {
  return (
    <>
      <section className="bg-surface py-10 sm:py-14 lg:py-16">
        <div className="container-page">
          <div className="grid min-h-90 overflow-hidden rounded-surface bg-ink lg:grid-cols-2">
            <div className="flex flex-col justify-center p-8 sm:p-12">
              <Eyebrow>Sell with HomeAtlas</Eyebrow>
              <h1 className="mt-4 text-display text-white">Sell with clarity</h1>
              <p className="mt-4 max-w-md text-body text-white/70">
                Get a free estimate of your home’s value, or submit a listing for our team to
                review before buyers see it.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <LinkButton href="/home-evaluation" variant="accent" size="lg">
                  Get a free home evaluation
                </LinkButton>
                <LinkButton
                  href="/sell/list"
                  variant="ghost"
                  size="lg"
                  className="border border-white/30 text-white hover:border-white/60 hover:bg-transparent hover:text-white"
                >
                  List a property
                </LinkButton>
              </div>
              <p className="mt-5 text-small text-white/55">
                Selling a preconstruction contract?{" "}
                <Link
                  href="/sell/list?purpose=assignment"
                  className="font-medium text-white underline-offset-2 transition hover:text-gold hover:underline"
                >
                  List an assignment
                </Link>
              </p>
            </div>
            <div className="relative hidden min-h-72 lg:block">
              <Image
                src={sellingImage}
                alt="Bright living room interior"
                unoptimized={!isOptimizableImage(sellingImage)}
                fill
                sizes="(min-width: 1024px) 50vw, 0px"
                className="object-cover"
                priority
              />
              <div
                aria-hidden="true"
                className="absolute inset-y-0 left-0 w-1/3 bg-linear-to-r from-ink via-transparent to-transparent"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-line bg-surface-alt py-10 sm:py-12">
        <div className="container-page">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="max-w-2xl text-body text-ink-muted">
              See what homes nearby have sold for, then come back when you are ready to evaluate
              or list.
            </p>
            <div className="flex flex-wrap gap-3">
              <LinkButton href="/recently-sold" variant="secondary">
                Browse recent solds
              </LinkButton>
              <LinkButton href="/home-evaluation" variant="primary">
                Evaluate my home
              </LinkButton>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
