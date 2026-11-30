"use client";

import dynamic from "next/dynamic";
import { MapSearchSkeleton } from "@/components/map/MapSearchSkeleton";

/**
 * Client wrapper for the map.
 *
 * Leaflet reads `window` at import time, so it cannot be server-rendered.
 * Next 16 only permits `ssr: false` inside a Client Component, hence this shim.
 */
const MapSearch = dynamic(
  () => import("@/components/map/MapSearch").then((mod) => mod.MapSearch),
  {
    ssr: false,
    loading: () => <MapSearchSkeleton label="Loading map" />,
  },
);

export function MapSearchClient() {
  return <MapSearch />;
}
