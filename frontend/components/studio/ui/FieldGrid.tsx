import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/**
 * Reference form grid: 3 columns on desktop, 2 under 900px, 1 under 600px.
 * Wrap fields in `FieldCell` to span `half` (2 cols) or `full` width.
 */
export function FieldGrid({
  children,
  columns = 3,
  className,
}: {
  children: ReactNode;
  columns?: 2 | 3;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-4 min-[600px]:grid-cols-2",
        columns === 3 && "min-[900px]:grid-cols-3",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function FieldCell({
  children,
  span = "auto",
  className,
}: {
  children: ReactNode;
  span?: "auto" | "half" | "full";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "min-w-0",
        span === "full" && "col-span-full",
        span === "half" && "min-[900px]:col-span-2",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Bordered checkbox tile (reference `.check`). */
export function CheckCard({
  label,
  checked,
  onChange,
  name,
  value,
  disabled,
  className,
}: {
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  name?: string;
  value?: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-small font-[550] transition-colors",
        checked ? "border-studio-ink bg-studio-accent-soft text-studio-ink" : "border-[#e2e0dc] bg-white text-studio-ink-soft hover:bg-studio-hover",
        disabled && "cursor-not-allowed opacity-60",
        className,
      )}
    >
      <input
        type="checkbox"
        className="h-4 w-4 shrink-0 accent-studio-ink"
        checked={checked}
        name={name}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="min-w-0">{label}</span>
    </label>
  );
}
