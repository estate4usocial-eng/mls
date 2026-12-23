import { NextResponse } from "next/server";
import { cancelWithdrawalRequest } from "@/lib/api/listingSubmissions";
import { invalidId, parseId, submissionError, tokenOr401 } from "../../../_shared";

/**
 * POST /api/listing-submissions/<id>/withdraw/cancel: the owner takes back a
 * withdrawal request our team hasn't acted on yet.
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
    return NextResponse.json(await cancelWithdrawalRequest(token, id));
  } catch (error) {
    return submissionError(error, "Could not cancel your withdrawal request.");
  }
}
