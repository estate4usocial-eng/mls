"use client";

import { useRouter } from "next/navigation";
import { StudioToolbarSelect } from "@/components/studio/StudioSelect";

export function StudioNavSelect({
  label = "Add Filter",
  name,
  value,
  options,
  pathname,
  keep,
  allowEmpty = true,
}: {
  label?: string;
  name: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  pathname: string;
  /** Query params to preserve when this filter changes. */
  keep?: Record<string, string | undefined>;
  /** Prepend a blank option that clears this query param. */
  allowEmpty?: boolean;
}) {
  const router = useRouter();
  const items = allowEmpty
    ? [{ value: "", label: `Any ${label.toLowerCase()}` }, ...options.filter((option) => option.value !== "")]
    : options;

  return (
    <StudioToolbarSelect
      label={label}
      aria-label={label}
      value={value}
      options={items}
      onChange={(nextValue) => {
        const next = new URLSearchParams();
        for (const [key, entry] of Object.entries(keep ?? {})) {
          if (entry) next.set(key, entry);
        }
        if (nextValue) next.set(name, nextValue);
        else next.delete(name);
        const qs = next.toString();
        router.push(qs ? `${pathname}?${qs}` : pathname);
      }}
    />
  );
}
