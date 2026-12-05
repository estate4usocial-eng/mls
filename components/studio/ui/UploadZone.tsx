"use client";

import { UploadCloud } from "lucide-react";
import { useId, useRef, useState, type DragEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import { StudioButton } from "../StudioButton";

/**
 * Dashed drop area (reference `.upload`). Hands the chosen/dropped files to
 * `onFiles` straight away; the caller owns upload state.
 */
export function UploadZone({
  title,
  description,
  accept,
  multiple = true,
  onFiles,
  busy,
  buttonLabel = "Choose files",
  children,
  compact,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  accept?: string;
  multiple?: boolean;
  onFiles: (files: FileList) => void;
  busy?: boolean;
  buttonLabel?: string;
  /** Extra actions next to the button. */
  children?: ReactNode;
  compact?: boolean;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const id = useId();

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setOver(false);
    if (busy) return;
    if (event.dataTransfer.files?.length) onFiles(event.dataTransfer.files);
  }

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        if (!over) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      aria-describedby={description ? `${id}-desc` : undefined}
      className={cn(
        "rounded-[10px] border-[1.5px] border-dashed text-center transition-colors",
        compact ? "px-3 py-3" : "px-4 py-[18px]",
        over ? "border-studio-accent-dark bg-studio-accent-soft" : "border-[#d3d0c9] bg-studio-soft",
        className,
      )}
    >
      {!compact ? <UploadCloud className="mx-auto mb-2 h-6 w-6 text-studio-subtle" aria-hidden /> : null}
      <strong className="mb-1 block text-small font-semibold text-studio-ink">{title}</strong>
      {description ? (
        <p id={`${id}-desc`} className="mb-3 text-caption text-studio-muted">
          {description}
        </p>
      ) : null}
      <input
        ref={input}
        type="file"
        multiple={multiple}
        accept={accept}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          if (event.target.files?.length) onFiles(event.target.files);
          event.target.value = "";
        }}
      />
      <div className="flex flex-wrap items-center justify-center gap-2">
        <StudioButton size="sm" variant="secondary" loading={busy} onClick={() => input.current?.click()}>
          {busy ? "Uploading…" : buttonLabel}
        </StudioButton>
        {children}
      </div>
    </div>
  );
}
