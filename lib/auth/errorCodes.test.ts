import { describe, expect, it } from "vitest";
import {
  apiErrorCode,
  isMfaRequired,
  isMfaRequiredError,
  isReauthRequired,
  isReauthRequiredError,
  isSessionExpired,
  isSessionExpiredError,
} from "@/lib/auth/errorCodes";

describe("apiErrorCode", () => {
  it("reads the backend's top-level code", () => {
    expect(apiErrorCode({ detail: "Please confirm it's you to continue.", code: "reauth_required" })).toBe("reauth_required");
  });

  it("reads a one-item list, as DRF renders validation errors", () => {
    expect(apiErrorCode({ code: ["session_expired"] })).toBe("session_expired");
  });

  it("looks inside a nested detail object and a route handler's fields wrapper", () => {
    expect(apiErrorCode({ detail: { detail: "x", code: "mfa_required" } })).toBe("mfa_required");
    expect(apiErrorCode({ error: "Two-step verification is required for Studio.", fields: { code: "mfa_required" } })).toBe(
      "mfa_required",
    );
  });

  it("gives null for bodies without a code", () => {
    expect(apiErrorCode(null)).toBeNull();
    expect(apiErrorCode("Forbidden")).toBeNull();
    expect(apiErrorCode(["reauth_required"])).toBeNull();
    expect(apiErrorCode({ detail: "You don't have permission to do that." })).toBeNull();
    expect(apiErrorCode({ code: "" })).toBeNull();
    expect(apiErrorCode({ code: 403 })).toBeNull();
  });
});

describe("error code checks", () => {
  it("needs the right status as well as the code", () => {
    expect(isMfaRequired(403, { code: "mfa_required" })).toBe(true);
    expect(isMfaRequired(401, { code: "mfa_required" })).toBe(false);
    expect(isReauthRequired(403, { code: "reauth_required" })).toBe(true);
    expect(isReauthRequired(403, { code: "mfa_required" })).toBe(false);
    expect(isReauthRequired(400, { code: "reauth_required" })).toBe(false);
  });

  it("treats a 4xx session_expired refusal as expiry, and nothing else", () => {
    expect(isSessionExpired(401, { code: "session_expired" })).toBe(true);
    expect(isSessionExpired(400, { detail: "x", code: "session_expired" })).toBe(true);
    expect(isSessionExpired(401, { code: "token_not_valid" })).toBe(false);
    expect(isSessionExpired(500, { code: "session_expired" })).toBe(false);
  });

  it("reads status and payload off thrown HttpError-like objects", () => {
    const error = Object.assign(new Error("Please confirm it's you."), { status: 403, payload: { code: "reauth_required" } });
    expect(isReauthRequiredError(error)).toBe(true);
    expect(isMfaRequiredError(error)).toBe(false);
    expect(isSessionExpiredError({ status: 401, payload: { code: "session_expired" } })).toBe(true);
    expect(isReauthRequiredError(new Error("plain"))).toBe(false);
    expect(isReauthRequiredError(null)).toBe(false);
  });
});
