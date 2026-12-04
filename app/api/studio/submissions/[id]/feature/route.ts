import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { errorResponse, guardStaff, isGuardFailure } from "@/app/api/studio/_guard";
import { revalidateAssignmentPages } from "@/app/api/studio/precon/_revalidate";
import { featureSubmission } from "@/lib/api/studioAdmin";

/** PATCH /api/studio/submissions/<id>/feature: pin (or unpin) an assignment on the homepage. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await guardStaff();
  if (isGuardFailure(session)) return session;
  const id = Number.parseInt((await params).id, 10);
  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid submission." }, { status: 400 });
  }

  let body: { is_featured?: unknown; featured_order?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const isFeatured = body.is_featured === true;
  const featuredOrder =
    typeof body.featured_order === "number" && Number.isInteger(body.featured_order)
      ? body.featured_order
      : null;
  try {
    const submission = await featureSubmission(session.token, id, { isFeatured, featuredOrder });
    revalidateAssignmentPages();
    revalidatePath("/");
    return NextResponse.json({ submission });
  } catch (error) {
    return errorResponse(error, "Could not update the homepage pin.");
  }
}
