"use client";

import { useState } from "react";
import { StudioButton } from "@/components/studio/StudioButton";
import type { GeocodeResult } from "@/lib/api/geo";
import { geocodeCandidates, isInOntarioArea } from "@/lib/precon/geocode";

/**
 * "Find pin from address" for Studio editors, plus a warning when the typed
 * coordinates can't put the listing on Map Search (missing, or outside
 * Ontario).
 */
export function PinFinder({
  address,
  city,
  latitude,
  longitude,
  onFound,
}: {
  address: string;
  city: string;
  latitude: string;
  longitude: string;
  onFound: (latitude: string, longitude: string) => void;
}) {
  const [locating, setLocating] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const lat = Number.parseFloat(latitude);
  const lng = Number.parseFloat(longitude);
  const missing = !Number.isFinite(lat) || !Number.isFinite(lng);
  const outside = !missing && !isInOntarioArea(lat, lng);

  const find = async () => {
    const queries = geocodeCandidates(address, city);
    if (queries.length === 0) {
      setNote({ tone: "error", text: "Add an address or city first." });
      return;
    }
    setLocating(true);
    setNote(null);
    try {
      for (const [i, q] of queries.entries()) {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
        const results = res.ok ? ((await res.json()) as GeocodeResult[]) : [];
        const hit = results.find((r) => isInOntarioArea(r.latitude, r.longitude));
        if (!hit) continue;
        onFound(hit.latitude.toFixed(6), hit.longitude.toFixed(6));
        const place = hit.label.split(",").slice(0, 3).join(",");
        const approx = i > 0 ? " Approximate (nearest street match)." : "";
        setNote({ tone: "ok", text: `Pin set from “${place}”.${approx} Save to apply.` });
        return;
      }
      setNote({ tone: "error", text: "Couldn't find this address. Check the spelling or add the city." });
    } catch {
      setNote({ tone: "error", text: "Address lookup failed. Try again in a moment." });
    } finally {
      setLocating(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <StudioButton type="button" variant="secondary" onClick={() => void find()} loading={locating}>
        Find pin from address
      </StudioButton>
      {note ? (
        <p className={note.tone === "ok" ? "text-caption text-positive" : "text-caption text-negative"}>
          {note.text}
        </p>
      ) : outside ? (
        <p className="text-caption text-negative">
          These coordinates are outside Ontario ({lat.toFixed(4)}, {lng.toFixed(4)}), so this won&apos;t show on
          the map. Use “Find pin from address”.
        </p>
      ) : missing ? (
        <p className="text-caption text-ink-muted">Without coordinates this can&apos;t appear in Map Search.</p>
      ) : null}
    </div>
  );
}
