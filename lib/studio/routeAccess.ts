/**
 * Which permission opens each Studio screen.
 *
 * Every `app/(studio)/studio/**\/page.tsx` guards itself on the server with
 * `requireStudioPermission(<codes>)` (any-of) and renders `notFound()` without
 * it, the same 404 the Studio layout gives outsiders. `MEMBER` screens only
 * need Studio access (`requireStudioAccess()`).
 *
 * `routeAccess.test.ts` reads every page file and checks its guard against
 * this map, and checks the sidebar and Create menu against it, so a new page
 * without a guard, or a nav entry that would lead to a 404, fails the tests.
 * The backend still checks the exact permission on every API call.
 */
import { canAny, type PermissionCode, type PermissionSubject } from "@/lib/auth/permissions";

export const MEMBER = "member" as const;

export type RouteGate = typeof MEMBER | readonly PermissionCode[];

/** Route pattern (as the app folder names it) → any-of permission codes. */
export const STUDIO_ROUTE_PERMISSIONS: Readonly<Record<string, RouteGate>> = {
  "/studio": MEMBER,
  "/studio/activity": ["dashboard.view"],
  "/studio/assignments": ["submissions.view"],
  "/studio/assignments/[id]": ["submissions.view"],
  "/studio/communities": ["media.view"],
  "/studio/connections": ["integrations.view"],
  "/studio/featured": ["listings.view"],
  "/studio/high-return": ["listings.view"],
  "/studio/incentives": ["promotions.view"],
  "/studio/incentives/new": ["promotions.add"],
  "/studio/keywords": ["site_content.view"],
  "/studio/keywords/new": ["site_content.edit"],
  "/studio/news": ["news.view"],
  "/studio/news/new": ["news.view"],
  "/studio/partners": ["promotions.view"],
  "/studio/partners/new": ["promotions.add"],
  "/studio/pins": ["listings.view"],
  "/studio/pins/[rail]": ["listings.view"],
  "/studio/posts": ["blog.view"],
  "/studio/posts/[slug]": ["blog.view"],
  "/studio/posts/[slug]/preview": ["blog.view"],
  "/studio/posts/categories": ["blog.view"],
  "/studio/posts/new": ["blog.add"],
  "/studio/precon": ["precon.view"],
  "/studio/precon/[id]": ["precon.view"],
  "/studio/precon/new": ["precon.add"],
  "/studio/research": ["resources.view"],
  "/studio/resources": ["resources.view"],
  // "My security" (own two-step verification and sign-ins) is for everyone.
  "/studio/security": MEMBER,
  "/studio/security/audit": ["audit.view"],
  "/studio/security/roles": ["team.view"],
  "/studio/security/team": ["team.view"],
  "/studio/site": ["site_content.view"],
  "/studio/site/contact": ["site_content.view"],
  "/studio/site/footer": ["site_content.view"],
  "/studio/site/header": ["site_content.view"],
  "/studio/site/seo": ["site_content.view"],
  "/studio/site/testimonials": ["site_content.view"],
  "/studio/sponsored": ["promotions.view"],
  "/studio/team": ["team.view"],
  "/studio/team/new": ["team.add"],
  "/studio/users": ["customers.view"],
  "/studio/users/[id]": ["customers.view"],
};

function segmentsMatch(pattern: string, path: string): boolean {
  const want = pattern.split("/");
  const got = path.split("/");
  if (want.length !== got.length) return false;
  return want.every((part, i) => (part.startsWith("[") && part.endsWith("]") ? got[i] !== "" : part === got[i]));
}

/**
 * The route pattern a concrete path (`/studio/pins/sold-below?x=1`) opens, or
 * undefined when no Studio page serves it. A literal segment wins over a
 * dynamic one (`/studio/posts/new` over `/studio/posts/[slug]`), as in Next.js.
 */
export function studioRouteFor(path: string): string | undefined {
  const clean = path.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  if (clean in STUDIO_ROUTE_PERMISSIONS) return clean;
  const dynamic = Object.keys(STUDIO_ROUTE_PERMISSIONS)
    .filter((pattern) => pattern.includes("[") && segmentsMatch(pattern, clean))
    .sort((a, b) => (a.match(/\[/g)?.length ?? 0) - (b.match(/\[/g)?.length ?? 0));
  return dynamic[0];
}

/** May `user` open `path`? False for paths no Studio page serves. */
export function canOpenStudioPath(user: PermissionSubject, path: string): boolean {
  const route = studioRouteFor(path);
  if (!route || !user || user.isSuspended) return false;
  const gate = STUDIO_ROUTE_PERMISSIONS[route];
  if (gate === MEMBER) return user.isOwner || user.permissions.length > 0;
  return canAny(user, gate);
}
