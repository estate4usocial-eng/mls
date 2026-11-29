"use client";

import { ListFilter } from "lucide-react";
import { useRouter } from "next/navigation";
import { studioSelectShell } from "@/components/studio/chrome";

export function StudioNavSelect({
  label = "Add Filter",
  name,
  value,
  options,
  pathname,
  keep,
}: {
  label?: string;
  name: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  pathname: string;
  /** Query params to preserve when this filter changes. */
  keep?: Record<string, string | undefined>;
}) {
  const router = useRouter();

  return (
    <label className={studioSelectShell}>
      <ListFilter className="h-3.5 w-3.5 shrink-0 text-[#6d7175]" aria-hidden />
      <span className="sr-only">{label}</span>
      <span className="relative min-w-0">
        <select
          aria-label={label}
          value={value}
          className="max-w-[10rem] cursor-pointer appearance-none bg-transparent py-0.5 pr-5 text-small text-[#202223] focus:outline-none"
          onChange={(event) => {
            const next = new URLSearchParams();
            for (const [key, entry] of Object.entries(keep ?? {})) {
              if (entry) next.set(key, entry);
            }
            if (event.target.value) next.set(name, event.target.value);
            else next.delete(name);
            const qs = next.toString();
            router.push(qs ? `${pathname}?${qs}` : pathname);
          }}
        >
          <option value="">{label}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <svg
          className="pointer-events-none absolute right-0 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6d7175]"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M4 6l4 4 4-4"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </label>
  );
}
