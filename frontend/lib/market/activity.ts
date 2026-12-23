/**
 * Monthly market activity for the "Sold and new listings" charts.
 *
 * Earlier versions drew an "Active" line rebuilt backwards from today's
 * catalogue count (active[m-1] = active[m] - new[m] + sold[m]). The catalogue
 * only holds listings that are live now, and sold was 0 when locked, so the
 * line fell to almost nothing a year back. Active inventory is now a single
 * figure for today; months carry only what was actually counted.
 */

export type ActivityRow = {
  month: string;
  /** Closed sales; null when sold data is locked or unavailable. */
  sold: number | null;
  /** New for-sale listings on the board; null when that count is unavailable. */
  newListings: number | null;
};

/** "2026-12" for the month that is still running (local time). */
export function currentMonthKey(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

/** True for a month that has finished. A running month charts as a slump. */
export function isCompleteMonth(month: string, now: Date = new Date()): boolean {
  return month.slice(0, 7) < currentMonthKey(now);
}

export function activityRows(
  newListings: Array<{ month: string; newListings: number }> | null,
  sold: Array<{ month: string; unitsSold: number }> | null,
  windowMonths: number,
  now: Date = new Date(),
): ActivityRow[] {
  const rows = new Map<string, ActivityRow>();
  const row = (month: string) => {
    const key = month.slice(0, 7);
    let current = rows.get(key);
    if (!current) {
      current = { month: key, sold: sold ? 0 : null, newListings: newListings ? 0 : null };
      rows.set(key, current);
    }
    return current;
  };
  for (const point of newListings ?? []) {
    if (isCompleteMonth(point.month, now)) row(point.month).newListings = point.newListings;
  }
  for (const point of sold ?? []) {
    if (isCompleteMonth(point.month, now)) row(point.month).sold = point.unitsSold;
  }
  return [...rows.values()]
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-windowMonths);
}

/** A round axis maximum at or above `value` (a short list of steps × 10ⁿ). */
export function niceMax(value: number): number {
  if (!(value > 0)) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) {
    if (step * power >= value) return step * power;
  }
  return 10 * power;
}
