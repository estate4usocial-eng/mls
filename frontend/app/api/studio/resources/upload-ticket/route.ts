import { NextResponse } from "next/server";
import { errorResponse, guardStaff, isGuardFailure } from "@/app/api/studio/_guard";
import { API_BASE_URL, apiFetch } from "@/lib/api/client";

/**
 * POST /api/studio/resources/upload-ticket: where Studio sends a resource file
 * straight from the browser.
 *
 * A request through this site can carry only about 4.5 MB (Vercel's limit), so
 * bigger guides go directly to the backend. The browser holds no API token:
 * this asks the backend, as the signed-in staff member, for a ticket valid for
 * one kind of upload and a few minutes, and returns the address with it.
 */
export async function POST() {
  const session = await guardStaff();
  if (isGuardFailure(session)) return session;
  try {
    const { ticket } = await apiFetch<{ ticket: string }>("/api/home/studio/resources/upload-ticket/", {
      method: "POST",
      token: session.token,
    });
    const uploadUrl = `${API_BASE_URL}/api/home/studio/resources/upload/?ticket=${encodeURIComponent(ticket)}`;
    return NextResponse.json({ uploadUrl }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error, "Could not start the upload.");
  }
}
