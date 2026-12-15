"use client";

import { useEffect, useMemo, useRef } from "react";
import type { FeatureCollection } from "geojson";
import L from "leaflet";
import { useQuery } from "@tanstack/react-query";
import { GeoJSON, useMap } from "react-leaflet";
import { loadBoundaries } from "@/lib/map/boundaries";

const OUTLINE = {
  color: "#1b2e4b",
  weight: 2.5,
  dashArray: "6 5",
  fillColor: "#1b2e4b",
  fillOpacity: 0.06,
} as const;

/**
 * The searched city's or area's outline, so it's clear where the map is
 * searching. `frame` fits the view to it once per new outline (off when the
 * search was a street address: the map stays on the address).
 */
export function AreaBoundary({ cities, frame }: { cities: readonly string[]; frame: boolean }) {
  const map = useMap();
  const key = cities.map((city) => city.toLowerCase()).join("|");
  const { data } = useQuery({
    queryKey: ["map", "boundary", cities],
    queryFn: () => loadBoundaries(cities),
    enabled: cities.length > 0,
    staleTime: Infinity,
  });
  const collection = useMemo(
    () => (data?.length ? { type: "FeatureCollection" as const, features: data } : null),
    [data],
  );

  // Frame each new outline once; later pans and zooms are the user's.
  const framed = useRef<string | null>(null);
  useEffect(() => {
    if (!collection || !frame || framed.current === key) return;
    const bounds = L.geoJSON(collection as FeatureCollection).getBounds();
    if (!bounds.isValid()) return;
    framed.current = key;
    map.fitBounds(bounds, { padding: [32, 32], maxZoom: 14 });
  }, [collection, frame, key, map]);

  if (!collection) return null;
  return (
    <GeoJSON
      key={key}
      data={collection as FeatureCollection}
      style={() => OUTLINE}
      interactive={false}
    />
  );
}
