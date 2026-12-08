"use client";

import { AssignmentCard } from "@/components/assignments/AssignmentCard";
import { Section } from "@/components/ui/Section";
import { getPublicAssignments, type PublicListing } from "@/lib/api/assignments";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { transactionActionHref } from "@/lib/site/navLinks";
import { textOf } from "@/lib/site/read";

const RAIL_LIMIT = 4;

/**
 * Homepage "New assignments" rail.
 * GET /api/mls/listing-submissions/public/?purpose=assignment&ordering=featured:
 * assignments pinned in Studio (by position) lead, then the newest approved.
 * View all opens Homes with Assignments selected.
 */
export function NewAssignments({ content }: { content?: Record<string, unknown> }) {
  const { data, isPending } = useMlsQuery<PublicListing[] | null>(
    ["home", "assignments-new"],
    async () => {
      const page = await getPublicAssignments(
        { ordering: "featured", pageSize: RAIL_LIMIT },
        { cache: "no-store" },
      ).catch(() => null);
      return page?.results.length ? page.results : null;
    },
    null,
  );

  if (isPending && data === undefined) return null;
  if (!data || data.length === 0) return null;

  return (
    <Section
      eyebrow={textOf(content, "eyebrow", "Exclusive")}
      title={textOf(content, "title", "New Assignments")}
      action={{
        label: textOf(content, "actionLabel", "View all"),
        href: transactionActionHref(textOf(content, "actionHref", ""), "assignment"),
      }}
    >
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {data.slice(0, RAIL_LIMIT).map((listing) => (
          <li key={listing.id} className="h-full">
            <AssignmentCard listing={listing} headingLevel="h3" />
          </li>
        ))}
      </ul>
    </Section>
  );
}
