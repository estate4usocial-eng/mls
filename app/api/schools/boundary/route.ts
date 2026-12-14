import { NextResponse } from "next/server";
import { fetchSchoolBoundary } from "@/lib/api/schoolBoundaries";
import { schoolSearchArea } from "@/lib/api/schools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/schools/boundary?id=&lat=&lng=&name=&km=&program=
 * The board's published catchment for Ministry school `id`; otherwise a
 * radius circle around the pin.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const lat = Number(searchParams.get("lat"));
  const lng = Number(searchParams.get("lng"));
  const name = (searchParams.get("name") ?? "").trim().slice(0, 160);
  const schoolId = (searchParams.get("id") ?? "").trim().slice(0, 32);
  const program = (searchParams.get("program") ?? "").trim().slice(0, 60);
  const kmRaw = Number(searchParams.get("km") ?? "2");
  const km = Number.isFinite(kmRaw) ? Math.min(10, Math.max(1, kmRaw)) : 2;

  const boundary = schoolId
    ? await fetchSchoolBoundary(schoolId, { program: program || undefined }).catch(() => null)
    : null;

  if (boundary) {
    return NextResponse.json(
      {
        mode: "boundary" as const,
        source: boundary.source,
        schoolName: boundary.schoolName || name || null,
        program: boundary.program,
        ring: boundary.ring,
      },
      {
        headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" },
      },
    );
  }

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return NextResponse.json({ error: "lat and lng are required." }, { status: 400 });
  }

  return NextResponse.json(
    {
      mode: "radius" as const,
      source: "proximity",
      schoolName: name || null,
      ring: schoolSearchArea(lat, lng, km),
      km,
    },
    {
      headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
    },
  );
}
