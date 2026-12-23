import { NextResponse } from "next/server";
import { submitFeedback } from "@/lib/api/homeForms";
import { requireAccessToken } from "@/lib/auth/session";
import { validateEmail } from "@/lib/utils/validation";
import { clientIp, fail, homeErrorJson, readJsonObject } from "../_forms";

const MAX_FEEDBACK_LENGTH = 5000;

/**
 * POST /api/home/feedback — proxies `POST /api/home/feedback/`.
 * Open to guests; a signed-in visitor's token is attached so the feedback is
 * linked to their account.
 */
export async function POST(request: Request) {
  const body = await readJsonObject(request);
  if (!body) return fail("Invalid request.", 400);

  const message = typeof body.message === "string" ? body.message.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  if (message.length < 5) {
    const error = "Please tell us a little more.";
    return NextResponse.json({ error, fieldErrors: { message: error } }, { status: 400 });
  }
  if (message.length > MAX_FEEDBACK_LENGTH) {
    const error = `Please keep it under ${MAX_FEEDBACK_LENGTH.toLocaleString("en-CA")} characters.`;
    return NextResponse.json({ error, fieldErrors: { message: error } }, { status: 400 });
  }
  const emailError = email ? validateEmail(email) : null;
  if (emailError) {
    return NextResponse.json({ error: emailError, fieldErrors: { email: emailError } }, { status: 400 });
  }

  const token = await requireAccessToken();
  try {
    const result = await submitFeedback(
      {
        message,
        email,
        pageUrl: typeof body.pageUrl === "string" ? body.pageUrl.slice(0, 500) : "",
        website: typeof body.website === "string" ? body.website : "",
      },
      { token, clientIp: clientIp(request) },
    );
    return NextResponse.json(result ?? { received: true }, { status: 201 });
  } catch (error) {
    return homeErrorJson(error, "We couldn't send your feedback. Please try again.");
  }
}
