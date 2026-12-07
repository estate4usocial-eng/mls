"use client";

import type { ReactNode } from "react";
import { ChipToggle } from "@/components/ui/Field";
import type { FacetOption } from "@/lib/api/properties";
import { cn } from "@/lib/utils/cn";
import { formatNumber } from "@/lib/utils/format";

export function splitCsv(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * Pick-any chips with live counts. An option with no homes for this search
 * is disabled unless it is selected, so it can always be unselected.
 */
export function MultiChipField({
  label,
  options,
  value,
  counts,
  onChange,
}: {
  label: ReactNode;
  options: readonly { value: string; label: string }[];
  /** Comma-separated selected values. */
  value: string;
  counts: FacetOption[] | null;
  onChange: (next: string) => void;
}) {
  const selected = splitCsv(value);
  const toggle = (option: string) => {
    const next = selected.includes(option)
      ? selected.filter((item) => item !== option)
      : [...selected, option];
    // Keep option order stable in the URL.
    onChange(
      options
        .map((o) => o.value)
        .filter((o) => next.includes(o))
        .join(","),
    );
  };
  return (
    <div className="space-y-1.5">
      <span className="block text-small font-medium text-ink">{label}</span>
      <div className="flex flex-wrap gap-2">
        <ChipToggle active={selected.length === 0} onClick={() => onChange("")}>
          Any
        </ChipToggle>
        {options.map((option) => {
          const count = counts?.find(
            (item) => item.value === option.value,
          )?.count;
          const active = selected.includes(option.value);
          const empty = count === 0 && !active;
          return (
            <ChipToggle
              key={option.value}
              active={active}
              disabled={empty}
              className={
                empty
                  ? "cursor-not-allowed opacity-50 hover:border-line hover:text-ink-muted"
                  : undefined
              }
              onClick={() => toggle(option.value)}
            >
              {option.label}
              {typeof count === "number" ? (
                <span
                  className={cn(
                    "ml-1",
                    active ? "text-white/80" : "text-ink-muted",
                  )}
                >
                  ({formatNumber(count)})
                </span>
              ) : null}
            </ChipToggle>
          );
        })}
      </div>
    </div>
  );
}
