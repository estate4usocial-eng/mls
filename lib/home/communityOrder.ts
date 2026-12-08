/** The homepage Trending communities rail shows at least this many city tiles. */
export const TRENDING_COMMUNITIES_MIN = 8;
/** Most cities Studio can put first (matches the backend's CITY_ORDER_MAX). */
export const CITY_ORDER_MAX = 100;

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
    if (out.length === CITY_ORDER_MAX) break;
  }
  return out;
}

/**
 * Cities chosen in Studio lead, in the chosen order; the remaining slots fill
 * with the most active cities. The rail shows at least
 * `TRENDING_COMMUNITIES_MIN` tiles, or every chosen city when there are more.
 * A chosen city with no active listings is skipped (its tile would link to an
 * empty search).
 */
export function orderCommunities<T extends { city: string; activeCount: number }>(
  rows: T[],
  cityOrder: string[],
  limit = Math.max(TRENDING_COMMUNITIES_MIN, cityOrder.length),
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
