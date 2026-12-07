"use client";

import { ImageIcon } from "lucide-react";
import { useState } from "react";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { cn } from "@/lib/utils/cn";

export function TextControl({
  label,
  value,
  max,
  error,
  onChange,
  onBlur,
  hint,
  multiline,
  id: idProp,
}: {
  label: string;
  /** Needed when the same label repeats on one screen. */
  id?: string;
  value: string;
  max: number;
  error?: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  hint?: string;
  multiline?: boolean;
}) {
  const id = idProp ?? label.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const over = value.length > max;
  return (
    <Field label={label} htmlFor={id} hint={hint || `${value.length}/${max}`} error={error || (over ? `Keep this to ${max} characters.` : null)}>
      {multiline ? (
        <Textarea
          id={id}
          value={value}
          rows={3}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          aria-invalid={over || !!error}
        />
      ) : (
        <Input
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          aria-invalid={over || !!error}
        />
      )}
    </Field>
  );
}

export function ImageControl({
  label,
  url,
  alt,
  role,
  error,
  altError,
  onChange,
}: {
  label: string;
  url: string;
  alt: string;
  /**
   * "logo" allows small marks and shows them uncropped on a dark tile.
   * "avatar" is a square-ish portrait shown as a circle; it has no alt text
   * because the person's name is printed beside it.
   */
  role: "hero" | "section" | "logo" | "avatar";
  error?: string;
  altError?: string;
  onChange: (next: { url: string; alt: string }) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const min =
    role === "hero" ? [1600, 900] : role === "logo" ? [120, 40] : role === "avatar" ? [120, 120] : [800, 450];
  const isLogo = role === "logo";
  const isAvatar = role === "avatar";

  async function upload(file: File) {
    setUploadError(null);
    if (file.size > 8 * 1024 * 1024) {
      setUploadError("Images must be 8 MB or smaller.");
      return;
    }
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) {
      setUploadError("Upload a JPEG, PNG, or WebP image.");
      return;
    }
    if (bitmap.width < min[0] || bitmap.height < min[1]) {
      setUploadError(`Use an image at least ${min[0]}×${min[1]} pixels so it stays sharp.`);
      bitmap.close();
      return;
    }
    bitmap.close();
    const body = new FormData();
    body.append("file", file);
    body.append("role", role);
    setUploading(true);
    try {
      const response = await fetch("/api/studio/site/media", { method: "POST", body });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setUploadError(typeof data?.error === "string" ? data.error : "Could not upload that image.");
        return;
      }
      onChange({ url: data.url, alt });
    } catch {
      setUploadError("Could not upload that image.");
    } finally {
      setUploading(false);
    }
  }

  const hasImage = Boolean(url.trim());

  return (
    <div className="space-y-4 rounded-[10px] border border-studio-line bg-studio-soft p-3 sm:p-4">
      <div className="flex flex-col gap-4 min-[600px]:flex-row min-[600px]:items-start">
        <div
          className={cn(
            "relative grid shrink-0 place-items-center overflow-hidden border",
            isAvatar ? "size-24 rounded-full" : "aspect-video w-full rounded-lg min-[600px]:w-44",
            isLogo ? "bg-[#151515] p-3" : "bg-white",
            hasImage ? "border-studio-line" : "border-dashed border-studio-input",
          )}
        >
          {hasImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="" className={cn("h-full w-full", isLogo ? "object-contain" : "object-cover")} />
          ) : (
            <span className="flex flex-col items-center gap-1 text-caption text-studio-subtle">
              <ImageIcon className="h-5 w-5" aria-hidden />
              {isAvatar ? "No photo" : "No image yet"}
            </span>
          )}
          {uploading ? (
            <span className="absolute inset-0 grid place-items-center bg-white/75 text-caption font-medium text-studio-ink">
              Uploading…
            </span>
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <Field label={label} htmlFor={`${label}-file`} hint={`At least ${min[0]}×${min[1]} pixels, 8 MB max.`} error={error || uploadError}>
            <Input id={`${label}-url`} value={url} placeholder="https://…" onChange={(event) => onChange({ url: event.target.value, alt })} />
            <input
              id={`${label}-file`}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="mt-2 block w-full text-caption text-studio-muted file:mr-3 file:cursor-pointer file:rounded-studio-control file:border file:border-solid file:border-studio-line file:bg-white file:px-3 file:py-1.5 file:text-caption file:font-semibold file:text-studio-ink hover:file:bg-studio-hover disabled:opacity-60"
              disabled={uploading}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void upload(file);
              }}
            />
          </Field>
        </div>
      </div>
      {isAvatar ? null : <TextControl label="Alt text" value={alt} max={140} error={altError} onChange={(next) => onChange({ url, alt: next })} hint={isLogo ? "Required. Name the brokerage as written on the logo." : "Required. Describe the photo for people who cannot see it."} />}
      {uploading && <p className="sr-only" role="status">Uploading…</p>}
    </div>
  );
}
