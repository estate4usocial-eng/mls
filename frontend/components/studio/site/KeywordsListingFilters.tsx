"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { ListingFilterForm, useTransactionFacets } from "@/components/search/filterPanel/FilterPanel";
import { getFilterSchema } from "@/lib/api/properties";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { DEFAULT_FILTER_SCHEMA, isMlsTransaction, type FilterSchema } from "@/lib/search/filterSchema";
import { draftFromParams, type Draft } from "@/lib/search/panelDraft";
import { curatedDraftToQuery as draftToQuery, curatedQueryParams as queryParams } from "@/lib/site/curatedQueryDraft";
import type { FieldErrors } from "@/lib/site/validate";
import type { ListingQuery } from "@/lib/types/domain";
import { parsePostalList } from "@/lib/utils/postal";
import { buildListingQueryString } from "@/lib/utils/searchParams";

/**
 * The filters of a keyword page: the listings page's own filter form
 * (ListingFilterForm), so Studio offers exactly the filters, options, live
 * counts and show/hide rules visitors get on /listings. Each change is saved
 * into the page's query the way "Show homes" writes the URL.
 */
export function KeywordsListingFilters({
  query,
  errors,
  errorPrefix,
  onChange,
}: {
  query: Partial<ListingQuery>;
  errors: FieldErrors;
  errorPrefix: string;
  onChange: (patch: Partial<ListingQuery>) => void;
}) {
  const { data: schema = DEFAULT_FILTER_SCHEMA } = useMlsQuery<FilterSchema>(
    ["listings", "filter-schema"],
    () => getFilterSchema(),
    DEFAULT_FILTER_SCHEMA,
  );
  const queryKey = buildListingQueryString(query);
  const params = queryParams(query);
  const [draft, setDraftState] = useState<Draft>(() => draftFromParams(params));
  // The query this form last wrote, and the one it last saw. Another page
  // picked (or an undo) changes the query from outside: start over from it.
  const [written, setWritten] = useState(queryKey);
  const [seen, setSeen] = useState(queryKey);
  if (seen !== queryKey) {
    setSeen(queryKey);
    if (queryKey !== written) {
      setWritten(queryKey);
      setDraftState(draftFromParams(params));
    }
  }

  const facets = useTransactionFacets(draft.transaction);
  const availableFields = isMlsTransaction(draft.transaction) ? null : facets?.availableFields;

  const setDraft: Dispatch<SetStateAction<Draft>> = (action) => {
    const next = typeof action === "function" ? action(draft) : action;
    setDraftState(next);
    const nextQuery = draftToQuery(next, schema, availableFields);
    setWritten(buildListingQueryString(nextQuery));
    // Replace the whole query: keys the form cleared are removed.
    const patch: Partial<ListingQuery> = { ...nextQuery };
    for (const key of Object.keys(query) as Array<keyof ListingQuery>) {
      if (!(key in nextQuery)) (patch as Record<string, unknown>)[key] = undefined;
    }
    onChange(patch);
  };

  const postal = parsePostalList(draft.postal);
  const postalError = postal.invalid.length
    ? `Not a valid postal code: ${postal.invalid.join(", ")}. Use L7A or L7A 3K9.`
    : null;
  const messages = Object.entries(errors)
    .filter(([key, message]) => key.startsWith(`${errorPrefix}.`) && message)
    .map(([, message]) => message);

  return (
    <div className="space-y-5">
      {messages.length ? (
        <ul className="space-y-1 rounded-control border border-red-200 bg-red-50 px-3 py-2 text-caption text-red-700">
          {messages.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      ) : null}
      <ListingFilterForm
        draft={draft}
        setDraft={setDraft}
        params={params}
        schema={schema}
        idBase={errorPrefix.replace(/[^a-z0-9]+/gi, "-")}
        showSearch
        active
        dirty={false}
        postalError={postalError}
        setPostalError={() => undefined}
      />
    </div>
  );
}
