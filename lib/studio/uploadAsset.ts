import type { StudioPreconAttachment } from "@/lib/api/studioAdmin";

/** Same limit as /api/studio/precon/assets and the backend (PRECON_ASSET_MAX_UPLOAD_MB). */
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

/**
 * Uploads one file to /api/studio/precon/assets with progress events. Uses
 * XHR because fetch() can't report upload progress. Same endpoint and
 * response as the old `useUploadPreconAsset` mutation.
 */
export function uploadPreconAssetWithProgress(
  file: File,
  {
    onProgress,
    signal,
  }: {
    /** 0–1 */
    onProgress?: (fraction: number) => void;
    signal?: AbortSignal;
  } = {},
): Promise<StudioPreconAttachment> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/studio/precon/assets");
    xhr.responseType = "json";
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total);
    };
    xhr.onload = () => {
      const body = (xhr.response ?? {}) as {
        asset?: { url: string; title?: string | null; mimeType?: string | null };
        error?: string;
        detail?: string;
      };
      if (xhr.status >= 200 && xhr.status < 300 && body.asset?.url) {
        onProgress?.(1);
        resolve({
          url: body.asset.url,
          title: body.asset.title || file.name,
          mimeType: body.asset.mimeType || file.type || "",
        });
      } else {
        reject(new Error(body.error || body.detail || `Upload failed (${xhr.status || "network error"}).`));
      }
    };
    xhr.onerror = () => reject(new Error("Network error — check your connection and retry."));
    xhr.onabort = () => reject(new DOMException("Upload cancelled.", "AbortError"));
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });

    const form = new FormData();
    form.append("file", file, file.name);
    xhr.send(form);
  });
}
