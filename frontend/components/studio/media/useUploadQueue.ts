"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { StudioPreconAttachment } from "@/lib/api/studioAdmin";
import {
  downscaleImage,
  formatBytes,
  isRasterImage,
  LARGE_IMAGE_BYTES,
  LOW_RES_WIDTH,
  OPTIMIZE_MAX_EDGE,
  readImageInfo,
} from "@/lib/studio/imageTools";
import { MAX_UPLOAD_BYTES, uploadPreconAssetWithProgress } from "@/lib/studio/uploadAsset";

export type UploadStatus = "preparing" | "queued" | "uploading" | "done" | "error";

export interface UploadItem {
  id: string;
  name: string;
  /** Size of what is (or will be) sent. */
  size: number;
  /** Original size, when the file was resized before upload. */
  originalSize?: number;
  preview: string | null;
  status: UploadStatus;
  /** 0–1 */
  progress: number;
  error?: string;
  /** Non-blocking notices: oversized, low resolution, resized. */
  notes: string[];
  file: File;
}

const CONCURRENCY = 3;

let seq = 0;
const nextId = () => `up-${Date.now().toString(36)}-${(seq += 1)}`;

/**
 * Bulk upload queue: prepares each file (size checks, optional downscale),
 * uploads up to 3 at a time with progress, and supports cancel and retry.
 * `onUploaded` runs once per finished file, in completion order.
 */
export function useUploadQueue({
  onUploaded,
  optimize,
}: {
  onUploaded: (asset: StudioPreconAttachment) => void;
  /** Resize photos larger than OPTIMIZE_MAX_EDGE before upload. */
  optimize: boolean;
}) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const store = useRef<UploadItem[]>([]);
  const controllers = useRef(new Map<string, AbortController>());
  const onUploadedRef = useRef(onUploaded);
  const optimizeRef = useRef(optimize);
  /** Self-reference so a finished upload can start the next one. */
  const pumpRef = useRef<() => void>(() => {});

  useEffect(() => {
    onUploadedRef.current = onUploaded;
    optimizeRef.current = optimize;
  }, [onUploaded, optimize]);

  // Release object URLs and abort uploads on unmount.
  useEffect(() => {
    const ctrls = controllers.current;
    return () => {
      ctrls.forEach((c) => c.abort());
      store.current.forEach((item) => item.preview && URL.revokeObjectURL(item.preview));
    };
  }, []);

  const commit = useCallback(() => setItems([...store.current]), []);
  const patch = useCallback(
    (id: string, next: Partial<UploadItem>) => {
      store.current = store.current.map((item) => (item.id === id ? { ...item, ...next } : item));
      commit();
    },
    [commit],
  );

  const pump = useCallback(() => {
    const active = store.current.filter((i) => i.status === "uploading").length;
    const ready = store.current.filter((i) => i.status === "queued").slice(0, Math.max(0, CONCURRENCY - active));
    for (const item of ready) {
      const controller = new AbortController();
      controllers.current.set(item.id, controller);
      patch(item.id, { status: "uploading", progress: 0, error: undefined });
      let last = 0;
      uploadPreconAssetWithProgress(item.file, {
        signal: controller.signal,
        onProgress: (fraction) => {
          // Throttle re-renders to ~2% steps.
          if (fraction - last >= 0.02 || fraction === 1) {
            last = fraction;
            patch(item.id, { progress: fraction });
          }
        },
      })
        .then((asset) => {
          patch(item.id, { status: "done", progress: 1 });
          onUploadedRef.current(asset);
        })
        .catch((error: unknown) => {
          const cancelled = error instanceof DOMException && error.name === "AbortError";
          if (cancelled) {
            store.current = store.current.filter((i) => i.id !== item.id);
            if (item.preview) URL.revokeObjectURL(item.preview);
            commit();
          } else {
            patch(item.id, { status: "error", error: error instanceof Error ? error.message : "Upload failed." });
          }
        })
        .finally(() => {
          controllers.current.delete(item.id);
          pumpRef.current();
        });
    }
  }, [commit, patch]);

  useEffect(() => {
    pumpRef.current = pump;
  }, [pump]);

  const prepare = useCallback(
    async (id: string, original: File) => {
      const notes: string[] = [];
      let file = original;
      const info = await readImageInfo(original);
      if (info && info.width < LOW_RES_WIDTH) {
        notes.push(`Low resolution (${info.width}×${info.height}) — may look blurry as a cover photo.`);
      }
      if (original.type.startsWith("image/") && original.size > LARGE_IMAGE_BYTES) {
        notes.push(`Oversized photo (${formatBytes(original.size)}) — slows uploads and page loads.`);
      }
      const needsResize = info && Math.max(info.width, info.height) > OPTIMIZE_MAX_EDGE;
      if (optimizeRef.current && isRasterImage(original) && (needsResize || original.size > LARGE_IMAGE_BYTES)) {
        try {
          file = await downscaleImage(original, info);
          if (file !== original) {
            notes.push(`Resized to ${OPTIMIZE_MAX_EDGE}px max (${formatBytes(original.size)} → ${formatBytes(file.size)}).`);
          }
        } catch {
          file = original;
        }
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        patch(id, {
          status: "error",
          notes,
          size: file.size,
          error: `Too large (${formatBytes(file.size)}). Files must be 25 MB or smaller.`,
        });
        return;
      }
      patch(id, {
        file,
        notes,
        size: file.size,
        originalSize: file !== original ? original.size : undefined,
        status: "queued",
      });
      pump();
    },
    [patch, pump],
  );

  const add = useCallback(
    (files: FileList | File[]) => {
      const list = Array.from(files);
      if (!list.length) return;
      const created = list.map<UploadItem>((file) => ({
        id: nextId(),
        name: file.name,
        size: file.size,
        preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
        status: "preparing",
        progress: 0,
        notes: [],
        file,
      }));
      store.current = [...store.current, ...created];
      commit();
      created.forEach((item) => void prepare(item.id, item.file));
    },
    [commit, prepare],
  );

  const cancel = useCallback(
    (id: string) => {
      const ctrl = controllers.current.get(id);
      if (ctrl) {
        ctrl.abort();
        return;
      }
      const item = store.current.find((i) => i.id === id);
      if (item?.preview) URL.revokeObjectURL(item.preview);
      store.current = store.current.filter((i) => i.id !== id);
      commit();
    },
    [commit],
  );

  const retry = useCallback(
    (id: string) => {
      const item = store.current.find((i) => i.id === id);
      if (!item || item.status !== "error" || item.size > MAX_UPLOAD_BYTES) return;
      patch(id, { status: "queued", progress: 0, error: undefined });
      pump();
    },
    [patch, pump],
  );

  const clearFinished = useCallback(() => {
    store.current.forEach((i) => i.status === "done" && i.preview && URL.revokeObjectURL(i.preview));
    store.current = store.current.filter((i) => i.status !== "done");
    commit();
  }, [commit]);

  const busy = items.some((i) => i.status === "preparing" || i.status === "queued" || i.status === "uploading");

  return { items, add, cancel, retry, clearFinished, busy };
}
