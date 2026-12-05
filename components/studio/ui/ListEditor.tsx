"use client";

import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { StudioButton } from "../StudioButton";

/** Split a delimited string into rows; an empty string has no rows. */
export function splitList(value: string, separator: string): string[] {
  return value === "" ? [] : value.split(separator);
}

/** Join rows back, dropping blank rows and trimming each item. */
export function joinList(rows: string[], separator: string): string {
  return rows
    .map((row) => row.trim())
    .filter(Boolean)
    .join(separator);
}

/**
 * Edits a delimited text value (e.g. "a;b;c") as a list of rows, so admins
 * never have to type separators. The stored value keeps its original format.
 */
export function ListEditor({
  value,
  onChange,
  separator,
  itemLabel,
  placeholder,
  addLabel,
  numbered,
  emptyText = "Nothing added yet.",
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  /** Storage separator, e.g. ";" or "|". Rows may not contain it. */
  separator: string;
  /** Accessible name for each row, e.g. "Deposit milestone". */
  itemLabel: string;
  placeholder?: string;
  addLabel: string;
  /** Show a step number before each row (deposit schedules). */
  numbered?: boolean;
  emptyText?: string;
  className?: string;
}) {
  const rows = splitList(value, separator);

  // While editing, keep blank rows so a freshly added row stays visible.
  const write = (next: string[]) => onChange(next.join(separator));
  const update = (index: number, text: string) =>
    write(rows.map((row, i) => (i === index ? text.split(separator).join(" ") : row)));
  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    const next = [...rows];
    [next[index], next[target]] = [next[target], next[index]];
    write(next);
  };

  return (
    <div className={cn("space-y-2", className)}>
      {rows.length === 0 ? (
        <p className="rounded-[10px] border border-dashed border-[#d3d0c9] bg-studio-soft px-3 py-4 text-center text-caption text-studio-muted">
          {emptyText}
        </p>
      ) : (
        <ol className="space-y-2">
          {rows.map((row, index) => (
            <li key={index} className="flex items-center gap-2">
              {numbered ? (
                <span
                  className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-[7px] bg-studio-line-soft text-[0.6875rem] tabular-nums text-studio-ink-soft"
                  aria-hidden
                >
                  {index + 1}
                </span>
              ) : (
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-studio-accent" aria-hidden />
              )}
              <input
                type="text"
                value={row}
                aria-label={`${itemLabel} ${index + 1}`}
                placeholder={placeholder}
                onChange={(event) => update(index, event.target.value)}
                onBlur={() => {
                  // Tidy blank rows away once the admin leaves them.
                  if (!row.trim()) write(rows.filter((_, i) => i !== index));
                }}
                className="h-10 min-w-0 flex-1 rounded-lg border border-studio-input bg-white px-3 text-small text-studio-ink placeholder:text-studio-subtle"
              />
              <div className="flex shrink-0 items-center">
                <RowButton label={`Move ${itemLabel} ${index + 1} up`} disabled={index === 0} onClick={() => move(index, -1)}>
                  <ArrowUp className="h-3.5 w-3.5" />
                </RowButton>
                <RowButton
                  label={`Move ${itemLabel} ${index + 1} down`}
                  disabled={index === rows.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </RowButton>
                <RowButton label={`Remove ${itemLabel} ${index + 1}`} onClick={() => write(rows.filter((_, i) => i !== index))}>
                  <X className="h-3.5 w-3.5" />
                </RowButton>
              </div>
            </li>
          ))}
        </ol>
      )}
      <StudioButton size="sm" variant="secondary" onClick={() => write([...rows, ""])}>
        <Plus className="h-3.5 w-3.5" aria-hidden />
        {addLabel}
      </StudioButton>
    </div>
  );
}

function RowButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="grid h-9 w-8 place-items-center rounded-lg text-studio-muted transition-colors hover:bg-studio-hover hover:text-studio-ink disabled:pointer-events-none disabled:opacity-30"
    >
      {children}
    </button>
  );
}
