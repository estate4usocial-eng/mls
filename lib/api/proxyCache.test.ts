import { beforeEach, describe, expect, it, vi } from "vitest";
import { cachedUpstream, clearProxyCache, isCacheableRequest, isViewerIndependent } from "@/lib/api/proxyCache";

const q = (s = "") => new URLSearchParams(s);

describe("proxy cache rules", () => {
  it("caches anonymous public catalog reads only", () => {
    expect(isCacheableRequest("GET", "/api/mls", "properties/filter", q("city=Toronto"), false)).toBe(true);
    expect(isCacheableRequest("GET", "/api/mls", "properties/filter-schema/", q(), false)).toBe(true);
    expect(isCacheableRequest("GET", "/api/mls", "listing-submissions/public", q(), false)).toBe(true);
    expect(isCacheableRequest("GET", "/api/home", "content/chrome", q(), false)).toBe(true);
    expect(isCacheableRequest("GET", "/api/mls", "precon-properties/the-one", q(), false)).toBe(true);
  });

  it("never caches signed-in, writes or personalized endpoints", () => {
    expect(isCacheableRequest("GET", "/api/mls", "properties/filter", q(), true)).toBe(false);
    expect(isCacheableRequest("POST", "/api/mls", "properties/filter", q(), false)).toBe(false);
    expect(isCacheableRequest("GET", "/api/mls", "properties/featured-properties", q(), false)).toBe(false);
    expect(isCacheableRequest("GET", "/api/mls", "watched", q(), false)).toBe(false);
    expect(isCacheableRequest("GET", "/api/home", "sold-below-purchase", q(), false)).toBe(false);
    expect(isCacheableRequest("GET", "/api/mls", "precon-properties/deals", q(), false)).toBe(false);
    expect(isCacheableRequest("GET", "/api/mls", "precon-properties/deals", q("personalize=0"), false)).toBe(true);
  });
});

describe("cachedUpstream", () => {
  beforeEach(() => clearProxyCache());
  const ok = () => ({ status: 200, statusText: "OK", headers: [], body: new ArrayBuffer(2) });

  it("shares concurrent calls and serves repeats from memory", async () => {
    const fetcher = vi.fn(async () => ok());
    const [a, b] = await Promise.all([cachedUpstream("k", fetcher), cachedUpstream("k", fetcher)]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(a.hit).toBe("miss");
    expect(b.hit).toBe("miss");
    expect((await cachedUpstream("k", fetcher)).hit).toBe("fresh");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("does not keep errors", async () => {
    const fetcher = vi.fn(async () => ({ ...ok(), status: 500 }));
    await cachedUpstream("e", fetcher);
    await cachedUpstream("e", fetcher);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});

describe("isViewerIndependent", () => {
  const none = new URLSearchParams();
  it("drops the token for reads that are the same for every viewer", () => {
    expect(isViewerIndependent("GET", "/api/mls", "schools/near", none)).toBe(true);
    expect(isViewerIndependent("GET", "/api/mls", "climate-risk/", none)).toBe(true);
    expect(isViewerIndependent("GET", "/api/mls", "precon-properties/12", none)).toBe(true);
    expect(isViewerIndependent("GET", "/api/home", "content/home", none)).toBe(true);
  });

  it("keeps the token where sold or delisted visibility depends on the viewer", () => {
    for (const path of ["properties/filter", "properties/facets", "properties/map-aggregates", "market/sold-trends", "market/recent-sales", "catalog-stats/bulk"]) {
      expect(isViewerIndependent("GET", "/api/mls", path, none)).toBe(false);
    }
    expect(isViewerIndependent("GET", "/api/home", "market-snapshot", none)).toBe(false);
  });

  it("never applies to writes or paths outside the allowlist", () => {
    expect(isViewerIndependent("POST", "/api/mls", "schools/near", none)).toBe(false);
    expect(isViewerIndependent("GET", "/api/mls", "watched/overview", none)).toBe(false);
    expect(isViewerIndependent("GET", "/api/mls", "properties/ABC123/comparables", none)).toBe(false);
  });
});
