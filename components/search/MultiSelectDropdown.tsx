"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import { cn } from "@/lib/utils/cn";
import { formatNumber } from "@/lib/utils/format";

/**
 * Pick-any dropdown with live counts. The list opens in the page flow, so a
 * scrolling filter sheet never clips it.
 */
export function MultiSelectDropdown({
  label,
  anyLabel,
  options,
  value,
  onChange,
  loading = false,
}: {
  label: string;
  /** The "no filter" choice, e.g. "All homes". */
  anyLabel: string;
  options: readonly { value: string; label: string; count?: number }[];
  value: readonly string[];
  onChange: (next: string[]) => void;
  /** The options are still on their way. */
  loading?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const picked = options.filter((option) => value.includes(option.value));
  const summary = picked.length ? picked.map((option) => option.label).join(", ") : anyLabel;

  return (
    <div className="max-w-xs">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`${label}: ${summary}`}
        onClick={() => setOpen((current) => !current)}
        className="flex h-11 w-full items-center justify-between gap-3 rounded-control border border-line bg-surface px-3.5 text-left text-small text-ink transition-colors hover:border-navy/40"
      >
        <span className="truncate">{summary}</span>
        <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-ink-muted transition-transform", open && "rotate-180")} />
      </button>
      {open ? (
        <div
          id={listId}
          role="group"
          aria-label={label}
          className="mt-1.5 max-h-72 overflow-y-auto rounded-control border border-line bg-surface p-1.5 shadow-card"
        >
          <Row label={anyLabel} checked={value.length === 0} onChange={() => onChange([])} />
          {options.map((option) => {
            const checked = value.includes(option.value);
            return (
              <Row
                key={option.value}
                label={option.label}
                count={option.count}
                checked={checked}
                onChange={() =>
                  onChange(checked ? value.filter((item) => item !== option.value) : [...value, option.value])
                }
              />
            );
          })}
          {loading ? <p role="status" className="px-2.5 py-2 text-small text-ink-muted">Loading…</p> : null}
        </div>
      ) : null}
    </div>
  );
}

function Row({
  label,
  count,
  checked,
  onChange,
}: {
  label: string;
  count?: number;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="flex min-h-10 cursor-pointer items-center gap-3 rounded-control px-2.5 text-small text-ink hover:bg-surface-alt">
      <input type="checkbox" checked={checked} onChange={onChange} className="size-4 shrink-0 accent-navy" />
      <span className="flex-1">{label}</span>
      {typeof count === "number" ? <span className="text-caption text-ink-muted">{formatNumber(count)}</span> : null}
    </label>
  );
}
