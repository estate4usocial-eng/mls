"use client";

import { useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 2;

/**
 * A read-only PDF: each page drawn onto a canvas by pdf.js, so there is no
 * browser PDF toolbar with its Download and Print buttons, no file link, and
 * no text to select. Right-click, dragging and printing the page are blocked.
 *
 * This stops casual saving, not a determined visitor: whatever a browser
 * shows can still be screenshotted or pulled from the network panel.
 */
export function ReadOnlyPdf({ src, title }: { src: string; title: string }) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState(false);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    let cancelled = false;
    let loaded: PDFDocumentProxy | null = null;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        if (!pdfjs.GlobalWorkerOptions.workerPort) {
          pdfjs.GlobalWorkerOptions.workerPort = new Worker(
            new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url),
            { type: "module" },
          );
        }
        loaded = await pdfjs.getDocument({ url: src }).promise;
        if (cancelled) {
          void loaded.destroy();
          return;
        }
        setDoc(loaded);
      } catch {
        if (!cancelled) setError(true);
      }
    })();
    return () => {
      cancelled = true;
      if (loaded) void loaded.destroy();
    };
  }, [src]);

  if (error) {
    return (
      <div className="rounded-surface border border-line bg-surface-alt p-8 text-center">
        <p className="text-body text-ink">This document could not be shown.</p>
        <p className="mt-1 text-small text-ink-muted">Please refresh the page or try again later.</p>
      </div>
    );
  }

  return (
    <section
      aria-label={title}
      className="read-only-document select-none overflow-hidden rounded-surface border border-line bg-surface-alt"
      onContextMenu={(event) => event.preventDefault()}
      onDragStart={(event) => event.preventDefault()}
    >
      <div className="flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-2">
        <p className="truncate text-small font-medium text-ink">
          {doc ? `${doc.numPages} ${doc.numPages === 1 ? "page" : "pages"}` : "Loading document…"}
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
      <div className="max-h-[80vh] min-h-[24rem] overflow-auto p-3 sm:p-5">
        {doc ? (
          <div className="mx-auto space-y-4" style={{ width: `${zoom * 100}%`, maxWidth: zoom <= 1 ? "56rem" : undefined }}>
            {Array.from({ length: doc.numPages }, (_, index) => (
              <PdfPage key={index} doc={doc} pageNumber={index + 1} zoom={zoom} />
            ))}
          </div>
        ) : (
          <div className="mx-auto h-[60vh] max-w-4xl animate-pulse rounded bg-white" />
        )}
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
    <div
      ref={holder}
      className="relative w-full bg-white shadow-card"
      style={{ aspectRatio: `1 / ${ratio}` }}
    >
      <canvas ref={canvas} className="block h-full w-full" aria-label={`Page ${pageNumber}`} />
    </div>
  );
}
