import { NextResponse } from "next/server";
import { deleteSubmissionMedia } from "@/lib/api/listingSubmissions";
import { invalidId, parseId, submissionError, tokenOr401 } from "../../../_shared";

/**
 * DELETE /api/listing-submissions/<id>/media/<mediaId>: the owner removes a
 * file they uploaded (draft or needs changes only). The backend deletes the
 * stored file too; at least one photo is still required at submit.
 */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; mediaId: string }> },
) {
  const token = await tokenOr401();
  if (token instanceof NextResponse) return token;
  const raw = await params;
  const id = parseId(raw.id);
  const mediaId = parseId(raw.mediaId);
  if (!id || !mediaId) return invalidId();

  try {
    await deleteSubmissionMedia(token, id, mediaId);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return submissionError(error, "Could not remove that file.");
  }
}
