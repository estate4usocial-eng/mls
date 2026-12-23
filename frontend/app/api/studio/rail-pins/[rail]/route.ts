import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { guardStaff, isGuardFailure } from "@/app/api/studio/_guard";
import { revalidateSite, siteError } from "@/app/api/studio/site/_shared";
import { apiFetch } from "@/lib/api/client";
import { isPinRail } from "@/lib/studio/rails";

type Params = { params: Promise<{ rail: string }> };

/** GET /api/studio/rail-pins/<rail>?q= — pinned cards plus search candidates. */
export async function GET(request: Request, { params }: Params) {
  const session = await guardStaff();
  if (isGuardFailure(session)) return session;
  const { rail } = await params;
  if (!isPinRail(rail)) return NextResponse.json({ error: "Unknown rail." }, { status: 404 });
  const query = new URL(request.url).searchParams.get("q")?.slice(0, 120) ?? "";
  try {
    const body = await apiFetch(`/api/mls/studio/rail-pins/${rail}/`, { token: session.token, params: { q: query } });
    return NextResponse.json(body);
  } catch (error) {
    return siteError(error, "Could not load that rail.");
  }
}

/** PATCH /api/studio/rail-pins/<rail> — {key, pinned, order}: pin, reorder, or unpin. */
export async function PATCH(request: Request, { params }: Params) {
  const session = await guardStaff();
  if (isGuardFailure(session)) return session;
  const { rail } = await params;
  if (!isPinRail(rail)) return NextResponse.json({ error: "Unknown rail." }, { status: 404 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  try {
    const row = await apiFetch(`/api/mls/studio/rail-pins/${rail}/`, { token: session.token, method: "PATCH", body });
    revalidateSite();
    if (rail === "sponsored") revalidatePath("/sponsored-listings");
    return NextResponse.json(row);
  } catch (error) {
    return siteError(error, "Could not update that rail.");
  }
}
