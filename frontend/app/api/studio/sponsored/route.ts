import { NextResponse } from "next/server";
import { guardStaff, isGuardFailure } from "@/app/api/studio/_guard";
import { revalidateSite, siteError } from "@/app/api/studio/site/_shared";
import { apiFetch } from "@/lib/api/client";
import { revalidatePath } from "next/cache";

/** GET /api/studio/sponsored — the rules plus a preview of what they select. */
export async function GET() {
  const session = await guardStaff();
  if (isGuardFailure(session)) return session;
  try {
    return NextResponse.json(await apiFetch("/api/home/studio/sponsored/", { token: session.token }));
  } catch (error) {
    return siteError(error, "Could not load sponsored listings.");
  }
}

/** PUT /api/studio/sponsored — save the rules; answers with the new preview. */
export async function PUT(request: Request) {
  const session = await guardStaff();
  if (isGuardFailure(session)) return session;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  try {
    const result = await apiFetch("/api/home/studio/sponsored/", { token: session.token, method: "PUT", body });
    revalidateSite();
    revalidatePath("/sponsored-listings");
    return NextResponse.json(result);
  } catch (error) {
    return siteError(error, "Could not save sponsored listings.");
  }
}
