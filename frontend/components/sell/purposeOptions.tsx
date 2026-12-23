"use client";

import type { OptionCardItem } from "@/components/ui/OptionCard";
import type { SubmissionPurpose } from "@/lib/api/listingSubmissions";

/** Shared purpose choices for list intro + DetailsStep. */
export const PURPOSE_OPTIONS: Array<OptionCardItem<SubmissionPurpose>> = [
  {
    value: "sale",
    title: "For sale",
    description: "A home you want to sell.",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5Z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    value: "rent",
    title: "For rent",
    description: "A home or unit to lease.",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="8" cy="15" r="4" stroke="currentColor" strokeWidth="1.6" />
        <path
          d="m11 12 9-9m-3 3 2 2m-5 1 2 2"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    value: "assignment",
    title: "Assignment",
    description: "A pre-construction contract, before closing.",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M14 3v5h5M9 13h6M9 17h4"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
];

export function purposeLabel(purpose: SubmissionPurpose | null | undefined): string {
  if (!purpose) return "";
  return PURPOSE_OPTIONS.find((option) => option.value === purpose)?.title ?? purpose;
}
