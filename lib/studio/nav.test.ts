import { describe, expect, it } from "vitest";
import {
  STUDIO_CREATE_LINKS,
  STUDIO_NAV,
  allowedBy,
  visibleCreateLinks,
  visibleNav,
} from "@/components/studio/nav";
import { isPermissionCode, toCodeList } from "@/lib/auth/permissions";
import { DEFAULT_ROLE_KEYS, roleSubject, type DefaultRoleKey } from "@/lib/studio/defaultRoles";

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

describe("Studio nav for each default role", () => {
  const groupIds = (role: DefaultRoleKey) => visibleNav(roleSubject(role)).map((group) => group.id);
  const linksOf = (role: DefaultRoleKey) => hrefs(visibleNav(roleSubject(role)));
  const createOf = (role: DefaultRoleKey) => visibleCreateLinks(roleSubject(role)).map((link) => link.href);
  const PINS = [
    "/studio/featured",
    "/studio/pins/new-assignments",
    "/studio/high-return",
    "/studio/pins/sold-below",
    "/studio/pins/profitable",
    "/studio/pins/sponsored",
  ];
  const SITE = ["/studio/site", "/studio/site/header", "/studio/site/footer", "/studio/site/contact", "/studio/site/testimonials", "/studio/site/seo"];

  it("owner: everything", () => {
    expect(linksOf("owner")).toHaveLength(STUDIO_NAV.flatMap((group) => group.links).length);
    expect(createOf("owner")).toHaveLength(STUDIO_CREATE_LINKS.length);
  });

  it("manager: all content, users and team, but no audit log", () => {
    expect(groupIds("manager")).toEqual(["home", "listings", "pins", "editorial", "site", "workspace", "security"]);
    const links = linksOf("manager");
    expect(links).toEqual(expect.arrayContaining([...PINS, ...SITE, "/studio/precon", "/studio/assignments", "/studio/users", "/studio/connections"]));
    expect(links).toEqual(expect.arrayContaining(["/studio/security", "/studio/security/team", "/studio/security/roles"]));
    expect(links).not.toContain("/studio/security/audit");
    expect(createOf("manager")).toEqual([
      "/studio/precon/new",
      "/studio/posts/new",
      "/studio/incentives/new",
      "/studio/partners/new",
      "/studio/keywords/new",
      "/studio/security/team?add=1",
    ]);
  });

  it("marketing: website, editorial and promotions; no listings, pre-con, users or team", () => {
    expect(groupIds("marketing")).toEqual(["home", "listings", "editorial", "site", "workspace", "security"]);
    const links = linksOf("marketing");
    expect(links.filter((href) => ["/studio/precon", "/studio/sponsored", "/studio/assignments", "/studio/keywords"].includes(href))).toEqual([
      "/studio/sponsored",
      "/studio/keywords",
    ]);
    expect(links).toEqual(expect.arrayContaining([...SITE, "/studio/posts", "/studio/news", "/studio/communities"]));
    for (const href of [...PINS, "/studio/users", "/studio/connections", "/studio/security/team", "/studio/security/audit"]) {
      expect(links).not.toContain(href);
    }
    expect(createOf("marketing")).toEqual(["/studio/posts/new", "/studio/incentives/new", "/studio/partners/new", "/studio/keywords/new"]);
  });

  it("listing_data: pre-con, review queue, pins and city photos", () => {
    expect(linksOf("listing_data")).toEqual([
      "/studio",
      "/studio/precon",
      "/studio/assignments",
      ...PINS,
      "/studio/communities",
      "/studio/activity",
      "/studio/security",
    ]);
    expect(createOf("listing_data")).toEqual(["/studio/precon/new"]);
  });

  it("support: activity and users", () => {
    expect(linksOf("support")).toEqual(["/studio", "/studio/activity", "/studio/users", "/studio/security"]);
    expect(createOf("support")).toEqual([]);
  });

  it("analyst: reads listings and content, creates nothing", () => {
    expect(linksOf("analyst")).toEqual([
      "/studio",
      "/studio/precon",
      "/studio/sponsored",
      "/studio/assignments",
      ...PINS,
      "/studio/posts",
      "/studio/posts/categories",
      "/studio/news",
      "/studio/research",
      "/studio/resources",
      "/studio/incentives",
      "/studio/partners",
      "/studio/activity",
      "/studio/security",
    ]);
    expect(createOf("analyst")).toEqual([]);
  });

  it("developer: connections and the audit log", () => {
    expect(linksOf("developer")).toEqual(["/studio", "/studio/activity", "/studio/connections", "/studio/security", "/studio/security/audit"]);
    expect(createOf("developer")).toEqual([]);
  });

  it("a suspended member sees no gated entries", () => {
    for (const role of DEFAULT_ROLE_KEYS) {
      expect(linksOf(role).length).toBeGreaterThan(0);
      const suspended = hrefs(visibleNav(roleSubject(role, { isSuspended: true })));
      expect(suspended, role).toEqual(["/studio", "/studio/security"]);
    }
  });
});
