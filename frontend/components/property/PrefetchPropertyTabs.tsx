"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import {
  climateQuery,
  comparablesQuery,
  engagementQuery,
  schoolsQuery,
  zonedSchoolsQuery,
  similarQuery,
  snapshotsQuery,
} from "@/lib/queries/propertyDetail";
import type { PropertyDetail } from "@/lib/types/domain";

/**
 * Starts every tab's data as soon as the page has painted, so Listing
 * History, Comparables and Schools are ready (or nearly) when opened instead
 * of starting their requests on the click. Same keys as the panels, so
 * nothing is fetched twice.
 */
export function PrefetchPropertyTabs({ property }: { property: PropertyDetail }) {
  const client = useQueryClient();
  const { user } = useAuth();
  const viewer = user?.id ?? "anon";

  useEffect(() => {
    const run = () => {
      const hasLocation = property.latitude !== null && property.longitude !== null;
      void client.prefetchQuery(engagementQuery(property.id));
      void client.prefetchQuery(similarQuery(property, client));
      void client.prefetchQuery(snapshotsQuery(property.id));
      void client.prefetchQuery(comparablesQuery(property, viewer, client));
      if (hasLocation) {
        void client.prefetchQuery(climateQuery(property.latitude ?? 0, property.longitude ?? 0));
        void client.prefetchQuery(schoolsQuery(property.latitude ?? 0, property.longitude ?? 0));
        void client.prefetchQuery(zonedSchoolsQuery(property.latitude ?? 0, property.longitude ?? 0));
      }
    };
    // Let the page's own first requests go out first.
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(run, { timeout: 1200 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = window.setTimeout(run, 300);
    return () => window.clearTimeout(timer);
  }, [client, property, viewer]);

  return null;
}
