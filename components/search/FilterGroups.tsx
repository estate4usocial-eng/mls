"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import {
  FIELD_SHORT_LABELS,
  FILTER_GROUPS,
  WIDE_FIELDS,
  type FilterGroupId,
} from "@/lib/search/filterGroups";
import type { SheetFieldKey } from "@/lib/search/filterSchema";
import type { ListingTransaction } from "@/lib/types/domain";

/**
 * Collapsible "More details" groups shared by the listings, map and Studio
 * filter panels. A group renders only when at least one of its fields is in
 * `fields` (the schema-visible set for the current transaction + home types),
 * so groups appear and disappear with the dynamic filters.
 */
export function FilterGroups({
  fields,
  transaction,
  renderField,
  summarize,
  errorFields,
  idPrefix = "filter-group",
}: {
  /** Fields the panel can show right now (order does not matter). */
  fields: Iterable<SheetFieldKey>;
  transaction: ListingTransaction;
  /** Control(s) for one field. `has_parking` should also render `has_locker`. */
  renderField: (field: SheetFieldKey) => ReactNode;
  /** One-line value when the field is set, else null. */
  summarize: (field: SheetFieldKey) => string | null;
  /** Fields with a validation error — their group is forced open. */
  errorFields?: ReadonlySet<SheetFieldKey>;
  idPrefix?: string;
}) {
  const visible = new Set(fields);
  const groups = FILTER_GROUPS.map((group) => {
    const groupFields = group.fields.filter((field) => visible.has(field));
    // Parking + locker share one "Includes" block.
    const blocks = groupFields.filter(
      (field) => !(field === "has_locker" && groupFields.includes("has_parking")),
    );
    const summaries = groupFields
      .map(summarize)
      .filter((value): value is string => Boolean(value));
    return {
      id: group.id,
      title:
        group.id === "project" && transaction === "assignment" ? "Assignment" : group.title,
      blocks,
      summaries,
      hasError: groupFields.some((field) => errorFields?.has(field)),
    };
  }).filter((group) => group.blocks.length > 0);

  // First group plus any group that already holds a value start open.
  const [open, setOpen] = useState<Set<FilterGroupId>>(
    () =>
      new Set(
        groups
          .filter((group, index) => index === 0 || group.summaries.length > 0)
          .map((group) => group.id),
      ),
  );
  const toggle = (id: FilterGroupId) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (!groups.length) return null;

  return (
    <div className="divide-y divide-line overflow-hidden rounded-control border border-line">
      {groups.map((group) => {
        const isOpen = open.has(group.id) || group.hasError;
        const panelId = `${idPrefix}-${group.id}`;
        return (
          <section key={group.id} className="bg-surface">
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={panelId}
              onClick={() => toggle(group.id)}
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-surface-alt focus-visible:outline-1 focus-visible:-outline-offset-2 focus-visible:outline-navy/40"
            >
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="text-body font-semibold text-ink">{group.title}</span>
                  {group.summaries.length > 0 ? (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-navy px-1.5 text-caption font-medium text-white">
                      {group.summaries.length}
                    </span>
                  ) : null}
                  {group.hasError ? (
                    <span className="text-caption font-medium text-red-700">Check values</span>
                  ) : null}
                </span>
                <span className="mt-0.5 block truncate text-small text-ink-muted">
                  {group.summaries.length > 0
                    ? group.summaries.join(" · ")
                    : group.blocks.map((field) => FIELD_SHORT_LABELS[field]).join(", ")}
                </span>
              </span>
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                className={cn(
                  "h-4 w-4 shrink-0 text-ink-muted transition-transform",
                  isOpen && "rotate-180",
                )}
              >
                <path
                  d="M5 7.5 10 12.5 15 7.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            {isOpen ? (
              <div
                id={panelId}
                className="grid grid-cols-1 gap-4 px-4 pb-5 pt-1 sm:grid-cols-2"
              >
                {group.blocks.map((field) => (
                  <div
                    key={field}
                    className={cn(
                      "min-w-0",
                      WIDE_FIELDS.has(field) ? "sm:col-span-2" : undefined,
                    )}
                  >
                    {renderField(field)}
                  </div>
                ))}
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
