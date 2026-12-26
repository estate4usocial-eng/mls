import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { STUDIO_CREATE_LINKS, STUDIO_NAV, visibleCreateLinks, visibleNav } from "@/components/studio/nav";
import { isPermissionCode, toCodeList } from "@/lib/auth/permissions";
import { DEFAULT_ROLE_KEYS, roleSubject } from "@/lib/studio/defaultRoles";
import { MEMBER, STUDIO_ROUTE_PERMISSIONS, canOpenStudioPath, studioRouteFor } from "@/lib/studio/routeAccess";

const STUDIO_DIR = join(process.cwd(), "app", "(studio)", "studio");

/** Every page.tsx under the Studio, as [route pattern, file source]. */
function studioPages(dir = STUDIO_DIR): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...studioPages(full));
    else if (name === "page.tsx") {
      const rel = relative(STUDIO_DIR, dir).split(sep).filter(Boolean).join("/");
      out.push([rel ? `/studio/${rel}` : "/studio", readFileSync(full, "utf8")]);
    }
  }
  return out.sort(([a], [b]) => a.localeCompare(b));
}

/** The guard a page calls: MEMBER, the codes it passes, or null for none. */
function guardOf(source: string): typeof MEMBER | string[] | null {
  const permission = source.match(/requireStudioPermission\(\s*(\[[^\]]*\]|"[^"]+")\s*\)/);
  if (permission) return [...permission[1].matchAll(/"([a-z_]+\.[a-z_]+)"/g)].map((m) => m[1]).sort();
  if (/requireStudioAccess\(\)/.test(source)) return MEMBER;
  return null;
}

const pages = studioPages();

describe("Studio route guards", () => {
  it("finds the Studio pages", () => {
    expect(pages.length).toBeGreaterThan(30);
  });

  it("guards every page on the server with the permission in the map", () => {
    const problems: string[] = [];
    for (const [route, source] of pages) {
      const expected = STUDIO_ROUTE_PERMISSIONS[route];
      const guard = guardOf(source);
      if (expected === undefined) problems.push(`${route}: not in STUDIO_ROUTE_PERMISSIONS`);
      else if (guard === null) problems.push(`${route}: no requireStudioPermission/requireStudioAccess guard`);
      else if (!/notFound\(\)/.test(source)) problems.push(`${route}: guard without notFound()`);
      else if (JSON.stringify(guard) !== JSON.stringify(expected === MEMBER ? MEMBER : [...expected].sort()))
        problems.push(`${route}: guard ${JSON.stringify(guard)} but the map says ${JSON.stringify(expected)}`);
    }
    expect(problems).toEqual([]);
  });

  it("maps only routes that exist, with real codes", () => {
    const routes = new Set(pages.map(([route]) => route));
    for (const [route, gate] of Object.entries(STUDIO_ROUTE_PERMISSIONS)) {
      expect(routes.has(route), `${route} has no page.tsx`).toBe(true);
      if (gate !== MEMBER) for (const code of gate) expect(isPermissionCode(code), `${route}: ${code}`).toBe(true);
    }
  });

  it("resolves concrete paths to their route pattern", () => {
    expect(studioRouteFor("/studio")).toBe("/studio");
    expect(studioRouteFor("/studio/posts/new")).toBe("/studio/posts/new");
    expect(studioRouteFor("/studio/posts/my-post")).toBe("/studio/posts/[slug]");
    expect(studioRouteFor("/studio/posts/my-post/preview")).toBe("/studio/posts/[slug]/preview");
    expect(studioRouteFor("/studio/pins/sold-below")).toBe("/studio/pins/[rail]");
    expect(studioRouteFor("/studio/security/team?add=1")).toBe("/studio/security/team");
    expect(studioRouteFor("/studio/listings/new")).toBeUndefined();
  });
});

describe("Nav and routes agree", () => {
  const links = STUDIO_NAV.flatMap((group) => group.links);

  it("every nav and Create entry opens a real page with the same gate", () => {
    for (const link of [...links, ...STUDIO_CREATE_LINKS]) {
      const route = studioRouteFor(link.href);
      expect(route, `${link.href} has no page`).toBeDefined();
      const gate = STUDIO_ROUTE_PERMISSIONS[route!];
      const navCodes = toCodeList(link.permission).sort();
      if (gate === MEMBER) expect(navCodes, link.href).toEqual([]);
      else if (link.href.includes("?")) {
        // A Create entry opening a dialog on a list needs at least the list's code.
        expect(navCodes.length, link.href).toBeGreaterThan(0);
      } else expect(navCodes, link.href).toEqual([...gate].sort());
    }
  });

  for (const role of DEFAULT_ROLE_KEYS) {
    it(`${role}: sees a nav entry exactly when it can open the page`, () => {
      const user = roleSubject(role);
      const visible = new Set(visibleNav(user).flatMap((group) => group.links.map((link) => link.href)));
      for (const link of links) {
        expect(visible.has(link.href), `${role} ${link.href}`).toBe(canOpenStudioPath(user, link.href));
      }
      for (const link of visibleCreateLinks(user)) {
        expect(canOpenStudioPath(user, link.href), `${role} create ${link.href}`).toBe(true);
      }
    });
  }

  it("suspended members and outsiders open nothing", () => {
    const suspended = roleSubject("owner", { isSuspended: true });
    const outsider = { permissions: [], isOwner: false, isSuspended: false };
    for (const route of Object.keys(STUDIO_ROUTE_PERMISSIONS)) {
      const path = route.replace(/\[[^\]]+\]/g, "x");
      expect(canOpenStudioPath(suspended, path), path).toBe(false);
      expect(canOpenStudioPath(outsider, path), path).toBe(false);
    }
  });
});
