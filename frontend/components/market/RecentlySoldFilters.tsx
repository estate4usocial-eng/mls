"use client";

import { Field, Select } from "@/components/ui/Field";
import { usePendingNavigation, usePendingSearchParams } from "@/components/navigation/PendingNavigation";
import { RECENT_SALES_DAYS } from "@/lib/api/market";

/**
 * City and period pickers for /recently-sold. Each change navigates (the URL
 * is the state, so a filtered list can be shared or bookmarked); the pending
 * navigation shows the new choice at once while the list reloads.
 */
export function RecentlySoldFilters({
  city,
  days,
  cities,
}: {
  city: string;
  days: number;
  cities: readonly string[];
}) {
  const { navigate } = usePendingNavigation();
  const params = usePendingSearchParams();
  const pendingCity = params.get("city");
  const selectedCity = cities.find((name) => name.toLowerCase() === pendingCity?.toLowerCase()) ?? city;
  const pendingDays = Number(params.get("days"));
  const selectedDays = (RECENT_SALES_DAYS as readonly number[]).includes(pendingDays) ? pendingDays : days;

  const go = (next: { city?: string; days?: number }) =>
    navigate(
      `/recently-sold?${new URLSearchParams({
        city: next.city ?? selectedCity,
        days: String(next.days ?? selectedDays),
      })}`,
      { scroll: false },
    );

  return (
    <div className="mt-6 grid gap-3 sm:grid-cols-[minmax(0,20rem)_minmax(0,12rem)]">
      <Field label="City" htmlFor="recently-sold-city">
        <Select id="recently-sold-city" value={selectedCity} onChange={(event) => go({ city: event.target.value })}>
          {cities.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Sold in the last" htmlFor="recently-sold-days">
        <Select
          id="recently-sold-days"
          value={String(selectedDays)}
          onChange={(event) => go({ days: Number(event.target.value) })}
        >
          {RECENT_SALES_DAYS.map((option) => (
            <option key={option} value={option}>
              {option} days
            </option>
          ))}
        </Select>
      </Field>
    </div>
  );
}
