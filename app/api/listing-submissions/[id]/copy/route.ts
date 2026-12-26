import { NextResponse } from "next/server";
import { copySubmissionToDraft } from "@/lib/api/listingSubmissions";
import { invalidId, parseId, submissionError, tokenOr401 } from "../../_shared";

/**
 * POST /api/listing-submissions/<id>/copy: start a new draft from a rejected
 * or withdrawn listing. Returns the new draft (with copies of the files).
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const token = await tokenOr401();
  if (token instanceof NextResponse) return token;
  const id = parseId((await params).id);
  if (!id) return invalidId();

  try {
    return NextResponse.json(await copySubmissionToDraft(token, id), { status: 201 });
  } catch (error) {
    return submissionError(error, "Could not copy this listing to a new draft.");
  }
}
