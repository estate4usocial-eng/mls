import { describe, expect, it } from "vitest";
import { auditModuleLabel, describeAuditEntry } from "@/lib/studio/auditText";

const base = { action: "", target_repr: "", module: "", changes: {}, metadata: {} };

describe("describeAuditEntry", () => {
  it("describes sign-ins", () => {
    expect(describeAuditEntry({ ...base, action: "auth.login" })).toBe("Signed in");
    expect(describeAuditEntry({ ...base, action: "auth.login_failed", target_repr: "a@b.co" })).toBe(
      "Failed sign-in attempt for a@b.co",
    );
  });

  it("spells out a role change from the recorded changes", () => {
    expect(
      describeAuditEntry({
        ...base,
        action: "staff.update",
        target_repr: "Jane Doe",
        changes: { role: { from: "editor", to: "manager" } },
      }),
    ).toBe("Changed Jane Doe's role from Editor to Manager");
    expect(
      describeAuditEntry({ ...base, action: "team.role_change", target_repr: "Jane", changes: { role: { to: "Viewer" } } }),
    ).toBe("Changed Jane's role to Viewer");
  });

  it("describes overrides, additions and removals", () => {
    expect(
      describeAuditEntry({ ...base, action: "staff.update", target_repr: "Sam", changes: { granted: { from: [], to: ["blog.view"] } } }),
    ).toBe("Changed individual permissions for Sam");
    expect(describeAuditEntry({ ...base, action: "staff.add", target_repr: "sam@x.co", changes: { role: "editor" } })).toBe(
      "Added sam@x.co to the team as Editor",
    );
    expect(describeAuditEntry({ ...base, action: "staff.remove", target_repr: "Sam" })).toBe("Removed Sam from the team");
  });

  it("describes role edits", () => {
    expect(describeAuditEntry({ ...base, action: "role.update", target_repr: "Editor", changes: { permissions: { from: [], to: [] } } })).toBe(
      "Changed permissions for the Editor role",
    );
    expect(describeAuditEntry({ ...base, action: "role.update", changes: { name: { from: "Editor", to: "Writer" } } })).toBe(
      "Renamed the Editor role to Writer",
    );
  });

  it("describes generic API writes and denials", () => {
    expect(describeAuditEntry({ ...base, action: "api.post", module: "blog" })).toBe(`Created an item in ${auditModuleLabel("blog")}`);
    expect(describeAuditEntry({ ...base, action: "api.delete", target_repr: "Post #4" })).toBe("Deleted Post #4");
    expect(describeAuditEntry({ ...base, action: "access.denied", metadata: { path: "/api/x/" } })).toBe(
      "Was blocked from /api/x/ (no permission)",
    );
  });

  it("falls back to the action label and target", () => {
    expect(describeAuditEntry({ ...base, action: "backup.restore", target_repr: "Nightly" })).toBe("Restore · Backup: Nightly");
  });
});
