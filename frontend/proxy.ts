import { NextResponse, type NextRequest } from "next/server";
import { cookieMaxAge, isTokenExpiring } from "@/lib/auth/jwt";

/**
 * Keeps the visitor's access token fresh BEFORE any page or API route runs.
 *
 * A Server Component render may refresh an expired token but cannot save the
 * new cookie (only Route Handlers, Server Actions and this proxy can). When
 * this ran for Studio only, every signed-in page elsewhere (Listings, a
 * property, the /api/mls proxy) re-did refresh → profile on each render and
 * threw the new token away, so signed-in browsing paid two extra serial
 * backend calls per navigation while anonymous visitors paid none.
 *
 * Here the refresh happens once, the new cookie is written on the response,
 * and the same token is forwarded on the request so this render already uses
 * it. A refresh token the backend rejects is cleared, so a dead session is
 * tried once, not on every request. Authorization is unchanged: the backend
 * still verifies every token.
 *
 * Requests with no session cookie (every anonymous visitor) return at once.
 */

const ACCESS_COOKIE = "ha_access";
const REFRESH_COOKIE = "ha_refresh";
const ACCESS_MAX_AGE = 60 * 60 * 24;
const REFRESH_MAX_AGE = 60 * 60 * 24 * 30;
const API_BASE_URL = (process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000").replace(/\/$/, "");

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
});

export async function proxy(request: NextRequest) {
  const access = request.cookies.get(ACCESS_COOKIE)?.value;
  const refresh = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!refresh || (access && !isTokenExpiring(access))) return NextResponse.next();
  // The refresh token itself has expired: nothing can revive it.
  if (isTokenExpiring(refresh, 0)) return signedOut(request);

  let tokens: { access?: string; refresh?: string } | null = null;
  try {
    const response = await fetch(`${API_BASE_URL}/api/auth/token/refresh/`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ refresh }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    // 400/401: the backend refused this refresh token (revoked, rotated away).
    if (response.status === 400 || response.status === 401) return signedOut(request);
    if (response.ok) tokens = (await response.json()) as { access?: string; refresh?: string };
  } catch {
    tokens = null;
  }
  // Backend unreachable: let the page's own handling decide, exactly as before.
  if (!tokens?.access) return NextResponse.next();

  // Forward the new token on this request so the render below uses it.
  request.cookies.set(ACCESS_COOKIE, tokens.access);
  if (tokens.refresh) request.cookies.set(REFRESH_COOKIE, tokens.refresh);
  const headers = new Headers(request.headers);
  headers.set("cookie", request.cookies.toString());

  const response = NextResponse.next({ request: { headers } });
  const options = cookieOptions();
  response.cookies.set(ACCESS_COOKIE, tokens.access, {
    ...options,
    maxAge: cookieMaxAge(tokens.access, ACCESS_MAX_AGE),
  });
  if (tokens.refresh) {
    response.cookies.set(REFRESH_COOKIE, tokens.refresh, {
      ...options,
      maxAge: cookieMaxAge(tokens.refresh, REFRESH_MAX_AGE),
    });
  }
  return response;
}

/** Drop a dead session so this request and every later one run signed out. */
function signedOut(request: NextRequest) {
  request.cookies.delete(ACCESS_COOKIE);
  request.cookies.delete(REFRESH_COOKIE);
  const headers = new Headers(request.headers);
  headers.set("cookie", request.cookies.toString());
  const response = NextResponse.next({ request: { headers } });
  response.cookies.delete(ACCESS_COOKIE);
  response.cookies.delete(REFRESH_COOKIE);
  return response;
}

export const config = {
  // Every page and API route of a visitor who has a session; never static
  // files, images or Next internals. Anonymous visitors don't run this at all.
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon\\.ico|sw\\.js|robots\\.txt|sitemap.*\\.xml|.*\\.(?:png|jpe?g|gif|svg|webp|avif|ico|css|js|map|txt|woff2?)$).*)",
      has: [{ type: "cookie", key: "ha_refresh" }],
    },
  ],
};
