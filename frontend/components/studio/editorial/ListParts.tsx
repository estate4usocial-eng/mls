"use client";

import { ImageOff, Search, X, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/**
 * Client-side twin of `StatusTabs` (components/studio/ui/ListToolbar.tsx) for
 * lists that filter in memory: same underline tabs with counts, but buttons.
 */
export function FilterTabs<T extends string>({
  items,
  value,
  onChange,
  label,
  className,
}: {
  items: Array<{ value: T; label: string; count?: number | null }>;
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn("-mb-px flex gap-1 overflow-x-auto", className)}>
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(item.value)}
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
          </button>
        );
      })}
    </div>
  );
}

/** Controlled search box styled like `SearchForm`, with an inline clear button. */
export function ListSearch({
  value,
  onChange,
  placeholder,
  label,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  className?: string;
}) {
  return (
    <div role="search" className={cn("relative flex min-w-0 items-center", className)}>
      <Search className="pointer-events-none absolute left-3 h-4 w-4 text-studio-subtle" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={label}
        autoComplete="off"
        className="h-10 w-full rounded-lg border border-studio-input bg-white pl-9 pr-9 text-small text-studio-ink outline-none placeholder:text-studio-subtle focus:border-studio-accent-dark [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="absolute right-2 grid h-6 w-6 place-items-center rounded-md text-studio-muted hover:bg-studio-hover hover:text-studio-ink"
        >
          <X className="h-3.5 w-3.5" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

/** Rounded image thumbnail with an icon placeholder when there is no image. */
export function Thumb({
  src,
  className,
  icon: Icon = ImageOff,
  fit = "cover",
}: {
  src: string | null | undefined;
  className?: string;
  icon?: LucideIcon;
  fit?: "cover" | "contain";
}) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- admin preview of arbitrary CMS URLs
    <img
      src={src}
      alt=""
      loading="lazy"
      className={cn(
        "shrink-0 rounded-lg bg-studio-soft",
        fit === "contain" ? "object-contain p-1.5" : "object-cover",
        className,
      )}
    />
  ) : (
    <span className={cn("grid shrink-0 place-items-center rounded-lg bg-studio-soft text-studio-subtle", className)} aria-hidden>
      <Icon className="h-4 w-4" />
    </span>
  );
}

/** Centered empty state with an icon, copy and optional actions. */
export function ListEmpty({
  icon: Icon,
  title,
  children,
  actions,
  className,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("px-6 py-14 text-center", className)}>
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-studio-soft text-studio-subtle" aria-hidden>
        <Icon className="h-5 w-5" />
      </span>
      <p className="mt-3 text-[1rem] font-semibold text-studio-ink">{title}</p>
      {children ? <p className="mx-auto mt-1 max-w-sm text-small text-studio-muted">{children}</p> : null}
      {actions ? <div className="mt-4 flex flex-wrap justify-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** Previous / next pager for in-memory lists. */
export function ClientPager({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;
  const btn =
    "inline-flex h-8 items-center rounded-lg border border-studio-line bg-white px-3 text-caption font-semibold text-studio-ink transition-colors hover:bg-studio-hover disabled:pointer-events-none disabled:opacity-40";
  return (
    <nav aria-label="List pages" className="flex items-center gap-2">
      <button type="button" className={btn} disabled={page <= 1} onClick={() => onChange(page - 1)}>
        ← Prev
      </button>
      <span className="text-caption tabular-nums text-studio-muted">
        Page <span className="font-semibold text-studio-ink">{page}</span> of {totalPages}
      </span>
      <button type="button" className={btn} disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
        Next →
      </button>
    </nav>
  );
}
