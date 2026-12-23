import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

export type DetailRow = {
  label: string;
  value: ReactNode;
  /** Span the whole row (long text, user agents). */
  full?: boolean;
};

/**
 * Read-only label/value pairs on the kit's FieldGrid rhythm
 * (1 column → 2 at 600px → 3 at 900px), as a semantic `<dl>`.
 */
export function DetailList({ rows, columns = 3, className }: { rows: DetailRow[]; columns?: 2 | 3; className?: string }) {
  return (
    <dl
      className={cn(
        "grid grid-cols-1 gap-x-6 gap-y-4 min-[600px]:grid-cols-2",
        columns === 3 && "min-[900px]:grid-cols-3",
        className,
      )}
    >
      {rows.map((row) => (
        <div key={row.label} className={cn("min-w-0", row.full && "col-span-full")}>
          <dt className="text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-studio-muted">{row.label}</dt>
          <dd className="mt-1 break-words text-small text-studio-ink">{isEmpty(row.value) ? <span className="text-studio-subtle">—</span> : row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function isEmpty(value: ReactNode) {
  return value === null || value === undefined || value === "" || value === false;
}
