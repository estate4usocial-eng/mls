import { NextResponse } from "next/server";
import { errorResponse, guardStaff, isGuardFailure } from "@/app/api/studio/_guard";
import { revalidateAssignmentPages } from "@/app/api/studio/precon/_revalidate";
import { ApiError } from "@/lib/api/client";
import { deleteSubmission, updateSubmission, type SubmissionEditInput } from "@/lib/api/studioAdmin";

/** DRF `{field: ["msg"]}` → `{field: "msg"}` for the edit form. */
function flattenFieldErrors(payload: unknown): Record<string, string> {
  if (!payload || typeof payload !== "object") return {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
    if (key === "detail" || key === "error") continue;
    const first = Array.isArray(value) ? value[0] : value;
    if (typeof first === "string") out[key] = first;
  }
  return out;
}

/** PATCH /api/studio/submissions/<id>: staff corrections to the submitted details. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await guardStaff();
  if (isGuardFailure(session)) return session;
  const id = Number.parseInt((await params).id, 10);
  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid submission." }, { status: 400 });
  }

  let body: SubmissionEditInput;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  try {
    const submission = await updateSubmission(session.token, id, body);
    // An approved assignment is live: its public page and rails show the edit.
    revalidateAssignmentPages();
    return NextResponse.json({ submission });
  } catch (error) {
    if (error instanceof ApiError) {
      const fieldErrors = flattenFieldErrors(error.payload);
      return NextResponse.json(
        {
          error: Object.keys(fieldErrors).length ? "Check the highlighted fields." : error.message,
          fieldErrors,
        },
        { status: error.status || 500 },
      );
    }
    return NextResponse.json({ error: "Could not save those changes." }, { status: 500 });
  }
}

/** DELETE /api/studio/submissions/<id> — permanently remove the listing/assignment. */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await guardStaff();
  if (isGuardFailure(session)) return session;
  const id = Number.parseInt((await params).id, 10);
  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid submission." }, { status: 400 });
  }

  try {
    await deleteSubmission(session.token, id);
    revalidateAssignmentPages();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "Could not delete this submission.");
  }
}
