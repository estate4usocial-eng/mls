"use client";

import { Check, ImagePlus, Loader2, RefreshCw, Trash2, X } from "lucide-react";
import {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils/cn";

/* -------------------------------------------------------------------------- */
/* Auto-growing textarea (title, excerpt)                                     */
/* -------------------------------------------------------------------------- */

export const AutoTextarea = forwardRef<HTMLTextAreaElement, ComponentPropsWithoutRef<"textarea">>(function AutoTextarea(
  { className, value, ...props },
  ref,
) {
  const inner = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(ref, () => inner.current as HTMLTextAreaElement);

  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return <textarea ref={inner} rows={1} value={value} className={cn("block w-full resize-none overflow-hidden", className)} {...props} />;
});

/* -------------------------------------------------------------------------- */
/* Tags: chips over the comma-separated string the API stores                 */
/* -------------------------------------------------------------------------- */

export const parseTags = (value: string) =>
  value
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

export function TagInput({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  const [draft, setDraft] = useState("");
  const tags = parseTags(value);

  function commit(raw: string) {
    const next = raw
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean)
      .filter((t) => !tags.some((existing) => existing.toLowerCase() === t.toLowerCase()));
    if (next.length) onChange([...tags, ...next].join(", "));
    setDraft("");
  }

  return (
    <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border border-studio-input bg-white px-2 py-1.5 focus-within:border-studio-accent-dark">
      {tags.map((tag) => (
        <span key={tag} className="inline-flex items-center gap-1 rounded-full bg-studio-chip py-0.5 pl-2.5 pr-1 text-caption text-studio-ink">
          {tag}
          <button
            type="button"
            onClick={() => onChange(tags.filter((t) => t !== tag).join(", "))}
            aria-label={`Remove tag ${tag}`}
            className="grid h-5 w-5 place-items-center rounded-full text-studio-muted hover:bg-white hover:text-studio-ink"
          >
            <X className="h-3 w-3" aria-hidden />
          </button>
        </span>
      ))}
      <input
        id={id}
        value={draft}
        onChange={(e) => {
          const v = e.target.value;
          if (v.includes(",")) commit(v);
          else setDraft(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit(draft);
          } else if (e.key === "Backspace" && !draft && tags.length) {
            onChange(tags.slice(0, -1).join(", "));
          }
        }}
        onBlur={() => draft && commit(draft)}
        placeholder={tags.length ? "Add tag…" : "market, toronto…"}
        className="h-7 min-w-[6rem] flex-1 border-0 bg-transparent px-1 text-small text-studio-ink outline-none placeholder:text-studio-subtle focus:shadow-none"
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Cover image: hero at the top of the writing canvas, drop or pick a file     */
/* -------------------------------------------------------------------------- */

export const COVER_MAX_BYTES = 5 * 1024 * 1024;
const COVER_TYPES = /^image\/(png|jpeg|webp|gif)$/;

export function CoverImage({
  url,
  alt,
  uploading,
  onFile,
  onRemove,
  onReject,
  readOnly = false,
}: {
  url: string | null;
  alt: string;
  uploading: boolean;
  onFile: (file: File) => void;
  onRemove: () => void;
  onReject: (message: string) => void;
  /** View only: the image without the add / replace / remove controls. */
  readOnly?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  function take(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    if (!COVER_TYPES.test(file.type)) return onReject("Cover images must be JPEG, PNG, WebP or GIF.");
    if (file.size > COVER_MAX_BYTES) {
      return onReject(`That image is ${(file.size / 1048576).toFixed(1)} MB. Cover images must be 5 MB or smaller.`);
    }
    onFile(file);
  }

  const dropProps = {
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      if (!over) setOver(true);
    },
    onDragLeave: () => setOver(false),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setOver(false);
      if (!uploading) take(e.dataTransfer.files);
    },
  };

  const picker = (
    <input
      ref={input}
      type="file"
      accept="image/png,image/jpeg,image/webp,image/gif"
      className="sr-only"
      tabIndex={-1}
      aria-hidden
      onChange={(e) => {
        take(e.target.files);
        e.target.value = "";
      }}
    />
  );

  if (readOnly) {
    if (!url) return null;
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={url} alt={alt} className="aspect-[21/9] w-full rounded-t-studio-card bg-studio-soft object-cover" />
    );
  }

  if (!url) {
    return (
      <div {...dropProps} className="px-5 pt-5 sm:px-8 sm:pt-7">
        <button
          id="post-cover"
          type="button"
          onClick={() => input.current?.click()}
          disabled={uploading}
          className={cn(
            "flex w-full items-center justify-center gap-2 rounded-[10px] border border-dashed px-4 py-5 text-small font-medium transition-colors disabled:opacity-60",
            over
              ? "border-studio-accent-dark bg-studio-accent-soft text-studio-ink"
              : "border-studio-line bg-studio-soft text-studio-muted hover:border-studio-ink/40 hover:text-studio-ink",
          )}
        >
          {uploading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ImagePlus className="h-4 w-4" aria-hidden />}
          {uploading ? "Uploading cover…" : over ? "Drop to use as cover" : "Add a cover image"}
          <span className="hidden font-normal text-studio-subtle sm:inline">· drag & drop · 16:9 · max 5 MB</span>
        </button>
        {picker}
      </div>
    );
  }

  return (
    <div {...dropProps} className="group relative">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={alt} className="aspect-[21/9] w-full rounded-t-studio-card bg-studio-soft object-cover" />
      <div
        className={cn(
          "absolute inset-0 flex items-end justify-end gap-2 rounded-t-studio-card bg-gradient-to-t from-black/45 via-transparent p-3 transition-opacity",
          over || uploading ? "opacity-100" : "opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100",
        )}
      >
        {over ? (
          <span className="absolute inset-0 grid place-items-center rounded-t-studio-card bg-black/40 text-small font-semibold text-white">
            Drop to replace the cover
          </span>
        ) : null}
        <OverlayButton id="post-cover" onClick={() => input.current?.click()} disabled={uploading}>
          {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <RefreshCw className="h-3.5 w-3.5" aria-hidden />}
          {uploading ? "Uploading…" : "Replace"}
        </OverlayButton>
        <OverlayButton onClick={onRemove} disabled={uploading}>
          <Trash2 className="h-3.5 w-3.5" aria-hidden />
          Remove
        </OverlayButton>
      </div>
      {picker}
    </div>
  );
}

function OverlayButton({ children, ...props }: ComponentPropsWithoutRef<"button">) {
  return (
    <button
      type="button"
      {...props}
      className="relative inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/95 px-3 text-caption font-semibold text-studio-ink shadow-sm backdrop-blur hover:bg-white disabled:opacity-60"
    >
      {children}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* Length meter: counter + bar that turns green inside the ideal range        */
/* -------------------------------------------------------------------------- */

export function LengthMeter({ value, min, max }: { value: number; min: number; max: number }) {
  const tone = value === 0 ? "empty" : value > max ? "over" : value >= min ? "good" : "short";
  const pct = Math.min(100, Math.round((value / max) * 100));
  return (
    <div className="mt-1.5 flex items-center gap-2" aria-hidden>
      <div className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-[#ecebe7]">
        <span
          className={cn(
            "block h-full transition-[width] duration-200",
            tone === "good" ? "bg-studio-success" : tone === "over" ? "bg-studio-danger" : "bg-studio-accent",
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span
        className={cn(
          "text-[0.6875rem] tabular-nums",
          tone === "good" ? "text-studio-success" : tone === "over" ? "text-studio-danger" : "text-studio-subtle",
        )}
      >
        {value}/{max}
      </span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Checklist row (publish readiness, SEO checks)                              */
/* -------------------------------------------------------------------------- */

export interface CheckItem {
  id: string;
  label: string;
  ok: boolean;
  hint?: string;
  onFix?: () => void;
}

export function CheckList({ items }: { items: CheckItem[] }) {
  return (
    <ul className="space-y-0.5">
      {items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            onClick={item.onFix}
            disabled={!item.onFix}
            className="flex w-full items-start gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors enabled:hover:bg-studio-hover"
          >
            <span
              className={cn(
                "mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full",
                item.ok ? "bg-studio-success text-white" : "border-[1.5px] border-studio-line bg-white",
              )}
              aria-hidden
            >
              {item.ok ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : null}
            </span>
            <span className="min-w-0">
              <span className={cn("block text-small", item.ok ? "text-studio-ink-soft" : "font-medium text-studio-ink")}>
                <span className="sr-only">{item.ok ? "Done: " : "To do: "}</span>
                {item.label}
              </span>
              {item.hint && !item.ok ? <span className="block text-caption text-studio-muted">{item.hint}</span> : null}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/* -------------------------------------------------------------------------- */
/* Sidebar panel                                                              */
/* -------------------------------------------------------------------------- */

export function Panel({
  title,
  description,
  actions,
  children,
  className,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-studio-card border border-studio-line bg-white p-4 shadow-studio", className)}>
      <div className="mb-3 flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-small font-semibold text-studio-ink">{title}</h3>
          {description ? <p className="mt-0.5 text-caption text-studio-muted">{description}</p> : null}
        </div>
        {actions}
      </div>
      <div className="space-y-3.5">{children}</div>
    </section>
  );
}

export function FieldRow({
  label,
  htmlFor,
  hint,
  aside,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center gap-2">
        <label htmlFor={htmlFor} className="text-caption font-semibold text-studio-ink">
          {label}
        </label>
        {aside ? <span className="ml-auto">{aside}</span> : null}
      </div>
      {children}
      {hint ? <p className="mt-1 text-caption text-studio-muted">{hint}</p> : null}
    </div>
  );
}

export const inputClass =
  "h-10 w-full rounded-lg border border-studio-input bg-white px-3 text-control text-studio-ink placeholder:text-studio-subtle";
export const textareaClass =
  "w-full rounded-lg border border-studio-input bg-white px-3 py-2 text-control text-studio-ink placeholder:text-studio-subtle";
