"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { UnavailableNote } from "@/components/ui/States";
import type { ZonedSchool, ZonedSchools } from "@/lib/api/schoolBoundaries";
import { schoolHomesHref, type OfficialSchool } from "@/lib/api/schools";
import {
  AMENITY_CATEGORIES,
  AMENITY_LABELS,
  type AmenitiesByCategory,
} from "@/lib/api/neighbourhood";
import { EMPTY } from "@/lib/utils/format";

/**
 * Schools for a listing.
 *
 * "Assigned schools" come from the attendance areas the boards publish: the
 * home's point falls inside each school's catchment. "Nearby" is the Ministry
 * of Education file by distance; its percentage is the average of published
 * EQAO subject results, not a ranking.
 */
export function SchoolsSection({
  schools,
  zoned = null,
}: {
  schools: OfficialSchool[];
  zoned?: ZonedSchools | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? schools : schools.slice(0, 5);
  const assigned = zoned?.covered ? zoned.schools : [];

  if (schools.length === 0 && assigned.length === 0) {
    return (
      <section>
        <h2 className="text-[20px] font-semibold text-ink">Schools near this home</h2>
        <UnavailableNote className="mt-3">
          No Ministry of Education school record is available for this location.
        </UnavailableNote>
      </section>
    );
  }

  return (
    <section>
      {assigned.length > 0 ? (
        <AssignedSchools schools={assigned} nearby={schools} note={zoned?.note ?? ""} />
      ) : null}
      <h2 className="mb-2 text-[20px] font-semibold text-ink">Schools near this home</h2>
      <p className="mb-5 text-[13px] text-ink-muted">
        From the Ministry of Education school file for 2024–25. The percentage is the average of
        published EQAO results — the share of students who met the provincial standard.
        {assigned.length === 0
          ? " This school board does not publish a catchment map we can use, so these are the nearest schools, not necessarily the assigned ones."
          : ""}
      </p>
      <ul className="space-y-4">
        {visible.map((school) => {
          const meta = [school.level, school.kind, school.board].filter(Boolean).join(" · ");
          const homesHref = schoolHomesHref(school);
          return (
            <li key={school.id} className="rounded-xl border border-line p-4 sm:p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-ink">{school.name}</p>
                  <p className="mt-0.5 text-[12px] text-ink-muted">{meta || school.city || "School"}</p>
                  {school.city ? <p className="mt-0.5 text-[12px] text-ink-muted">{school.city}</p> : null}
                </div>
                <div className="shrink-0 text-right">
                  {school.eqaoPercent === null ? (
                    <p className="text-[12px] text-ink-muted">No EQAO result published</p>
                  ) : (
                    <>
                      <div className="mb-1">
                        <span className="text-[20px] font-bold text-ink">{school.eqaoPercent}%</span>
                      </div>
                      <p className="max-w-[12rem] text-[12px] text-ink-muted">{school.eqaoLabel}</p>
                    </>
                  )}
                  <p className="mt-0.5 text-[12px] text-ink-muted">
                    {school.distanceKm === null ? EMPTY : `${school.distanceKm.toFixed(1)} km away`}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-4">
                {homesHref && school.hasBoundary ? (
                  <a href={homesHref} className="text-[12px] font-medium text-navy hover:underline">
                    Homes in this catchment →
                  </a>
                ) : homesHref ? (
                  <Link href={homesHref} className="text-[12px] font-medium text-navy hover:underline">
                    Homes within 2 km →
                  </Link>
                ) : null}
                {school.website ? (
                  <a href={school.website} target="_blank" rel="noopener noreferrer" className="text-[12px] font-medium text-navy hover:underline">
                    School website
                  </a>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
      {schools.length > 5 && (
        <button
          type="button"
          onClick={() => setExpanded((open) => !open)}
          className="mt-4 w-full rounded-xl border border-line py-3 text-[14px] font-medium text-ink hover:border-navy"
        >
          {expanded ? "Show fewer schools" : "Show more schools"}
        </button>
      )}
    </section>
  );
}

/** Catchment hits for the home, with EQAO pulled from the nearby list when it matches. */
function AssignedSchools({
  schools,
  nearby,
  note,
}: {
  schools: ZonedSchool[];
  nearby: OfficialSchool[];
  note: string;
}) {
  const byId = new Map(nearby.map((school) => [school.id, school]));
  return (
    <div className="mb-8">
      <h2 className="mb-2 text-[20px] font-semibold text-ink">Assigned schools</h2>
      <p className="mb-4 text-[13px] text-ink-muted">
        This address is inside these schools&rsquo; attendance areas, from the boundary maps the
        school boards publish. {note}
      </p>
      <ul className="grid gap-3 sm:grid-cols-2">
        {schools.map((school) => {
          const ministry = school.schoolId ? byId.get(school.schoolId) : undefined;
          const tags = [school.level, school.program, school.grades ? `Grades ${school.grades}` : ""]
            .filter(Boolean)
            .join(" · ");
          const href = school.schoolId
            ? `/schools/${encodeURIComponent(school.schoolId)}/homes?${new URLSearchParams({
                name: school.name.slice(0, 120),
              })}`
            : null;
          return (
            <li
              key={`${school.schoolId ?? school.name}-${school.program}-${school.level}`}
              className="rounded-xl border border-navy/20 bg-surface-alt p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-ink">{school.name}</p>
                  <p className="mt-0.5 text-[12px] text-ink-muted">{tags || "School"}</p>
                  <p className="mt-0.5 text-[12px] text-ink-muted">{school.board}</p>
                </div>
                {ministry?.eqaoPercent != null ? (
                  <div className="shrink-0 text-right">
                    <span className="text-[18px] font-bold text-ink">{ministry.eqaoPercent}%</span>
                    <p className="text-[11px] text-ink-muted">EQAO avg.</p>
                  </div>
                ) : null}
              </div>
              {href ? (
                <a href={href} className="mt-3 inline-block text-[12px] font-medium text-navy hover:underline">
                  See catchment &amp; homes →
                </a>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function formatDistance(metres: number | null): string | null {
  if (metres === null) return null;
  if (metres < 1000) return `${Math.max(10, Math.round(metres / 10) * 10)} m`;
  return `${(metres / 1000).toFixed(1)} km`;
}

/** Groceries, cafés, parks and transit for the Community tab. */
export function AmenitiesSection({ amenities }: { amenities: AmenitiesByCategory }) {
  const groups = AMENITY_CATEGORIES.filter((key) => amenities[key].length > 0);

  if (groups.length === 0) {
    return (
      <section>
        <h2 className="text-[18px] font-semibold text-ink">What&rsquo;s nearby</h2>
        <UnavailableNote className="mt-3">
          {amenities.pending
            ? "We’re still gathering nearby places for this area. Check back in a few minutes."
            : "No named groceries, cafés, parks or transit stops are mapped within 1.5 km."}
        </UnavailableNote>
      </section>
    );
  }

  return (
    <section>
      <h2 className="text-h2 text-ink">What&rsquo;s nearby</h2>
      <p className="mt-1 text-caption text-ink-muted">
        Within 1.5 km as the crow flies, nearest first (train and subway stations lead the transit list). Source: OpenStreetMap contributors.
      </p>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {groups.map((key) => (
          <div key={key} className="rounded-surface border border-line p-4 sm:p-5">
            <h3 className="flex items-center gap-2 text-small font-semibold text-ink">
              {AMENITY_LABELS[key]}
              <Badge tone="neutral">{amenities[key].length}</Badge>
            </h3>
            <ul className="mt-3 space-y-1.5">
              {amenities[key].map((item, index) => (
                <li
                  key={`${item.name}-${index}`}
                  className="flex items-baseline justify-between gap-3 text-caption text-ink-muted"
                >
                  <span className="truncate">{item.name}</span>
                  {formatDistance(item.distanceM) ? (
                    <span className="shrink-0 tabular-nums text-ink-subtle">
                      {formatDistance(item.distanceM)}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
