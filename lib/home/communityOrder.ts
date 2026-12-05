/** The homepage Trending communities rail shows this many city tiles. */
export const TRENDING_COMMUNITIES_MAX = 8;

/** `content.cityOrder` from the homepage document, cleaned (unique, trimmed, capped). */
export function readCityOrder(content: Record<string, unknown> | undefined): string[] {
  const raw = content?.cityOrder;
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of raw) {
    if (typeof value !== "string") continue;
    const name = value.trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push(name);
    if (out.length === TRENDING_COMMUNITIES_MAX) break;
  }
  return out;
}

/**
 * Cities chosen in Studio lead, in the chosen order; the remaining slots fill
 * with the most active cities, as before. A chosen city with no active
 * listings is skipped (its tile would link to an empty search).
 */
export function orderCommunities<T extends { city: string; activeCount: number }>(
  rows: T[],
  cityOrder: string[],
  limit = TRENDING_COMMUNITIES_MAX,
): T[] {
  const live = rows.filter((row) => row.city && row.activeCount > 0);
  const byName = new Map(live.map((row) => [row.city.toLowerCase(), row]));
  const chosen: T[] = [];
  for (const city of cityOrder) {
    const row = byName.get(city.toLowerCase());
    if (row && !chosen.includes(row)) chosen.push(row);
  }
  const rest = live
    .filter((row) => !chosen.includes(row))
    .sort((a, b) => b.activeCount - a.activeCount);
  return [...chosen, ...rest].slice(0, limit);
}
