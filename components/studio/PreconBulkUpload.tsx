"use client";

import { useRef, useState } from "react";
import { useStudioFeedback } from "@/components/studio/StudioPolarisProvider";
import { StudioButton } from "@/components/studio/StudioButton";
import type { BulkUploadResult } from "@/lib/api/studioAdmin";
import { useBulkUploadPrecon } from "@/lib/queries/studioAdmin";
import { cn } from "@/lib/utils/cn";

const COLUMNS =
  "wp_id, title, slug, status, price, bedrooms, bathrooms, garages, area, lot_size, latitude, longitude, address";

/**
 * CSV/Excel import over the existing bulk endpoint. Rows upsert by `wp_id`,
 * so re-uploading a corrected sheet updates projects instead of duplicating.
 */
export function PreconBulkUpload() {
  const feedback = useStudioFeedback();
  const input = useRef<HTMLInputElement>(null);
  const upload = useBulkUploadPrecon();
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<BulkUploadResult | null>(null);
  const [open, setOpen] = useState(false);

  async function submit() {
    if (!file) return;
    const accepted = await feedback.confirm({
      title: "Import this spreadsheet?",
      message: `“${file.name}” will create or update projects by wp_id. Existing matching projects are overwritten.`,
      confirmLabel: "Import now",
    });
    if (!accepted) return;
    setResult(null);
    try {
      const next = await upload.mutateAsync(file);
      setResult(next);
      setFile(null);
      if (input.current) input.current.value = "";
      const parts = [
        next.created ? `${next.created} created` : null,
        next.updated ? `${next.updated} updated` : null,
        next.skipped ? `${next.skipped} skipped` : null,
      ].filter(Boolean);
      feedback.toast(parts.length ? `Import finished — ${parts.join(", ")}.` : "Import finished.");
      if (next.errors.length > 0) {
        feedback.toast(`${next.errors.length} row${next.errors.length === 1 ? "" : "s"} had errors.`, {
          error: true,
        });
      }
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Could not import that spreadsheet.";
      feedback.toast(message, { error: true });
    }
  }

  return (
    <section className="rounded-xl border border-[#e3e3e3] bg-white shadow-sm">
      <button
        type="button"
        className="flex w-full items-center gap-2 px-4 py-3 text-left sm:px-5"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span
          className={cn(
            "grid h-5 w-5 shrink-0 place-items-center rounded-md text-[#6d7175] transition-transform",
            open && "rotate-90",
          )}
          aria-hidden="true"
        >
          ›
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[0.9375rem] font-semibold text-[#202223]">Import from spreadsheet</span>
          <span className="mt-0.5 block text-caption text-[#6d7175]">
            Upsert by wp_id · CSV or Excel
          </span>
        </span>
        <span className="shrink-0 text-caption font-medium text-navy">{open ? "Hide" : "Show"}</span>
      </button>

      {open ? (
        <div className="space-y-3 border-t border-[#e3e3e3] px-4 py-4 sm:px-5">
          <p className="text-caption text-[#6d7175]">
            Columns: <code className="rounded bg-[#f6f6f7] px-1 py-0.5 text-[#202223]">{COLUMNS}</code>.{" "}
            <code className="rounded bg-[#f6f6f7] px-1 py-0.5 text-[#202223]">wp_id</code> is required. Existing
            ids update; photos and documents are added in the editor.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={input}
              type="file"
              accept=".csv,.xlsx,.xls"
              aria-label="Spreadsheet to import"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              className="max-w-full text-caption text-[#6d7175] file:mr-3 file:rounded-md file:border file:border-[#c9cccf] file:bg-white file:px-3 file:py-1.5 file:text-caption file:font-medium file:text-[#202223] hover:file:bg-[#f6f6f7]"
            />
            <StudioButton
              type="button"
              size="sm"
              variant="primary"
              onClick={() => void submit()}
              disabled={!file}
              loading={upload.isPending}
            >
              Import
            </StudioButton>
            {file ? (
              <button
                type="button"
                className="inline-flex h-9 items-center rounded-md px-2.5 text-caption font-medium text-[#6d7175] hover:bg-[#f6f6f7] hover:text-[#202223]"
                onClick={() => {
                  setFile(null);
                  if (input.current) input.current.value = "";
                }}
              >
                Clear file
              </button>
            ) : null}
          </div>
          {upload.error ? (
            <p role="alert" className="text-caption text-[#d72c0d]">
              {upload.error.message}
            </p>
          ) : null}
          {result ? (
            <div
              role="status"
              className="rounded-lg border border-[#e3e3e3] bg-[#fafbfb] px-3 py-2.5 text-caption text-[#202223]"
            >
              <p>
                {result.created} created · {result.updated} updated · {result.skipped} skipped
              </p>
              {result.errors.length > 0 ? (
                <ul className="mt-2 list-disc space-y-0.5 pl-5 text-[#d72c0d]">
                  {result.errors.slice(0, 20).map((error) => (
                    <li key={`${error.row}-${error.wpId}`}>
                      Row {error.row}
                      {error.wpId ? ` (wp_id ${error.wpId})` : ""}: {error.error}
                    </li>
                  ))}
                  {result.errors.length > 20 ? <li>…and {result.errors.length - 20} more</li> : null}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
