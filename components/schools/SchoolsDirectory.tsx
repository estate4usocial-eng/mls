"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  DEFAULT_SCHOOL_RADIUS_KM,
  SCHOOL_RADIUS_OPTIONS_KM,
  SCHOOL_SEARCH_MIN_CHARS,
  getTopSchools,
  homesNearSchoolHref,
  schoolSearchHistoryCities,
  type OfficialSchool,
  type SchoolSearchHit,
} from "@/lib/api/schools";
import { readClientVisitor } from "@/lib/personalize/clientVisitor";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { useSchoolSearch } from "@/lib/queries/schools";
import { ArrowRight, GraduationCap, Info, MapPin } from "lucide-react";
import { ChipToggle, SearchInput } from "@/components/ui/Field";
import { cn } from "@/lib/utils/cn";

const SOURCE_URL = "https://data.ontario.ca/dataset/school-information-and-student-demographics";

type LevelFilter = "all" | "secondary" | "elementary";

function hitToSchool(hit: SchoolSearchHit): OfficialSchool {
  return {
    id: hit.id,
    name: hit.name,
    board: hit.board,
    kind: hit.kind,
    level: hit.level,
    city: hit.city,
    distanceKm: null,
    website: null,
    eqaoPercent: hit.eqaoPercent,
    eqaoLabel: hit.eqaoLabel,
    latitude: hit.latitude,
    longitude: hit.longitude,
    imageUrl: null,
  };
}

function matchesLevel(school: OfficialSchool, filter: LevelFilter): boolean {
  if (filter === "all") return true;
  const hay = `${school.level} ${school.kind} ${school.name}`.toLowerCase();
  if (filter === "secondary") {
    return /secondary|high school|collegiate|senior/.test(hay);
  }
  return /elementary|public school|primary|junior|intermediate/.test(hay) && !/secondary|high school/.test(hay);
}

const PAGE = 24;

const LEVELS = [
  { value: "all", label: "All" },
  { value: "secondary", label: "Secondary" },
  { value: "elementary", label: "Elementary" },
] as const;

/** Score colour by band: strong results read green, solid ones gold. */
function scoreTone(percent: number | null) {
  if (percent === null) return { bar: "bg-line", text: "text-ink-muted" };
  if (percent >= 90) return { bar: "bg-positive", text: "text-positive" };
  if (percent >= 80) return { bar: "bg-gold", text: "text-gold-deep" };
  return { bar: "bg-ink-muted", text: "text-ink" };
}

/**
 * Search Ontario schools and open nearby listings: search, level, city and
 * radius, then ranked cards with a clear "see homes" action on each.
 */
export function SchoolsDirectory({
  initialSchools = [],
}: {
  initialSchools?: OfficialSchool[];
}) {
  const [query, setQuery] = useState("");
  // Top list from /schools/top/ is secondary-only; keep that as the default filter.
  const [level, setLevel] = useState<LevelFilter>("secondary");
  const [city, setCity] = useState<string | null>(null);
  const [radiusKm, setRadiusKm] = useState<number>(DEFAULT_SCHOOL_RADIUS_KM);
  const [shown, setShown] = useState(PAGE);
  const debounced = useDebouncedValue(query, 300);
  const search = useSchoolSearch(debounced);
  const searching = debounced.trim().length >= SCHOOL_SEARCH_MIN_CHARS;

  const { data: topSchools = initialSchools } = useMlsQuery<OfficialSchool[]>(
    ["schools", "top"],
    async () => {
      const visitor = readClientVisitor();
      const historyCities = schoolSearchHistoryCities(
        visitor.searchHistoryCities,
        visitor.lastSearch.city,
      );
      return getTopSchools({
        limit: 100,
        cities: historyCities.length > 0 ? historyCities : undefined,
        cache: "no-store",
      }).catch(() => [] as OfficialSchool[]);
    },
    initialSchools,
  );

  const baseResults = useMemo(
    () => (searching ? (search.data ?? []).map(hitToSchool) : topSchools),
    [searching, search.data, topSchools],
  );
  const levelResults = useMemo(
    () => baseResults.filter((school) => matchesLevel(school, level)),
    [baseResults, level],
  );
  // City chips: the most common cities in the current results.
  const cities = useMemo(() => {
    const counts = new Map<string, number>();
    for (const school of levelResults) {
      if (school.city) counts.set(school.city, (counts.get(school.city) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name]) => name);
  }, [levelResults]);
  const activeCity = city && cities.includes(city) ? city : null;
  const results = activeCity ? levelResults.filter((school) => school.city === activeCity) : levelResults;
  const visible = results.slice(0, shown);
  const ranked = !searching;

  const loading = searching && search.isFetching && results.length === 0;
  const emptySearch =
    searching &&
    !search.isFetching &&
    (search.data?.length ?? 0) === 0;
  const emptyFilter = !emptySearch && !loading && results.length === 0 && baseResults.length > 0;

  function resetPaging<T>(set: (value: T) => void) {
    return (value: T) => {
      set(value);
      setShown(PAGE);
    };
  }

  return (
    <div className="space-y-8">
      <div className="relative -mt-16 rounded-surface border border-line bg-surface p-4 shadow-[0_24px_60px_-24px_rgba(15,27,45,0.3)] sm:-mt-20 sm:p-6">
        <SearchInput
          size="lg"
          label="Search by school name or city"
          value={query}
          onValueChange={resetPaging(setQuery)}
          placeholder="Try “Fraser”, “Bayview Secondary”, or “Mississauga”"
        />

        <div className="mt-5 grid gap-5 md:grid-cols-[auto_auto_1fr] md:items-end md:gap-8">
          <div className="space-y-2">
            <p className="text-caption font-semibold uppercase tracking-[0.08em] text-ink-muted">School level</p>
            <div className="inline-flex rounded-full bg-surface-alt p-1 ring-1 ring-line" role="radiogroup" aria-label="School level">
              {LEVELS.map((chip) => (
                <button
                  key={chip.value}
                  type="button"
                  role="radio"
                  aria-checked={level === chip.value}
                  onClick={() => resetPaging(setLevel)(chip.value)}
                  className={cn(
                    "h-9 rounded-full px-4 text-small font-medium transition-colors",
                    level === chip.value ? "bg-navy text-white shadow-card" : "text-ink-muted hover:text-ink",
                  )}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-caption font-semibold uppercase tracking-[0.08em] text-ink-muted">Show homes within</p>
            <div className="inline-flex rounded-full bg-surface-alt p-1 ring-1 ring-line" role="radiogroup" aria-label="Show homes within">
              {SCHOOL_RADIUS_OPTIONS_KM.map((km) => (
                <button
                  key={km}
                  type="button"
                  role="radio"
                  aria-checked={radiusKm === km}
                  onClick={() => setRadiusKm(km)}
                  className={cn(
                    "h-9 rounded-full px-4 text-small font-medium tabular-nums transition-colors",
                    radiusKm === km ? "bg-navy text-white shadow-card" : "text-ink-muted hover:text-ink",
                  )}
                >
                  {km} km
                </button>
              ))}
            </div>
          </div>

          <p className="flex items-start gap-2 text-caption leading-relaxed text-ink-muted md:justify-self-end md:max-w-sm">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Boards assign schools by attendance area. Living nearby does not guarantee admission.
          </p>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-h2 text-ink">
              {searching ? `Schools matching “${debounced.trim()}”` : "Top EQAO schools in the GTA"}
            </h2>
            <p className="mt-1 text-small text-ink-muted" aria-live="polite">
              {loading
                ? "Searching…"
                : `${results.length.toLocaleString("en-CA")} ${results.length === 1 ? "school" : "schools"}${ranked ? ", ranked by EQAO result" : ""}`}
            </p>
          </div>
        </div>

        {cities.length > 1 ? (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden [&>*]:shrink-0" role="group" aria-label="Filter by city">
            <ChipToggle active={!activeCity} onClick={() => resetPaging(setCity)(null)}>
              All cities
            </ChipToggle>
            {cities.map((name) => (
              <ChipToggle key={name} active={activeCity === name} onClick={() => resetPaging(setCity)(name)}>
                {name}
              </ChipToggle>
            ))}
          </div>
        ) : null}
      </div>

      {loading ? (
        <SchoolCardsSkeleton />
      ) : emptySearch ? (
        <EmptyState
          title={`No schools matched “${debounced.trim()}”`}
          body="Try the full school name, a shorter word, or a city like Mississauga or Markham."
        />
      ) : emptyFilter ? (
        <EmptyState
          title="No schools in this level"
          body="Switch the level filter to All, or clear your search and try again."
        />
      ) : results.length === 0 ? (
        <EmptyState
          title="No schools to show right now"
          body="EQAO results are unavailable. Search by school name above."
        />
      ) : (
        <>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((school, index) => (
              <li key={school.id}>
                <SchoolCard school={school} radiusKm={radiusKm} rank={ranked ? index + 1 : null} />
              </li>
            ))}
          </ul>
          {results.length > visible.length ? (
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => setShown((count) => count + PAGE)}
                className="inline-flex h-11 items-center rounded-control border border-line bg-surface px-6 text-small font-semibold text-ink shadow-card transition-colors hover:border-navy/40"
              >
                Show more schools
              </button>
              <p className="text-caption text-ink-muted">
                Showing {visible.length} of {results.length}
              </p>
            </div>
          ) : null}
        </>
      )}

      <p className="border-t border-line pt-6 text-caption text-ink-muted">
        {!searching ? "Showing high EQAO secondary schools to start. Search above for any school in the Ministry list. " : ""}
        Source:{" "}
        <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-ink">
          Ontario Ministry of Education school information and student demographics, 2024–25
        </a>
        .
      </p>
    </div>
  );
}

function SchoolCard({ school, radiusKm, rank }: { school: OfficialSchool; radiusKm: number; rank: number | null }) {
  const homesHref =
    school.latitude !== null && school.longitude !== null
      ? homesNearSchoolHref(school.latitude, school.longitude, {
          km: radiusKm,
          name: school.name,
        })
      : null;
  const tags = [school.level, school.kind].filter(Boolean);
  const hasScore = school.eqaoPercent !== null;
  const tone = scoreTone(school.eqaoPercent);

  return (
    <article className="group flex h-full flex-col rounded-surface border border-line bg-surface p-5 shadow-card transition-[box-shadow,border-color] hover:border-navy/25 hover:shadow-card-hover">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          {rank !== null ? (
            <p className="text-caption font-semibold tabular-nums text-ink-subtle">#{rank}</p>
          ) : null}
          <h3 className="mt-0.5 text-body font-semibold leading-snug text-ink">{school.name}</h3>
          {school.city ? (
            <p className="mt-1 flex items-center gap-1 text-caption text-ink-muted">
              <MapPin className="size-3.5 shrink-0" aria-hidden />
              {school.city}
            </p>
          ) : null}
        </div>
        <div
          className="shrink-0 text-right"
          title={hasScore ? school.eqaoLabel : "No EQAO result published"}
        >
          <p className={cn("text-[1.75rem] font-semibold leading-none tracking-[-0.02em] tabular-nums", tone.text)}>
            {hasScore ? `${school.eqaoPercent}%` : "—"}
          </p>
          <p className="mt-1 text-[0.625rem] font-semibold uppercase tracking-[0.12em] text-ink-muted">EQAO</p>
        </div>
      </div>

      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-surface-alt" aria-hidden>
        <div className={cn("h-full rounded-full", tone.bar)} style={{ width: `${hasScore ? Math.min(100, school.eqaoPercent ?? 0) : 0}%` }} />
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {tags.map((tag) => (
          <span key={tag} className="rounded-full bg-surface-alt px-2.5 py-0.5 text-caption text-ink-soft">
            {tag}
          </span>
        ))}
      </div>
      {school.board ? <p className="mt-2 line-clamp-1 text-caption text-ink-muted">{school.board}</p> : null}

      <div className="mt-auto pt-5">
        {homesHref ? (
          <Link
            href={homesHref}
            className="flex h-10 items-center justify-between rounded-control border border-navy/20 bg-surface px-4 text-small font-semibold text-navy transition-colors hover:border-navy hover:bg-navy hover:text-white"
          >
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

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-surface border border-dashed border-line bg-surface-alt px-5 py-12 text-center">
      <GraduationCap className="mx-auto size-8 text-ink-subtle" aria-hidden />
      <p className="mt-3 text-small font-semibold text-ink">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-caption text-ink-muted">{body}</p>
    </div>
  );
}

function SchoolCardsSkeleton() {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" role="status" aria-label="Searching schools">
      {Array.from({ length: 6 }).map((_, index) => (
        <li key={index} className="rounded-surface border border-line bg-surface p-5">
          <div className="flex justify-between gap-4">
            <div className="flex-1 space-y-2">
              <div className="h-4 w-3/4 animate-pulse rounded bg-surface-alt" />
              <div className="h-3 w-1/3 animate-pulse rounded bg-surface-alt" />
            </div>
            <div className="h-8 w-14 animate-pulse rounded bg-surface-alt" />
          </div>
          <div className="mt-4 h-1.5 animate-pulse rounded-full bg-surface-alt" />
          <div className="mt-6 h-10 animate-pulse rounded-control bg-surface-alt" />
        </li>
      ))}
      <span className="sr-only">Searching schools…</span>
    </ul>
  );
}
