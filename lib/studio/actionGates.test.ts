import { describe, expect, it } from "vitest";
import { MODULE_KEYS } from "@/lib/auth/permissions";
import {
  allowedPreconStatuses,
  listControls,
  moduleGates,
  postEditorControls,
  securityTabs,
  postRowActions,
  preconEditorControls,
  siteContentControls,
  submissionDecisionCodes,
  submissionReviewControls,
  userAccountActions,
  userDirectoryControls,
  withdrawalRequestControls,
} from "@/lib/studio/actionGates";
import { DEFAULT_ROLE_KEYS, DEFAULT_ROLE_PERMISSIONS, roleSubject, type DefaultRoleKey } from "@/lib/studio/defaultRoles";
import { canAddMembers, canEditOverrides, canRemoveMember, canSuspend } from "@/lib/studio/staffRules";

const byRole = <T,>(fn: (role: DefaultRoleKey) => T) =>
  Object.fromEntries(DEFAULT_ROLE_KEYS.map((role) => [role, fn(role)])) as Record<DefaultRoleKey, T>;

describe("moduleGates", () => {
  it("gives the Owner every action of every module and nobody else more than their role", () => {
    for (const key of MODULE_KEYS) {
      expect(moduleGates(roleSubject("owner"), key).readOnly, key).toBe(false);
    }
    expect(moduleGates(roleSubject("analyst"), "blog")).toMatchObject({ view: true, add: false, edit: false, readOnly: true });
  });

  it("gives suspended members and outsiders nothing", () => {
    const suspended = roleSubject("owner", { isSuspended: true });
    expect(moduleGates(suspended, "blog")).toMatchObject({ view: false, edit: false, readOnly: true });
    expect(moduleGates(null, "precon").view).toBe(false);
  });
});

describe("posts list row menu", () => {
  it("matches each default role", () => {
    expect(byRole((role) => postRowActions(roleSubject(role), { live: true }))).toEqual({
      owner: ["edit", "preview", "view-live", "delete"],
      manager: ["edit", "preview", "view-live", "delete"],
      marketing: ["edit", "preview", "view-live"],
      listing_data: ["open", "preview", "view-live"],
      support: ["open", "preview", "view-live"],
      analyst: ["open", "preview", "view-live"],
      developer: ["open", "preview", "view-live"],
    });
  });

  it("drops View live for drafts", () => {
    expect(postRowActions(roleSubject("owner"), { live: false })).not.toContain("view-live");
  });
});

describe("post editor", () => {
  it("is view-only for roles without blog.edit and hides Publish / Unpublish without their codes", () => {
    const existingDraft = byRole((role) => postEditorControls(roleSubject(role), { isNew: false, published: false }));
    expect(existingDraft.marketing).toEqual({ readOnly: false, save: true, publish: true, unpublish: false, delete: false });
    expect(existingDraft.manager).toEqual({ readOnly: false, save: true, publish: true, unpublish: false, delete: true });
    expect(existingDraft.analyst).toEqual({ readOnly: true, save: false, publish: false, unpublish: false, delete: false });

    const live = postEditorControls(roleSubject("marketing"), { isNew: false, published: true });
    expect(live).toMatchObject({ save: true, publish: false, unpublish: true });

    const editOnly = { permissions: ["blog.view", "blog.edit"], isOwner: false, isSuspended: false };
    expect(postEditorControls(editOnly, { isNew: false, published: false })).toMatchObject({ save: true, publish: false });
    expect(postEditorControls(editOnly, { isNew: false, published: true })).toMatchObject({ unpublish: false });
    // A new post needs blog.add, not blog.edit.
    expect(postEditorControls(editOnly, { isNew: true, published: false }).readOnly).toBe(true);
  });
});

describe("pre-con editor", () => {
  it("matches each default role for a saved draft", () => {
    expect(byRole((role) => preconEditorControls(roleSubject(role), { isNew: false, status: "draft" }))).toEqual({
      owner: { readOnly: false, save: true, publish: true, unpublish: false, delete: true },
      manager: { readOnly: false, save: true, publish: true, unpublish: false, delete: true },
      marketing: { readOnly: true, save: false, publish: false, unpublish: false, delete: false },
      listing_data: { readOnly: false, save: true, publish: true, unpublish: false, delete: false },
      support: { readOnly: true, save: false, publish: false, unpublish: false, delete: false },
      analyst: { readOnly: true, save: false, publish: false, unpublish: false, delete: false },
      developer: { readOnly: true, save: false, publish: false, unpublish: false, delete: false },
    });
  });

  it("offers only the status moves the backend allows", () => {
    const editOnly = { permissions: ["precon.view", "precon.edit"], isOwner: false, isSuspended: false };
    expect(allowedPreconStatuses(editOnly, "draft")).toEqual(["draft", "private"]);
    expect(allowedPreconStatuses(editOnly, "publish")).toEqual(["publish"]);
    expect(allowedPreconStatuses(editOnly, "archived")).toEqual(["archived"]);
    expect(allowedPreconStatuses(roleSubject("listing_data"), "publish")).toEqual(["draft", "publish", "private", "archived"]);
    expect(allowedPreconStatuses(editOnly, null)).toEqual(["draft", "private"]);
    expect(preconEditorControls(editOnly, { isNew: false, status: "draft" }).publish).toBe(false);
  });
});

describe("users list and detail", () => {
  it("shows Export only with customers.export, Archive with customers.delete, Permanently delete with customers.permanent_delete", () => {
    const none = { export: false, delete: false, archive: false, permanentDelete: false };
    expect(byRole((role) => userDirectoryControls(roleSubject(role)))).toEqual({
      owner: { export: true, delete: true, archive: true, permanentDelete: true },
      manager: none,
      marketing: none,
      listing_data: none,
      support: none,
      analyst: none,
      developer: none,
    });
  });

  it("offers Archive or Restore and Permanently delete only to the Owner by default", () => {
    expect(byRole((role) => userAccountActions(roleSubject(role), { archived: false }))).toEqual({
      owner: ["archive", "permanent-delete"],
      manager: [],
      marketing: [],
      listing_data: [],
      support: [],
      analyst: [],
      developer: [],
    });
    expect(userAccountActions(roleSubject("owner"), { archived: true })).toEqual(["restore", "permanent-delete"]);
    expect(userAccountActions(roleSubject("manager"), { archived: true })).toEqual([]);
    expect(userAccountActions(roleSubject("support"), { archived: true })).toEqual([]);
  });

  it("keeps the two codes apart when granted one at a time", () => {
    const archiver = roleSubject("manager", { permissions: [...DEFAULT_ROLE_PERMISSIONS.manager, "customers.delete"] });
    expect(userAccountActions(archiver, { archived: false })).toEqual(["archive"]);
    expect(userAccountActions(archiver, { archived: true })).toEqual(["restore"]);
    const eraser = roleSubject("manager", { permissions: [...DEFAULT_ROLE_PERMISSIONS.manager, "customers.permanent_delete"] });
    expect(userAccountActions(eraser, { archived: false })).toEqual(["permanent-delete"]);
  });

  it("gives suspended members and outsiders no account actions", () => {
    expect(userAccountActions(roleSubject("owner", { isSuspended: true }), { archived: false })).toEqual([]);
    expect(userAccountActions(null, { archived: false })).toEqual([]);
  });
});

describe("website content editors", () => {
  it("hides Save / Publish / Discard / Restore without site_content codes", () => {
    const controls = byRole((role) => siteContentControls(roleSubject(role)));
    for (const role of ["owner", "manager", "marketing"] as const) {
      expect(controls[role], role).toEqual({ readOnly: false, saveDraft: true, discard: true, restore: true, publish: true });
    }
    for (const role of ["listing_data", "support", "analyst", "developer"] as const) {
      expect(controls[role], role).toEqual({ readOnly: true, saveDraft: false, discard: false, restore: false, publish: false });
    }
  });
});

describe("list managers", () => {
  it("promotions: analyst reads, marketing edits without delete, manager deletes", () => {
    expect(listControls(roleSubject("analyst"), "promotions")).toMatchObject({ add: false, edit: false, delete: false, readOnly: true });
    expect(listControls(roleSubject("marketing"), "promotions")).toMatchObject({ add: true, edit: true, delete: false });
    expect(listControls(roleSubject("manager"), "promotions")).toMatchObject({ add: true, edit: true, delete: true });
  });

  it("homepage pins need listings.edit", () => {
    expect(byRole((role) => listControls(roleSubject(role), "listings").edit)).toEqual({
      owner: true,
      manager: true,
      marketing: false,
      listing_data: true,
      support: false,
      analyst: false,
      developer: false,
    });
  });

  it("connections need integrations.edit; city photos media.edit", () => {
    expect(listControls(roleSubject("developer"), "integrations").edit).toBe(true);
    expect(listControls(roleSubject("manager"), "integrations")).toMatchObject({ edit: false, readOnly: true });
    expect(listControls(roleSubject("listing_data"), "media")).toMatchObject({ add: true, edit: false, delete: false });
  });
});

describe("assignments review", () => {
  const decisions = ["approved", "under_review", "needs_changes", "rejected", "withdrawn", "archived"];

  it("mirrors the backend's decision permissions", () => {
    expect(submissionDecisionCodes("submitted", "approved")).toEqual(["submissions.edit", "submissions.publish"]);
    expect(submissionDecisionCodes("approved", "rejected")).toEqual(["submissions.edit", "submissions.unpublish"]);
    expect(submissionDecisionCodes("approved", "archived")).toEqual(["submissions.edit", "submissions.archive"]);
    expect(submissionDecisionCodes("archived", "approved")).toEqual([
      "submissions.edit",
      "submissions.archive",
      "submissions.publish",
    ]);
    expect(submissionDecisionCodes("submitted", "withdrawn")).toEqual(["submissions.edit", "submissions.unpublish"]);
  });

  it("gives the analyst a read-only review screen and the listing manager no delete", () => {
    const analyst = submissionReviewControls(roleSubject("analyst"), "submitted", decisions);
    expect(analyst).toMatchObject({ decisions: [], edit: false, delete: false, readOnly: true });

    const listing = submissionReviewControls(roleSubject("listing_data"), "submitted", decisions);
    expect(listing.decisions).toEqual(decisions);
    expect(listing.delete).toBe(false);

    const editOnly = { permissions: ["submissions.view", "submissions.edit"], isOwner: false, isSuspended: false };
    expect(submissionReviewControls(editOnly, "submitted", decisions).decisions).toEqual(["under_review", "needs_changes", "rejected"]);
    expect(submissionReviewControls(roleSubject("manager"), "approved", decisions).delete).toBe(true);
  });

  const REVIEW_ROLES = ["analyst", "listing_data", "manager", "owner"] as const;
  const reviewByRole = <T,>(fn: (role: (typeof REVIEW_ROLES)[number]) => T) =>
    Object.fromEntries(REVIEW_ROLES.map((role) => [role, fn(role)]));
  // What the backend offers for a new submission and for a live one.
  const fromSubmitted = ["approved", "needs_changes", "under_review", "rejected", "archived"];
  const fromApproved = ["needs_changes", "under_review", "rejected", "archived"];

  it("shows each role only the review controls it may use", () => {
    expect(reviewByRole((role) => submissionReviewControls(roleSubject(role), "submitted", fromSubmitted))).toEqual({
      analyst: { decisions: [], edit: false, feature: false, linkProject: false, settleWithdrawal: false, delete: false, readOnly: true },
      listing_data: { decisions: fromSubmitted, edit: true, feature: true, linkProject: true, settleWithdrawal: true, delete: false, readOnly: false },
      manager: { decisions: fromSubmitted, edit: true, feature: true, linkProject: true, settleWithdrawal: true, delete: true, readOnly: false },
      owner: { decisions: fromSubmitted, edit: true, feature: true, linkProject: true, settleWithdrawal: true, delete: true, readOnly: false },
    });
  });

  it("hides moves away from a live listing without unpublish, and archive moves without archive", () => {
    expect(reviewByRole((role) => submissionReviewControls(roleSubject(role), "approved", fromApproved).decisions)).toEqual({
      analyst: [],
      listing_data: fromApproved,
      manager: fromApproved,
      owner: fromApproved,
    });
    const noUnpublish = { permissions: ["submissions.view", "submissions.edit", "submissions.archive"], isOwner: false, isSuspended: false };
    expect(submissionReviewControls(noUnpublish, "approved", fromApproved).decisions).toEqual(["archived"]);
    const noArchive = { permissions: ["submissions.view", "submissions.edit", "submissions.publish"], isOwner: false, isSuspended: false };
    expect(submissionReviewControls(noArchive, "archived", ["approved", "under_review"]).decisions).toEqual([]);
    expect(submissionReviewControls(noArchive, "submitted", fromSubmitted).decisions).toEqual(["approved", "needs_changes", "under_review", "rejected"]);
  });

  it("gates the withdrawal card's Confirm and Restore by role", () => {
    const archivedLive = { status: "archived", archivedForWithdrawal: true, statusBeforeArchive: "approved" };
    expect(reviewByRole((role) => withdrawalRequestControls(roleSubject(role), archivedLive))).toEqual({
      analyst: { confirm: false, restore: false },
      listing_data: { confirm: true, restore: true },
      manager: { confirm: true, restore: true },
      owner: { confirm: true, restore: true },
    });
    // Restoring to approved publishes; an older request on a listing still up is cleared with edit alone.
    const editArchive = { permissions: ["submissions.view", "submissions.edit", "submissions.archive"], isOwner: false, isSuspended: false };
    expect(withdrawalRequestControls(editArchive, archivedLive)).toEqual({ confirm: false, restore: false });
    expect(withdrawalRequestControls(editArchive, { ...archivedLive, statusBeforeArchive: "needs_changes" }).restore).toBe(true);
    const editOnly = { permissions: ["submissions.view", "submissions.edit"], isOwner: false, isSuspended: false };
    expect(withdrawalRequestControls(editOnly, { status: "approved", archivedForWithdrawal: false, statusBeforeArchive: "" })).toEqual({
      confirm: false,
      restore: true,
    });
  });
});

describe("security tabs and team actions", () => {
  it("shows each role only the Security tabs it may open", () => {
    expect(byRole((role) => securityTabs(roleSubject(role)).map((tab) => tab.href))).toEqual({
      owner: ["/studio/security", "/studio/security/team", "/studio/security/roles", "/studio/security/audit"],
      manager: ["/studio/security", "/studio/security/team", "/studio/security/roles"],
      marketing: [],
      listing_data: [],
      support: [],
      analyst: [],
      developer: ["/studio/security", "/studio/security/audit"],
    });
  });

  it("lets only the Owner and the Manager add members, and only the Owner suspend or override", () => {
    const member = { id: 99, role: { key: "analyst", name: "Analyst / Viewer" }, is_owner: false, is_suspended: false };
    const viewer = (role: DefaultRoleKey) => ({ ...roleSubject(role), id: 1 });
    expect(byRole((role) => canAddMembers(viewer(role)))).toEqual({
      owner: true,
      manager: true,
      marketing: false,
      listing_data: false,
      support: false,
      analyst: false,
      developer: false,
    });
    for (const role of DEFAULT_ROLE_KEYS) {
      expect(canSuspend(viewer(role), member, 1), role).toBe(role === "owner");
      expect(canEditOverrides(viewer(role), member), role).toBe(role === "owner");
      expect(canRemoveMember(viewer(role), member, 1), role).toBe(role === "owner" || role === "manager");
    }
  });
});
