import { afterEach, describe, expect, it, vi } from "vitest";
import {
  REAUTH_EXPIRY_MARGIN_MS,
  REAUTH_HEADER,
  ReauthCancelledError,
  createReauthTokenStore,
  fetchWithReauth,
  isReauthCancelled,
  readReauthGrant,
  reauthHeaders,
  registerReauthPrompt,
  requestReauthToken,
  responseNeedsReauth,
  withReauth,
} from "@/lib/studio/reauth";

function clock(start = 1_000_000) {
  let now = start;
  return { now: () => now, advance: (ms: number) => (now += ms) };
}

const reauthError = () =>
  Object.assign(new Error("Please confirm it's you to continue."), {
    status: 403,
    payload: { detail: "Please confirm it's you to continue.", code: "reauth_required" },
  });

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("re-auth token cache", () => {
  it("keeps the token for its lifetime, less a safety margin", () => {
    const time = clock();
    const store = createReauthTokenStore(time.now);
    store.set("tok", 600);
    expect(store.get()).toBe("tok");
    expect(store.expiresAt()).toBe(1_000_000 + 600_000 - REAUTH_EXPIRY_MARGIN_MS);
    time.advance(600_000 - REAUTH_EXPIRY_MARGIN_MS - 1);
    expect(store.get()).toBe("tok");
    time.advance(1);
    expect(store.get()).toBeNull();
    expect(store.expiresAt()).toBeNull();
  });

  it("falls back to ten minutes when the lifetime is missing or nonsense", () => {
    const time = clock();
    const store = createReauthTokenStore(time.now);
    store.set("tok", Number.NaN);
    time.advance(9 * 60_000);
    expect(store.get()).toBe("tok");
    store.set("tok2", -5);
    expect(store.get()).toBe("tok2");
  });

  it("ignores blank tokens and clears on demand", () => {
    const store = createReauthTokenStore(clock().now);
    store.set("   ");
    expect(store.get()).toBeNull();
    store.set("tok");
    store.clear();
    expect(store.get()).toBeNull();
  });

  it("builds the header only when there is a token", () => {
    expect(reauthHeaders("tok")).toEqual({ [REAUTH_HEADER]: "tok" });
    expect(reauthHeaders(null)).toBeUndefined();
  });

  it("reads the grant from POST reauth/", () => {
    expect(readReauthGrant({ reauth_token: " t ", expires_in: 300 })).toEqual({ token: "t", expiresIn: 300 });
    expect(readReauthGrant({ reauth_token: "t" })).toEqual({ token: "t", expiresIn: 600 });
    expect(readReauthGrant({ detail: "Invalid code." })).toBeNull();
    expect(readReauthGrant(null)).toBeNull();
  });
});

describe("withReauth", () => {
  it("sends the cached token and does not prompt when the call succeeds", async () => {
    const store = createReauthTokenStore(clock().now);
    store.set("cached");
    const prompt = vi.fn(async () => "new");
    const run = vi.fn(async (token: string | null) => `ok:${token}`);
    await expect(withReauth(run, { store, prompt })).resolves.toBe("ok:cached");
    expect(prompt).not.toHaveBeenCalled();
  });

  it("prompts on reauth_required and retries once with the new token", async () => {
    const store = createReauthTokenStore(clock().now);
    store.set("stale");
    const prompt = vi.fn(async () => "fresh");
    const run = vi.fn(async (token: string | null) => {
      if (token !== "fresh") throw reauthError();
      return "done";
    });
    await expect(withReauth(run, { store, prompt })).resolves.toBe("done");
    expect(run.mock.calls.map(([token]) => token)).toEqual(["stale", "fresh"]);
    expect(prompt).toHaveBeenCalledTimes(1);
  });

  it("throws a cancellation when the person closes the dialog", async () => {
    const store = createReauthTokenStore(clock().now);
    const run = vi.fn(async () => {
      throw reauthError();
    });
    const failure = withReauth(run, { store, prompt: async () => null });
    await expect(failure).rejects.toBeInstanceOf(ReauthCancelledError);
    await failure.catch((error) => expect(isReauthCancelled(error)).toBe(true));
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("passes other errors through untouched", async () => {
    const prompt = vi.fn(async () => "x");
    const denied = Object.assign(new Error("No permission"), { status: 403, payload: { detail: "No permission" } });
    await expect(withReauth(async () => Promise.reject(denied), { prompt, store: createReauthTokenStore() })).rejects.toBe(denied);
    expect(prompt).not.toHaveBeenCalled();
  });

  it("does not loop when the retry is refused too", async () => {
    const prompt = vi.fn(async () => "fresh");
    const run = vi.fn(async () => {
      throw reauthError();
    });
    await expect(withReauth(run, { prompt, store: createReauthTokenStore() })).rejects.toMatchObject({ status: 403 });
    expect(run).toHaveBeenCalledTimes(2);
    expect(prompt).toHaveBeenCalledTimes(1);
  });
});

describe("fetchWithReauth", () => {
  it("reads reauth_required without consuming the body", async () => {
    const response = json(403, { code: "reauth_required" });
    expect(await responseNeedsReauth(response)).toBe(true);
    expect(await response.json()).toEqual({ code: "reauth_required" });
    expect(await responseNeedsReauth(json(403, { detail: "nope" }))).toBe(false);
    expect(await responseNeedsReauth(new Response("csv,data", { status: 200 }))).toBe(false);
  });

  it("retries a refused download with the new token in the header", async () => {
    const store = createReauthTokenStore(clock().now);
    const seen: Array<string | null> = [];
    const fakeFetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const token = new Headers(init?.headers).get(REAUTH_HEADER);
      seen.push(token);
      return token === "fresh" ? new Response("id,email\n", { status: 200 }) : json(403, { code: "reauth_required" });
    });
    const response = await fetchWithReauth("/api/studio/users/export", { cache: "no-store" }, {
      fetch: fakeFetch as unknown as typeof fetch,
      store,
      prompt: async () => "fresh",
    });
    expect(response.status).toBe(200);
    expect(seen).toEqual([null, "fresh"]);
  });

  it("throws a cancellation when the dialog is closed", async () => {
    const fakeFetch = vi.fn(async () => json(403, { code: "reauth_required" }));
    await expect(
      fetchWithReauth("/x", {}, { fetch: fakeFetch as unknown as typeof fetch, store: createReauthTokenStore(), prompt: async () => null }),
    ).rejects.toBeInstanceOf(ReauthCancelledError);
  });
});

describe("prompt registry", () => {
  let unregister: (() => void) | null = null;
  afterEach(() => {
    unregister?.();
    unregister = null;
  });

  it("resolves null when no dialog is mounted", async () => {
    await expect(requestReauthToken()).resolves.toBeNull();
  });

  it("opens one dialog for concurrent requests", async () => {
    let resolve: (token: string | null) => void = () => {};
    const prompt = vi.fn(() => new Promise<string | null>((done) => (resolve = done)));
    unregister = registerReauthPrompt(prompt);
    const first = requestReauthToken();
    const second = requestReauthToken();
    resolve("tok");
    await expect(Promise.all([first, second])).resolves.toEqual(["tok", "tok"]);
    expect(prompt).toHaveBeenCalledTimes(1);
    // A later request opens a fresh dialog.
    const third = requestReauthToken();
    resolve("tok2");
    await expect(third).resolves.toBe("tok2");
    expect(prompt).toHaveBeenCalledTimes(2);
  });

  it("only the current prompt can unregister itself", async () => {
    const a = registerReauthPrompt(async () => "a");
    unregister = registerReauthPrompt(async () => "b");
    a();
    await expect(requestReauthToken()).resolves.toBe("b");
  });
});
