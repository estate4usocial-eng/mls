"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Star } from "lucide-react";
import { Eyebrow } from "@/components/ui/Badge";
import type { Testimonial, TestimonialsBlock } from "@/lib/site/types";
import { cn } from "@/lib/utils/cn";

/**
 * Seller reviews from Studio (Site → Testimonials). A dark band so it stands
 * apart from the light sections around it; cards scroll sideways inside their
 * own row (never the page) and snap one card at a time.
 */
export function SellerTestimonials({ block }: { block: TestimonialsBlock }) {
  const items = block.items.filter((item) => item.quote.trim() && item.name.trim());
  const scroller = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  const measure = useCallback(() => {
    const row = scroller.current;
    if (!row) return;
    setEdges({
      start: row.scrollLeft <= 4,
      end: row.scrollLeft + row.clientWidth >= row.scrollWidth - 4,
    });
  }, []);

  useEffect(() => {
    const row = scroller.current;
    if (!row) return;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  }, [measure, items.length]);

  if (items.length === 0) return null;

  const rated = items.filter((item) => item.rating > 0);
  const average = rated.length ? rated.reduce((sum, item) => sum + item.rating, 0) / rated.length : null;
  const scrollable = !(edges.start && edges.end);

  function step(direction: 1 | -1) {
    const row = scroller.current;
    const card = row?.querySelector("li");
    if (!row || !card) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.scrollBy({ left: direction * (card.getBoundingClientRect().width + 20), behavior: reduce ? "auto" : "smooth" });
  }

  return (
    <section
      aria-labelledby="seller-testimonials-heading"
      className="relative isolate overflow-hidden bg-navy-deep py-14 sm:py-20"
    >
      <div
        className="pointer-events-none absolute -right-24 -top-32 -z-10 size-[26rem] rounded-full bg-gold/10 blur-3xl"
        aria-hidden
      />
      <div className="container-page">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <Eyebrow>{block.eyebrow}</Eyebrow>
            <h2
              id="seller-testimonials-heading"
              className="mt-2 text-[22px] font-semibold tracking-[-0.01em] text-white sm:text-[24px]"
            >
              {block.heading}
            </h2>
            {average !== null ? (
              <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-white/75">
                <span className="text-[18px] font-semibold text-white">{average.toFixed(1)}</span>
                <Stars rating={Math.round(average)} />
                <span>
                  from {rated.length} {rated.length === 1 ? "review" : "reviews"}
                </span>
              </p>
            ) : null}
          </div>
          {scrollable ? (
            <div className="hidden shrink-0 gap-2 sm:flex">
              <ArrowButton label="Previous reviews" disabled={edges.start} onClick={() => step(-1)}>
                <ChevronLeft className="size-5" aria-hidden />
              </ArrowButton>
              <ArrowButton label="Next reviews" disabled={edges.end} onClick={() => step(1)}>
                <ChevronRight className="size-5" aria-hidden />
              </ArrowButton>
            </div>
          ) : null}
        </div>

        <ul
          ref={scroller}
          onScroll={measure}
          tabIndex={scrollable ? 0 : undefined}
          aria-label={scrollable ? "Seller reviews, scroll for more" : undefined}
          className="-mx-4 mt-10 flex snap-x snap-mandatory gap-5 overflow-x-auto scroll-px-4 px-4 pb-4 [scrollbar-width:none] focus-visible:outline-2 focus-visible:outline-gold sm:mx-0 sm:scroll-px-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
        >
          {items.map((item, index) => (
            <li
              key={`${item.name}-${index}`}
              className="w-[85%] shrink-0 snap-start sm:w-[calc((100%-1.25rem)/2)] lg:w-[calc((100%-2.5rem)/3)]"
            >
              <ReviewCard item={item} />
            </li>
          ))}
        </ul>

        {scrollable ? (
          <p className="mt-2 text-caption text-white/60 sm:hidden">Swipe for more reviews</p>
        ) : null}
      </div>
    </section>
  );
}

function ReviewCard({ item }: { item: Testimonial }) {
  return (
    <figure className="flex h-full flex-col rounded-surface border border-white/10 bg-white/[0.06] p-6 backdrop-blur-sm transition-colors hover:border-gold/40 sm:p-7">
      <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
        {item.rating > 0 ? <Stars rating={item.rating} /> : <span />}
        {item.source ? (
          <span className="rounded-full border border-white/15 px-2.5 py-0.5 text-caption text-white/70">
            {item.source}
          </span>
        ) : null}
      </div>
      <span className="mt-4 block font-serif text-[3.5rem] leading-[0.6] text-gold" aria-hidden>
        &ldquo;
      </span>
      <blockquote className="mt-3 flex-1 whitespace-pre-line text-[15px] leading-relaxed text-white/90">
        {item.quote}
      </blockquote>
      <figcaption className="mt-6 flex items-center gap-3 border-t border-white/10 pt-5">
        <Avatar name={item.name} photoUrl={item.photoUrl} />
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-semibold text-white">{item.name}</span>
          {item.detail ? <span className="block text-[12px] text-white/65">{item.detail}</span> : null}
        </span>
      </figcaption>
    </figure>
  );
}

function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((value) => (
        <Star
          key={value}
          className={cn("size-4", value <= rating ? "fill-gold text-gold" : "fill-transparent text-white/25")}
          aria-hidden
        />
      ))}
      <span className="sr-only">Rated {rating} out of 5</span>
    </span>
  );
}

function Avatar({ name, photoUrl }: { name: string; photoUrl: string }) {
  if (photoUrl.trim()) {
    return (
      // Uploaded through Studio to any host, so not run through next/image.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt=""
        width={44}
        height={44}
        loading="lazy"
        decoding="async"
        className="size-11 shrink-0 rounded-full object-cover ring-2 ring-gold/60"
      />
    );
  }
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <span
      className="grid size-11 shrink-0 place-items-center rounded-full bg-gold text-small font-semibold text-navy-deep"
      aria-hidden
    >
      {initials}
    </span>
  );
}

function ArrowButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-11 place-items-center rounded-full border border-white/25 text-white transition-colors hover:border-gold hover:text-gold disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:border-white/25 disabled:hover:text-white"
    >
      {children}
    </button>
  );
}
