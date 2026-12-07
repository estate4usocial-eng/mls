import type { CSSProperties } from "react";

/**
 * Shared column layout for the compare page (header cards, matrix rows and the
 * mortgage rows), so every part lines up.
 *
 * Phones: the label sits on its own line and the homes share the width below
 * it, so up to three homes fit without sideways scrolling. md and up: a label
 * column on the left, one column per home, plus the "add a home" slot.
 */
export const COMPARE_GRID =
  "grid gap-x-3 grid-cols-[repeat(var(--compare-n),minmax(0,1fr))] md:gap-x-4 md:grid-cols-[minmax(9rem,13rem)_repeat(var(--compare-m),minmax(0,1fr))]";

/** Label cell: its own line on phones, the first column from md. */
export const COMPARE_LABEL = "col-span-full md:col-span-1";

/** Placeholder under the "add a home" column; that column is md+ only. */
export const COMPARE_FILLER = "hidden md:block";

export function compareGridStyle(homes: number, addSlot: boolean): CSSProperties {
  return { "--compare-n": homes, "--compare-m": homes + (addSlot ? 1 : 0) } as CSSProperties;
}

/**
 * Sticky offsets below the site header (72px, 80px at lg, plus its 1px border)
 * and the compare page's own 56px bar.
 */
export const COMPARE_BAR_TOP = "top-[73px] lg:top-[81px]";
export const COMPARE_HEADS_TOP = "top-[129px] lg:top-[137px]";
