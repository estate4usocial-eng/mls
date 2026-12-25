/**
 * Step-up re-authentication for sensitive Studio actions (RBAC Phase 2).
 *
 * The backend answers a sensitive call (role changes, overrides, suspensions,
 * MFA resets, exports...) made without a fresh re-auth token with 403
 * `{"code": "reauth_required"}`. The browser then asks the person for a code
 * from their authenticator app, swaps it for a short-lived `reauth_token`
 * (`POST /api/studio/access/reauth`), and repeats the original request with the
 * token in the `X-Reauth-Token` header.
 *
 * This module is the framework-free half: the in-memory token cache, the
 * prompt registry (ReauthProvider registers the dialog), and the retry
 * wrappers. The token lives only in this module's memory for its lifetime:
 * never localStorage, never a cookie, gone on reload.
 */

import { REAUTH_REQUIRED, apiErrorCode, isReauthRequiredError } from "@/lib/auth/errorCodes";

export const REAUTH_HEADER = "X-Reauth-Token";

/** The backend's lifetime for a re-auth token, used when it doesn't say. */
export const DEFAULT_REAUTH_TTL_SECONDS = 600;
/** Stop using a token this long before it expires, so it can't lapse mid-request. */
export const REAUTH_EXPIRY_MARGIN_MS = 15_000;

/* --------------------------------------------------------------- Token cache */

export interface ReauthTokenStore {
  /** The token, or null when there is none or it has (nearly) expired. */
  get(): string | null;
  set(token: string, expiresInSeconds?: number): void;
  clear(): void;
  /** Epoch ms the current token stops being used, or null. */
  expiresAt(): number | null;
}

export function createReauthTokenStore(now: () => number = Date.now): ReauthTokenStore {
  let token: string | null = null;
  let usableUntil = 0;

  const expired = () => token !== null && now() >= usableUntil;

  return {
    get() {
      if (expired()) {
        token = null;
        usableUntil = 0;
      }
      return token;
    },
    set(value, expiresInSeconds = DEFAULT_REAUTH_TTL_SECONDS) {
      const trimmed = value.trim();
      if (!trimmed) return;
      const seconds =
        typeof expiresInSeconds === "number" && Number.isFinite(expiresInSeconds) && expiresInSeconds > 0
          ? expiresInSeconds
          : DEFAULT_REAUTH_TTL_SECONDS;
      token = trimmed;
      usableUntil = now() + Math.max(0, seconds * 1000 - REAUTH_EXPIRY_MARGIN_MS);
    },
    clear() {
      token = null;
      usableUntil = 0;
    },
    expiresAt() {
      return expired() || token === null ? null : usableUntil;
    },
  };
}

/** The page's one re-auth token. */
export const reauthTokens = createReauthTokenStore();

/** Header object for a request, or undefined when there is no token. */
export function reauthHeaders(token: string | null | undefined): Record<string, string> | undefined {
  return token ? { [REAUTH_HEADER]: token } : undefined;
}

/** `{reauth_token, expires_in}` from `POST reauth/`, or null when the answer has no token. */
export function readReauthGrant(payload: unknown): { token: string; expiresIn: number } | null {
  if (!payload || typeof payload !== "object") return null;
  const { reauth_token: token, expires_in: expiresIn } = payload as { reauth_token?: unknown; expires_in?: unknown };
  if (typeof token !== "string" || !token.trim()) return null;
  return {
    token: token.trim(),
    expiresIn: typeof expiresIn === "number" && expiresIn > 0 ? expiresIn : DEFAULT_REAUTH_TTL_SECONDS,
  };
}

/* ------------------------------------------------------------ Prompt registry */

/** Asks the person to confirm; resolves the new token, or null when they cancel. */
export type ReauthPrompt = () => Promise<string | null>;

let registeredPrompt: ReauthPrompt | null = null;
let pendingPrompt: Promise<string | null> | null = null;

/** ReauthProvider registers its dialog here. Returns the unregister function. */
export function registerReauthPrompt(prompt: ReauthPrompt): () => void {
  registeredPrompt = prompt;
  return () => {
    if (registeredPrompt === prompt) registeredPrompt = null;
  };
}

/**
 * Opens the re-confirm dialog (once, however many requests ask at the same
 * moment) and resolves its token. With no dialog mounted it resolves null, so
 * a caller outside the Studio fails like a cancellation instead of hanging.
 */
export function requestReauthToken(): Promise<string | null> {
  if (pendingPrompt) return pendingPrompt;
  const prompt = registeredPrompt;
  if (!prompt) return Promise.resolve(null);
  const pending = prompt()
    .catch(() => null)
    .finally(() => {
      if (pendingPrompt === pending) pendingPrompt = null;
    });
  pendingPrompt = pending;
  return pending;
}

/* ------------------------------------------------------------- Retry wrappers */

/** Thrown when the person closes the re-confirm dialog. Callers stay quiet about it. */
export class ReauthCancelledError extends Error {
  constructor() {
    super("Cancelled. Confirm it's you to continue.");
    this.name = "ReauthCancelledError";
  }
}

export function isReauthCancelled(error: unknown): error is ReauthCancelledError {
  return error instanceof ReauthCancelledError;
}

export interface ReauthDeps {
  store?: ReauthTokenStore;
  prompt?: () => Promise<string | null>;
}

/**
 * Runs `run` with the cached token (if any). If it fails with 403
 * `reauth_required`, the stale token is dropped, the person is asked to
 * confirm, and `run` is tried once more with the new token. A second refusal
 * is passed to the caller as-is: never a loop.
 */
export async function withReauth<T>(run: (token: string | null) => Promise<T>, deps: ReauthDeps = {}): Promise<T> {
  const store = deps.store ?? reauthTokens;
  const ask = deps.prompt ?? requestReauthToken;
  try {
    return await run(store.get());
  } catch (error) {
    if (!isReauthRequiredError(error)) throw error;
    store.clear();
    const token = await ask();
    if (!token) throw new ReauthCancelledError();
    return run(token);
  }
}

/** True for a 403 whose JSON body carries `reauth_required`. Leaves the body unread. */
export async function responseNeedsReauth(response: Response): Promise<boolean> {
  if (response.status !== 403) return false;
  const body: unknown = await response
    .clone()
    .json()
    .catch(() => null);
  return apiErrorCode(body) === REAUTH_REQUIRED;
}

/**
 * `fetch` with the same retry, for callers that need the raw Response (a CSV
 * download). The cached token rides along as `X-Reauth-Token`.
 */
export async function fetchWithReauth(
  input: string,
  init: RequestInit = {},
  deps: ReauthDeps & { fetch?: typeof fetch } = {},
): Promise<Response> {
  const doFetch = deps.fetch ?? fetch;
  const store = deps.store ?? reauthTokens;
  const ask = deps.prompt ?? requestReauthToken;

  const send = (token: string | null) => {
    const headers = new Headers(init.headers);
    if (token) headers.set(REAUTH_HEADER, token);
    else headers.delete(REAUTH_HEADER);
    return doFetch(input, { ...init, headers });
  };

  const first = await send(store.get());
  if (!(await responseNeedsReauth(first))) return first;
  store.clear();
  const token = await ask();
  if (!token) throw new ReauthCancelledError();
  return send(token);
}
