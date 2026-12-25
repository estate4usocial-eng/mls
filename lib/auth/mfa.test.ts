import { describe, expect, it } from "vitest";
import {
  backupCodesFrom,
  backupCodesText,
  formatBackupCodeInput,
  formatSecret,
  isCompleteTotp,
  isMfaChallenge,
  isValidBackupCode,
  qrSvgDataUri,
  sanitizeTotpInput,
  toMfaChallenge,
} from "@/lib/auth/mfa";

describe("MFA challenge", () => {
  it("recognises a staff sign-in answer", () => {
    expect(isMfaChallenge({ mfa_required: true, mfa_token: "abc", enrolled: false, email: "j***@x.com" })).toBe(true);
  });

  it("rejects session payloads and malformed challenges", () => {
    expect(isMfaChallenge({ access: "a", refresh: "r" })).toBe(false);
    expect(isMfaChallenge({ mfa_required: true, mfa_token: "" })).toBe(false);
    expect(isMfaChallenge({ mfa_required: "true", mfa_token: "abc" })).toBe(false);
    expect(isMfaChallenge(null)).toBe(false);
  });

  it("passes only the documented keys to the browser", () => {
    const raw = { mfa_required: true as const, mfa_token: "t", enrolled: true, email: "a@b.c", uid: 4 };
    expect(toMfaChallenge(raw)).toEqual({ mfa_required: true, mfa_token: "t", enrolled: true, email: "a@b.c" });
  });
});

describe("6-digit code input", () => {
  it("keeps digits only, six at most", () => {
    expect(sanitizeTotpInput("123 456")).toBe("123456");
    expect(sanitizeTotpInput("12-34-56-78")).toBe("123456");
    expect(sanitizeTotpInput("abc")).toBe("");
    expect(sanitizeTotpInput("HomeAtlas: 004211")).toBe("004211");
  });

  it("is complete at exactly six digits", () => {
    expect(isCompleteTotp("004211")).toBe(true);
    expect(isCompleteTotp("12345")).toBe(false);
    expect(isCompleteTotp("1234567")).toBe(false);
    expect(isCompleteTotp("12345a")).toBe(false);
  });
});

describe("backup codes", () => {
  it("formats typing into xxxx-xxxx", () => {
    expect(formatBackupCodeInput("ab")).toBe("ab");
    expect(formatBackupCodeInput("ab12")).toBe("ab12");
    expect(formatBackupCodeInput("ab12c")).toBe("ab12-c");
    expect(formatBackupCodeInput("AB12 CD34")).toBe("ab12-cd34");
    expect(formatBackupCodeInput("ab12-cd34-ef")).toBe("ab12-cd34");
    expect(formatBackupCodeInput("ab_12!cd")).toBe("ab12-cd");
  });

  it("validates the full format only", () => {
    expect(isValidBackupCode("ab12-cd34")).toBe(true);
    expect(isValidBackupCode("ab12cd34")).toBe(false);
    expect(isValidBackupCode("AB12-CD34")).toBe(false);
    expect(isValidBackupCode("ab12-cd3")).toBe(false);
  });

  it("reads the codes from any of the backend's answer shapes", () => {
    expect(backupCodesFrom(["a1b2-c3d4", "e5f6-g7h8"])).toEqual(["a1b2-c3d4", "e5f6-g7h8"]);
    expect(backupCodesFrom({ backup_codes: ["a1b2-c3d4", "", 5] })).toEqual(["a1b2-c3d4"]);
    expect(backupCodesFrom({ codes: [" a1b2-c3d4 "] })).toEqual(["a1b2-c3d4"]);
    expect(backupCodesFrom({ detail: "ok" })).toEqual([]);
    expect(backupCodesFrom(null)).toEqual([]);
  });

  it("writes a readable text file with every code", () => {
    const text = backupCodesText(["a1b2-c3d4", "e5f6-g7h8"], {
      email: "owner@example.com",
      createdAt: new Date("2026-12-24T10:00:00Z"),
    });
    expect(text).toContain("owner@example.com");
    expect(text).toContain("2026-12-24");
    expect(text).toContain(" 1. a1b2-c3d4");
    expect(text).toContain(" 2. e5f6-g7h8");
    expect(text.endsWith("\n")).toBe(true);
  });
});

describe("QR and secret display", () => {
  it("turns SVG markup into an image data URI", () => {
    const uri = qrSvgDataUri('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>');
    expect(uri?.startsWith("data:image/svg+xml;charset=utf-8,")).toBe(true);
    expect(uri).not.toContain("<");
  });

  it("refuses anything that isn't an SVG document", () => {
    expect(qrSvgDataUri("<script>alert(1)</script>")).toBeNull();
    expect(qrSvgDataUri('<img src=x onerror="alert(1)"><svg></svg>')).toBeNull();
    expect(qrSvgDataUri("<svg>")).toBeNull();
    expect(qrSvgDataUri(42)).toBeNull();
  });

  it("groups the secret in fours", () => {
    expect(formatSecret("jbswy3dpehpk3pxp")).toBe("JBSW Y3DP EHPK 3PXP");
    expect(formatSecret("ABCDE")).toBe("ABCD E");
  });
});
