import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { errorResponse, guard, isGuardFailure } from "@/app/api/studio/_guard";
import { BLOG_CATEGORIES_TAG } from "@/lib/api/blog";
import { ApiError } from "@/lib/api/client";
import { deleteCategory, updateCategory } from "@/lib/api/studio";

type RouteContext = { params: Promise<{ slug: string }> };

/** DRF's {"name": ["Another category already has this name."]} as one line. */
function fieldMessage(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.status !== 400) return null;
  const payload = (error.payload ?? {}) as Record<string, unknown>;
  for (const key of ["name", "slug"]) {
    const value = payload[key];
    if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  }
  return null;
}

/** The blog index, every post page and the homepage show category names. */
function refreshBlog() {
  revalidateTag(BLOG_CATEGORIES_TAG, { expire: 0 });
  revalidatePath("/blog");
  revalidatePath("/blog/[slug]", "page");
  revalidatePath("/");
}

/** PATCH /api/studio/categories/:slug — rename (the slug follows the name). */
export async function PATCH(request: Request, context: RouteContext) {
  const session = await guard();
  if (isGuardFailure(session)) return session;
  const { slug } = await context.params;

  let body: { name?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const name = (body.name ?? "").trim();
  if (!name) {
    return NextResponse.json({ error: "A category name is required." }, { status: 400 });
  }

  try {
    const category = await updateCategory(session.token, slug, { name });
    refreshBlog();
    return NextResponse.json({ category });
  } catch (error) {
    const message = fieldMessage(error);
    if (message) return NextResponse.json({ error: message }, { status: 400 });
    return errorResponse(error, "Could not rename that category.");
  }
}

/** DELETE /api/studio/categories/:slug — its posts stay, uncategorized. */
export async function DELETE(_request: Request, context: RouteContext) {
  const session = await guard();
  if (isGuardFailure(session)) return session;
  const { slug } = await context.params;
  try {
    await deleteCategory(session.token, slug);
    refreshBlog();
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return errorResponse(error, "Could not delete that category.");
  }
}
