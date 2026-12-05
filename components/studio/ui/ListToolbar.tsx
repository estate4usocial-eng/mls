import Link from "next/link";
import { LayoutGrid, Rows3, Search, X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

type Keep = Record<string, string | number | undefined | null>;

/** `pathname?a=1&b=2`, dropping empty values. */
export function hrefWith(pathname: string, keep: Keep) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(keep)) {
    if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
  }
  const qs = query.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

/**
 * Link tabs with counts (All 120 · Published 98 · Draft 12…). The selection
 * lives in the URL, so each tab is a plain link with `aria-current`.
 */
export function StatusTabs({
  items,
  value,
  hrefFor,
  label,
  className,
}: {
  items: Array<{ value: string; label: string; count?: number | null }>;
  value: string;
  hrefFor: (value: string) => string;
  label: string;
  className?: string;
}) {
  return (
    <nav aria-label={label} className={cn("-mb-px flex gap-1 overflow-x-auto", className)}>
      {items.map((item) => {
        const active = item.value === value;
        return (
          <Link
            key={item.value || "all"}
            href={hrefFor(item.value)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex h-10 shrink-0 items-center gap-2 border-b-2 px-3 text-small font-medium transition-colors",
              active
                ? "border-studio-ink text-studio-ink"
                : "border-transparent text-studio-muted hover:border-studio-line hover:text-studio-ink",
            )}
          >
            {item.label}
            {typeof item.count === "number" ? (
              <span
                className={cn(
                  "rounded-full px-1.5 py-px text-[0.6875rem] font-semibold tabular-nums",
                  active ? "bg-studio-ink text-white" : "bg-studio-chip text-studio-muted",
                )}
              >
                {item.count.toLocaleString("en-CA")}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

/** GET search box that keeps the other list params. Works without JS. */
export function SearchForm({
  action,
  name = "q",
  value,
  placeholder,
  label,
  keep = {},
  clearHref,
  className,
}: {
  action: string;
  name?: string;
  value: string;
  placeholder: string;
  label: string;
  keep?: Keep;
  /** Shown as an × inside the box when there is a value. */
  clearHref?: string;
  className?: string;
}) {
  return (
    <form action={action} role="search" className={cn("relative flex min-w-0 items-center", className)}>
      {Object.entries(keep).map(([key, v]) =>
        v !== undefined && v !== null && v !== "" ? <input key={key} type="hidden" name={key} value={String(v)} /> : null,
      )}
      <Search className="pointer-events-none absolute left-3 h-4 w-4 text-studio-subtle" aria-hidden />
      <input
        type="search"
        name={name}
        defaultValue={value}
        placeholder={placeholder}
        aria-label={label}
        autoComplete="off"
        className="h-10 w-full rounded-lg border border-studio-input bg-white pl-9 pr-9 text-small text-studio-ink placeholder:text-studio-subtle [&::-webkit-search-cancel-button]:hidden"
      />
      {value && clearHref ? (
        <Link
          href={clearHref}
          aria-label="Clear search"
          className="absolute right-2 grid h-6 w-6 place-items-center rounded-md text-studio-muted hover:bg-studio-hover hover:text-studio-ink"
        >
          <X className="h-3.5 w-3.5" aria-hidden />
        </Link>
      ) : null}
    </form>
  );
}

/** Table / grid switch kept in the URL. */
export function ViewToggle({ value, hrefFor }: { value: "table" | "grid"; hrefFor: (view: "table" | "grid") => string }) {
  const options = [
    { id: "table" as const, label: "Table view", Icon: Rows3 },
    { id: "grid" as const, label: "Grid view", Icon: LayoutGrid },
  ];
  return (
    <div className="inline-flex h-10 shrink-0 items-center gap-0.5 rounded-lg border border-studio-input bg-white p-0.5" role="group" aria-label="Layout">
      {options.map(({ id, label, Icon }) => (
        <Link
          key={id}
          href={hrefFor(id)}
          aria-label={label}
          aria-current={value === id ? "true" : undefined}
          title={label}
          className={cn(
            "grid h-8 w-8 place-items-center rounded-md transition-colors",
            value === id ? "bg-studio-ink text-white" : "text-studio-muted hover:bg-studio-hover hover:text-studio-ink",
          )}
        >
          <Icon className="h-4 w-4" aria-hidden />
        </Link>
      ))}
    </div>
  );
}

/** Segmented link control (7d · 30d · 90d). */
export function SegmentedLinks({
  items,
  value,
  label,
}: {
  items: Array<{ value: string; label: string; href: string }>;
  value: string;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex h-10 items-center gap-0.5 rounded-lg border border-studio-input bg-white p-0.5">
      {items.map((item) => (
        <Link
          key={item.value}
          href={item.href}
          aria-current={item.value === value ? "true" : undefined}
          className={cn(
            "inline-flex h-8 items-center rounded-md px-3 text-caption font-semibold transition-colors",
            item.value === value ? "bg-studio-ink text-white" : "text-studio-ink-soft hover:bg-studio-hover",
          )}
        >
          {item.label}
        </Link>
      ))}
    </div>
  );
}

/** Ranked rows with a proportional bar behind each value. */
export function RankList({
  rows,
  empty = "Nothing recorded in this window yet.",
  valueLabel,
}: {
  rows: Array<{ key: string; title: ReactNode; meta?: ReactNode; value: number; href?: string | null; external?: boolean }>;
  empty?: string;
  valueLabel: string;
}) {
  if (rows.length === 0) return <p className="py-6 text-center text-small text-studio-muted">{empty}</p>;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ol className="space-y-1">
      {rows.map((row, index) => (
        <li key={row.key} className="relative overflow-hidden rounded-lg">
          <span
            className="absolute inset-y-0 left-0 rounded-lg bg-studio-accent-soft"
            style={{ width: `${Math.max(4, (row.value / max) * 100)}%` }}
            aria-hidden
          />
          <div className="relative flex items-center gap-3 px-2.5 py-2">
            <span className="w-5 shrink-0 text-right text-caption font-semibold tabular-nums text-studio-subtle">{index + 1}</span>
            <div className="min-w-0 flex-1">
              {row.href ? (
                <Link
                  href={row.href}
                  target={row.external ? "_blank" : undefined}
                  className="block truncate text-small font-medium text-studio-ink underline-offset-2 hover:underline"
                >
                  {row.title}
                </Link>
              ) : (
                <span className="block truncate text-small font-medium text-studio-ink">{row.title}</span>
              )}
              {row.meta ? <span className="block truncate text-caption text-studio-muted">{row.meta}</span> : null}
            </div>
            <span className="shrink-0 text-small font-semibold tabular-nums text-studio-ink">
              {row.value.toLocaleString("en-CA")}
              <span className="sr-only"> {valueLabel}</span>
            </span>
          </div>
        </li>
      ))}
    </ol>
  );
}
