import { NextResponse } from "next/server";
import { errorResponse, guardStaff, isGuardFailure } from "@/app/api/studio/_guard";
import { copyPreconSourceFiles } from "@/lib/api/preconSource";

const MAX_FILES = 40;
// Large floor-plan PDFs take a while to copy; the editor sends one file at a time.
export const maxDuration = 180;

/** POST /api/studio/precon/source/copy {urls} — copy website files into our storage → {files, skipped}. */
export async function POST(request: Request) {
  const session = await guardStaff();
  if (isGuardFailure(session)) return session;
  let urls: unknown;
  try {
    urls = ((await request.json()) as { urls?: unknown }).urls;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (!Array.isArray(urls) || urls.length === 0 || urls.length > MAX_FILES || !urls.every((u) => typeof u === "string")) {
    return NextResponse.json({ error: `Send between 1 and ${MAX_FILES} file links.` }, { status: 400 });
  }
  try {
    return NextResponse.json(await copyPreconSourceFiles(session.token, urls));
  } catch (error) {
    return errorResponse(error, "Could not copy the files from the website.");
  }
}
