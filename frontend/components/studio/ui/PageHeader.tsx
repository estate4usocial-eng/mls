import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/**
 * Page title block: eyebrow, H1, subtitle on the left and actions on the right.
 * Stacks vertically below `sm`, so actions wrap under the title on phones.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  meta,
  actions,
  children,
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** Inline status next to the title (badge, count). */
  meta?: ReactNode;
  actions?: ReactNode;
  /** Extra rows under the title (filters, notes). */
  children?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("min-w-0", className)}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-[18px]">
        <div className="min-w-0">
          {eyebrow ? (
            <p className="text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-studio-muted">{eyebrow}</p>
          ) : null}
          <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1", Boolean(eyebrow) && "mt-1")}>
            <h1 className="m-0 text-[1.4375rem] font-[650] leading-tight tracking-[-0.04em] text-studio-ink sm:text-[1.6875rem]">
              {title}
            </h1>
            {meta}
          </div>
          {description ? <p className="mt-1 max-w-3xl text-small text-studio-muted sm:text-[0.875rem]">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-[9px]">{actions}</div> : null}
      </div>
      {children ? <div className="mt-4 space-y-3">{children}</div> : null}
    </header>
  );
}
