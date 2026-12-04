/**
 * In-process cache for the browser → backend proxy (lib/api/upstreamProxy.ts).
 *
 * Every homepage rail, filter schema and listings page used to cost a full
 * round trip to the backend per visitor, with `no-store` everywhere. Anonymous
 * reads of public catalog data are identical for every visitor, so they are
 * kept here for a short window and shared:
 *
 *   - fresh for FRESH_MS: served from memory, no upstream call;
 *   - stale up to STALE_MS: served from memory at once while one background
 *     request refreshes it (stale-while-revalidate);
 *   - identical requests in flight at the same moment share one upstream call.
 *
 * Only GETs without a session token, on the allowlisted paths below, are
 * cached: signed-in responses can carry gated (sold) data, and some public
 * endpoints rank by the visitor's IP / history, so those are never shared.
 */

export interface CachedResponse {
  status: number;
  statusText: string;
  headers: Array<[string, string]>;
  body: ArrayBuffer;
}

interface Entry {
  value: CachedResponse;
  storedAt: number;
}

const FRESH_MS = 60_000;
const STALE_MS = 10 * 60_000;
const MAX_ENTRIES = 600;
const MAX_BODY_BYTES = 1_500_000;

/**
 * Upstream paths (after the prefix, e.g. `properties/filter`) whose anonymous
 * answers are the same for everyone. Deliberately an allowlist: a new
 * endpoint is uncached until someone checks it does not personalize.
 *
 * Not here on purpose: featured-properties, precon-properties/deals (unless
 * personalize=0), sold-below-purchase, profitable-investments,
 * neighbour-activity, nearby-activity (IP / history ranked), and anything
 * under watched / saved-searches / studio / auth (per user).
 */
const CACHEABLE: Record<string, RegExp[]> = {
  "/api/mls": [
    /^properties\/(filter|facets|filter-schema|property-types|newly-listed-properties|exclusive-properties|community-properties|open-houses|lease-properties|map-aggregates)$/,
    /^precon-properties(\/(?!deals$)[^/]+)?$/,
    /^precon-properties\/[^/]+\/recommendations$/,
    /^listing-submissions\/public(\/\d+(\/similar)?)?$/,
    /^estate-properties(\/[^/]+)?$/,
    /^estate-projects(\/[^/]+)?$/,
    /^(trends|stats\/platform|catalog-stats|catalog-stats\/bulk|listing-sync-status)$/,
    /^schools\/(top|search|near)$/,
    /^market\/(sold-trends|recent-sales|cities)$/,
    /^census\/fsa\/[^/]+$/,
    /^(nearby-amenities|nearest-school|climate-risk)$/,
  ],
  "/api/home": [
    /^(incentives|partners|community-images|news|investor-picks|deals|market-snapshot)$/,
    /^content\/[a-z]+$/,
    /^integrations\/public$/,
  ],
  "/api/vlog": [/^$/, /^categories$/, /^[a-z0-9-]+$/],
};

/** precon-properties/deals is shareable only with personalization off. */
function isSharedPreconDeals(path: string, search: URLSearchParams) {
  if (path !== "precon-properties/deals") return false;
  const personalize = (search.get("personalize") ?? "1").trim().toLowerCase();
  return ["0", "false", "no"].includes(personalize);
}

export function isCacheableRequest(
  method: string,
  prefix: string,
  path: string,
  search: URLSearchParams,
  hasToken: boolean,
): boolean {
  if (method !== "GET" || hasToken) return false;
  const clean = path.replace(/\/+$/, "");
  if (prefix === "/api/mls" && isSharedPreconDeals(clean, search)) return true;
  return (CACHEABLE[prefix] ?? []).some((pattern) => pattern.test(clean));
}

// globalThis so dev hot reloads and multiple route bundles share one cache.
const store = globalThis as typeof globalThis & {
  __proxyCache?: Map<string, Entry>;
  __proxyInflight?: Map<string, Promise<CachedResponse>>;
};
const entries = (store.__proxyCache ??= new Map<string, Entry>());
const inflight = (store.__proxyInflight ??= new Map<string, Promise<CachedResponse>>());

function remember(key: string, value: CachedResponse) {
  // Only successful, reasonably sized answers; errors must retry next time.
  if (value.status !== 200 || value.body.byteLength > MAX_BODY_BYTES) return;
  entries.delete(key);
  entries.set(key, { value, storedAt: Date.now() });
  while (entries.size > MAX_ENTRIES) {
    const oldest = entries.keys().next().value;
    if (oldest === undefined) break;
    entries.delete(oldest);
  }
}

function load(key: string, fetcher: () => Promise<CachedResponse>): Promise<CachedResponse> {
  const running = inflight.get(key);
  if (running) return running;
  const promise = fetcher()
    .then((value) => {
      remember(key, value);
      return value;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, promise);
  return promise;
}

/**
 * Serve `key` from memory when possible; otherwise fetch once (shared by
 * concurrent callers). Returns the response and whether it came from memory.
 */
export async function cachedUpstream(
  key: string,
  fetcher: () => Promise<CachedResponse>,
): Promise<{ value: CachedResponse; hit: "fresh" | "stale" | "miss" }> {
  const entry = entries.get(key);
  const age = entry ? Date.now() - entry.storedAt : Infinity;
  if (entry && age < FRESH_MS) {
    // LRU touch.
    entries.delete(key);
    entries.set(key, entry);
    return { value: entry.value, hit: "fresh" };
  }
  if (entry && age < STALE_MS) {
    void load(key, fetcher).catch(() => undefined);
    return { value: entry.value, hit: "stale" };
  }
  return { value: await load(key, fetcher), hit: "miss" };
}

/** Test hook. */
export function clearProxyCache() {
  entries.clear();
  inflight.clear();
}
