import { NextResponse } from "next/server";
import { guardStaff, isGuardFailure } from "@/app/api/studio/_guard";
import { API_BASE_URL } from "@/lib/api/client";

const FORWARDED_PARAMS = ["q", "segment", "sort"] as const;

/**
 * GET /api/studio/users/export?q=&segment=&sort= — the Studio user list as a
 * CSV download (backend `studio/users/export/`), with the same filters as the
 * list. Staff only. The file is streamed through, not buffered, so a large
 * user base does not sit in memory here.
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

  let upstream: Response;
  try {
    upstream = await fetch(`${API_BASE_URL}/api/mls/studio/users/export/${query ? `?${query}` : ""}`, {
      headers: { Authorization: `Bearer ${session.token}` },
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ error: "Could not reach the server." }, { status: 502 });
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
