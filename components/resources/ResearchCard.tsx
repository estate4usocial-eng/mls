import Link from "next/link";
import { SafeImage } from "@/components/ui/SafeImage";
import type { SiteResource } from "@/lib/api/resources";
import { resourceCardTarget } from "./ResourceCard";

/**
 * A Research & Insights card: preview photo, title and blurb. The homepage
 * section and /research both use it; Studio → Research sets the photo and
 * where the card goes (a page, an outside link or an uploaded file).
 */
export function ResearchCard({ item }: { item: SiteResource }) {
  const target = resourceCardTarget(item);
  const body = (
    <>
      <div className="relative h-45 overflow-hidden bg-surface-alt">
        <SafeImage
          src={item.coverImageUrl || undefined}
          alt=""
          fill
          sizes="(min-width: 640px) 33vw, 100vw"
          className="object-cover transition-transform duration-500 group-hover:scale-105"
        />
      </div>
      <div className="p-5">
        <h3 className="flex items-center gap-2 text-h3 text-ink">
          {item.title} <span aria-hidden="true" className="text-gold">→</span>
        </h3>
        {item.description ? <p className="mt-1 text-small text-ink-muted">{item.description}</p> : null}
      </div>
    </>
  );
  const className =
    "group block h-full overflow-hidden rounded-control border border-line bg-surface transition-shadow hover:shadow-card-hover";
  if (target.external) {
    return (
      <a href={target.href} target="_blank" rel="noopener noreferrer" className={className}>
        {body}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    );
  }
  return (
    <Link href={target.href} className={className}>
      {body}
    </Link>
  );
}
