import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

export type StudioTone = "neutral" | "accent" | "success" | "warning" | "danger" | "info" | "ink";

const TONES: Record<StudioTone, { pill: string; dot: string }> = {
  neutral: { pill: "bg-studio-chip text-studio-ink-soft", dot: "bg-studio-subtle" },
  accent: { pill: "bg-studio-accent-soft text-studio-accent-dark", dot: "bg-studio-accent" },
  success: { pill: "bg-studio-success-soft text-studio-success", dot: "bg-studio-success" },
  warning: { pill: "bg-studio-warning-soft text-studio-warning", dot: "bg-studio-warning" },
  danger: { pill: "bg-studio-danger-soft text-studio-danger", dot: "bg-studio-danger" },
  info: { pill: "bg-[#eef3f8] text-[#2f5578]", dot: "bg-[#4a7aa6]" },
  ink: { pill: "bg-studio-ink text-white", dot: "bg-white" },
};

/** Status pill with a leading dot (Published, Draft, Pending…). */
export function StatusBadge({
  tone = "neutral",
  children,
  dot = true,
  className,
}: {
  tone?: StudioTone;
  children: ReactNode;
  dot?: boolean;
  className?: string;
}) {
  const t = TONES[tone];
  return (
    <span
      className={cn(
        "inline-flex h-6 max-w-full items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[0.6875rem] font-semibold",
        t.pill,
        className,
      )}
    >
      {dot ? <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", t.dot)} aria-hidden /> : null}
      <span className="truncate">{children}</span>
    </span>
  );
}

/** Rounded chip, optionally removable (selected values, tags). */
export function Chip({
  children,
  onRemove,
  removeLabel,
  className,
}: {
  children: ReactNode;
  onRemove?: () => void;
  removeLabel?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-full bg-studio-chip px-2.5 py-1.5 text-caption text-studio-ink",
        className,
      )}
    >
      <span className="min-w-0 truncate">{children}</span>
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel ?? "Remove"}
          className="-mr-1 grid h-4 w-4 place-items-center rounded-full text-studio-muted hover:bg-white hover:text-studio-ink"
        >
          ×
        </button>
      ) : null}
    </span>
  );
}

/** Small square number badge used in section navs ("01"). */
export function NumberBadge({ value, active, className }: { value: number; active?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        "grid h-[22px] w-[22px] shrink-0 place-items-center rounded-[7px] text-[0.6875rem] tabular-nums",
        active ? "bg-studio-ink text-white" : "bg-studio-line-soft text-studio-ink-soft",
        className,
      )}
      aria-hidden
    >
      {String(value).padStart(2, "0")}
    </span>
  );
}
