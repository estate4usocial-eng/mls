"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export interface PickerOption {
  value: string;
  /** Group heading the option is listed under (e.g. a region). */
  group?: string;
}

/**
 * Market Trends location picker: a field that opens a searchable list.
 *
 * Tapping shows every option (grouped when options carry a `group`); typing
 * filters it. Arrow keys move, Enter picks, Escape closes. With `allLabel`
 * the first row clears the choice ("All communities").
 */
export function MarketPicker({
  label,
  icon,
  value,
  options,
  placeholder,
  searchPlaceholder,
  emptyText,
  allLabel,
  align = "left",
  onPick,
  onClear,
}: {
  label: string;
  icon?: ReactNode;
  value: string;
  options: PickerOption[];
  /** Shown in the field when nothing is chosen. */
  placeholder: string;
  searchPlaceholder: string;
  /** Shown when there is nothing to choose from at all. */
  emptyText?: string;
  /** First row that clears the choice; needs `onClear`. */
  allLabel?: string;
  /** Which edge of the field the list lines up with. */
  align?: "left" | "right";
  onPick: (value: string) => void;
  onClear?: () => void;
}) {
  const ids = useId();
  const listId = `${ids}-list`;
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const needle = query.trim().toLowerCase();
  // Rows in the list: the optional "All" row, then the matching options.
  const rows = useMemo(() => {
    const matching = needle ? options.filter((option) => option.value.toLowerCase().includes(needle)) : options;
    const all = allLabel && onClear && !needle ? [{ value: "", group: undefined, all: true }] : [];
    return [...all, ...matching.map((option) => ({ ...option, all: false }))];
  }, [options, needle, allLabel, onClear]);

  // Close on a click outside.
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent | TouchEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown, { passive: true });
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
    };
  }, [open]);

  // Keep the highlighted row in view while arrowing through a long list.
  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  function show() {
    setQuery("");
    const current = rows.findIndex((row) => !row.all && row.value.toLowerCase() === value.toLowerCase());
    setActive(current >= 0 ? current : 0);
    setOpen(true);
    // Focus after the list renders so mobile keyboards open on the search box.
    requestAnimationFrame(() => searchRef.current?.focus());
  }

  function choose(row: { value: string; all: boolean }) {
    setOpen(false);
    if (row.all) {
      if (value && onClear) onClear();
      return;
    }
    if (row.value !== value) onPick(row.value);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => Math.min(index + 1, rows.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const row = rows[active];
      if (row) choose(row);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
    }
  }

  const disabled = options.length === 0 && !value;

  return (
    <div ref={rootRef} className="relative min-w-0">
      <button
        type="button"
        onClick={() => (open ? setOpen(false) : show())}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        className={cn(
          "flex h-11 w-full min-w-0 flex-col justify-center rounded-xl border bg-surface pl-3 pr-8 text-left transition-colors",
          open ? "border-ink" : "border-line hover:border-ink/40",
          disabled && "cursor-not-allowed opacity-70",
        )}
      >
        <span className="flex items-center gap-1 text-[10px] font-semibold uppercase leading-none tracking-[0.12em] text-ink-subtle">
          {icon}
          {label}
        </span>
        <span className="mt-0.5 block w-full truncate text-[14px] font-semibold leading-tight text-ink">
          {value || (disabled ? (emptyText ?? placeholder) : placeholder)}
        </span>
      </button>
      {onClear && value && !open ? (
        <button
          type="button"
          aria-label={`Clear ${label.toLowerCase()}`}
          title={allLabel ?? "Show all"}
          onClick={onClear}
          className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-ink-muted hover:bg-surface-alt hover:text-ink"
        >
          <X className="size-3.5" aria-hidden />
        </button>
      ) : (
        <ChevronDown
          className={cn(
            "pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted transition-transform",
            open && "rotate-180",
          )}
          aria-hidden
        />
      )}

      {open && (
        <div
          className={cn(
            "absolute top-full z-40 mt-1.5 w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-line bg-surface shadow-pop",
            align === "right" ? "right-0" : "left-0",
          )}
        >
          <div className="relative border-b border-line p-2">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              aria-controls={listId}
              aria-activedescendant={rows[active] ? `${ids}-opt-${active}` : undefined}
              autoComplete="off"
              spellCheck={false}
              className="h-10 w-full rounded-lg border border-line bg-white pl-8 pr-3 text-[14px] text-ink outline-none placeholder:text-ink-muted focus:border-navy [&::-webkit-search-cancel-button]:hidden"
            />
          </div>
          <ul ref={listRef} id={listId} role="listbox" aria-label={label} className="max-h-72 overflow-y-auto py-1">
            {rows.length === 0 ? (
              <li className="px-3 py-4 text-caption text-ink-muted">No match for “{query.trim()}”.</li>
            ) : (
              rows.map((row, index) => {
                const heading = !needle && row.group && row.group !== rows[index - 1]?.group ? row.group : null;
                const selected = row.all ? !value : row.value.toLowerCase() === value.toLowerCase();
                return (
                  <li key={`${row.group ?? ""}:${row.value}:${index}`} role="presentation">
                    {heading && (
                      <p className="sticky top-0 z-[1] border-y border-line bg-surface-alt px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                        {heading}
                      </p>
                    )}
                    <div
                      id={`${ids}-opt-${index}`}
                      data-index={index}
                      role="option"
                      aria-selected={selected}
                      onMouseEnter={() => setActive(index)}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => choose(row)}
                      className={cn(
                        "flex cursor-pointer items-center gap-2 px-3 py-2 text-[14px]",
                        index === active ? "bg-surface-alt" : "",
                        selected ? "font-semibold text-navy" : "text-ink",
                      )}
                    >
                      <span className="min-w-0 flex-1 truncate">{row.all ? allLabel : row.value}</span>
                      {selected && <Check className="size-4 shrink-0" aria-hidden />}
                    </div>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
