import { NextResponse } from "next/server";
import { guardStaff, isGuardFailure } from "@/app/api/studio/_guard";
import { API_BASE_URL } from "@/lib/api/client";
import { apiErrorCode } from "@/lib/auth/errorCodes";
import { errorDetail } from "@/lib/studio/access";

const FORWARDED_PARAMS = ["status", "q", "segment", "sort"] as const;

/**
 * GET /api/studio/users/export?status=&q=&segment=&sort= — the Studio user list as a
 * CSV download (backend `studio/users/export/`), with the same filters as the
 * list. Staff only. The file is streamed through, not buffered, so a large
 * user base does not sit in memory here.
 *
 * Exports need step-up re-authentication (RBAC Phase 2): the browser's
 * `X-Reauth-Token` is forwarded, and the backend's 401/403 answers (with their
 * `code`, e.g. `reauth_required`) pass back so the client can ask the person to
 * confirm and retry.
 */
export async function GET(request: Request) {
  const session = await guardStaff();
  if (isGuardFailure(session)) return session;

  const incoming = new URL(request.url).searchParams;
  const params = new URLSearchParams();
  for (const key of FORWARDED_PARAMS) {
    const value = incoming.get(key)?.trim();
    if (value) params.set(key, value.slice(0, 120));
  }
  const query = params.toString();

  const headers: Record<string, string> = { Authorization: `Bearer ${session.token}` };
  const reauthToken = request.headers.get("x-reauth-token")?.trim();
  if (reauthToken) headers["X-Reauth-Token"] = reauthToken.slice(0, 2048);

  let upstream: Response;
  try {
    upstream = await fetch(`${API_BASE_URL}/api/mls/studio/users/export/${query ? `?${query}` : ""}`, {
      headers,
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ error: "Could not reach the server." }, { status: 502 });
  }
  // Refusals keep their status, words and code (reauth_required, mfa_required).
  if (upstream.status === 401 || upstream.status === 403) {
    const payload: unknown = await upstream.json().catch(() => null);
    const detail = errorDetail(payload, upstream.status === 401 ? "Your session expired. Sign in again." : "You can't export users.");
    return NextResponse.json(
      { error: detail, detail, code: apiErrorCode(payload) },
      { status: upstream.status, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  if (!upstream.ok || !upstream.body) {
    return NextResponse.json(
      { error: upstream.status === 404 ? "Export isn't available on the server yet." : "Could not export users." },
      { status: upstream.status === 404 ? 404 : 502 },
    );
  }

  return new Response(upstream.body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition":
        upstream.headers.get("Content-Disposition") ?? 'attachment; filename="homeatlas-users.csv"',
      "Cache-Control": "private, no-store",
    },
  });
}
