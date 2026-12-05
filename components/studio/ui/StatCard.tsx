import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/** KPI tile for the Overview and list page summaries. Clickable when `href` is set. */
export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  href,
  tone = "default",
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  href?: string;
  tone?: "default" | "accent" | "warning";
  className?: string;
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-studio-muted">{label}</p>
        {Icon ? (
          <span
            className={cn(
              "grid h-8 w-8 shrink-0 place-items-center rounded-lg",
              tone === "accent" && "bg-studio-accent-soft text-studio-accent-dark",
              tone === "warning" && "bg-studio-warning-soft text-studio-warning",
              tone === "default" && "bg-studio-line-soft text-studio-ink-soft",
            )}
            aria-hidden
          >
            <Icon className="h-4 w-4" />
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-[1.75rem] font-[650] leading-none tracking-[-0.04em] text-studio-ink tabular-nums">{value}</p>
      {hint ? <p className="mt-2 text-caption text-studio-muted">{hint}</p> : null}
    </>
  );

  const base = cn(
    "block min-w-0 rounded-studio-card border border-studio-line bg-white p-[18px] shadow-studio",
    className,
  );

  return href ? (
    <Link
      href={href}
      className={cn(base, "transition-[border-color,transform] duration-150 hover:-translate-y-px hover:border-studio-input")}
    >
      {body}
    </Link>
  ) : (
    <div className={base}>{body}</div>
  );
}

/** Responsive grid for StatCards: 1 → 2 → 4 columns. */
export function StatGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 xl:grid-cols-4", className)}>{children}</div>;
}
