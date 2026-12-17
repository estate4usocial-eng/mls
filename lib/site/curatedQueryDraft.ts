import type { FilterSchema } from "@/lib/search/filterSchema";
import { draftToParamChanges, stageListingParams, type Draft } from "@/lib/search/panelDraft";
import type { ListingQuery } from "@/lib/types/domain";
import { parsePostalList } from "@/lib/utils/postal";
import { buildListingQueryString, parseListingSearch } from "@/lib/utils/searchParams";

/** Parts of a listings search that belong to a visit, not to a saved page. */
const NOT_SAVED: ReadonlyArray<keyof ListingQuery> = [
  "limit",
  "offset",
  "view",
  "bounds",
  "polygon",
  "semantic",
  "schoolLabel",
  "schoolKm",
  "schoolBoundary",
];

/** The saved query as the listings page's own URL, the form's starting point. */
export function curatedQueryParams(query: Partial<ListingQuery>): URLSearchParams {
  return new URLSearchParams(buildListingQueryString(query));
}

/** The form's draft as a keyword page query: the same steps "Show homes" takes. */
export function curatedDraftToQuery(
  draft: Draft,
  schema: FilterSchema,
  availableFields: readonly string[] | null | undefined,
): Partial<ListingQuery> {
  const postal = parsePostalList(draft.postal);
  const params = stageListingParams(
    new URLSearchParams(),
    draftToParamChanges(draft, postal.codes, schema, availableFields, true),
  );
  const query: Partial<ListingQuery> = { ...parseListingSearch(params) };
  for (const key of NOT_SAVED) delete query[key];
  // "Newest" is the default order: not stored.
  if (query.sort === "newest" || query.sort === "relevance") delete query.sort;
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === "" || (Array.isArray(value) && value.length === 0)) {
      delete query[key as keyof ListingQuery];
    }
  }
  return query;
}

