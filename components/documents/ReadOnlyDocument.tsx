"use client";

import { useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { cn } from "@/lib/utils/cn";

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 2;

type Loaded =
  | { kind: "pdf"; doc: PDFDocumentProxy }
  | { kind: "image"; url: string }
  | { kind: "error"; message: string };

const COULD_NOT_SHOW = "This document could not be shown. Please try again later.";

/**
 * A document to read on the page, not to save: PDFs are drawn page by page
 * onto canvases by pdf.js, so there is no browser PDF toolbar (no Download or
 * Print button), no file link and no text to select; images are shown the
 * same way. Right-click and dragging are blocked, and the CSS hides it when
 * printing (`.read-only-document`).
 *
 * `src` must be on this site: /api/documents/view or a route like it (see
 * lib/documents/viewUrl.ts). This stops casual saving, not a determined
 * visitor: whatever a browser shows can be screenshotted or taken from the
 * network panel.
 */
export function ReadOnlyDocument({
  src,
  title,
  className,
  fill = false,
}: {
  src: string;
  title: string;
  className?: string;
  /** Fill the parent's height (in a dialog) instead of a fixed page height. */
  fill?: boolean;
}) {
  // Tagged with its src, so a new src reads as loading until it arrives.
  const [result, setResult] = useState<{ src: string; loaded: Loaded } | null>(null);
  const loaded = result?.src === src ? result.loaded : null;
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    let cancelled = false;
    let doc: PDFDocumentProxy | null = null;
    let objectUrl: string | null = null;
    const setLoaded = (next: Loaded) => setResult({ src, loaded: next });
    (async () => {
      try {
        const response = await fetch(src, { credentials: "same-origin" });
        if (!response.ok) {
          const message =
            response.status === 410
              ? "This document link has expired. Close it and open the document again."
              : response.status === 415
                ? "This file type can't be shown on the site."
                : response.status === 413
                  ? "This document is too large to show on the site."
                  : COULD_NOT_SHOW;
          if (!cancelled) setLoaded({ kind: "error", message });
          return;
        }
        const type = response.headers.get("content-type") ?? "";
        if (type.startsWith("image/")) {
          objectUrl = URL.createObjectURL(await response.blob());
          if (!cancelled) setLoaded({ kind: "image", url: objectUrl });
          return;
        }
        const data = new Uint8Array(await response.arrayBuffer());
        const pdfjs = await import("pdfjs-dist");
        if (!pdfjs.GlobalWorkerOptions.workerPort) {
          pdfjs.GlobalWorkerOptions.workerPort = new Worker(
            new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url),
            { type: "module" },
          );
        }
        doc = await pdfjs.getDocument({ data }).promise;
        if (cancelled) {
          void doc.destroy();
          return;
        }
        setLoaded({ kind: "pdf", doc });
      } catch {
        if (!cancelled) setLoaded({ kind: "error", message: COULD_NOT_SHOW });
      }
    })();
    return () => {
      cancelled = true;
      if (doc) void doc.destroy();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src]);

  if (loaded?.kind === "error") {
    return (
      <div className={cn("rounded-surface border border-line bg-surface-alt p-8 text-center", className)}>
        <p className="text-body text-ink">{loaded.message}</p>
      </div>
    );
  }

  const pages = loaded?.kind === "pdf" ? loaded.doc.numPages : null;
  return (
    <section
      aria-label={title}
      className={cn(
        "read-only-document flex select-none flex-col overflow-hidden rounded-surface border border-line bg-surface-alt",
        fill && "h-full",
        className,
      )}
      onContextMenu={(event) => event.preventDefault()}
      onDragStart={(event) => event.preventDefault()}
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-4 py-2">
        <p className="truncate text-small font-medium text-ink">
          {!loaded
            ? "Loading document…"
            : pages !== null
              ? `${pages} ${pages === 1 ? "page" : "pages"} · View only`
              : "View only"}
        </p>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom((value) => Math.max(MIN_ZOOM, Math.round((value - 0.2) * 10) / 10))}
            disabled={zoom <= MIN_ZOOM}
            aria-label="Zoom out"
            className="grid h-8 w-8 place-items-center rounded-control text-ink hover:bg-surface-alt disabled:opacity-40"
          >
            <Minus className="h-4 w-4" aria-hidden />
          </button>
          <span className="w-12 text-center text-caption tabular-nums text-ink-muted">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => setZoom((value) => Math.min(MAX_ZOOM, Math.round((value + 0.2) * 10) / 10))}
            disabled={zoom >= MAX_ZOOM}
            aria-label="Zoom in"
            className="grid h-8 w-8 place-items-center rounded-control text-ink hover:bg-surface-alt disabled:opacity-40"
          >
            <Plus className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>
      <div className={cn("overflow-auto p-3 sm:p-5", fill ? "min-h-0 flex-1" : "max-h-[80vh] min-h-[24rem]")}>
        <div className="mx-auto space-y-4" style={{ width: `${zoom * 100}%`, maxWidth: zoom <= 1 ? "56rem" : undefined }}>
          {!loaded ? (
            <div className="h-[60vh] animate-pulse rounded bg-white" />
          ) : loaded.kind === "pdf" ? (
            Array.from({ length: loaded.doc.numPages }, (_, index) => (
              <PdfPage key={index} doc={loaded.doc} pageNumber={index + 1} zoom={zoom} />
            ))
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- an uploaded document image, any size
            <img src={loaded.url} alt={title} draggable={false} className="w-full bg-white shadow-card" />
          )}
        </div>
      </div>
    </section>
  );
}

/** One page, drawn when it scrolls near the viewport and redrawn on zoom. */
function PdfPage({ doc, pageNumber, zoom }: { doc: PDFDocumentProxy; pageNumber: number; zoom: number }) {
  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(pageNumber <= 2);
  const [ratio, setRatio] = useState(1.294);

  useEffect(() => {
    if (visible || !holder.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setVisible(true);
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(holder.current);
    return () => observer.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!visible || !canvas.current || !holder.current) return;
    let cancelled = false;
    let task: { cancel: () => void } | null = null;
    (async () => {
      const page = await doc.getPage(pageNumber);
      if (cancelled || !canvas.current || !holder.current) return;
      const base = page.getViewport({ scale: 1 });
      setRatio(base.height / base.width);
      const cssWidth = holder.current.clientWidth || base.width;
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale: (cssWidth / base.width) * pixelRatio });
      const target = canvas.current;
      target.width = Math.floor(viewport.width);
      target.height = Math.floor(viewport.height);
      const render = page.render({ canvas: target, viewport });
      task = render;
      await render.promise.catch(() => undefined);
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, pageNumber, visible, zoom]);

  return (
    <div ref={holder} className="relative w-full bg-white shadow-card" style={{ aspectRatio: `1 / ${ratio}` }}>
      <canvas ref={canvas} className="block h-full w-full" aria-label={`Page ${pageNumber}`} />
    </div>
  );
}
