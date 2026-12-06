"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import type {
  StudioListing,
  StudioListingInput,
} from "@/lib/api/estateListings";
import type {
  BulkUploadResult,
  DecisionInput,
  ReviewSubmission,
  StudioPrecon,
  StudioPreconInput,
  StudioPreconSummary,
  SubmissionEditInput,
  UploadedAsset,
} from "@/lib/api/studioAdmin";
import { fetchJson } from "@/lib/queries/fetcher";

/**
 * Staff Studio writes (scope #2d). Lists stay server-rendered like the blog
 * Studio, so list-changing writes end in `router.refresh()`.
 */

export function useSavePrecon() {
  const router = useRouter();
  return useMutation({
    mutationFn: async ({ id, payload }: { id: number | null; payload: StudioPreconInput }) => {
      const data = await fetchJson<{ project: StudioPrecon }>(id ? `/api/studio/precon/${id}` : "/api/studio/precon", {
        method: id ? "PATCH" : "POST",
        body: payload,
        fallback: "Could not save the project.",
      });
      return data.project;
    },
    onSuccess: () => router.refresh(),
  });
}

export function useDeletePrecon() {
  return useMutation({
    mutationFn: (id: number) =>
      fetchJson<unknown>(`/api/studio/precon/${id}`, { method: "DELETE", fallback: "Could not delete the project." }),
  });
}

export function useUploadPreconAsset() {
  return useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("file", file, file.name);
      const data = await fetchJson<{ asset: UploadedAsset }>("/api/studio/precon/assets", {
        method: "POST",
        body: form,
        fallback: "Could not upload that file.",
      });
      return data.asset;
    },
  });
}

export function useBulkUploadPrecon() {
  const router = useRouter();
  return useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("file", file, file.name);
      const data = await fetchJson<{ result: BulkUploadResult }>("/api/studio/precon/bulk", {
        method: "POST",
        body: form,
        fallback: "Could not import that file.",
      });
      return data.result;
    },
    onSuccess: () => router.refresh(),
  });
}

export async function searchStudioPrecon(q: string): Promise<StudioPreconSummary[]> {
  const data = await fetchJson<{ items: StudioPreconSummary[] }>(`/api/studio/precon?q=${encodeURIComponent(q)}`, {
    fallback: "Could not search projects.",
  });
  return data.items;
}

export function useDecideSubmission(id: number) {
  const router = useRouter();
  return useMutation({
    mutationFn: async (input: DecisionInput) => {
      const data = await fetchJson<{ submission: ReviewSubmission & { emailed: boolean } }>(
        `/api/studio/submissions/${id}/decision`,
        { method: "POST", body: input, fallback: "Could not record that decision." },
      );
      return data.submission;
    },
    onSuccess: () => router.refresh(),
  });
}

export function useUpdateSubmission(id: number) {
  const router = useRouter();
  return useMutation({
    mutationFn: async (input: SubmissionEditInput) => {
      const data = await fetchJson<{ submission: ReviewSubmission }>(`/api/studio/submissions/${id}`, {
        method: "PATCH",
        body: input,
        fallback: "Could not save those changes.",
      });
      return data.submission;
    },
    onSuccess: () => router.refresh(),
  });
}

export function useFeatureSubmission(id: number) {
  const router = useRouter();
  return useMutation({
    mutationFn: async (input: { isFeatured: boolean; featuredOrder: number | null }) => {
      const data = await fetchJson<{ submission: ReviewSubmission }>(`/api/studio/submissions/${id}/feature`, {
        method: "PATCH",
        body: { is_featured: input.isFeatured, featured_order: input.featuredOrder },
        fallback: "Could not update the homepage pin.",
      });
      return data.submission;
    },
    onSuccess: () => router.refresh(),
  });
}

export function useLinkSubmissionPrecon(id: number) {
  const router = useRouter();
  return useMutation({
    mutationFn: async (preconId: number | null) => {
      const data = await fetchJson<{ submission: ReviewSubmission }>(`/api/studio/submissions/${id}/precon`, {
        method: "PATCH",
        body: { precon_property: preconId },
        fallback: "Could not link that project.",
      });
      return data.submission;
    },
    onSuccess: () => router.refresh(),
  });
}

/* -------------------------------------------------------------------------- */
/* Brokerage listings (estate-properties)                                      */
/* -------------------------------------------------------------------------- */

export function useSaveListing() {
  const router = useRouter();
  return useMutation({
    mutationFn: async ({ id, payload }: { id: number | null; payload: StudioListingInput }) => {
      const data = await fetchJson<{ listing: StudioListing }>(
        id ? `/api/studio/listings/${id}` : "/api/studio/listings",
        {
          method: id ? "PATCH" : "POST",
          body: payload,
          fallback: "Could not save the listing.",
        },
      );
      return data.listing;
    },
    onSuccess: () => router.refresh(),
  });
}

export function useDeleteListing() {
  return useMutation({
    mutationFn: (id: number) =>
      fetchJson<unknown>(`/api/studio/listings/${id}`, {
        method: "DELETE",
        fallback: "Could not delete the listing.",
      }),
  });
}

export function useUploadListingMedia() {
  return useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("file", file, file.name);
      const data = await fetchJson<{ asset: { url: string } }>("/api/studio/listings/media", {
        method: "POST",
        body: form,
        fallback: "Could not upload that photo.",
      });
      return data.asset;
    },
  });
}
