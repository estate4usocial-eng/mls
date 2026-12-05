"use client";

import { AlertTriangle, CheckCircle2, FileText, Loader2, RotateCw, X } from "lucide-react";
import { formatBytes } from "@/lib/studio/imageTools";
import { cn } from "@/lib/utils/cn";
import type { UploadItem } from "./useUploadQueue";

const STATUS_TEXT: Record<UploadItem["status"], string> = {
  preparing: "Checking…",
  queued: "Waiting…",
  uploading: "Uploading",
  done: "Uploaded",
  error: "Failed",
};

/** Per-file progress list for a bulk upload, with an overall bar. */
export function UploadQueueList({
  items,
  onCancel,
  onRetry,
  onClearFinished,
}: {
  items: UploadItem[];
  onCancel: (id: string) => void;
  onRetry: (id: string) => void;
  onClearFinished: () => void;
}) {
  if (items.length === 0) return null;
  const done = items.filter((i) => i.status === "done").length;
  const failed = items.filter((i) => i.status === "error").length;
  const totalBytes = items.reduce((sum, i) => sum + i.size, 0) || 1;
  const sentBytes = items.reduce((sum, i) => sum + i.size * (i.status === "done" ? 1 : i.progress), 0);
  const overall = Math.round((sentBytes / totalBytes) * 100);
  const active = done + failed < items.length;

  return (
    <section aria-label="Uploads" className="overflow-hidden rounded-[10px] border border-studio-line bg-white">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-studio-line-soft px-3 py-2.5">
        <p className="text-small font-semibold text-studio-ink" aria-live="polite">
          {active ? `Uploading ${done + failed + 1 > items.length ? items.length : done + 1} of ${items.length}` : `${done} of ${items.length} uploaded`}
          {failed ? <span className="text-studio-danger"> · {failed} failed</span> : null}
        </p>
        <span className="text-caption tabular-nums text-studio-muted">{overall}%</span>
        {done > 0 ? (
          <button type="button" onClick={onClearFinished} className="ml-auto text-caption font-semibold text-studio-muted hover:text-studio-ink">
            Clear finished
          </button>
        ) : null}
        <div className="h-1 w-full overflow-hidden rounded-full bg-[#e9e7e2]" aria-hidden>
          <span className="block h-full bg-studio-accent transition-[width] duration-300" style={{ width: `${overall}%` }} />
        </div>
      </div>
      <ul className="max-h-80 divide-y divide-studio-line-soft overflow-y-auto">
        {items.map((item) => (
          <li key={item.id} className="flex gap-3 px-3 py-2.5">
            {item.preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={item.preview} alt="" className="h-11 w-14 shrink-0 rounded-md bg-studio-soft object-cover" />
            ) : (
              <span className="grid h-11 w-14 shrink-0 place-items-center rounded-md bg-studio-soft text-studio-subtle" aria-hidden>
                <FileText className="h-5 w-5" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="min-w-0 flex-1 truncate text-caption font-semibold text-studio-ink" title={item.name}>
                  {item.name}
                </p>
                <span className="shrink-0 text-[0.6875rem] tabular-nums text-studio-muted">
                  {item.originalSize ? `${formatBytes(item.originalSize)} → ` : ""}
                  {formatBytes(item.size)}
                </span>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <div
                  role="progressbar"
                  aria-label={`${item.name} upload`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(item.progress * 100)}
                  className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[#e9e7e2]"
                >
                  <span
                    className={cn(
                      "block h-full transition-[width] duration-200",
                      item.status === "error" ? "bg-studio-danger" : item.status === "done" ? "bg-studio-success" : "bg-studio-accent",
                    )}
                    style={{ width: `${item.status === "error" ? 100 : Math.round(item.progress * 100)}%` }}
                  />
                </div>
                <span
                  className={cn(
                    "flex shrink-0 items-center gap-1 text-[0.6875rem] font-semibold",
                    item.status === "error" ? "text-studio-danger" : item.status === "done" ? "text-studio-success" : "text-studio-muted",
                  )}
                >
                  {item.status === "uploading" || item.status === "preparing" ? (
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
                  ) : item.status === "done" ? (
                    <CheckCircle2 className="h-3 w-3" aria-hidden />
                  ) : null}
                  {STATUS_TEXT[item.status]}
                  {item.status === "uploading" ? ` ${Math.round(item.progress * 100)}%` : ""}
                </span>
              </div>
              {item.error ? <p className="mt-1 text-[0.6875rem] text-studio-danger">{item.error}</p> : null}
              {item.notes.map((note) => (
                <p key={note} className="mt-1 flex items-start gap-1 text-[0.6875rem] text-studio-warning">
                  <AlertTriangle className="mt-px h-3 w-3 shrink-0" aria-hidden />
                  {note}
                </p>
              ))}
            </div>
            <div className="flex shrink-0 items-start gap-1">
              {item.status === "error" && !item.error?.startsWith("Too large") ? (
                <button
                  type="button"
                  onClick={() => onRetry(item.id)}
                  aria-label={`Retry ${item.name}`}
                  title="Retry"
                  className="grid h-7 w-7 place-items-center rounded-md text-studio-muted hover:bg-studio-hover hover:text-studio-ink"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                </button>
              ) : null}
              {item.status !== "done" ? (
                <button
                  type="button"
                  onClick={() => onCancel(item.id)}
                  aria-label={item.status === "error" ? `Dismiss ${item.name}` : `Cancel ${item.name}`}
                  title={item.status === "error" ? "Dismiss" : "Cancel"}
                  className="grid h-7 w-7 place-items-center rounded-md text-studio-muted hover:bg-studio-hover hover:text-studio-danger"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
