"use client";

import { Plus } from "lucide-react";
import { useId, useState } from "react";
import { CheckCard } from "@/components/studio/ui/FieldGrid";
import { StudioButton } from "@/components/studio/StudioButton";

/** Suggested home types (reference editor). Any custom value is kept too. */
export const HOME_TYPE_OPTIONS = [
  "Detached",
  "Semi-Detached",
  "Townhome Freehold",
  "Townhome Condo",
  "Condo Apartment",
  "Stacked Townhome",
] as const;

/** `property_types` is stored comma-separated, e.g. "Townhomes, Detached". */
export function parseHomeTypes(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function HomeTypePicker({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  const id = useId();
  const [custom, setCustom] = useState("");
  const selected = parseHomeTypes(value);
  const lower = new Set(selected.map((item) => item.toLowerCase()));
  // Show every suggestion plus anything already saved that isn't one.
  const options = [
    ...HOME_TYPE_OPTIONS,
    ...selected.filter((item) => !HOME_TYPE_OPTIONS.some((option) => option.toLowerCase() === item.toLowerCase())),
  ];

  function toggle(option: string, on: boolean) {
    const next = on
      ? [...selected, option]
      : selected.filter((item) => item.toLowerCase() !== option.toLowerCase());
    onChange(next.join(", "));
  }

  function addCustom() {
    const name = custom.replace(/,/g, " ").trim();
    if (!name) return;
    if (!lower.has(name.toLowerCase())) onChange([...selected, name].join(", "));
    setCustom("");
  }

  return (
    <fieldset className="min-w-0" aria-describedby={`${id}-hint`}>
      <legend className="text-small font-medium text-ink">
        Home types available
        <span className="ml-0.5 text-negative" aria-hidden="true">
          *
        </span>
      </legend>
      <p id={`${id}-hint`} className="mt-1 text-caption text-ink-muted">
        Select every home type offered in this project.
      </p>
      <div className="mt-3 grid grid-cols-1 gap-2 min-[480px]:grid-cols-2 min-[900px]:grid-cols-3">
        {options.map((option) => (
          <CheckCard
            key={option}
            label={option}
            checked={lower.has(option.toLowerCase())}
            onChange={(on) => toggle(option, on)}
          />
        ))}
      </div>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <label htmlFor={`${id}-custom`} className="sr-only">
          Add another home type
        </label>
        <input
          id={`${id}-custom`}
          value={custom}
          onChange={(event) => setCustom(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              addCustom();
            }
          }}
          placeholder="Add another home type, e.g. Bungalow"
          className="h-10 min-w-0 flex-1 rounded-lg border border-studio-input bg-white px-3 text-small text-studio-ink placeholder:text-studio-subtle sm:max-w-sm"
        />
        <StudioButton size="sm" variant="secondary" onClick={addCustom} disabled={!custom.trim()}>
          <Plus className="h-3.5 w-3.5" aria-hidden />
          Add home type
        </StudioButton>
      </div>
      {error ? (
        <p className="mt-2 text-caption text-negative" role="alert">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
