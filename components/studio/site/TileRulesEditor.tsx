"use client";

import { useId } from "react";
import { useQuery } from "@tanstack/react-query";
import { StudioSelect } from "@/components/studio/StudioSelect";
import { Field, Input } from "@/components/ui/Field";
import { Switch } from "@/components/ui/Switch";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { usePropertyTypes } from "@/lib/queries/properties";
import { homeTypeLabel, propertyTypeName } from "@/lib/search/homeTypeValue";
import { readTileRules, writeTileRules } from "@/lib/site/propertyTiles";
import { countTileHref } from "@/lib/site/tileCounts";
import type { ListingQuery } from "@/lib/types/domain";
import { formatNumber } from "@/lib/utils/format";

const GROUPS = ["detached", "semi", "townhouse", "condo", "multiplex", "land", "commercial"];

type NumberRule = "priceMin" | "priceMax" | "sqftMin" | "bedsMin" | "bathsMin" | "garagesMin";

const NUMBER_RULES: Array<{ key: NumberRule; label: string }> = [
  { key: "priceMin", label: "Lowest price ($)" },
  { key: "priceMax", label: "Highest price ($)" },
  { key: "sqftMin", label: "Smallest size (sq ft)" },
  { key: "bedsMin", label: "Bedrooms, at least" },
  { key: "bathsMin", label: "Bathrooms, at least" },
  { key: "garagesMin", label: "Garages, at least" },
];

/**
 * Which homes a homepage property type card shows. The rules live in the
 * card's link, so the count, the card and the page it opens always agree.
 */
export function TileRulesEditor({ href, onChange }: { href: string; onChange: (href: string) => void }) {
  const id = useId();
  const rules = readTileRules(href);
  const types = usePropertyTypes("transaction_type=sale");
  const settled = useDebouncedValue(href, 600);
  const count = useQuery({
    queryKey: ["studio", "tile-count", settled],
    queryFn: async () => (await countTileHref(settled)) ?? null,
    enabled: readTileRules(settled) !== null,
    staleTime: 60_000,
  });

  const set = (patch: Partial<ListingQuery>) => onChange(writeTileRules(href, patch));
  const picked = rules?.homeTypes ?? [];
  const exact = (types.data ?? []).filter((type) => type.count > 0);
  const known = new Set([...GROUPS, ...exact.map((type) => type.value)]);
  const pickedValue = picked.join(",");
  const counting = count.isFetching || settled !== href;

  return (
    <fieldset className="rounded-[10px] border border-studio-line bg-white p-3 sm:p-4">
      <legend className="px-1 text-small font-semibold text-studio-ink">Which homes this card shows</legend>
      {rules ? null : (
        <p className="mb-3 text-caption text-studio-muted">
          This card opens another page. Choose a rule below to show homes instead.
        </p>
      )}
      <div className="grid grid-cols-1 gap-4 @lg:grid-cols-2">
        <Field label="Homes that are" htmlFor={`${id}-tx`}>
          <StudioSelect
            id={`${id}-tx`}
            value={rules?.transaction ?? "sale"}
            onChange={(event) => set({ transaction: event.target.value as ListingQuery["transaction"], status: undefined })}
          >
            <option value="sale">For sale</option>
            <option value="rent">For rent</option>
            <option value="sold">Sold</option>
            {rules?.transaction && !["sale", "rent", "sold"].includes(rules.transaction) ? (
              <option value={rules.transaction}>Set by the link below</option>
            ) : null}
          </StudioSelect>
        </Field>
        <Field label="Property type" htmlFor={`${id}-type`}>
          <StudioSelect
            id={`${id}-type`}
            value={pickedValue}
            onChange={(event) =>
              set({ type: undefined, homeTypes: event.target.value ? event.target.value.split(",") : undefined })
            }
          >
            <option value="">Any type</option>
            {pickedValue && !known.has(pickedValue) ? (
              <option value={pickedValue}>{picked.map(homeTypeLabel).join(", ")}</option>
            ) : null}
            <optgroup label="Groups">
              {GROUPS.map((value) => (
                <option key={value} value={value}>
                  {homeTypeLabel(value)} (all)
                </option>
              ))}
            </optgroup>
            {exact.length ? (
              <optgroup label="Exact types">
                {exact.map((type) => (
                  <option key={type.value} value={type.value}>
                    {propertyTypeName(type.label)}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </StudioSelect>
        </Field>
        {NUMBER_RULES.map(({ key, label }) => (
          <Field key={key} label={label} htmlFor={`${id}-${key}`}>
            <Input
              id={`${id}-${key}`}
              inputMode="numeric"
              placeholder="Any"
              value={rules?.[key] ? String(rules[key]) : ""}
              onChange={(event) => set({ [key]: Number(event.target.value.replace(/\D/g, "").slice(0, 9)) || undefined })}
            />
          </Field>
        ))}
      </div>
      <label className="mt-4 flex cursor-pointer items-center justify-between gap-4">
        <span className="text-small font-medium text-studio-ink">Only homes with an upcoming open house</span>
        <Switch
          aria-label="Only homes with an upcoming open house"
          checked={Boolean(rules?.openHouse || rules?.livestream)}
          onCheckedChange={(openHouse) => set({ openHouse: openHouse || undefined, livestream: undefined })}
        />
      </label>
      {rules ? (
        <p className="mt-3 text-caption text-studio-muted" aria-live="polite">
          {counting
            ? "Counting homes…"
            : typeof count.data === "number"
              ? `${formatNumber(count.data)} ${count.data === 1 ? "home matches" : "homes match"} now.`
              : "The count isn't available right now."}
        </p>
      ) : null}
    </fieldset>
  );
}
