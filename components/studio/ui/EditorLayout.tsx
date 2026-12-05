"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import { PageHeader } from "./PageHeader";
import { FormProgress, SectionNav, type SectionNavItem } from "./SectionNav";

/**
 * Layout for every long Studio editor, following the reference form:
 * title + actions, gold progress bar, a sticky numbered section index on the
 * left (245px) and the section cards on the right. Collapses to one column
 * with a chip strip under 1024px; actions stay reachable in a sticky bar.
 */
export function EditorLayout({
  eyebrow,
  title,
  description,
  meta,
  back,
  actions,
  sections,
  sectionsTitle = "Sections",
  sectionsNote,
  progress,
  children,
  aside,
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  meta?: ReactNode;
  /** Back link rendered above the header. */
  back?: ReactNode;
  /** Primary actions (Preview / Save draft / Publish). Sticky on scroll. */
  actions?: ReactNode;
  sections: SectionNavItem[];
  sectionsTitle?: string;
  sectionsNote?: ReactNode;
  /** 0–1 completion of required fields; omit to hide the bar. */
  progress?: number;
  children: ReactNode;
  /** Optional right column on xl screens (e.g. live preview). */
  aside?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      {back ? <div className="mb-3">{back}</div> : null}

      <div data-studio-sticky-header className="studio-no-print sticky top-0 z-20 -mx-4 -mt-4 mb-5 border-b border-transparent bg-studio-paper/95 px-4 pb-4 pt-4 backdrop-blur-md sm:-mx-[34px] sm:-mt-7 sm:px-[34px] sm:pt-7">
        <PageHeader eyebrow={eyebrow} title={title} description={description} meta={meta} actions={actions} />
      </div>

      {progress != null ? <FormProgress value={progress} label="Required fields completed" className="mb-[18px]" /> : null}

      <div
        className={cn(
          "grid grid-cols-1 items-start gap-4 lg:grid-cols-[245px_minmax(0,1fr)] lg:gap-6",
          Boolean(aside) && "xl:grid-cols-[245px_minmax(0,1fr)_minmax(320px,420px)]",
        )}
      >
        <SectionNav items={sections} title={sectionsTitle} note={sectionsNote} />
        <div className="min-w-0 space-y-[17px]">{children}</div>
        {aside ? <aside className="hidden min-w-0 xl:sticky xl:top-[18px] xl:block">{aside}</aside> : null}
      </div>
    </div>
  );
}
