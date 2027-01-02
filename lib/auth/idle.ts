/**
 * TRREB / PropTx recommend ending a signed-in session after 60 minutes without
 * activity. Shared by every tab through localStorage.
 */
export const IDLE_LIMIT_MS = 60 * 60_000;
export const IDLE_WARNING_MS = 55 * 60_000;
/** While the person is active, /me is asked this often so the session stays alive. */
export const KEEP_ALIVE_MS = 10 * 60_000;

export type IdleAction = "sign-out" | "warn" | "keep-alive" | "none";

export function idleAction(input: {
  now: number;
  lastActive: number;
  lastKeepAlive: number;
  warned: boolean;
}): IdleAction {
  const idle = input.now - input.lastActive;
  if (idle >= IDLE_LIMIT_MS) return "sign-out";
  if (idle >= IDLE_WARNING_MS) return input.warned ? "none" : "warn";
  return input.lastActive > input.lastKeepAlive && input.now - input.lastKeepAlive >= KEEP_ALIVE_MS ? "keep-alive" : "none";
}
