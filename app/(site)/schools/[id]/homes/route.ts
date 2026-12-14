import { NextResponse } from "next/server";
import { fetchSchoolBoundary } from "@/lib/api/schoolBoundaries";
import { DEFAULT_SCHOOL_RADIUS_KM, homesNearSchoolHref } from "@/lib/api/schools";
import { MAX_SCHOOL_POLYGON_POINTS, serializePolygonParam } from "@/lib/map/polygon";

export const runtime = "nodejs";

/**
 * GET /schools/<ministryId>/homes?lat=&lng=&name=&km=
 *
 * "Homes for this school": opens the map on the board's attendance area when
 * the board publishes one, otherwise on a km circle around the school pin.
 * A redirect keeps server-rendered school cards free of polygon payloads.
 */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const name = (searchParams.get("name") ?? "").trim().slice(0, 120);
  const lat = Number(searchParams.get("lat"));
  const lng = Number(searchParams.get("lng"));
  const kmRaw = Number(searchParams.get("km") ?? DEFAULT_SCHOOL_RADIUS_KM);
  const km = Number.isFinite(kmRaw) ? Math.min(10, Math.max(1, Math.round(kmRaw))) : DEFAULT_SCHOOL_RADIUS_KM;

  const boundary = await fetchSchoolBoundary(id).catch(() => null);
  let location = "/map-search";
  if (boundary) {
    const params = new URLSearchParams();
    const poly = serializePolygonParam(boundary.ring, MAX_SCHOOL_POLYGON_POINTS);
    if (poly) {
      params.set("poly", poly);
      params.set("school", (name || boundary.schoolName || "School").slice(0, 120));
      params.set("schoolBoundary", "1");
      location = `/map-search?${params}`;
    }
  } else if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
    location = homesNearSchoolHref(lat, lng, { km, name: name || undefined });
  }

  // Absolute target on the host the visitor used (Next resolves request.url
  // from the Host header). A bare relative Location is not followed by Next.
  const response = NextResponse.redirect(new URL(location, request.url), 307);
  response.headers.set("Cache-Control", "public, s-maxage=3600");
  return response;
}
