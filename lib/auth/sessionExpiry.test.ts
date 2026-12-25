import { describe, expect, it } from "vitest";
import { SESSION_EXPIRED_MESSAGE } from "@/lib/auth/errorCodes";
import {
  CLEAR_SESSION_NOTICE,
  SESSION_NOTICE_COOKIE,
  readSessionNotice,
  refreshRefusedAsExpired,
  sessionNoticeCookieOptions,
  sessionNoticeMessage,
} from "@/lib/auth/sessionExpiry";

describe("session expiry detection", () => {
  it("recognises the backend's refresh refusal", () => {
    expect(refreshRefusedAsExpired(401, { code: "session_expired" })).toBe(true);
    expect(refreshRefusedAsExpired(401, { detail: "Session expired.", code: "session_expired" })).toBe(true);
  });

  it("does not mistake other refusals for expiry", () => {
    expect(refreshRefusedAsExpired(401, { detail: "Token is invalid or expired", code: "token_not_valid" })).toBe(false);
    expect(refreshRefusedAsExpired(401, { code: "token_revoked" })).toBe(false);
    expect(refreshRefusedAsExpired(401, null)).toBe(false);
    expect(refreshRefusedAsExpired(502, { code: "session_expired" })).toBe(false);
  });
});

describe("session notice cookie", () => {
  it("reads the notice among other cookies", () => {
    expect(readSessionNotice(`ha_user=1; ${SESSION_NOTICE_COOKIE}=session_expired; other=x`)).toBe("session_expired");
    expect(readSessionNotice(`${SESSION_NOTICE_COOKIE}=session_expired`)).toBe("session_expired");
  });

  it("ignores unknown values, look-alike names and empty input", () => {
    expect(readSessionNotice(`${SESSION_NOTICE_COOKIE}=hello`)).toBeNull();
    expect(readSessionNotice(`x${SESSION_NOTICE_COOKIE}=session_expired`)).toBeNull();
    expect(readSessionNotice("")).toBeNull();
    expect(readSessionNotice(undefined)).toBeNull();
    expect(readSessionNotice(`${SESSION_NOTICE_COOKIE}=%E0%A4%A`)).toBeNull();
  });

  it("is readable by the page and short-lived", () => {
    const options = sessionNoticeCookieOptions();
    expect(options.httpOnly).toBe(false);
    expect(options.path).toBe("/");
    expect(options.maxAge).toBeGreaterThan(0);
    expect(options.maxAge).toBeLessThanOrEqual(60 * 15);
    expect(CLEAR_SESSION_NOTICE).toContain("Max-Age=0");
  });

  it("maps the notice to the sign-in message", () => {
    expect(sessionNoticeMessage("session_expired")).toBe(SESSION_EXPIRED_MESSAGE);
    expect(SESSION_EXPIRED_MESSAGE).toBe("Your Studio session expired. Please sign in again.");
  });
});
