import { describe, expect, it } from "vitest";
import {
  EMPTY_AUDIT_FILTERS,
  auditActionLabel,
  auditPath,
  auditQuery,
  changeRows,
  dayStartIso,
  describeUserAgent,
  displayValue,
  errorDetail,
  loginMethodLabel,
  loginOutcomeLabel,
  loginOutcomeTone,
  memberName,
  outcomeTone,
  sortMembers,
  staffQuery,
  toLoginPage,
  toQuery,
  type AccessMember,
} from "@/lib/studio/access";

function member(id: number, email: string, roleKey: string | null, isOwner = false): AccessMember {
  return {
    id,
    email,
    first_name: "",
    last_name: "",
    role: roleKey ? { key: roleKey, name: roleKey } : null,
    granted: [],
    revoked: [],
    is_owner: isOwner,
    is_suspended: false,
    suspended_at: null,
    suspension_reason: "",
    last_login: null,
    date_joined: "2026-01-01T00:00:00Z",
    permissions_count: 0,
  };
}

describe("query strings", () => {
  it("drops blanks and trims", () => {
    expect(toQuery({ a: " x ", b: "", c: null, d: undefined, e: 2 })).toBe("?a=x&e=2");
    expect(toQuery({})).toBe("");
  });

  it("builds the staff filter query", () => {
    expect(staffQuery({ q: "pat", role: "", status: "suspended" })).toBe("?q=pat&status=suspended");
    expect(staffQuery({ q: "", role: "", status: "" })).toBe("");
  });

  it("builds the audit query, sending page only past the first", () => {
    expect(auditQuery(EMPTY_AUDIT_FILTERS)).toBe("");
    const qs = new URLSearchParams(
      auditQuery({ ...EMPTY_AUDIT_FILTERS, module: "team", outcome: "denied", q: "role", page: 3 }).slice(1),
    );
    expect(qs.get("module")).toBe("team");
    expect(qs.get("outcome")).toBe("denied");
    expect(qs.get("q")).toBe("role");
    expect(qs.get("page")).toBe("3");
    expect(qs.has("since")).toBe(false);
  });

  it("turns a date range into local-midnight timestamps, until inclusive", () => {
    const qs = new URLSearchParams(
      auditQuery({ ...EMPTY_AUDIT_FILTERS, since: "2026-03-01", until: "2026-03-02" }).slice(1),
    );
    const since = new Date(qs.get("since")!);
    const until = new Date(qs.get("until")!);
    expect(since.getFullYear()).toBe(2026);
    expect(since.getMonth()).toBe(2);
    expect(since.getDate()).toBe(1);
    expect(since.getHours()).toBe(0);
    // Through the end of the 2nd: the start of the 3rd.
    expect(until.getDate()).toBe(3);
    expect(until.getHours()).toBe(0);
  });

  it("ignores malformed dates", () => {
    expect(dayStartIso("03/01/2026")).toBe("");
    expect(dayStartIso("")).toBe("");
  });
});

describe("members", () => {
  it("uses the full name, else the email", () => {
    expect(memberName({ first_name: "Pat", last_name: "Lee", email: "p@x.com" })).toBe("Pat Lee");
    expect(memberName({ first_name: "", last_name: "", email: "p@x.com" })).toBe("p@x.com");
  });

  it("sorts owners first, then by role order, then email", () => {
    const sorted = sortMembers(
      [member(1, "b@x.com", "support"), member(2, "z@x.com", "owner", true), member(3, "a@x.com", "support"), member(4, "m@x.com", "manager")],
      ["owner", "manager", "support"],
    );
    expect(sorted.map((m) => m.id)).toEqual([2, 4, 3, 1]);
  });
});

describe("errorDetail", () => {
  it("prefers detail, then error", () => {
    expect(errorDetail({ detail: "Only the Owner can do that." }, "x")).toBe("Only the Owner can do that.");
    expect(errorDetail({ error: "Not found." }, "x")).toBe("Not found.");
  });

  it("names the field for DRF validation errors", () => {
    expect(errorDetail({ email: ["Enter a valid email address."] }, "x")).toBe("Email: Enter a valid email address.");
    expect(errorDetail({ non_field_errors: ["Nope."] }, "x")).toBe("Nope.");
  });

  it("falls back for markup and empty payloads", () => {
    expect(errorDetail("<html>Traceback</html>", "fallback")).toBe("fallback");
    expect(errorDetail(null, "fallback")).toBe("fallback");
    expect(errorDetail({}, "fallback")).toBe("fallback");
  });
});

describe("audit display", () => {
  it("labels known and unknown actions", () => {
    expect(auditActionLabel("account.suspend")).toBe("Suspended an account");
    expect(auditActionLabel("precon.publish")).toBe("Publish · Precon");
    expect(auditActionLabel("weird")).toBe("Weird");
  });

  it("maps outcomes to tones", () => {
    expect(outcomeTone("success")).toBe("success");
    expect(outcomeTone("denied")).toBe("danger");
    expect(outcomeTone("failed")).toBe("warning");
    expect(outcomeTone("other")).toBe("neutral");
  });

  it("reads the request path from metadata", () => {
    expect(auditPath({ metadata: { path: "/api/access/roles/" } })).toBe("/api/access/roles/");
    expect(auditPath({ metadata: {} })).toBe("");
  });

  it("turns changes into rows", () => {
    expect(changeRows({ role: { from: "support", to: "marketing" }, note: "x" })).toEqual([
      { field: "role", from: "support", to: "marketing" },
      { field: "note", from: null, to: "x" },
    ]);
    expect(changeRows(null)).toEqual([]);
  });

  it("formats values compactly", () => {
    expect(displayValue(null)).toBe("—");
    expect(displayValue(["a", "b"])).toBe("a, b");
    expect(displayValue([])).toBe("—");
    expect(displayValue({ a: 1 })).toBe('{"a":1}');
    expect(displayValue(true)).toBe("true");
  });
});

describe("login history (Phase 2)", () => {
  const row = (id: number) => ({
    id,
    created_at: "2026-12-24T10:00:00Z",
    email: "owner@example.com",
    ip: "203.0.113.4",
    user_agent: "",
    method: "password",
    outcome: "success",
    mfa: true,
  });

  it("keeps the audit-style page as it comes", () => {
    const page = toLoginPage({ count: 120, page: 2, pages: 3, results: [row(1), row(2)] }, 2);
    expect(page).toMatchObject({ count: 120, page: 2, pages: 3 });
    expect(page.results.map((r) => r.id)).toEqual([1, 2]);
  });

  it("works out pages from a DRF page or a bare list", () => {
    expect(toLoginPage({ count: 101, next: "x", previous: null, results: [row(1)] }, 1)).toMatchObject({ count: 101, page: 1, pages: 3 });
    expect(toLoginPage([row(1), row(2)])).toMatchObject({ count: 2, page: 1, pages: 1 });
    expect(toLoginPage(null)).toEqual({ count: 0, page: 1, pages: 1, results: [] });
  });

  it("drops rows without an id", () => {
    expect(toLoginPage({ results: [row(1), { foo: 1 }, null] }).results).toHaveLength(1);
  });

  it("labels outcomes and methods in plain words", () => {
    expect(loginOutcomeLabel("success")).toBe("Signed in");
    expect(loginOutcomeLabel("locked_out")).toBe("Locked out");
    expect(loginOutcomeLabel("brand_new")).toBe("Brand new");
    expect(loginOutcomeTone("success")).toBe("success");
    expect(loginOutcomeTone("mfa_failed")).toBe("danger");
    expect(loginOutcomeTone("session_expired")).toBe("warning");
    expect(loginOutcomeTone("mfa_required")).toBe("neutral");
    expect(loginMethodLabel("google")).toBe("Google");
    expect(loginMethodLabel("mfa")).toBe("Two-step code");
  });

  it("names the browser and system from a user agent", () => {
    expect(
      describeUserAgent(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      ),
    ).toBe("Chrome on Windows");
    expect(
      describeUserAgent(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
      ),
    ).toBe("Edge on Windows");
    expect(
      describeUserAgent(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
      ),
    ).toBe("Safari on iOS");
    expect(describeUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 14.5; rv:133.0) Gecko/20100101 Firefox/133.0")).toBe(
      "Firefox on macOS",
    );
    expect(describeUserAgent("curl/8.4.0")).toBe("Script");
    expect(describeUserAgent("")).toBe("Unknown device");
  });

  it("names the new audit actions", () => {
    expect(auditActionLabel("account.reset_mfa")).toBe("Reset two-step verification");
    expect(auditActionLabel("auth.reauth")).toBe("Confirmed it's them");
  });
});
