import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/** White 14px card with the reference's soft shadow. Base surface for the Studio. */
export function Card({
  children,
  className,
  as: Tag = "section",
  padded = true,
  id,
}: {
  children: ReactNode;
  className?: string;
  as?: "section" | "div" | "article" | "aside";
  /** Apply the standard 24px (17px mobile) padding. */
  padded?: boolean;
  id?: string;
}) {
  return (
    <Tag
      id={id}
      className={cn(
        "min-w-0 rounded-studio-card border border-studio-line bg-white shadow-studio",
        padded && "p-[17px] sm:p-6",
        className,
      )}
    >
      {children}
    </Tag>
  );
}

/** Title row for a card: heading + description on the left, actions on the right. */
export function CardHeader({
  title,
  description,
  number,
  actions,
  className,
  headingLevel = 2,
}: {
  title: ReactNode;
  description?: ReactNode;
  /** Optional section number rendered as "01." before the title. */
  number?: number;
  actions?: ReactNode;
  className?: string;
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <div className={cn("flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-3.5", className)}>
      <div className="min-w-0">
        <Heading
          className={cn(
            "m-0 font-[650] tracking-[-0.025em] text-studio-ink",
            headingLevel === 2 ? "text-[1.125rem] leading-snug" : "text-[0.9375rem]",
          )}
        >
          {number != null ? <span className="mr-1.5 tabular-nums">{String(number).padStart(2, "0")}.</span> : null}
          {title}
        </Heading>
        {description ? <p className="mt-1 text-small text-studio-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/**
 * A numbered form/content section, the main building block of editors.
 * `id` doubles as the scroll anchor for `SectionNav`.
 */
export function CardSection({
  id,
  title,
  description,
  number,
  actions,
  children,
  className,
  bodyClassName,
}: {
  id?: string;
  title: ReactNode;
  description?: ReactNode;
  number?: number;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <Card id={id} className={cn("scroll-mt-24", className)}>
      <CardHeader title={title} description={description} number={number} actions={actions} />
      {children ? <div className={cn("mt-5 space-y-4", bodyClassName)}>{children}</div> : null}
    </Card>
  );
}

/** Small uppercase label used above groups of fields ("Buyer-facing essentials"). */
export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn("text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-studio-muted", className)}>
      {children}
    </p>
  );
}

/** Soft inset block — e.g. an upload group or a nested record inside a section. */
export function InsetBlock({
  title,
  description,
  children,
  className,
}: {
  title?: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("rounded-[10px] border border-studio-line bg-studio-soft p-[13px]", className)}>
      {title ? <h4 className="m-0 text-small font-semibold text-studio-ink">{title}</h4> : null}
      {description ? <p className="mt-1 text-[0.6875rem] text-studio-muted">{description}</p> : null}
      {children ? <div className={cn(title || description ? "mt-2.5" : undefined)}>{children}</div> : null}
    </div>
  );
}
