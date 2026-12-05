import { NextResponse, type NextRequest } from "next/server";
import { isTokenExpiring } from "@/lib/auth/jwt";

/**
 * Keeps the Studio's access token fresh BEFORE the page or API route runs.
 *
 * The backend's access tokens last 5 minutes. A Server Component render may
 * refresh an expired one but cannot save the new cookie (only Route Handlers,
 * Server Actions and this proxy can), so every Studio navigation after the
 * first 5 minutes paid three serial backend calls — profile → 401 → refresh →
 * profile — before loading any data, and the refreshed token was thrown away
 * each time.
 *
 * Here the refresh happens once, the new cookie is written on the response,
 * and the same token is forwarded on the request so this render already uses
 * it. Authorization is unchanged: pages and /api/studio routes still run
 * requireStudioAccess(), and the backend still verifies every token.
 */

const ACCESS_COOKIE = "ha_access";
const REFRESH_COOKIE = "ha_refresh";
const ACCESS_MAX_AGE = 60 * 30;
const REFRESH_MAX_AGE = 60 * 60 * 24 * 7;
const API_BASE_URL = (process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000").replace(/\/$/, "");

export async function proxy(request: NextRequest) {
  const access = request.cookies.get(ACCESS_COOKIE)?.value;
  const refresh = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!refresh || (access && !isTokenExpiring(access))) return NextResponse.next();

  let tokens: { access?: string; refresh?: string } | null = null;
  try {
    const response = await fetch(`${API_BASE_URL}/api/auth/token/refresh/`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ refresh }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (response.ok) tokens = (await response.json()) as { access?: string; refresh?: string };
  } catch {
    tokens = null;
  }
  // Refresh failed (signed out elsewhere, backend down): let the page's own
  // guard decide what to show, exactly as before.
  if (!tokens?.access) return NextResponse.next();

  // Forward the new token on this request so the render below uses it.
  request.cookies.set(ACCESS_COOKIE, tokens.access);
  if (tokens.refresh) request.cookies.set(REFRESH_COOKIE, tokens.refresh);
  const headers = new Headers(request.headers);
  headers.set("cookie", request.cookies.toString());

  const response = NextResponse.next({ request: { headers } });
  const options = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/" };
  response.cookies.set(ACCESS_COOKIE, tokens.access, { ...options, maxAge: ACCESS_MAX_AGE });
  if (tokens.refresh) response.cookies.set(REFRESH_COOKIE, tokens.refresh, { ...options, maxAge: REFRESH_MAX_AGE });
  return response;
}

export const config = {
  matcher: ["/studio/:path*", "/studio", "/api/studio/:path*", "/api/auth/me"],
};
