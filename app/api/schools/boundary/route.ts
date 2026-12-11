import { NextResponse } from "next/server";
import { fetchSchoolBoundary } from "@/lib/api/schoolBoundaries";
import { schoolSearchArea } from "@/lib/api/schools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/schools/boundary?lat=&lng=&name=&board=&id=
 * Returns a catchment ring when a board GIS layer matches; otherwise a radius circle.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const lat = Number(searchParams.get("lat"));
  const lng = Number(searchParams.get("lng"));
  const name = (searchParams.get("name") ?? "").trim().slice(0, 160);
  const board = (searchParams.get("board") ?? "").trim().slice(0, 120);
  const ministryId = (searchParams.get("id") ?? "").trim().slice(0, 32);
  const kmRaw = Number(searchParams.get("km") ?? "2");
  const km = Number.isFinite(kmRaw) ? Math.min(10, Math.max(1, kmRaw)) : 2;

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return NextResponse.json({ error: "lat and lng are required." }, { status: 400 });
  }

  const boundary = await fetchSchoolBoundary({
    name: name || "School",
    latitude: lat,
    longitude: lng,
    board,
    ministryId: ministryId || undefined,
  }).catch(() => null);

  if (boundary) {
    return NextResponse.json(
      {
        mode: "boundary" as const,
        source: boundary.source,
        schoolName: boundary.schoolName,
        ring: boundary.ring,
      },
      {
        headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" },
      },
    );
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
