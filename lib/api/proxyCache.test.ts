import { beforeEach, describe, expect, it, vi } from "vitest";
import { cachedUpstream, clearProxyCache, isCacheableRequest } from "@/lib/api/proxyCache";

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
