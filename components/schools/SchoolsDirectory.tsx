"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_SCHOOL_RADIUS_KM,
  SCHOOL_RADIUS_OPTIONS_KM,
  SCHOOL_SEARCH_MIN_CHARS,
  getTopSchools,
  schoolSearchHistoryCities,
  type OfficialSchool,
  type SchoolSearchHit,
} from "@/lib/api/schools";
import { readClientVisitor } from "@/lib/personalize/clientVisitor";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { useSchoolSearch } from "@/lib/queries/schools";
import { GraduationCap, Info, X } from "lucide-react";
import { EQAO_EXPLAINER, SchoolCard } from "@/components/schools/SchoolCard";
import { ChipToggle, SearchInput } from "@/components/ui/Field";
import { cn } from "@/lib/utils/cn";

const SOURCE_URL = "https://data.ontario.ca/dataset/school-information-and-student-demographics";

type LevelFilter = "all" | "secondary" | "elementary";
type SortKey = "eqao" | "name";

const isLevel = (value: string | null): value is LevelFilter =>
  value === "all" || value === "secondary" || value === "elementary";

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
    hasBoundary: hit.hasBoundary,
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

/**
 * Search Ontario schools and open nearby listings: search, level, city and
 * radius, then ranked cards with a clear "see homes" action on each.
 */
export function SchoolsDirectory({
  initialSchools = [],
}: {
  initialSchools?: OfficialSchool[];
}) {
  // Filters live in the URL (?q=&level=&city=&km=&sort=) so a search can be
  // shared and Back returns to it. The homepage search box links here with ?q=.
  const params = useSearchParams();
  const [query, setQuery] = useState(() => params.get("q") ?? "");
  // Top list from /schools/top/ is secondary-only; keep that as the default filter.
  const [level, setLevel] = useState<LevelFilter>(() => {
    const raw = params.get("level");
    return isLevel(raw) ? raw : "secondary";
  });
  const [city, setCity] = useState<string | null>(() => params.get("city"));
  const [radiusKm, setRadiusKm] = useState<number>(() => {
    const km = Number(params.get("km"));
    return (SCHOOL_RADIUS_OPTIONS_KM as readonly number[]).includes(km) ? km : DEFAULT_SCHOOL_RADIUS_KM;
  });
  const [sort, setSort] = useState<SortKey>(() => (params.get("sort") === "name" ? "name" : "eqao"));
  const [shown, setShown] = useState(PAGE);
  const debounced = useDebouncedValue(query, 300);

  useEffect(() => {
    const next = new URLSearchParams();
    if (debounced.trim()) next.set("q", debounced.trim());
    if (level !== "secondary") next.set("level", level);
    if (city) next.set("city", city);
    if (radiusKm !== DEFAULT_SCHOOL_RADIUS_KM) next.set("km", String(radiusKm));
    if (sort !== "eqao") next.set("sort", sort);
    const qs = next.toString();
    const url = `${window.location.pathname}${qs ? `?${qs}` : ""}`;
    if (url !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(null, "", url);
  }, [debounced, level, city, radiusKm, sort]);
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
  const results = useMemo(() => {
    const filtered = activeCity ? levelResults.filter((school) => school.city === activeCity) : levelResults;
    return [...filtered].sort((a, b) =>
      sort === "name" ? a.name.localeCompare(b.name) : (b.eqaoPercent ?? -1) - (a.eqaoPercent ?? -1),
    );
  }, [levelResults, activeCity, sort]);
  const visible = results.slice(0, shown);
  const ranked = !searching && sort === "eqao";
  const filtered = Boolean(query.trim()) || level !== "secondary" || Boolean(activeCity) || sort !== "eqao";

  function clearFilters() {
    setQuery("");
    setLevel("secondary");
    setCity(null);
    setSort("eqao");
    setShown(PAGE);
  }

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
          <div className="min-w-0">
            <h2 className="text-h2 text-ink">
              {searching ? `Schools matching “${debounced.trim()}”` : "Top EQAO schools in the GTA"}
            </h2>
            <p className="mt-1 text-small text-ink-muted" aria-live="polite">
              {loading
                ? "Searching…"
                : `${results.length.toLocaleString("en-CA")} ${results.length === 1 ? "school" : "schools"}${ranked ? ", ranked by EQAO result" : ""}`}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {filtered ? (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 text-small font-medium text-ink-muted hover:text-ink"
              >
                <X className="size-3.5" aria-hidden />
                Clear filters
              </button>
            ) : null}
            <label className="flex items-center gap-2 text-small text-ink-muted">
              Sort
              <select
                value={sort}
                onChange={(event) => resetPaging(setSort)(event.target.value as SortKey)}
                className="h-9 rounded-control border border-line bg-surface px-2.5 text-small font-medium text-ink outline-none focus:border-navy/50"
              >
                <option value="eqao">Highest EQAO</option>
                <option value="name">Name A–Z</option>
              </select>
            </label>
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

      <details className="group rounded-surface border border-line bg-surface px-5 py-4">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-small font-semibold text-ink [&::-webkit-details-marker]:hidden">
          What does the EQAO score mean?
          <span className="text-ink-muted transition-transform group-open:rotate-45" aria-hidden>
            +
          </span>
        </summary>
        <div className="mt-3 space-y-3 text-small leading-relaxed text-ink-muted">
          <p>{EQAO_EXPLAINER}</p>
          <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-caption">
            <li className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-positive" aria-hidden /> 90% and above
            </li>
            <li className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-gold" aria-hidden /> 80–89%
            </li>
            <li className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-ink-muted" aria-hidden /> Below 80%
            </li>
          </ul>
          <p>
            A school&rsquo;s score is one signal. Visit, check the board&rsquo;s attendance boundaries and programs, and
            talk to the school before you buy.
          </p>
        </div>
      </details>

      <p className="text-caption text-ink-muted">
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
