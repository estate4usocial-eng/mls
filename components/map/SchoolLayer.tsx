"use client";

import L from "leaflet";
import { useState, type ReactNode } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CircleMarker, Polygon, Popup, useMap, useMapEvents } from "react-leaflet";
import type { CatchmentArea, MapBounds, SchoolPin } from "@/lib/api/schoolBoundaries";
import type { LatLngPoint } from "@/lib/map/polygon";
import {
  SCHOOL_CATCHMENTS_MIN_ZOOM,
  SCHOOL_NO_CATCHMENT_COLOR,
  SCHOOL_PINS_MIN_ZOOM,
  schoolLevelColor,
} from "@/lib/map/schoolStyles";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import {
  catchmentsQuery,
  schoolDetailQuery,
  schoolPinsQuery,
  snapBounds,
} from "@/lib/queries/schools";
import { cn } from "@/lib/utils/cn";

type Level = "elementary" | "secondary";

type View = { bounds: MapBounds; zoom: number };

type Selection =
  | { kind: "school"; pin: SchoolPin }
  | { kind: "catchment"; area: CatchmentArea; at: [number, number] };

function viewOf(map: L.Map): View {
  const box = map.getBounds();
  return {
    bounds: snapBounds({
      south: box.getSouth(),
      west: box.getWest(),
      north: box.getNorth(),
      east: box.getEast(),
    }),
    zoom: map.getZoom(),
  };
}

function sameView(a: View, b: View) {
  return (
    a.zoom === b.zoom &&
    a.bounds.south === b.bounds.south &&
    a.bounds.west === b.bounds.west &&
    a.bounds.north === b.bounds.north &&
    a.bounds.east === b.bounds.east
  );
}

const VERIFICATION_LABELS: Record<string, string> = {
  verified: "Verified",
  automated: "Automated checks passed",
  unverified: "Not yet verified",
  stale: "May be out of date",
  failed: "Last refresh failed",
};

function shortDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-CA", { year: "numeric", month: "short", day: "numeric" });
}

function largestRing(rings: LatLngPoint[][]): LatLngPoint[] {
  return rings.reduce((best, ring) => (ring.length > best.length ? ring : best), rings[0] ?? []);
}

/** Keeps clicks and scrolls on overlay chrome from reaching the map. */
function stopMapEvents(element: HTMLElement | null) {
  if (!element) return;
  L.DomEvent.disableClickPropagation(element);
  L.DomEvent.disableScrollPropagation(element);
}

/**
 * School pins and official catchment polygons for the map search.
 *
 * Mount inside <MapContainer>. Pins come from the Ministry school list; shaded
 * areas only from boards' official catchment data. A board without official
 * data draws nothing, and its schools say so; nothing is inferred from distance.
 */
export function SchoolLayer({
  interactive = true,
  bottomInset = 0,
  onSearchCatchment,
}: {
  interactive?: boolean;
  /** Pixels covered by the mobile results sheet. */
  bottomInset?: number;
  onSearchCatchment?: (ring: LatLngPoint[], label: string) => void;
}) {
  const map = useMap();
  const [view, setView] = useState<View>(() => viewOf(map));
  const [level, setLevel] = useState<Level>("elementary");
  const [selected, setSelected] = useState<Selection | null>(null);
  useMapEvents({
    moveend: () => {
      const next = viewOf(map);
      setView((current) => (sameView(current, next) ? current : next));
    },
  });
  const settled = useDebouncedValue(view, 300);

  const showPins = view.zoom >= SCHOOL_PINS_MIN_ZOOM;
  const showAreas = view.zoom >= SCHOOL_CATCHMENTS_MIN_ZOOM;

  const pins = useQuery({
    ...schoolPinsQuery(settled.bounds),
    enabled: settled.zoom >= SCHOOL_PINS_MIN_ZOOM,
    placeholderData: keepPreviousData,
  });
  const areas = useQuery({
    ...catchmentsQuery(settled.bounds),
    enabled: settled.zoom >= SCHOOL_CATCHMENTS_MIN_ZOOM,
    placeholderData: keepPreviousData,
  });

  const levelName = level === "secondary" ? "Secondary" : "Elementary";
  const visiblePins = showPins
    ? (pins.data?.schools ?? []).filter((pin) => pin.level === levelName)
    : [];
  const visibleAreas = showAreas
    ? (areas.data?.catchments ?? []).filter((area) => area.level === levelName)
    : [];

  const status = !showPins
    ? "Zoom in to see schools"
    : pins.isFetching || areas.isFetching
      ? "Loading schools…"
      : !showAreas
        ? "Zoom in further for catchment areas"
        : visibleAreas.length === 0
          ? "No official catchments published here"
          : `${visibleAreas.length} official catchment${visibleAreas.length === 1 ? "" : "s"}`;

  return (
    <>
      {visibleAreas.map((area) => {
        const color = schoolLevelColor(area.level);
        const active = selected?.kind === "catchment" && selected.area.id === area.id;
        return (
          <Polygon
            key={`catchment-${area.id}`}
            positions={area.rings.map((ring) => ring.map((p) => [p.lat, p.lng] as [number, number]))}
            interactive={interactive}
            pathOptions={{
              color,
              weight: active ? 2.5 : 1.25,
              opacity: 0.85,
              fillColor: color,
              fillOpacity: active ? 0.22 : 0.07,
              dashArray: area.program ? "5 4" : undefined,
              bubblingMouseEvents: false,
            }}
            eventHandlers={{
              click: (event) =>
                setSelected({ kind: "catchment", area, at: [event.latlng.lat, event.latlng.lng] }),
            }}
          />
        );
      })}

      {visiblePins.map((pin) => {
        const official = pin.catchmentCoverage === "available";
        const color = official ? schoolLevelColor(pin.level) : SCHOOL_NO_CATCHMENT_COLOR;
        return (
          <CircleMarker
            key={`school-${pin.id}`}
            center={[pin.latitude, pin.longitude]}
            radius={6}
            interactive={interactive}
            pathOptions={{
              color: "#ffffff",
              weight: 2,
              fillColor: color,
              fillOpacity: 1,
              bubblingMouseEvents: false,
            }}
            eventHandlers={{ click: () => setSelected({ kind: "school", pin }) }}
          />
        );
      })}

      {selected && (
        <Popup
          key={selected.kind === "school" ? `p-${selected.pin.id}` : `c-${selected.area.id}`}
          position={
            selected.kind === "school"
              ? [selected.pin.latitude, selected.pin.longitude]
              : selected.at
          }
          eventHandlers={{ remove: () => setSelected(null) }}
          maxWidth={300}
          minWidth={240}
        >
          {selected.kind === "school" ? (
            <SchoolDetails pin={selected.pin} />
          ) : (
            <CatchmentDetails
              area={selected.area}
              onSearch={
                onSearchCatchment
                  ? () => {
                      onSearchCatchment(largestRing(selected.area.rings), selected.area.name);
                      map.closePopup();
                    }
                  : undefined
              }
            />
          )}
        </Popup>
      )}

      <div
        ref={stopMapEvents}
        className="absolute left-3 z-[1000] flex items-center gap-2 rounded-control border border-line bg-surface px-1.5 py-1 shadow-card"
        style={{ bottom: bottomInset + 12 }}
      >
        <div className="flex rounded-lg bg-surface-alt p-0.5" role="group" aria-label="School level">
          {(["elementary", "secondary"] as const).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={level === id}
              onClick={() => {
                setLevel(id);
                setSelected(null);
              }}
              className={cn(
                "rounded-md px-2 py-1 text-[11px] font-semibold capitalize transition-colors",
                level === id ? "bg-surface text-navy shadow-card" : "text-ink-muted hover:text-ink",
              )}
            >
              {id}
            </button>
          ))}
        </div>
        <span className="pr-1.5 text-[11px] text-ink-muted" aria-live="polite">
          {status}
        </span>
      </div>
    </>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-2 text-[12px] leading-snug">
      <dt className="w-20 shrink-0 text-ink-muted">{label}</dt>
      <dd className="min-w-0 text-ink">{children}</dd>
    </div>
  );
}

function SchoolDetails({ pin }: { pin: SchoolPin }) {
  const detail = useQuery(schoolDetailQuery(pin.id));
  const school = detail.data;
  const catchments = school?.catchments ?? [];
  const official = pin.catchmentCoverage === "available" && (pin.hasBoundary || catchments.length > 0);
  return (
    <div className="space-y-2">
      <div>
        <p className="text-[13px] font-semibold text-ink">{pin.name}</p>
        <p className="text-[11px] text-ink-muted">
          {[pin.level, school?.grades || pin.grades, pin.board].filter(Boolean).join(" · ")}
        </p>
      </div>
      <dl className="space-y-1">
        {(school?.address || pin.address) && <Row label="Address">{school?.address || pin.address}</Row>}
        {school?.kind && <Row label="Type">{[school.kind, school.language].filter(Boolean).join(", ")}</Row>}
        {school?.eqaoPercent !== null && school?.eqaoPercent !== undefined && (
          <Row label="EQAO">
            {school.eqaoPercent}%{" "}
            <span className="text-ink-muted">({school.eqaoLabel})</span>
          </Row>
        )}
        {school?.website && (
          <Row label="Website">
            <a href={school.website} target="_blank" rel="noreferrer" className="text-navy underline">
              School site
            </a>
          </Row>
        )}
      </dl>
      {detail.isPending ? (
        <p className="text-[11px] text-ink-muted">Loading details…</p>
      ) : official ? (
        <p className="rounded-lg bg-surface-alt px-2 py-1.5 text-[11px] text-ink-soft">
          Official catchment published by the board
          {catchments.length > 1
            ? ` (${catchments.map((row) => row.program || "Regular").join(", ")})`
            : ""}
          . Click the shaded area for its source and date.
        </p>
      ) : (
        <p className="rounded-lg bg-surface-alt px-2 py-1.5 text-[11px] text-ink-soft">
          {school?.coverageNote ||
            "No official catchment data for this board. We don't guess which homes it serves; check with the board."}
        </p>
      )}
    </div>
  );
}

function CatchmentDetails({ area, onSearch }: { area: CatchmentArea; onSearch?: () => void }) {
  const detail = useQuery({
    ...schoolDetailQuery(area.schoolId ?? ""),
    enabled: Boolean(area.schoolId),
  });
  const school = detail.data;
  const dataset = area.dataset;
  const updated = shortDate(dataset?.sourceUpdated);
  const loaded = shortDate(dataset?.loaded);
  return (
    <div className="space-y-2">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
          Official catchment
        </p>
        <p className="text-[13px] font-semibold text-ink">{area.name}</p>
        <p className="text-[11px] text-ink-muted">
          {[area.level, area.program || null, area.grades || school?.grades].filter(Boolean).join(" · ")}
        </p>
      </div>
      <dl className="space-y-1">
        <Row label="Board">{area.board}</Row>
        {school?.address && <Row label="School">{school.address}</Row>}
        {area.schoolYear && <Row label="School year">{area.schoolYear}</Row>}
        <Row label="Source">
          {dataset?.sourceUrl ? (
            <a href={dataset.sourceUrl} target="_blank" rel="noreferrer" className="text-navy underline">
              {dataset.label || area.source}
            </a>
          ) : (
            dataset?.label || area.source
          )}
        </Row>
        {updated && <Row label="Board update">{updated}</Row>}
        {loaded && <Row label="Loaded">{loaded}</Row>}
        {dataset?.verification && (
          <Row label="Status">{VERIFICATION_LABELS[dataset.verification] ?? dataset.verification}</Row>
        )}
      </dl>
      <p className="text-[11px] text-ink-muted">
        Boundaries can change each year; confirm with the board before you buy.
      </p>
      {onSearch && (
        <button
          type="button"
          onClick={onSearch}
          className="w-full rounded-control bg-navy px-3 py-1.5 text-[12px] font-semibold text-white hover:opacity-90"
        >
          Homes in this catchment
        </button>
      )}
    </div>
  );
}
