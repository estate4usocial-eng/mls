import Link from "next/link";
import { StudioFilterChip, studioFilter, studioSearch } from "@/components/studio/chrome";
import { StudioNavSelect } from "@/components/studio/StudioNavSelect";
import { cn } from "@/lib/utils/cn";

export type StudioSortOption = { value: string; label: string };

type Keep = Record<string, string | undefined>;

function hrefWith(pathname: string, keep: Keep) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(keep)) {
    if (value) query.set(key, value);
  }
  const qs = query.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

/**
 * Shared list toolbar: status filter, sort, search, active chips, clear-all.
 */
export function StudioListControls({
  pathname,
  q,
  qPlaceholder,
  qAriaLabel = "Search",
  status,
  statusLabel,
  statusOptions,
  statusParam = "status",
  sort,
  sortOptions,
  keep = {},
  resultCount,
  resultLabel = "results",
}: {
  pathname: string;
  q: string;
  qPlaceholder: string;
  qAriaLabel?: string;
  status?: string;
  statusLabel?: string;
  statusOptions?: Array<{ value: string; label: string }>;
  statusParam?: string;
  sort?: string;
  sortOptions?: StudioSortOption[];
  keep?: Keep;
  resultCount?: number;
  resultLabel?: string;
}) {
  const statusKeep: Keep = { ...keep, q: q || undefined, sort: sort && sort !== sortOptions?.[0]?.value ? sort : undefined };
  if (statusParam in statusKeep) delete statusKeep[statusParam];

  const sortKeep: Keep = {
    ...keep,
    q: q || undefined,
    [statusParam]: status || undefined,
  };
  delete sortKeep.sort;

  const searchKeepHidden = {
    ...keep,
    [statusParam]: status || undefined,
    sort: sort && sort !== sortOptions?.[0]?.value ? sort : undefined,
  };

  const clearHref = hrefWith(pathname, keep);
  const hasActive = Boolean(q || status || (sort && sortOptions && sort !== sortOptions[0]?.value));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {statusOptions ? (
          <StudioNavSelect
            label="Status"
            name={statusParam}
            value={status || ""}
            pathname={pathname}
            keep={statusKeep}
            options={statusOptions}
          />
        ) : null}

        {sortOptions?.length ? (
          <StudioNavSelect
            label="Sort"
            name="sort"
            value={sort || sortOptions[0]?.value || ""}
            pathname={pathname}
            keep={sortKeep}
            options={sortOptions}
          />
        ) : null}

        {status && statusLabel ? (
          <Link href={hrefWith(pathname, { ...keep, q: q || undefined, sort: sortKeep.sort, [statusParam]: undefined })}>
            <StudioFilterChip label="Status" value={statusLabel} />
          </Link>
        ) : null}

        {q ? (
          <Link
            href={hrefWith(pathname, {
              ...keep,
              [statusParam]: status || undefined,
              sort: sort && sort !== sortOptions?.[0]?.value ? sort : undefined,
              q: undefined,
            })}
          >
            <StudioFilterChip label="Search" value={q} />
          </Link>
        ) : null}

        {hasActive ? (
          <Link
            href={clearHref}
            className="inline-flex h-8 items-center rounded-full px-2.5 text-caption font-medium text-[#6d7175] hover:bg-[#f6f6f7] hover:text-[#202223]"
          >
            Clear all
          </Link>
        ) : null}

        <form action={pathname} className="ml-auto flex min-w-[12rem] flex-1 items-center gap-2 sm:max-w-sm sm:flex-none">
          {Object.entries(searchKeepHidden).map(([key, value]) =>
            value ? <input key={key} type="hidden" name={key} value={value} /> : null,
          )}
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder={qPlaceholder}
            aria-label={qAriaLabel}
            className={cn(studioSearch, "sm:w-56")}
          />
          <button
            type="submit"
            className="h-8 shrink-0 rounded-full border border-[#c9cccf] bg-white px-3 text-caption font-medium text-[#202223] hover:bg-[#f6f6f7]"
          >
            Search
          </button>
        </form>
      </div>

      {typeof resultCount === "number" ? (
        <p className="text-caption text-[#6d7175]">
          {resultCount.toLocaleString("en-CA")} {resultCount === 1 ? resultLabel.replace(/s$/, "") : resultLabel}
        </p>
      ) : null}
    </div>
  );
}

export function studioSortSelectClass() {
  return studioFilter;
}

/** Stable client-side sort helpers for current-page admin lists. */
export function compareText(a: string | null | undefined, b: string | null | undefined) {
  return (a || "").localeCompare(b || "", "en", { sensitivity: "base" });
}

export function compareNumber(a: number | null | undefined, b: number | null | undefined) {
  const left = a ?? Number.NEGATIVE_INFINITY;
  const right = b ?? Number.NEGATIVE_INFINITY;
  return left - right;
}

export function compareDate(a: string | null | undefined, b: string | null | undefined) {
  const left = a ? Date.parse(a) : 0;
  const right = b ? Date.parse(b) : 0;
  return left - right;
}
