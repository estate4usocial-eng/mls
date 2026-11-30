"use client";

import dynamic from "next/dynamic";
import { MapSearchSkeleton } from "@/components/map/MapSearchSkeleton";
import { getPreconProjects, type PreconProject } from "@/lib/api/preconstruction";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";

/** Leaflet reads `window` at import, and `ssr: false` needs a Client Component. */
const PreconMapSearch = dynamic(
  () => import("@/components/map/PreconMapSearch").then((mod) => mod.PreconMapSearch),
  {
    ssr: false,
    loading: () => <MapSearchSkeleton label="Loading map" />,
  },
);

/**
 * Preconstruction map. Projects load in the browser via `/api/mls/…` so Network
 * shows JSON before the Leaflet map mounts.
 */
type PreconMapPayload = {
  items: PreconProject[];
  total: number;
  hasSearchHistory: boolean;
  cities: string[];
};

export function PreconMapSearchClient() {
  const empty: PreconMapPayload = {
    items: [],
    total: 0,
    hasSearchHistory: false,
    cities: [],
  };
  const { data, isPending } = useMlsQuery<PreconMapPayload>(
    ["precon", "map"],
    () => getPreconProjects({ limit: 100 }).catch(() => empty),
    empty,
  );

  const items = data?.items ?? [];
  if (isPending && items.length === 0) {
    return <MapSearchSkeleton label="Loading projects" />;
  }

  return <PreconMapSearch projects={items} />;
}
