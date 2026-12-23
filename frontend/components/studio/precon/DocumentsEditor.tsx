"use client";

import { useId, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ExternalLink, Link2, Plus, Trash2, UploadCloud } from "lucide-react";
import { StudioButton } from "@/components/studio/StudioButton";
import { StudioSelect } from "@/components/studio/StudioSelect";
import { Input } from "@/components/ui/Field";
import {
  DOCUMENT_LABELS,
  MAX_DOCUMENTS,
  emptyDocument,
  fileLabel,
  type DocumentGroup,
  type ProjectDocument,
} from "@/lib/precon/form";
import { formatBytes } from "@/lib/studio/imageTools";
import { uploadPreconAssetWithProgress, MAX_UPLOAD_BYTES } from "@/lib/studio/uploadAsset";
import { cn } from "@/lib/utils/cn";

const GROUPS: ReadonlyArray<{ group: DocumentGroup; eyebrow?: string; title: string; note: string; add: string }> = [
  {
    group: "plans",
    eyebrow: "Download project documents",
    title: "Price list & floor plans",
    note: "Select the relevant home type to access its latest price list and floor plans.",
    add: "Add price list / floor plan row",
  },
  {
    group: "finishes",
    title: "Features, finishes & site plan",
    note: "Download the relevant documents for each home type.",
    add: "Add features / site plan row",
  },
];

/** A new list, or an update applied to the latest one (uploads finish later). */
export type DocumentsChange = (next: ProjectDocument[] | ((prev: ProjectDocument[]) => ProjectDocument[])) => void;

const ACCEPTED = /^(application\/pdf|image\/(jpeg|png|webp|gif))$/;

/**
 * 09 · Documents & files. Every file has a label, an optional home type, and
 * comes from a link or an upload. Released to visitors one by one, after
 * phone verification (the links stay private).
 */
export function DocumentsEditor({
  documents,
  homeTypeNames,
  onChange,
  error,
}: {
  documents: ProjectDocument[];
  homeTypeNames: string[];
  onChange: DocumentsChange;
  error?: string;
}) {
  return (
    <div className="space-y-6">
      {error ? (
        <p className="rounded-lg border border-studio-danger-line bg-studio-danger-soft px-3 py-2 text-caption text-studio-danger" role="alert">
          {error}
        </p>
      ) : null}
      {GROUPS.map((spec) => (
        <DocumentGroupEditor
          key={spec.group}
          spec={spec}
          documents={documents}
          homeTypeNames={homeTypeNames}
          onChange={onChange}
        />
      ))}
    </div>
  );
}

function DocumentGroupEditor({
  spec,
  documents,
  homeTypeNames,
  onChange,
}: {
  spec: (typeof GROUPS)[number];
  documents: ProjectDocument[];
  homeTypeNames: string[];
  onChange: DocumentsChange;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [uploads, setUploads] = useState<Record<number, number>>({});
  const [errors, setErrors] = useState<Record<number, string>>({});
  const rows = documents.map((doc, index) => ({ doc, index })).filter(({ doc }) => doc.group === spec.group);
  const full = documents.length >= MAX_DOCUMENTS;

  const patch = (index: number, change: Partial<ProjectDocument>) =>
    onChange(documents.map((doc, i) => (i === index ? { ...doc, ...change } : doc)));

  /** Upload one file into row `index` (keeps the row's label if it has one). */
  async function upload(index: number, file: File) {
    setErrors((e) => ({ ...e, [index]: "" }));
    if (file.type && !ACCEPTED.test(file.type)) {
      setErrors((e) => ({ ...e, [index]: "Upload a PDF or an image." }));
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setErrors((e) => ({ ...e, [index]: `Too large (${formatBytes(file.size)}). Files must be 25 MB or smaller — or paste a link instead.` }));
      return;
    }
    setUploads((u) => ({ ...u, [index]: 0 }));
    try {
      const asset = await uploadPreconAssetWithProgress(file, {
        onProgress: (p) => setUploads((u) => ({ ...u, [index]: p })),
      });
      onChange((prev) =>
        prev.map((doc, i) =>
          i === index
            ? { ...doc, url: asset.url, mimeType: asset.mimeType || file.type, label: doc.label || file.name.replace(/\.[^.]+$/, "") }
            : doc,
        ),
      );
    } catch (caught) {
      setErrors((e) => ({ ...e, [index]: caught instanceof Error ? caught.message : "Could not upload that file." }));
    } finally {
      setUploads((u) => {
        const next = { ...u };
        delete next[index];
        return next;
      });
    }
  }

  /** Several files at once: one new row per file. Rows whose upload fails stay, with the error. */
  async function uploadMany(files: FileList | null) {
    const list = Array.from(files ?? []).slice(0, Math.max(0, MAX_DOCUMENTS - documents.length));
    if (!list.length) return;
    const first = documents.length;
    onChange((prev) => [...prev, ...list.map((file) => ({ ...emptyDocument(spec.group), label: file.name.replace(/\.[^.]+$/, "") }))]);
    await Promise.all(list.map((file, k) => upload(first + k, file)));
  }

  const move = (index: number, delta: -1 | 1) => {
    const position = rows.findIndex((row) => row.index === index);
    const other = rows[position + delta];
    if (!other) return;
    const next = [...documents];
    [next[index], next[other.index]] = [next[other.index], next[index]];
    onChange(next);
  };

  return (
    <section className="rounded-[12px] border border-studio-line p-4">
      {spec.eyebrow ? <p className="text-[0.6875rem] font-semibold uppercase tracking-wide text-studio-accent">{spec.eyebrow}</p> : null}
      <h3 className="text-small font-semibold text-studio-ink">{spec.title}</h3>
      <p className="text-caption text-studio-muted">{spec.note}</p>

      <datalist id={`${id}-labels`}>
        {DOCUMENT_LABELS[spec.group].map((label) => (
          <option key={label} value={label} />
        ))}
      </datalist>

      <div className="mt-3 flex flex-col items-center gap-2 rounded-[10px] border border-dashed border-studio-input bg-studio-hover/40 px-4 py-4 text-center">
        <p className="text-caption text-studio-muted">PDF or image · unlimited files · up to 25 MB each (paste a link for larger files)</p>
        <div className="flex flex-wrap justify-center gap-2">
          <input
            ref={input}
            type="file"
            multiple
            accept="application/pdf,.pdf,image/*"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              void uploadMany(e.target.files);
              e.target.value = "";
            }}
          />
          <StudioButton size="sm" variant="secondary" disabled={full} onClick={() => input.current?.click()}>
            <UploadCloud className="h-3.5 w-3.5" aria-hidden />
            Upload files
          </StudioButton>
          <StudioButton size="sm" variant="secondary" disabled={full} onClick={() => onChange([...documents, emptyDocument(spec.group)])}>
            <Plus className="h-3.5 w-3.5" aria-hidden />
            {spec.add}
          </StudioButton>
        </div>
        <p className="text-caption text-studio-subtle">
          {rows.length} {rows.length === 1 ? "item" : "items"}
        </p>
      </div>

      {rows.length === 0 ? <p className="mt-3 text-caption text-studio-muted">Nothing added yet.</p> : null}

      <ul className="mt-3 space-y-3">
        {rows.map(({ doc, index }, position) => {
          const progress = uploads[index];
          const rowId = `${id}-${index}`;
          return (
            <li key={index} className="rounded-[10px] border border-studio-line bg-white p-3">
              <div className="grid gap-3 min-[700px]:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
                <div className="space-y-1">
                  <label htmlFor={`${rowId}-label`} className="text-caption font-medium text-studio-ink">
                    Label
                  </label>
                  <Input
                    id={`${rowId}-label`}
                    value={doc.label}
                    list={`${id}-labels`}
                    maxLength={160}
                    placeholder={spec.group === "plans" ? "e.g. Townhome price list" : "e.g. Site plan"}
                    onChange={(e) => patch(index, { label: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor={`${rowId}-type`} className="text-caption font-medium text-studio-ink">
                    Home type
                  </label>
                  <StudioSelect id={`${rowId}-type`} value={doc.homeType} onChange={(e) => patch(index, { homeType: e.target.value })}>
                    <option value="">All / general</option>
                    {homeTypeNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                    {doc.homeType && !homeTypeNames.includes(doc.homeType) ? <option value={doc.homeType}>{doc.homeType}</option> : null}
                  </StudioSelect>
                </div>
              </div>

              <div className="mt-3 space-y-1">
                <p className="text-caption font-medium text-studio-ink">File — paste a link or upload</p>
                <div className="flex flex-col gap-2 min-[700px]:flex-row min-[700px]:items-center">
                  <div className="relative min-w-0 flex-1">
                    <Link2 className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-studio-subtle" aria-hidden />
                    <Input
                      id={`${rowId}-url`}
                      aria-label={`${doc.label || "Document"} file URL`}
                      type="url"
                      value={doc.url}
                      placeholder="https://…"
                      className="pl-8"
                      onChange={(e) => {
                        const url = e.target.value;
                        patch(index, { url, mimeType: "", label: doc.label || (url.startsWith("http") ? fileLabel(url) : "") });
                      }}
                    />
                  </div>
                  <RowUpload
                    busy={progress !== undefined}
                    hasFile={Boolean(doc.url)}
                    onFile={(file) => void upload(index, file)}
                  />
                </div>
                {progress !== undefined ? (
                  <div className="flex items-center gap-2 pt-1" role="progressbar" aria-label="Upload" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
                    <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[#e9e7e2]">
                      <span className="block h-full bg-studio-accent transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
                    </span>
                    <span className="text-[0.6875rem] tabular-nums text-studio-muted">{Math.round(progress * 100)}%</span>
                  </div>
                ) : null}
                {errors[index] ? (
                  <p className="text-caption text-studio-danger" role="alert">
                    {errors[index]}
                  </p>
                ) : null}
                {doc.url && !/^https?:\/\//i.test(doc.url) ? (
                  <p className="text-caption text-studio-danger">The link must start with https://</p>
                ) : null}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-studio-line-soft pt-2">
                <span className="text-caption text-studio-muted">
                  {doc.url ? (
                    <a href={doc.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-studio-ink hover:underline">
                      <ExternalLink className="h-3 w-3" aria-hidden />
                      Open file
                    </a>
                  ) : (
                    "No file yet — rows without a file are not saved."
                  )}
                </span>
                <span className="flex items-center gap-1">
                  <IconButton label="Move up" disabled={position === 0} onClick={() => move(index, -1)}>
                    <ArrowUp className="h-3.5 w-3.5" />
                  </IconButton>
                  <IconButton label="Move down" disabled={position === rows.length - 1} onClick={() => move(index, 1)}>
                    <ArrowDown className="h-3.5 w-3.5" />
                  </IconButton>
                  <IconButton label="Remove" danger onClick={() => onChange(documents.filter((_, i) => i !== index))}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </IconButton>
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function RowUpload({ busy, hasFile, onFile }: { busy: boolean; hasFile: boolean; onFile: (file: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf,image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = "";
        }}
      />
      <StudioButton size="sm" variant="secondary" disabled={busy} onClick={() => input.current?.click()}>
        <UploadCloud className="h-3.5 w-3.5" aria-hidden />
        {busy ? "Uploading…" : hasFile ? "Replace with upload" : "Upload file"}
      </StudioButton>
    </>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "grid h-8 w-8 place-items-center rounded-lg border border-studio-line text-studio-muted transition-colors disabled:pointer-events-none disabled:opacity-35",
        danger ? "hover:border-studio-danger-line hover:bg-studio-danger-soft hover:text-studio-danger" : "hover:bg-studio-hover hover:text-studio-ink",
      )}
    >
      {children}
    </button>
  );
}
