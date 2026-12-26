"use client";

import { useId, useState } from "react";
import {
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Link2,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useModuleGates } from "@/components/studio/StudioAccessProvider";
import { StudioButton } from "@/components/studio/StudioButton";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { Card } from "@/components/studio/ui/Card";
import { UploadZone } from "@/components/studio/ui/UploadZone";
import { useStudioConfirm } from "@/components/studio/useStudioConfirm";
import { FormDialog } from "@/components/ui/Dialogs";
import { Switch } from "@/components/ui/Switch";
import {
  RESOURCE_FILE_ACCEPT,
  RESOURCE_MAX_BYTES,
  formatFileSize,
  isExternalLink,
  mapResource,
  resourceHref,
  resourceMeta,
  type ResourceKind,
  type ResourceSection,
  type SiteResource,
} from "@/lib/api/resources";
import { HttpError, fetchJson } from "@/lib/queries/fetcher";
import { cn } from "@/lib/utils/cn";

/** Per section: how many cards the homepage shows, and the words this screen uses. */
const COPY: Record<
  ResourceSection,
  { homepage: number; noun: string; empty: string; dialog: string; defaultKind: ResourceKind; cover: string; coverHint: string }
> = {
  resources: {
    homepage: 4,
    noun: "resource",
    empty: "No resources yet. Add a PDF guide or a link to get started.",
    dialog: "Upload a guide for visitors to read on the site, or link to a page.",
    defaultKind: "file",
    cover: "Cover image (optional)",
    coverHint: "JPEG, PNG or WebP. Without one, the card shows a file icon.",
  },
  research: {
    homepage: 3,
    noun: "card",
    empty: "No research cards yet. Add one with a preview photo and a link.",
    dialog: "A preview photo, a title and where the card goes: a page, an outside link or a file.",
    defaultKind: "link",
    cover: "Preview photo",
    coverHint: "JPEG, PNG or WebP, at least 800×450. Shown at the top of the card.",
  },
};

const inputClass =
  "h-10 w-full rounded-lg border border-studio-input bg-white px-3 text-small text-studio-ink outline-none transition-colors placeholder:text-studio-subtle hover:border-studio-subtle focus:border-studio-accent-dark disabled:cursor-not-allowed disabled:bg-studio-soft";

type Filter = "all" | "shown" | "hidden";
const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "all", label: "All" },
  { id: "shown", label: "On the site" },
  { id: "hidden", label: "Hidden" },
];

type Draft = {
  id: number | null;
  title: string;
  slug: string;
  tag: string;
  description: string;
  coverImageUrl: string;
  kind: ResourceKind;
  fileUrl: string;
  fileName: string;
  fileSize: number | null;
  linkUrl: string;
  isActive: boolean;
  displayOrder: string;
};

function draftFrom(resource: SiteResource | null, nextOrder: number, defaultKind: ResourceKind): Draft {
  return {
    id: resource?.id ?? null,
    title: resource?.title ?? "",
    slug: resource?.slug ?? "",
    tag: resource?.tag ?? "",
    description: resource?.description ?? "",
    coverImageUrl: resource?.coverImageUrl ?? "",
    kind: resource?.kind ?? defaultKind,
    fileUrl: resource?.fileUrl ?? "",
    fileName: resource?.fileName ?? "",
    fileSize: resource?.fileSize ?? null,
    linkUrl: resource?.linkUrl ?? "",
    isActive: resource?.isActive ?? true,
    displayOrder: String(resource?.displayOrder ?? nextOrder),
  };
}

function sortRows(rows: SiteResource[]) {
  return [...rows].sort((a, b) => a.displayOrder - b.displayOrder || a.id - b.id);
}

function errorText(caught: unknown, fallback: string) {
  return caught instanceof Error && caught.message ? caught.message : fallback;
}

type StoredFile = { url: string; name: string; size: number };

/**
 * Upload a guide file straight from the browser to the backend. Requests
 * through this site stop at about 4.5 MB (Vercel's limit), so the site only
 * hands out a short-lived upload ticket and the file itself skips it: up to
 * the 25 MB the backend accepts.
 */
async function uploadResourceFile(file: File): Promise<StoredFile> {
  const { uploadUrl } = await fetchJson<{ uploadUrl: string }>("/api/studio/resources/upload-ticket", {
    method: "POST",
    fallback: "Could not start the upload.",
  });
  const form = new FormData();
  form.append("file", file, file.name);
  let response: Response;
  try {
    response = await fetch(uploadUrl, { method: "POST", body: form });
  } catch {
    throw new Error("The upload did not reach the server. Check your connection and try again.");
  }
  const body = (await response.json().catch(() => null)) as (Partial<StoredFile> & { detail?: string }) | null;
  if (!response.ok || !body?.url) {
    if (response.status === 413) throw new Error("Files must be 25 MB or smaller.");
    throw new Error(body?.detail || "Could not upload that file.");
  }
  return { url: body.url, name: body.name || file.name, size: body.size ?? file.size };
}

/**
 * Studio → Resources: the guides behind Resources & Guides. Each is an
 * uploaded file (read on its own /resources/<slug> page, view only) or a
 * link to another page. The first four shown ones fill the
 * homepage row; /resources lists them all.
 */
export function ResourcesManager({
  initial,
  section = "resources",
}: {
  initial: SiteResource[];
  section?: ResourceSection;
}) {
  const copy = COPY[section];
  const HOMEPAGE_CARDS = copy.homepage;
  const { toast } = useStudioFeedback();
  const { confirm, dialog: confirmDialog } = useStudioConfirm();
  // New / Edit / Show / Hide / Delete each need their resources.* code.
  const gates = useModuleGates("resources");
  const canDelete = gates.delete;
  const [rows, setRows] = useState(() => sortRows(initial));
  const [filter, setFilter] = useState<Filter>("all");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<"file" | "cover" | null>(null);
  const [busyRow, setBusyRow] = useState<number | null>(null);
  const formId = useId();

  const homepageIds = new Set(
    rows
      .filter((row) => row.isActive)
      .slice(0, HOMEPAGE_CARDS)
      .map((row) => row.id),
  );
  const shown = rows.filter((row) =>
    filter === "all" ? true : filter === "hidden" ? !row.isActive : row.isActive,
  );
  const nextOrder = (rows.reduce((max, row) => Math.max(max, row.displayOrder), 0) || 0) + 10;

  function update<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => (current ? { ...current, [key]: value } : current));
    setErrors((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key as string];
      return next;
    });
  }

  function openEditor(resource: SiteResource | null) {
    setDraft(draftFrom(resource, nextOrder, copy.defaultKind));
    setErrors({});
    setFormError(null);
  }

  async function uploadFile(file: File) {
    if (file.size > RESOURCE_MAX_BYTES) {
      setErrors((current) => ({ ...current, fileUrl: "Files must be 25 MB or smaller." }));
      return;
    }
    setUploading("file");
    try {
      const stored = await uploadResourceFile(file);
      setDraft((current) =>
        current
          ? {
              ...current,
              fileUrl: stored.url,
              fileName: stored.name,
              fileSize: stored.size,
              // A new resource takes its title from the file name until one is typed.
              title: current.title || stored.name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").trim(),
            }
          : current,
      );
      setErrors((current) => {
        const next = { ...current };
        delete next.fileUrl;
        return next;
      });
    } catch (caught) {
      setErrors((current) => ({ ...current, fileUrl: errorText(caught, "Could not upload that file.") }));
    } finally {
      setUploading(null);
    }
  }

  async function uploadCover(file: File) {
    setUploading("cover");
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("role", "section");
      const stored = await fetchJson<{ url: string }>("/api/studio/site/media", {
        method: "POST",
        body: form,
        fallback: "Could not upload that image.",
      });
      update("coverImageUrl", stored.url);
    } catch (caught) {
      setErrors((current) => ({ ...current, coverImageUrl: errorText(caught, "Could not upload that image.") }));
    } finally {
      setUploading(null);
    }
  }

  function validate(current: Draft): Record<string, string> {
    const found: Record<string, string> = {};
    if (!current.title.trim()) found.title = "Give the resource a title.";
    if (current.kind === "file" && !current.fileUrl) found.fileUrl = "Upload the file visitors will read.";
    if (current.kind === "link") {
      const link = current.linkUrl.trim();
      if (!link) found.linkUrl = "Add the link this resource opens.";
      else if (!isExternalLink(link) && !(link.startsWith("/") && !link.startsWith("//"))) {
        found.linkUrl = "Use a full https:// link, or a page on this site starting with /.";
      }
    }
    return found;
  }

  async function save() {
    if (!draft) return;
    const found = validate(draft);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    setFormError(null);
    const body: Record<string, unknown> = {
      section,
      title: draft.title.trim(),
      tag: draft.tag.trim(),
      description: draft.description.trim(),
      cover_image_url: draft.coverImageUrl.trim(),
      kind: draft.kind,
      file_url: draft.kind === "file" ? draft.fileUrl : "",
      file_name: draft.kind === "file" ? draft.fileName : "",
      file_size: draft.kind === "file" ? draft.fileSize : null,
      link_url: draft.kind === "link" ? draft.linkUrl.trim() : "",
      is_active: draft.isActive,
      display_order: Math.max(0, Number(draft.displayOrder) || 0),
    };
    if (draft.slug.trim()) body.slug = draft.slug.trim();
    try {
      const saved = await fetchJson<Record<string, unknown>>(
        draft.id ? `/api/studio/editorial/resources/${draft.id}` : "/api/studio/editorial/resources",
        { method: draft.id ? "PATCH" : "POST", body, fallback: "Could not save this resource." },
      );
      const resource = mapResource(saved);
      setRows((current) => sortRows([...current.filter((row) => row.id !== resource.id), resource]));
      toast(draft.id ? "Saved." : "Added.");
      setDraft(null);
    } catch (caught) {
      if (caught instanceof HttpError && Object.keys(caught.fieldErrors).length) {
        const map: Record<string, string> = {};
        for (const [key, message] of Object.entries(caught.fieldErrors)) {
          const field = key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
          map[field] = message;
        }
        setErrors(map);
      }
      setFormError(errorText(caught, "Could not save this resource."));
    } finally {
      setSaving(false);
    }
  }

  async function setActive(resource: SiteResource, active: boolean) {
    setBusyRow(resource.id);
    try {
      const saved = await fetchJson<Record<string, unknown>>(`/api/studio/editorial/resources/${resource.id}`, {
        method: "PATCH",
        body: { is_active: active },
        fallback: "Could not update that resource.",
      });
      const next = mapResource(saved);
      setRows((current) => sortRows(current.map((row) => (row.id === next.id ? next : row))));
      toast(active ? "Showing on the site." : "Hidden from the site.");
    } catch (caught) {
      toast(errorText(caught, "Could not update that resource."), { error: true });
    } finally {
      setBusyRow(null);
    }
  }

  async function remove(resource: SiteResource) {
    const ok = await confirm({
      title: `Delete this ${copy.noun}?`,
      message: `“${resource.title}” leaves ${section === "research" ? "Research & Insights" : "Resources & Guides"} for good. To keep it but take it off the site, use Hide instead.`,
      confirmLabel: `Delete ${copy.noun}`,
      destructive: true,
    });
    if (!ok) return;
    setBusyRow(resource.id);
    try {
      await fetchJson<unknown>(`/api/studio/editorial/resources/${resource.id}`, {
        method: "DELETE",
        fallback: "Could not delete that resource.",
      });
      setRows((current) => current.filter((row) => row.id !== resource.id));
      toast("Resource deleted.");
    } catch (caught) {
      toast(errorText(caught, "Could not delete that resource."), { error: true });
    } finally {
      setBusyRow(null);
    }
  }

  const fieldError = (key: string) =>
    errors[key] ? <p className="mt-1 text-caption text-studio-danger">{errors[key]}</p> : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-studio-input bg-white p-0.5" role="tablist" aria-label="Filter resources">
          {FILTERS.map((item) => {
            const count =
              item.id === "all" ? rows.length : rows.filter((row) => (item.id === "hidden" ? !row.isActive : row.isActive)).length;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={filter === item.id}
                onClick={() => setFilter(item.id)}
                className={cn(
                  "h-8 rounded-md px-3 text-caption font-medium",
                  filter === item.id ? "bg-studio-ink text-white" : "text-studio-muted hover:text-studio-ink",
                )}
              >
                {item.label} <span className="opacity-70">{count}</span>
              </button>
            );
          })}
        </div>
        {gates.add ? (
          <StudioButton type="button" onClick={() => openEditor(null)}>
            <Plus className="h-4 w-4" aria-hidden /> New {copy.noun}
          </StudioButton>
        ) : null}
      </div>

      <Card className="overflow-hidden p-0">
        {shown.length === 0 ? (
          <p className="px-5 py-10 text-center text-small text-studio-muted">
            {rows.length === 0 ? copy.empty : "Nothing here."}
          </p>
        ) : (
          <ul className="divide-y divide-studio-line-soft">
            {shown.map((resource) => {
              const busy = busyRow === resource.id;
              const publicHref = resource.kind === "link" ? resource.linkUrl : resourceHref(resource);
              return (
                <li key={resource.id} className={cn("flex items-center gap-4 px-4 py-3", !resource.isActive && "bg-studio-soft/60")}>
                  <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg border border-studio-line bg-studio-soft text-studio-ink-soft">
                    {resource.coverImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- admin thumbnail of any CMS image
                      <img src={resource.coverImageUrl} alt="" className="h-full w-full object-cover" />
                    ) : resource.kind === "link" ? (
                      <Link2 className="h-5 w-5" aria-hidden />
                    ) : (
                      <FileText className="h-5 w-5" aria-hidden />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className={cn("truncate text-small font-semibold", resource.isActive ? "text-studio-ink" : "text-studio-muted")}>
                        {resource.title}
                      </p>
                      {resource.tag ? (
                        <span className="rounded-full bg-studio-chip px-2 py-0.5 text-[11px] font-semibold text-studio-ink-soft">
                          {resource.tag}
                        </span>
                      ) : null}
                      {homepageIds.has(resource.id) ? (
                        <span className="rounded-full bg-studio-accent-soft px-2 py-0.5 text-[11px] font-semibold text-studio-ink">
                          On homepage
                        </span>
                      ) : null}
                      {!resource.isActive ? (
                        <span className="rounded-full border border-studio-line px-2 py-0.5 text-[11px] font-semibold text-studio-muted">
                          Hidden
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 truncate text-caption text-studio-muted">
                      {resourceMeta(resource)}
                      {resource.kind === "link" ? ` · ${resource.linkUrl}` : ` · /resources/${resource.slug}`}
                      {` · Order ${resource.displayOrder}`}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {resource.isActive && publicHref ? (
                      <a
                        href={publicHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="grid size-8 place-items-center rounded-lg text-studio-muted hover:bg-studio-hover hover:text-studio-ink"
                        aria-label={`Open ${resource.title}`}
                        title="Open on the site"
                      >
                        <ExternalLink className="h-4 w-4" aria-hidden />
                      </a>
                    ) : null}
                    {gates.edit && (resource.isActive ? gates.unpublish : gates.publish) ? (
                      <StudioButton
                        type="button"
                        variant="secondary"
                        size="xs"
                        disabled={busy}
                        onClick={() => setActive(resource, !resource.isActive)}
                      >
                        {resource.isActive ? <EyeOff className="h-3.5 w-3.5" aria-hidden /> : <Eye className="h-3.5 w-3.5" aria-hidden />}
                        {resource.isActive ? "Hide" : "Show"}
                      </StudioButton>
                    ) : null}
                    {gates.edit ? (
                      <StudioButton type="button" variant="secondary" size="xs" disabled={busy} onClick={() => openEditor(resource)}>
                        <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
                      </StudioButton>
                    ) : null}
                    {canDelete ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => remove(resource)}
                        className="grid size-8 place-items-center rounded-lg text-studio-muted hover:bg-studio-danger-soft hover:text-studio-danger disabled:opacity-50"
                        aria-label={`Delete ${resource.title}`}
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <FormDialog
        open={draft !== null}
        onClose={() => setDraft(null)}
        onPrimary={save}
        title={draft?.id ? `Edit ${copy.noun}` : `New ${copy.noun}`}
        description={copy.dialog}
        primaryLabel={draft?.id ? "Save" : `Add ${copy.noun}`}
        size="lg"
        busy={saving}
        primaryDisabled={uploading !== null}
        error={formError}
      >
        {draft ? (
          <div className="space-y-5">
            <fieldset>
              <legend className="mb-1.5 text-caption font-semibold text-studio-ink">What visitors get</legend>
              <div className="grid grid-cols-2 gap-2" role="radiogroup">
                {(
                  [
                    { id: "file", label: "Upload a file", hint: "PDF, Word, Excel or PowerPoint. Read on the site only.", icon: FileText },
                    { id: "link", label: "Link to a page", hint: "Another website, or a page on HomeAtlas.", icon: Link2 },
                  ] as const
                ).map((option) => {
                  const active = draft.kind === option.id;
                  const Icon = option.icon;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => update("kind", option.id)}
                      className={cn(
                        "flex items-start gap-3 rounded-[10px] border px-3 py-2.5 text-left transition-colors",
                        active ? "border-studio-ink bg-studio-accent-soft" : "border-studio-line bg-white hover:bg-studio-hover",
                      )}
                    >
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-studio-ink" aria-hidden />
                      <span>
                        <span className="block text-small font-semibold text-studio-ink">{option.label}</span>
                        <span className="block text-caption text-studio-muted">{option.hint}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {draft.kind === "file" ? (
              <div>
                <p className="mb-1.5 text-caption font-semibold text-studio-ink">File</p>
                {draft.fileUrl ? (
                  <div className="mb-2 flex items-center gap-3 rounded-[10px] border border-studio-line bg-studio-soft px-3 py-2.5">
                    <FileText className="h-5 w-5 shrink-0 text-studio-ink-soft" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-small font-semibold text-studio-ink">
                        {draft.fileName || draft.fileUrl.split("/").pop()}
                      </span>
                      <span className="block text-caption text-studio-muted">{formatFileSize(draft.fileSize) || "Uploaded"}</span>
                    </span>
                    <a
                      href={draft.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-caption font-semibold text-studio-ink underline-offset-2 hover:underline"
                    >
                      Open
                    </a>
                  </div>
                ) : null}
                <UploadZone
                  compact
                  multiple={false}
                  accept={RESOURCE_FILE_ACCEPT}
                  title={draft.fileUrl ? "Replace the file" : "Drop a file here"}
                  description="PDF, Word, Excel, PowerPoint, CSV or image · up to 25 MB"
                  buttonLabel="Choose file"
                  busy={uploading === "file"}
                  onFiles={(files) => {
                    const file = files[0];
                    if (file) void uploadFile(file);
                  }}
                />
                {fieldError("fileUrl")}
              </div>
            ) : (
              <div>
                <label htmlFor={`${formId}-link`} className="mb-1.5 block text-caption font-semibold text-studio-ink">
                  Link
                </label>
                <input
                  id={`${formId}-link`}
                  className={inputClass}
                  value={draft.linkUrl}
                  placeholder="https://… or /market-trends"
                  onChange={(event) => update("linkUrl", event.target.value)}
                />
                <p className="mt-1 text-caption text-studio-muted">
                  A full https:// link opens in a new tab. A page on this site, like /market-trends, opens in place.
                </p>
                {fieldError("linkUrl")}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
              <div>
                <label htmlFor={`${formId}-title`} className="mb-1.5 block text-caption font-semibold text-studio-ink">
                  Title
                </label>
                <input
                  id={`${formId}-title`}
                  className={inputClass}
                  value={draft.title}
                  maxLength={160}
                  onChange={(event) => update("title", event.target.value)}
                />
                {fieldError("title")}
              </div>
              <div>
                <label htmlFor={`${formId}-tag`} className="mb-1.5 block text-caption font-semibold text-studio-ink">
                  Tag
                </label>
                <input
                  id={`${formId}-tag`}
                  className={inputClass}
                  value={draft.tag}
                  maxLength={40}
                  placeholder="Buy, Sell, Invest…"
                  onChange={(event) => update("tag", event.target.value)}
                />
                {fieldError("tag")}
              </div>
            </div>

            <div>
              <label htmlFor={`${formId}-description`} className="mb-1.5 block text-caption font-semibold text-studio-ink">
                Short description
              </label>
              <textarea
                id={`${formId}-description`}
                rows={3}
                className={cn(inputClass, "h-auto py-2")}
                value={draft.description}
                maxLength={400}
                onChange={(event) => update("description", event.target.value)}
              />
              <p className="mt-1 text-caption text-studio-muted">Shown on the card. About one or two sentences.</p>
            </div>

            <div>
              <p className="mb-1.5 text-caption font-semibold text-studio-ink">{copy.cover}</p>
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_9rem]">
                <div className="min-w-0 space-y-2">
                  <input
                    className={inputClass}
                    value={draft.coverImageUrl}
                    placeholder="https://…"
                    aria-label="Cover image link"
                    onChange={(event) => update("coverImageUrl", event.target.value)}
                  />
                  <UploadZone
                    compact
                    multiple={false}
                    accept="image/jpeg,image/png,image/webp"
                    title={draft.coverImageUrl ? "Replace image" : "Drop an image here"}
                    description={copy.coverHint}
                    buttonLabel="Choose image"
                    busy={uploading === "cover"}
                    onFiles={(files) => {
                      const file = files[0];
                      if (file) void uploadCover(file);
                    }}
                  />
                  {fieldError("coverImageUrl")}
                </div>
                <div className="grid aspect-[16/10] place-items-center overflow-hidden rounded-[10px] border border-studio-line bg-studio-soft">
                  {draft.coverImageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- admin preview of any CMS image
                    <img src={draft.coverImageUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="px-2 text-center text-caption text-studio-subtle">No image</span>
                  )}
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {draft.kind === "file" ? (
                <div>
                  <label htmlFor={`${formId}-slug`} className="mb-1.5 block text-caption font-semibold text-studio-ink">
                    Page address
                  </label>
                  <div className="flex items-center rounded-lg border border-studio-input bg-white pl-3 focus-within:border-studio-accent-dark">
                    <span className="shrink-0 text-small text-studio-subtle">/resources/</span>
                    <input
                      id={`${formId}-slug`}
                      className="h-10 min-w-0 flex-1 rounded-r-lg bg-transparent pr-3 text-small text-studio-ink outline-none"
                      value={draft.slug}
                      placeholder="made-from-the-title"
                      onChange={(event) => update("slug", event.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-"))}
                    />
                  </div>
                  <p className="mt-1 text-caption text-studio-muted">Leave blank to make it from the title.</p>
                  {fieldError("slug")}
                </div>
              ) : null}
              <div>
                <label htmlFor={`${formId}-order`} className="mb-1.5 block text-caption font-semibold text-studio-ink">
                  Order
                </label>
                <input
                  id={`${formId}-order`}
                  className={inputClass}
                  inputMode="numeric"
                  value={draft.displayOrder}
                  onChange={(event) => update("displayOrder", event.target.value.replace(/[^0-9]/g, ""))}
                />
                <p className="mt-1 text-caption text-studio-muted">
                  Lowest first. The first {HOMEPAGE_CARDS === 3 ? "three" : "four"} shown are on the homepage.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-[10px] border border-studio-line bg-studio-soft px-3.5 py-3">
              <span>
                <span id={`${formId}-active`} className="block text-small font-semibold text-studio-ink">
                  Show on the site
                </span>
                <span className="mt-0.5 block text-caption text-studio-muted">
                  Off keeps it here without showing it to visitors.
                </span>
              </span>
              <Switch
                aria-labelledby={`${formId}-active`}
                checked={draft.isActive}
                onCheckedChange={(checked) => update("isActive", checked)}
              />
            </div>
          </div>
        ) : null}
      </FormDialog>
      {confirmDialog}
    </div>
  );
}
