import Image from "next/image";
import { Eyebrow } from "@/components/ui/Badge";

const HERO_IMAGE = "/images/home/modern-toronto-residence.png";

/** /sell/list header — shared by the page and its loading state so they match. */
export function ListPropertyHero() {
  return (
    <section className="border-b border-line bg-surface-alt">
      <div className="container-page flex items-center justify-between gap-6 py-5 sm:py-6">
        <div className="min-w-0 max-w-xl">
          <Eyebrow className="!text-gold-ink">List with HomeAtlas</Eyebrow>
          <h1 className="mt-2 text-[34px] font-semibold leading-[1.05] tracking-[-0.03em] text-ink sm:text-[40px]">
            List your assignment
          </h1>
          <p className="mt-3 text-[15px] text-ink-muted">
            Sell your pre-construction contract before closing. It takes about five minutes, and our
            team reviews every assignment before it goes live.
          </p>
          <ol className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] font-medium text-ink-soft">
            {["Add your details", "Our team reviews", "Goes live to buyers"].map((step, index) => (
              <li key={step} className="inline-flex items-center gap-1.5">
                <span className="grid size-5 place-items-center rounded-full bg-navy text-[11px] font-bold text-white">
                  {index + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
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
