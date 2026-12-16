import Link from "next/link";
import { BookOpen, ExternalLink, FileSpreadsheet, FileText, Image as ImageIcon, Presentation } from "lucide-react";
import { ArrowGlyph } from "@/components/home/sections/sectionIcons";
import { SafeImage } from "@/components/ui/SafeImage";
import {
  fileTypeOf,
  isExternalLink,
  resourceAction,
  resourceHref,
  resourceMeta,
  type SiteResource,
} from "@/lib/api/resources";
import { cn } from "@/lib/utils/cn";

function ResourceIcon({ resource, className }: { resource: SiteResource; className?: string }) {
  const props = { className, "aria-hidden": true, strokeWidth: 1.6 } as const;
  if (resource.kind === "link") return isExternalLink(resource.linkUrl) ? <ExternalLink {...props} /> : <BookOpen {...props} />;
  const type = fileTypeOf(resource);
  if (type === "excel") return <FileSpreadsheet {...props} />;
  if (type === "powerpoint") return <Presentation {...props} />;
  if (type === "image") return <ImageIcon {...props} />;
  return <FileText {...props} />;
}

/** Where a card goes: a page on this site directly, an outside link in a new tab, a file to its reader page. */
export function resourceCardTarget(resource: SiteResource): { href: string; external: boolean } {
  if (resource.kind === "link" && resource.linkUrl) {
    return { href: resource.linkUrl, external: isExternalLink(resource.linkUrl) };
  }
  return { href: resourceHref(resource), external: false };
}

/**
 * One guide card — the homepage Resources & Guides row, /resources and
 * /research all use it, so a resource looks the same everywhere.
 */
export function ResourceCard({ resource, className }: { resource: SiteResource; className?: string }) {
  const target = resourceCardTarget(resource);
  const meta = resourceMeta(resource);
  const body = (
    <>
      <div className="relative mb-4 flex h-25 items-center justify-center overflow-hidden rounded-control bg-surface-alt transition-colors group-hover:bg-gold-soft">
        {resource.coverImageUrl ? (
          <SafeImage
            src={resource.coverImageUrl}
            alt=""
            fill
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <ResourceIcon resource={resource} className="h-7 w-7 text-gold" />
        )}
      </div>
      {resource.tag ? <p className="text-eyebrow uppercase text-gold">{resource.tag}</p> : null}
      <h3 className="mt-2 text-body font-semibold text-ink">{resource.title}</h3>
      {resource.description ? (
        <p className="mt-2 line-clamp-3 text-small text-ink-muted">{resource.description}</p>
      ) : null}
      <div className="mt-auto flex items-center justify-between gap-3 pt-3">
        <span className="flex items-center gap-1 text-small font-medium text-ink transition-colors group-hover:text-gold">
          {resourceAction(resource)} <ArrowGlyph />
        </span>
        {meta ? <span className="truncate text-caption text-ink-subtle">{meta}</span> : null}
      </div>
    </>
  );
  const cardClass = cn(
    "group flex h-full flex-col rounded-control border border-line bg-surface p-5 transition-shadow hover:shadow-card-hover",
    className,
  );
  if (target.external) {
    return (
      <a href={target.href} target="_blank" rel="noopener noreferrer" className={cardClass}>
        {body}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    );
  }
  return (
    <Link href={target.href} className={cardClass}>
      {body}
    </Link>
  );
}
