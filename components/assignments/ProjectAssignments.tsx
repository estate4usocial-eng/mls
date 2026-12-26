"use client";

import Link from "next/link";
import { AssignmentCard } from "@/components/assignments/AssignmentCard";
import {
  getPublicAssignments,
  listingHasPhoto,
  type PublicListingPage,
} from "@/lib/api/assignments";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";

const EMPTY_PAGE: PublicListingPage = {
  count: 0,
  page: 1,
  pageSize: 4,
  results: [],
  availableCities: [],
};

/**
 * "Assignments in this project" rail for a pre-con page (scope #2e): approved
 * assignment sales linked to this project. Renders nothing when there are none.
 * Fetches in the browser via `/api/mls/…`.
 *
 * The cards skip listings without a photo, but `count` is every public
 * assignment in the project (the backend uses the same publish rules as the
 * /assignments page, which lists photo-less ones too), so "See all N" opens a
 * page showing exactly N.
 */
export function ProjectAssignments({
  projectId,
  projectTitle,
}: {
  projectId: number;
  projectTitle: string;
}) {
  const { data = EMPTY_PAGE } = useMlsQuery<PublicListingPage>(
    ["precon", "assignments", projectId],
    () =>
      getPublicAssignments({ preconProjectId: projectId, pageSize: 4 }).catch(() => EMPTY_PAGE),
    EMPTY_PAGE,
  );

  const results = data.results.filter(listingHasPhoto);
  if (data.count === 0) return null;
  const seeAllHref = projectAssignmentsHref(projectId);

  return (
    <section className="mt-16" aria-labelledby="project-assignments-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="project-assignments-heading" className="text-h2 text-ink">
          Assignments in {projectTitle}
        </h2>
        {data.count > results.length && (
          <Link href={seeAllHref} className="text-small font-medium text-navy hover:underline">
            See all {data.count}
          </Link>
        )}
      </div>
      {results.length > 0 ? (
        <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {results.map((listing) => (
            <li key={listing.id}>
              <AssignmentCard listing={listing} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-small text-ink-muted">
          {data.count === 1 ? "There is 1 assignment" : `There are ${data.count} assignments`} for sale in this
          project.
        </p>
      )}
    </section>
  );
}

/** The /assignments page filtered to one pre-con project. */
export function projectAssignmentsHref(projectId: number): string {
  return `/assignments?transaction_type=assignment&precon_property=${projectId}`;
}
