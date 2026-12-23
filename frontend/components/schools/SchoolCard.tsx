import Link from "next/link";
import { ArrowRight, MapPin } from "lucide-react";
import { DEFAULT_SCHOOL_RADIUS_KM, schoolHomesHref, type OfficialSchool } from "@/lib/api/schools";
import { cn } from "@/lib/utils/cn";

/** What the EQAO percentage means, shown wherever the score is. */
export const EQAO_EXPLAINER =
  "The EQAO percentage is the average of the school's Grade 9 math result and the Ontario Secondary School Literacy Test, from the Ministry of Education's published file.";

/** Score colour by band: strong results read green, solid ones gold. */
export function scoreTone(percent: number | null) {
  if (percent === null) return { bar: "bg-line", text: "text-ink-muted" };
  if (percent >= 90) return { bar: "bg-positive", text: "text-positive" };
  if (percent >= 80) return { bar: "bg-gold", text: "text-gold-deep" };
  return { bar: "bg-ink-muted", text: "text-ink" };
}

/**
 * One school: rank, name, city, EQAO score with a meter, level/board tags and
 * a link to homes for sale around it. Used by /schools and the homepage.
 */
export function SchoolCard({
  school,
  radiusKm = DEFAULT_SCHOOL_RADIUS_KM,
  rank = null,
  compact = false,
}: {
  school: OfficialSchool;
  radiusKm?: number;
  rank?: number | null;
  /** Homepage: no board line, smaller score. */
  compact?: boolean;
}) {
  const homesHref = schoolHomesHref(school, radiusKm);
  const tags = [school.level, school.kind].filter(Boolean);
  const hasScore = school.eqaoPercent !== null;
  const tone = scoreTone(school.eqaoPercent);

  return (
    <article className="group flex h-full flex-col rounded-surface border border-line bg-surface p-5 shadow-card transition-[box-shadow,border-color] hover:border-navy/25 hover:shadow-card-hover">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          {rank !== null ? <p className="text-caption font-semibold tabular-nums text-ink-subtle">#{rank}</p> : null}
          <h3 className={cn("text-body font-semibold leading-snug text-ink", rank !== null && "mt-0.5")}>{school.name}</h3>
          {school.city ? (
            <p className="mt-1 flex items-center gap-1 text-caption text-ink-muted">
              <MapPin className="size-3.5 shrink-0" aria-hidden />
              {school.city}
            </p>
          ) : null}
        </div>
        <div className="shrink-0 text-right" title={hasScore ? school.eqaoLabel : "No EQAO result published"}>
          <p
            className={cn(
              "font-semibold leading-none tracking-[-0.02em] tabular-nums",
              compact ? "text-[1.5rem]" : "text-[1.75rem]",
              tone.text,
            )}
          >
            {hasScore ? `${school.eqaoPercent}%` : "—"}
          </p>
          <p className="mt-1 text-[0.625rem] font-semibold uppercase tracking-[0.12em] text-ink-muted">EQAO</p>
        </div>
      </div>

      <div
        className="mt-4 h-1.5 overflow-hidden rounded-full bg-surface-alt"
        role="img"
        aria-label={hasScore ? `EQAO ${school.eqaoPercent}%` : "No EQAO result"}
      >
        <div
          className={cn("h-full rounded-full", tone.bar)}
          style={{ width: `${hasScore ? Math.min(100, school.eqaoPercent ?? 0) : 0}%` }}
        />
      </div>

      {tags.length ? (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <span key={tag} className="rounded-full bg-surface-alt px-2.5 py-0.5 text-caption text-ink-soft">
              {tag}
            </span>
          ))}
        </div>
      ) : null}
      {!compact && school.board ? <p className="mt-2 line-clamp-1 text-caption text-ink-muted">{school.board}</p> : null}

      <div className="mt-auto pt-5">
        {homesHref && school.hasBoundary ? (
          // Route handler redirect (catchment lookup) — full navigation, not <Link>.
          <a href={homesHref} className={HOMES_LINK_CLASS}>
            Homes in catchment
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </a>
        ) : homesHref ? (
          <Link href={homesHref} className={HOMES_LINK_CLASS}>
            Homes within {radiusKm} km
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </Link>
        ) : (
          <p className="text-caption text-ink-muted">Location unavailable</p>
        )}
      </div>
    </article>
  );
}

const HOMES_LINK_CLASS =
  "flex h-10 items-center justify-between rounded-control border border-navy/20 bg-surface px-4 text-small font-semibold text-navy transition-colors hover:border-navy hover:bg-navy hover:text-white";
