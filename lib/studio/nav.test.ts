import { describe, expect, it } from "vitest";
import {
  STUDIO_CREATE_LINKS,
  STUDIO_NAV,
  allowedBy,
  visibleCreateLinks,
  visibleNav,
} from "@/components/studio/nav";
import { isPermissionCode, toCodeList } from "@/lib/auth/permissions";

const user = (permissions: string[], isOwner = false) => ({ permissions, isOwner, isSuspended: false });
const hrefs = (groups: ReturnType<typeof visibleNav>) => groups.flatMap((group) => group.links.map((link) => link.href));

describe("Studio nav gating", () => {
  it("only names real permission codes", () => {
    for (const link of [...STUDIO_NAV.flatMap((group) => group.links), ...STUDIO_CREATE_LINKS]) {
      for (const code of toCodeList(link.permission)) expect(isPermissionCode(code), `${link.href}: ${code}`).toBe(true);
    }
  });

  it("shows owners everything", () => {
    const all = STUDIO_NAV.flatMap((group) => group.links).length;
    expect(hrefs(visibleNav(user([], true)))).toHaveLength(all);
    expect(visibleCreateLinks(user([], true))).toHaveLength(STUDIO_CREATE_LINKS.length);
  });

  it("gives Customer Support only its screens", () => {
    const support = user(["enquiries.view", "enquiries.edit", "customers.view", "dashboard.view"]);
    expect(hrefs(visibleNav(support))).toEqual([
      "/studio",
      "/studio/activity",
      "/studio/users",
      "/studio/security",
    ]);
    expect(visibleCreateLinks(support)).toEqual([]);
  });

  it("shows the Security section for team.view or audit.view", () => {
    const developer = user(["integrations.view", "integrations.edit", "dashboard.view", "audit.view"]);
    const links = hrefs(visibleNav(developer));
    expect(links).toContain("/studio/security");
    expect(links).toContain("/studio/security/audit");
    expect(links).not.toContain("/studio/security/team");
    expect(links).toContain("/studio/connections");

    const manager = user(["team.view", "team.add", "blog.view", "blog.add"]);
    const managerLinks = hrefs(visibleNav(manager));
    expect(managerLinks).toEqual(
      expect.arrayContaining(["/studio/security", "/studio/security/team", "/studio/security/roles"]),
    );
    expect(managerLinks).not.toContain("/studio/security/audit");
    expect(visibleCreateLinks(manager).map((link) => link.href)).toEqual(["/studio/posts/new", "/studio/security/team?add=1"]);
  });

  it("drops groups with no visible links and keeps the old Team link out of the sidebar", () => {
    const analyst = user(["dashboard.view", "blog.view"]);
    const groups = visibleNav(analyst);
    expect(groups.map((group) => group.id)).toEqual(["home", "editorial", "workspace", "security"]);
    expect(hrefs(visibleNav(user([], true)))).not.toContain("/studio/team");
  });

  it("opens My security to every member, and only that", () => {
    const analyst = user(["dashboard.view", "blog.view"]);
    const security = visibleNav(analyst).find((group) => group.id === "security");
    expect(security?.links.map((link) => link.href)).toEqual(["/studio/security"]);
  });

  it("treats an entry without a gate as open to every Studio member", () => {
    expect(allowedBy(user([]), undefined)).toBe(true);
    expect(allowedBy(user([]), ["blog.view", "news.view"])).toBe(false);
    expect(allowedBy(user(["news.view"]), ["blog.view", "news.view"])).toBe(true);
  });
});
