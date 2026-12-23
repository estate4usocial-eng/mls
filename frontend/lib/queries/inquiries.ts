"use client";

import { useMutation } from "@tanstack/react-query";
import { fetchJson } from "@/lib/queries/fetcher";

/** Body for POST /api/inquiries (forwarded to mls-v2 `inquiries/`). */
export interface InquiryInput {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  intent: string;
  message: string;
  preferred_locations: string;
  page_url?: string;
  listing_key: string;
  /**
   * Recorded marketing-email consent (mls-v2 `PropertyInquiry.newsletter_opt_in`).
   * Only send true when the visitor ticked an explicit consent box (CASL),
   * or joined a waitlist whose CTA is itself that consent (VIP list).
   */
  newsletter_opt_in?: boolean;
  /** Preconstruction VIP waitlist (mls-v2 `PropertyInquiry.is_vip_list`). */
  is_vip_list?: boolean;
  /** Optional structured metadata for reporting-friendly lead attribution. */
  metadata_json?: Record<string, unknown>;
}

/** Showing request / listing enquiry. Write-only: no cache entry changes. */
export function useSubmitInquiry() {
  return useMutation({
    mutationFn: ({ attachment, ...input }: InquiryInput & { attachment?: File | null }) => {
      // A file goes as multipart: the fields as one JSON `payload` part.
      let body: InquiryInput | FormData = input;
      if (attachment) {
        body = new FormData();
        body.append("payload", JSON.stringify(input));
        body.append("attachment", attachment, attachment.name);
      }
      return fetchJson<unknown>("/api/inquiries", {
        method: "POST",
        body,
        fallback: "Could not send your request.",
      });
    },
  });
}
