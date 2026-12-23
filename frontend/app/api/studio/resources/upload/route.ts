import { NextResponse } from "next/server";
import { errorResponse, guardStaff, isGuardFailure } from "@/app/api/studio/_guard";
import { apiFetch } from "@/lib/api/client";
import { RESOURCE_FILE_EXTENSIONS, RESOURCE_MAX_BYTES } from "@/lib/api/resources";

/** POST /api/studio/resources/upload — a guide file (PDF, Word, Excel, …) for Resources & Guides. */
export async function POST(request: Request) {
  const session = await guardStaff();
  if (isGuardFailure(session)) return session;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid upload." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file was selected." }, { status: 400 });
  }
  if (file.size > RESOURCE_MAX_BYTES) {
    return NextResponse.json({ error: "Files must be 25 MB or smaller." }, { status: 400 });
  }
  const extension = file.name.toLowerCase().match(/\.[a-z0-9]+$/)?.[0] ?? "";
  if (!RESOURCE_FILE_EXTENSIONS.includes(extension)) {
    return NextResponse.json({ error: "Upload a PDF, Word, Excel, PowerPoint, CSV or image file." }, { status: 400 });
  }

  const forwarded = new FormData();
  forwarded.append("file", file, file.name);
  try {
    const stored = await apiFetch<{ url: string; name: string; size: number }>("/api/home/studio/resources/upload/", {
      method: "POST",
      token: session.token,
      body: forwarded,
      timeoutMs: 120_000,
    });
    return NextResponse.json(stored, { status: 201 });
  } catch (error) {
    return errorResponse(error, "Could not upload that file.");
  }
}
