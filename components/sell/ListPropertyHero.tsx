import Image from "next/image";
import { Eyebrow } from "@/components/ui/Badge";

const HERO_IMAGE = "/images/home/modern-toronto-residence.png";

/** /sell/list header — shared by the page and its loading state so they match. */
export function ListPropertyHero() {
  return (
    <section className="border-b border-line bg-surface-alt">
      <div className="container-page flex items-center justify-between gap-6 py-5 sm:py-6">
        <div className="min-w-0 max-w-xl">
          <Eyebrow>List with HomeAtlas</Eyebrow>
          <h1 className="mt-1.5 text-h1 text-ink">List your assignment</h1>
          <p className="mt-1.5 text-small text-ink-muted">
            Sell your pre-construction contract before closing. It takes about five minutes, and our
            team reviews every assignment before it goes live.
          </p>
        </div>
        <div className="relative hidden h-24 w-40 shrink-0 overflow-hidden rounded-control border border-line sm:block lg:h-28 lg:w-48">
          <Image
            src={HERO_IMAGE}
            alt="Modern Toronto residence"
            fill
            priority
            sizes="192px"
            className="object-cover object-center"
          />
        </div>
      </div>
    </section>
  );
}
