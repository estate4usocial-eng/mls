"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { ExternalLink, Link2, Plus, Printer, Trash2 } from "lucide-react";
import { RichTextEditor } from "@/components/studio/RichTextEditor";
import { StudioBack } from "@/components/studio/chrome";
import { ArticleBody } from "@/components/studio/ArticleBody";
import { useStudioAccess, ViewOnlyBanner } from "@/components/studio/StudioAccessProvider";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { PreconStatusPill } from "@/components/studio/StudioPills";
import { StudioButton, StudioLinkButton } from "@/components/studio/StudioButton";
import { StudioSelect } from "@/components/studio/StudioSelect";
import { DepositPlansEditor } from "@/components/studio/precon/DepositPlansEditor";
import { DocumentsEditor, type DocumentsChange } from "@/components/studio/precon/DocumentsEditor";
import { HomeTypeCards, HomeTypePicker, PerTypeLists } from "@/components/studio/precon/HomeTypesEditor";
import { ProjectLoader } from "@/components/studio/precon/ProjectLoader";
import { WebsiteImport } from "@/components/studio/precon/WebsiteImport";
import {
  Banner,
  Card,
  CardHeader,
  CardSection,
  EditorLayout,
  FieldCell,
  FieldGrid,
  InsetBlock,
  StatusBadge,
} from "@/components/studio/ui";
import { UploadZone } from "@/components/studio/ui/UploadZone";
import { ConfirmDialog } from "@/components/ui/Dialogs";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { Switch } from "@/components/ui/Switch";
import {
  isNamedMetaKey,
  PRECON_BASEMENT_OPTIONS,
  PRECON_META_FIELDS,
  PRECON_NAMED_META_KEYS,
  PRECON_OWNERSHIP_OPTIONS,
  PRECON_STATUSES,
  SALES_STAGES,
  type PreconStatus,
  type StudioPrecon,
  type StudioPreconAttachment,
  type StudioPreconInput,
} from "@/lib/api/studioAdmin";
import type { PreconSalesStage } from "@/lib/api/preconstruction";
import type { CopiedFiles, PreconSourceProject } from "@/lib/api/preconSource";
import {
  DEPOSIT_PLANS_META_KEY,
  DOCUMENTS_META_KEY,
  HOME_TYPES_META_KEY,
  LEGACY_DOCUMENT_META,
  PHOTO_LABELS,
  closingRange,
  closingText,
  fileLabel,
  highlightsToLines,
  joinRange,
  linesToHighlights,
  parseDepositPlans,
  parseDocuments,
  parseHomeTypes,
  serializeDepositPlans,
  serializeDocuments,
  serializeHomeTypes,
  splitLegacyDocuments,
  splitRange,
  type DepositPlan,
  type HomeTypeRecord,
  type ProjectDocument,
} from "@/lib/precon/form";
import { isPreconSalesStage } from "@/lib/precon/stages";
import { fetchJson } from "@/lib/queries/fetcher";
import { HttpError } from "@/lib/queries/fetcher";
import { useDeletePrecon, useSavePrecon } from "@/lib/queries/studioAdmin";
import { uploadPreconAssetWithProgress } from "@/lib/studio/uploadAsset";
import { allowedPreconStatuses, preconEditorControls, type PreconStatusValue } from "@/lib/studio/actionGates";
import { CropDialog } from "@/components/studio/media/CropDialog";
import { SortablePhotoGrid } from "@/components/studio/media/SortablePhotoGrid";
import { UploadQueueList } from "@/components/studio/media/UploadQueueList";
import { useUploadQueue } from "@/components/studio/media/useUploadQueue";
import { preconPath } from "@/lib/seo/urls";
import { PinFinder } from "@/components/studio/PinFinder";
import { preconCity } from "@/lib/precon/geocode";
import { cn } from "@/lib/utils/cn";

type NumberKey =
  | "price"
  | "bedrooms"
  | "bathrooms"
  | "garages"
  | "area"
  | "lot_size"
  | "latitude"
  | "longitude"
  | "featured_order";

interface FormState {
  title: string;
  slug: string;
  status: PreconStatus;
  body: string;
  excerpt: string;
  address: string;
  developer: string;
  salesStage: PreconSalesStage | "";
  isFeatured: boolean;
  numbers: Record<NumberKey, string>;
  meta: Record<string, string>;
  /** Unnamed meta keys, editable as rows. */
  extra: Array<{ key: string; value: string }>;
  attachments: StudioPreconAttachment[];
  /** `home_collections_json`, one card per home type. */
  homeTypes: HomeTypeRecord[];
  /** `deposit_plans_json`. */
  depositPlans: DepositPlan[];
  /** `documents_json`: section 09's labelled files (links stay private). */
  documents: ProjectDocument[];
  /**
   * The overview ranges as typed ("3-4", "2,060 - 2,689 sq ft"): the low end
   * is the project column search uses, the high end `*_max` meta.
   */
  overview: Record<RangeKey, string>;
}

type RangeKey = "bedrooms" | "bathrooms" | "area" | "garages";
const RANGE_MAX_META: Record<RangeKey, string> = {
  bedrooms: "bedrooms_max",
  bathrooms: "bathrooms_max",
  area: "area_max",
  garages: "garages_max",
};
const RANGE_KEYS = Object.keys(RANGE_MAX_META) as RangeKey[];
/** The overview box exactly as typed, shown verbatim on the public page. */
const RANGE_TEXT_META: Record<RangeKey, string> = {
  bedrooms: "bedrooms_text",
  bathrooms: "bathrooms_text",
  area: "area_text",
  garages: "garages_text",
};

/** Meta keys edited through their own structured sections (never in "Other details"). */
const STRUCTURED_META_KEYS = new Set<string>([HOME_TYPES_META_KEY, DEPOSIT_PLANS_META_KEY, DOCUMENTS_META_KEY]);
const isFormMetaKey = (key: string) => isNamedMetaKey(key) || STRUCTURED_META_KEYS.has(key);

const numText = (value: number | null) => (value === null ? "" : String(value));

/** Older projects' gated attachments and document links join the documents list. */
function documentsOf(
  attachments: StudioPreconAttachment[],
  meta: Record<string, string>,
  homeTypes: HomeTypeRecord[],
): { photos: StudioPreconAttachment[]; documents: ProjectDocument[] } {
  const stored = parseDocuments(meta[DOCUMENTS_META_KEY]);
  const legacy = splitLegacyDocuments(attachments, meta, homeTypes);
  return {
    photos: legacy.photos,
    documents: [...stored, ...legacy.documents.filter((doc) => !stored.some((s) => s.url === doc.url))],
  };
}

/** Named meta as the form edits it: legacy document links moved out, closing range filled in. */
function formMeta(meta: Record<string, string>): Record<string, string> {
  const named = Object.fromEntries(Object.entries(meta).filter(([key]) => isNamedMetaKey(key)));
  for (const { key } of LEGACY_DOCUMENT_META) if (key in named) named[key] = "";
  const [min, max] = closingRange(meta);
  named.closing_min = min;
  named.closing_max = max;
  return named;
}

function overviewOf(columns: Partial<Record<RangeKey, number | string | null | undefined>>, meta: Record<string, string>) {
  const out = {} as Record<RangeKey, string>;
  for (const key of RANGE_KEYS) {
    // What was typed wins; older projects saved before it was kept rebuild "3-4".
    const typed = (meta[RANGE_TEXT_META[key]] ?? "").trim();
    const low = columns[key];
    out[key] = typed || joinRange(low === null || low === undefined ? "" : String(low), meta[RANGE_MAX_META[key]] ?? "");
  }
  return out;
}

function initialState(project: StudioPrecon | null): FormState {
  const meta = project?.meta ?? {};
  const homeTypes = parseHomeTypes(meta[HOME_TYPES_META_KEY]).map((t) => ({ ...t, floor_plan: "" }));
  const { photos, documents } = documentsOf(project?.attachments ?? [], meta, parseHomeTypes(meta[HOME_TYPES_META_KEY]));
  return {
    title: project?.title ?? "",
    slug: project?.slug ?? "",
    status: (PRECON_STATUSES.find((s) => s.value === project?.status)?.value ?? "draft") as PreconStatus,
    body: project?.body ?? "",
    excerpt: project?.excerpt ?? "",
    address: project?.address ?? "",
    developer: project?.developer ?? "",
    salesStage: project?.salesStage ?? "",
    isFeatured: project?.isFeatured ?? false,
    numbers: {
      price: numText(project?.price ?? null),
      bedrooms: numText(project?.bedrooms ?? null),
      bathrooms: numText(project?.bathrooms ?? null),
      garages: numText(project?.garages ?? null),
      area: numText(project?.area ?? null),
      lot_size: numText(project?.lotSize ?? null),
      latitude: numText(project?.latitude ?? null),
      longitude: numText(project?.longitude ?? null),
      featured_order: numText(project?.featuredOrder ?? null),
    },
    meta: formMeta(meta),
    extra: Object.entries(meta)
      .filter(([key]) => !isFormMetaKey(key))
      .map(([key, value]) => ({ key, value })),
    attachments: photos,
    homeTypes,
    depositPlans: parseDepositPlans(meta[DEPOSIT_PLANS_META_KEY]),
    documents,
    overview: overviewOf(
      { bedrooms: project?.bedrooms, bathrooms: project?.bathrooms, area: project?.area, garages: project?.garages },
      meta,
    ),
  };
}

const importedNumber = (value: unknown) =>
  value === null || value === undefined || value === "" ? "" : String(value);

/**
 * Fill the form from a website project (nothing is saved). On an existing
 * project the publish status and homepage placement are kept; photos and
 * floor plans are replaced by the website's.
 */
export function applyImport(form: FormState, source: PreconSourceProject, isNew: boolean): FormState {
  const payload = source.payload;
  const meta = Object.fromEntries(
    Object.entries(payload.meta ?? {}).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
  );
  const extra = form.extra.filter((row) => !(row.key in meta));
  for (const [key, value] of Object.entries(meta)) {
    if (!isFormMetaKey(key)) extra.push({ key, value });
  }
  const named = Object.fromEntries(Object.entries(meta).filter(([key]) => isNamedMetaKey(key)));
  const numbers = { ...form.numbers };
  for (const key of ["price", "bedrooms", "bathrooms", "garages", "area", "lot_size", "latitude", "longitude"] as const) {
    const value = importedNumber(payload[key]);
    if (value) numbers[key] = value;
  }
  const mergedMeta = { ...form.meta, ...named };
  const imported = overviewOf(
    { bedrooms: numbers.bedrooms, bathrooms: numbers.bathrooms, area: numbers.area, garages: numbers.garages },
    mergedMeta,
  );
  const attachments = payload.attachments?.length
    ? payload.attachments.map((a) => ({ url: a.url, title: a.title, mimeType: a.mime_type }))
    : form.attachments;
  const homeTypes = meta[HOME_TYPES_META_KEY] ? parseHomeTypes(meta[HOME_TYPES_META_KEY]) : form.homeTypes;
  // Website floor plans arrive as documents; any older shape is moved there too.
  const split = documentsOf(attachments, meta, homeTypes);
  return {
    ...form,
    title: payload.title?.trim() || form.title,
    slug: isNew ? (payload.slug ?? form.slug) : form.slug,
    status: isNew ? "draft" : form.status,
    body: payload.body?.trim() ? payload.body : form.body,
    address: payload.address?.trim() || form.address,
    developer: payload.developer_name?.trim() || form.developer,
    salesStage: isPreconSalesStage(payload.sales_stage) ? payload.sales_stage : form.salesStage,
    numbers,
    meta: { ...mergedMeta, ...formMetaClosing(mergedMeta) },
    extra,
    attachments: split.photos,
    homeTypes: homeTypes.map((t) => ({ ...t, floor_plan: "" })),
    depositPlans: meta[DEPOSIT_PLANS_META_KEY] ? parseDepositPlans(meta[DEPOSIT_PLANS_META_KEY]) : form.depositPlans,
    documents: split.documents.length ? split.documents : form.documents,
    overview: Object.fromEntries(RANGE_KEYS.map((key) => [key, imported[key] || form.overview[key]])) as Record<RangeKey, string>,
  };
}

function formMetaClosing(meta: Record<string, string>) {
  const [closing_min, closing_max] = closingRange(meta);
  return { closing_min, closing_max };
}

const parseNumber = (value: string): number | null => {
  const trimmed = value.trim().replace(/,/g, "");
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
};

/**
 * Builds the PATCH/POST body. Meta is sent as a diff against what was
 * loaded: removed keys go as null so the backend deletes them, untouched
 * keys it doesn't know about are left alone.
 */
export function buildPreconPayload(form: FormState, original: Record<string, string>): StudioPreconInput {
  const meta: Record<string, string | null> = {};
  // The overview ranges: low end → column, high end → `*_max` meta.
  const ranges = Object.fromEntries(RANGE_KEYS.map((key) => [key, splitRange(form.overview[key])])) as Record<
    RangeKey,
    [string, string]
  >;
  const named: Record<string, string> = { ...form.meta };
  for (const key of RANGE_KEYS) {
    named[RANGE_MAX_META[key]] = ranges[key][1];
    named[RANGE_TEXT_META[key]] = form.overview[key].trim();
  }
  // Closing: "Minimum / Maximum closing" also feed the Closing text the page shows,
  // but only when they were changed (so "Spring 2028" typed elsewhere survives).
  const [origMin, origMax] = closingRange(original);
  const [min, max] = [(form.meta.closing_min ?? "").trim(), (form.meta.closing_max ?? "").trim()];
  if (min !== origMin || max !== origMax) named.occupancy_year = closingText(min, max);
  for (const key of PRECON_NAMED_META_KEYS) {
    const value = (named[key] ?? "").trim();
    if (value !== (original[key] ?? "")) meta[key] = value || null;
  }
  const kept = new Set<string>();
  for (const row of form.extra) {
    const key = row.key.trim();
    if (!key) continue;
    kept.add(key);
    if (row.value !== (original[key] ?? "")) meta[key] = row.value.trim() || null;
  }
  for (const key of Object.keys(original)) {
    if (!isFormMetaKey(key) && !kept.has(key)) meta[key] = null;
  }
  const structured: Record<string, string> = {
    [HOME_TYPES_META_KEY]: serializeHomeTypes(form.homeTypes),
    [DEPOSIT_PLANS_META_KEY]: serializeDepositPlans(form.depositPlans),
    [DOCUMENTS_META_KEY]: serializeDocuments(form.documents),
  };
  const reformat: Record<string, (raw: string | undefined) => string> = {
    [HOME_TYPES_META_KEY]: (raw) => serializeHomeTypes(parseHomeTypes(raw)),
    [DEPOSIT_PLANS_META_KEY]: (raw) => serializeDepositPlans(parseDepositPlans(raw)),
    [DOCUMENTS_META_KEY]: (raw) => serializeDocuments(parseDocuments(raw)),
  };
  for (const [key, value] of Object.entries(structured)) {
    // Compare parsed shapes so a stored value that is only formatted differently isn't re-sent.
    if (value !== reformat[key](original[key])) meta[key] = value || null;
  }
  // With home types, the "Home types" list follows their names.
  const typeNames = form.homeTypes.map((t) => t.name.trim()).filter(Boolean).join(", ");
  if (typeNames && typeNames !== (original.property_types ?? "")) meta.property_types = typeNames;

  const n = form.numbers;
  return {
    title: form.title.trim(),
    slug: form.slug.trim(),
    status: form.status,
    body: form.body,
    excerpt: form.excerpt.trim(),
    address: form.address.trim(),
    developer_name: form.developer.trim(),
    sales_stage: form.salesStage,
    is_featured: form.isFeatured,
    featured_order: form.isFeatured ? parseNumber(n.featured_order) : null,
    price: parseNumber(n.price),
    bedrooms: parseNumber(ranges.bedrooms[0]),
    bathrooms: parseNumber(ranges.bathrooms[0]),
    garages: parseNumber(ranges.garages[0]),
    area: parseNumber(ranges.area[0]),
    lot_size: parseNumber(n.lot_size),
    latitude: parseNumber(n.latitude),
    longitude: parseNumber(n.longitude),
    attachments: form.attachments.map((a) => ({ url: a.url, title: a.title, mime_type: a.mimeType })),
    meta,
  };
}

/** DRF field errors arrive as {field: ["msg"]} inside the proxy's `fields`. */
function fieldErrorsOf(error: unknown): Record<string, string> {
  if (!(error instanceof HttpError)) return {};
  const fields = (error.payload as { fields?: unknown } | null)?.fields;
  if (!fields || typeof fields !== "object") return {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(fields as Record<string, unknown>)) {
    const message = Array.isArray(value) ? value.find((v) => typeof v === "string") : value;
    if (typeof message === "string") out[key] = message;
    else if (value && typeof value === "object") out[key] = "Check this field.";
  }
  return out;
}

const isImage = (a: StudioPreconAttachment) =>
  a.mimeType.startsWith("image/") || /\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(a.url);

/** Meta keys rendered with a fixed select instead of a free-text input. */
const SELECT_META: Record<string, readonly string[]> = {
  ownership_type: PRECON_OWNERSHIP_OPTIONS,
  basement: PRECON_BASEMENT_OPTIONS,
};

type MetaFieldDef = (typeof PRECON_META_FIELDS)[number];

const META_FIELD = Object.fromEntries(PRECON_META_FIELDS.map((f) => [f.key, f])) as Record<MetaFieldDef["key"], MetaFieldDef>;

/**
 * Project-wide values the client's form only has per home type. Kept (in a
 * collapsed block of section 03) for projects without home-type cards.
 */
const PROJECT_WIDE_META = new Set<string>(["property_types", "stories", "basement", "maintenance_fees", "signing_amount", "price_display"]);
const PROJECT_WIDE_FIELDS = PRECON_META_FIELDS.filter((f) => PROJECT_WIDE_META.has(f.key));

/** The client's form sections, in its order and wording. */
const SECTIONS = [
  { id: "overview", label: "Basic information" },
  { id: "location", label: "Location & details" },
  { id: "home-types", label: "Home types & pricing" },
  { id: "deposit", label: "Deposit structure" },
  { id: "incentives", label: "Incentives & offers" },
  { id: "features", label: "Key features" },
  { id: "amenities", label: "Location highlights" },
  { id: "photos", label: "Photos & gallery" },
  { id: "documents", label: "Documents & files" },
  { id: "seo", label: "SEO & publish" },
  { id: "other", label: "Other details" },
];

/** Host of the website a project was imported from (its files get copied on save). */
const hostOf = (url: string) => {
  try {
    return new URL(url).host.toLowerCase();
  } catch {
    return "";
  }
};

/** Share of the key buyer-facing fields that are filled in (drives the progress bar). */
function completion(form: FormState): number {
  const checks = [
    form.title.trim(),
    form.salesStage,
    form.developer.trim(),
    form.numbers.price.trim() || form.homeTypes.some((t) => t.starting_price.trim()),
    (form.meta.property_types ?? "").trim() || form.homeTypes.length > 0,
    form.body.replace(/<[^>]*>/g, "").trim() || form.excerpt.trim(),
    form.address.trim(),
    (form.meta.city ?? "").trim(),
    form.numbers.latitude.trim() && form.numbers.longitude.trim(),
    form.attachments.some(isImage),
    (form.meta.seo_title ?? "").trim(),
  ];
  return checks.filter(Boolean).length / checks.length;
}

export function PreconEditor({ project }: { project: StudioPrecon | null }) {
  const router = useRouter();
  const id = useId();
  const feedback = useStudioFeedback();
  const save = useSavePrecon();
  const remove = useDeletePrecon();
  const [form, setForm] = useState<FormState>(() => initialState(project));
  const [saved, setSaved] = useState<StudioPrecon | null>(project);
  // Save / Publish / Delete and each status option show only with their codes;
  // without precon.edit (precon.add for a new project) the editor is view-only.
  const access = useStudioAccess();
  const savedStatus = (PRECON_STATUSES.find((s) => s.value === saved?.status)?.value ?? null) as PreconStatusValue | null;
  const controls = preconEditorControls(access, { isNew: !saved, status: savedStatus });
  const readOnly = controls.readOnly;
  const canDelete = controls.delete;
  const statusOptions = allowedPreconStatuses(access, savedStatus);
  const [notice, setNotice] = useState<string | null>(null);
  /** Imported files that could not be copied and still point at the website. */
  const [filesLeft, setFilesLeft] = useState<string[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [optimizePhotos, setOptimizePhotos] = useState(true);
  const [cropIndex, setCropIndex] = useState<number | null>(null);
  const [cropBusy, setCropBusy] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [triedSave, setTriedSave] = useState(false);
  const [loaderTab, setLoaderTab] = useState<"ours" | "website">("ours");
  const [imported, setImported] = useState<{ title: string; link: string; host: string } | null>(null);
  /** Website files copied so far, while saving an import. */
  const [copying, setCopying] = useState<{ done: number; total: number } | null>(null);
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const importParam = searchParams.get("import");
  const importId = Number.parseInt(importParam ?? "", 10);
  const [importState, setImportState] = useState<"idle" | "loading" | "error">(() =>
    Number.isFinite(importId) && importId > 0 ? "loading" : "idle",
  );
  const [importError, setImportError] = useState<string | null>(null);

  // ?import=<website id>: fill the form from the client's website (unsaved).
  useEffect(() => {
    const wpId = importId;
    if (!Number.isFinite(wpId) || wpId <= 0) return;
    const controller = new AbortController();
    fetchJson<{ project: PreconSourceProject }>(`/api/studio/precon/source/${wpId}`, {
      signal: controller.signal,
      fallback: "Could not read that project from the website.",
    })
      .then(({ project: source }) => {
        setForm((f) => applyImport(f, source, !project));
        setImported({ title: source.payload.title ?? "", link: source.link, host: hostOf(source.link) });
        setImportState("idle");
        // Drop the query without a server round trip, so a reload doesn't re-import.
        window.history.replaceState(null, "", pathname);
      })
      .catch((caught) => {
        if (controller.signal.aborted) return;
        setImportState("error");
        setImportError(caught instanceof Error ? caught.message : "Could not read that project from the website.");
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per ?import value
  }, [importParam]);

  const original = useMemo(() => saved?.meta ?? {}, [saved]);
  const errors = fieldErrorsOf(save.error);
  const dirty = useMemo(
    () => JSON.stringify(buildPreconPayload(form, original)) !== JSON.stringify(buildPreconPayload(initialState(saved), original)),
    [form, original, saved],
  );
  const progress = completion(form);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  const setNumber = (key: NumberKey, value: string) => setForm((f) => ({ ...f, numbers: { ...f.numbers, [key]: value } }));
  const setMeta = (key: string, value: string) => setForm((f) => ({ ...f, meta: { ...f.meta, [key]: value } }));

  async function submit(statusOverride?: PreconStatus) {
    if (readOnly) return;
    setNotice(null);
    setFilesLeft([]);
    setTriedSave(true);
    const next = statusOverride ? { ...form, status: statusOverride } : form;
    if (!next.title.trim()) {
      document.getElementById(fid("title"))?.focus();
      return;
    }
    let toSave = next;
    let leftOnWebsite: string[] = [];
    try {
      ({ state: toSave, skipped: leftOnWebsite } = await copyWebsiteFiles(next));
    } catch (caught) {
      feedback.toast(caught instanceof Error ? caught.message : "Could not copy the website's files.", { error: true });
      return;
    }
    try {
      const result = await save.mutateAsync({ id: saved?.id ?? null, payload: buildPreconPayload(toSave, original) });
      setSaved(result);
      setForm(initialState(result));
      setImported(null);
      const message =
        result.status === "publish" ? "Saved. The public page updates within a few seconds." : "Saved.";
      setNotice(message);
      setFilesLeft(leftOnWebsite);
      feedback.toast(
        leftOnWebsite.length ? `${message} ${leftOnWebsite.length} file${leftOnWebsite.length === 1 ? "" : "s"} still link to the website.` : message,
      );
      if (!saved) router.replace(`/studio/precon/${result.id}`);
    } catch (error) {
      feedback.toast(error instanceof Error ? error.message : "Could not save project.", { error: true });
    }
  }

  /**
   * Imported photos and floor plans still live on the client's website (a
   * temporary host); copy them into our storage before they are saved.
   */
  async function copyWebsiteFiles(state: FormState): Promise<{ state: FormState; skipped: string[] }> {
    if (!imported?.host) return { state, skipped: [] };
    const urls = [
      ...new Set([...state.attachments.map((a) => a.url), ...state.documents.map((d) => d.url)].filter((url) => hostOf(url) === imported.host)),
    ];
    if (!urls.length) return { state, skipped: [] };
    // One file per request: some floor-plan PDFs are over 100 MB.
    const copied: CopiedFiles["files"] = {};
    const skipped: CopiedFiles["skipped"] = {};
    setCopying({ done: 0, total: urls.length });
    try {
      for (const [i, url] of urls.entries()) {
        try {
          const data = await fetchJson<CopiedFiles>("/api/studio/precon/source/copy", {
            method: "POST",
            body: { urls: [url] },
            fallback: "Could not copy the website's files.",
          });
          Object.assign(copied, data.files);
          Object.assign(skipped, data.skipped ?? {});
        } catch (caught) {
          // A very large file can outlast the server's time limit: keep its
          // website link. Anything else (no storage, signed out) stops the save.
          if (!(caught instanceof HttpError) || ![502, 504].includes(caught.status)) throw caught;
          skipped[url] = "copying it took too long";
        }
        setCopying({ done: i + 1, total: urls.length });
      }
    } finally {
      setCopying(null);
    }
    const attachments = state.attachments.map((a) =>
      copied[a.url] ? { ...a, url: copied[a.url].url, mimeType: copied[a.url].mime_type || a.mimeType } : a,
    );
    const documents = state.documents.map((d) =>
      copied[d.url] ? { ...d, url: copied[d.url].url, mimeType: copied[d.url].mime_type || d.mimeType } : d,
    );
    setForm((f) => ({ ...f, attachments, documents }));
    const left = [
      ...state.attachments.filter((a) => skipped[a.url]).map((a) => `${a.title || a.url.split("/").pop()} (${skipped[a.url]})`),
      ...state.documents.filter((d) => skipped[d.url]).map((d) => `${d.label || d.url.split("/").pop()} (${skipped[d.url]})`),
    ];
    return { state: { ...state, attachments, documents }, skipped: [...new Set(left)] };
  }

  const setDocuments: DocumentsChange = (next) =>
    setForm((f) => ({ ...f, documents: typeof next === "function" ? next(f.documents) : next }));
  const setOverview = (key: RangeKey, value: string) => setForm((f) => ({ ...f, overview: { ...f.overview, [key]: value } }));
  const homeTypeNames = form.homeTypes.map((t) => t.name.trim()).filter(Boolean);

  const photoQueue = useUploadQueue({
    optimize: optimizePhotos,
    onUploaded: (asset) => setForm((f) => ({ ...f, attachments: [...f.attachments, asset] })),
  });

  /** Upload the cropped copy and swap it in place (caption kept). */
  async function applyCrop(file: File) {
    if (cropIndex === null) return;
    const index = cropIndex;
    setCropBusy(index);
    try {
      const asset = await uploadPreconAssetWithProgress(file);
      setForm((f) => ({
        ...f,
        attachments: f.attachments.map((a, i) => (i === index ? { ...a, url: asset.url, mimeType: asset.mimeType } : a)),
      }));
      setCropIndex(null);
      feedback.toast("Photo cropped. Save to keep the change.");
    } finally {
      setCropBusy(null);
    }
  }

  async function confirmRemove() {
    if (!saved) return;
    setDeleteError(null);
    try {
      await remove.mutateAsync(saved.id);
      router.push("/studio/precon");
      router.refresh();
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : "Could not delete the project.");
    }
  }

  async function resetAll() {
    if (!dirty) return;
    const ok = await feedback.confirm({
      title: "Discard unsaved changes?",
      message: saved
        ? "Every field goes back to the last saved version of this project."
        : "Every field on this new project will be cleared.",
      destructive: true,
      confirmLabel: "Discard changes",
    });
    if (ok) {
      setForm(initialState(saved));
      setTriedSave(false);
      save.reset();
    }
  }

  async function confirmLeave() {
    if (!dirty) return true;
    return feedback.confirm({
      title: "Leave without saving?",
      message: "You have unsaved changes on this project. They will be lost.",
      destructive: true,
      confirmLabel: "Leave",
    });
  }

  const fid = (name: string) => `${id}-${name}`;
  const isLive = saved?.status === "publish";
  const titleMissing = triedSave && !form.title.trim();
  const livePath = saved ? preconPath(saved.id, saved.slug || saved.title) : null;
  const urlPreview = preconPath(saved?.id ?? "new", form.slug.trim() || form.title.trim() || "project-name");
  const images = form.attachments.filter(isImage).length;

  /** Text input bound to a named meta key. */
  const metaInput = (key: string, label: string, hint?: string, placeholder?: string) => (
    <Field label={label} htmlFor={fid(key)} hint={hint} error={errors[key]}>
      <Input id={fid(key)} value={form.meta[key] ?? ""} placeholder={placeholder} onChange={(e) => setMeta(key, e.target.value)} />
    </Field>
  );

  /** A PRECON_META_FIELDS entry, rendered exactly as the original editor did. */
  const metaField = (field: MetaFieldDef) => {
    const options = SELECT_META[field.key];
    const value = form.meta[field.key] ?? "";
    return (
      <Field label={field.label} htmlFor={fid(field.key)} hint={field.hint} error={errors[field.key]}>
        {options ? (
          <StudioSelect id={fid(field.key)} value={value} onChange={(e) => setMeta(field.key, e.target.value)}>
            <option value="">Not set</option>
            {options.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
            {value && !options.includes(value) && <option value={value}>{value}</option>}
          </StudioSelect>
        ) : "multiline" in field && field.multiline ? (
          <Textarea id={fid(field.key)} value={value} onChange={(e) => setMeta(field.key, e.target.value)} className="min-h-28" />
        ) : (
          <Input id={fid(field.key)} value={value} onChange={(e) => setMeta(field.key, e.target.value)} />
        )}
      </Field>
    );
  };

  const numberInput = (key: NumberKey, label: string, hint?: string, placeholder?: string) => (
    <Field label={label} htmlFor={fid(key)} hint={hint} error={errors[key]}>
      <Input
        id={fid(key)}
        inputMode="decimal"
        value={form.numbers[key]}
        placeholder={placeholder}
        onChange={(e) => setNumber(key, e.target.value)}
      />
    </Field>
  );

  /** The client's overview fields: one box, a value or a range ("3-4"). */
  const rangeInput = (key: RangeKey, label: string, placeholder: string) => {
    const [low, high] = splitRange(form.overview[key]);
    const typed = form.overview[key].trim();
    return (
      <Field
        label={label}
        htmlFor={fid(`range-${key}`)}
        hint={typed && !low ? "Enter a number or a range, e.g. 3-4." : undefined}
        error={errors[key] ?? errors[RANGE_MAX_META[key]]}
      >
        <Input
          id={fid(`range-${key}`)}
          value={form.overview[key]}
          placeholder={placeholder}
          aria-describedby={low ? fid(`range-${key}-note`) : undefined}
          onChange={(e) => setOverview(key, e.target.value)}
        />
        {low ? (
          <span id={fid(`range-${key}-note`)} className="sr-only">
            Saved as {high ? `${low} to ${high}` : low}
          </span>
        ) : null}
      </Field>
    );
  };

  /** A "|"-separated meta list edited one item per line. */
  const linesField = (
    key: "incentives" | "key_features" | "amenities",
    label: string,
    hint: string,
    placeholder?: string,
  ) => (
    <Field label={label} htmlFor={fid(key)} hint={hint} error={errors[key]}>
      <Textarea
        id={fid(key)}
        value={highlightsToLines(form.meta[key] ?? "")}
        placeholder={placeholder}
        onChange={(e) => setMeta(key, linesToHighlights(e.target.value))}
        className="min-h-28"
      />
    </Field>
  );

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <EditorLayout
        back={<StudioBack href="/studio/precon">All projects</StudioBack>}
        eyebrow="Pre-construction · Listing management"
        title={saved ? saved.title || "Untitled project" : "Create pre-construction project"}
        meta={saved ? <PreconStatusPill status={saved.status} /> : null}
        description={
          saved
            ? `Project #${saved.id}${saved.updatedAt ? ` · last saved ${new Date(saved.updatedAt).toLocaleDateString("en-CA")}` : ""}${dirty ? " · unsaved changes" : ""}`
            : "Only the project name is required. Everything else can be filled in later."
        }
        actions={
          <>
            {isLive && livePath ? (
              <StudioLinkButton href={livePath} target="_blank" rel="noopener" variant="secondary" size="md">
                <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                View on site
              </StudioLinkButton>
            ) : (
              <StudioButton variant="secondary" size="md" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" aria-hidden />
                <span className="hidden sm:inline">Print / Preview</span>
                <span className="sm:hidden">Print</span>
              </StudioButton>
            )}
            {controls.save ? (
              <StudioButton variant="danger-outline" size="md" onClick={() => void resetAll()} disabled={!dirty || save.isPending}>
                Reset all
              </StudioButton>
            ) : null}
            {controls.save ? (
            <StudioButton
              type="submit"
              variant={form.status === "publish" ? "primary" : "secondary"}
              size="md"
              loading={save.isPending || copying !== null}
            >
              {copying ? `Copying files ${Math.min(copying.done + 1, copying.total)} of ${copying.total}…` : form.status === "draft" ? "Save draft" : "Save changes"}
            </StudioButton>
            ) : null}
            {form.status !== "publish" && controls.publish ? (
              <StudioButton
                size="md"
                onClick={() => {
                  setTriedSave(true);
                  if (!form.title.trim()) {
                    document.getElementById(fid("title"))?.focus();
                    return;
                  }
                  setConfirmPublish(true);
                }}
                disabled={save.isPending}
              >
                Publish project
              </StudioButton>
            ) : null}
          </>
        }
        sections={SECTIONS}
        sectionsTitle="Project sections"
        sectionsNote={
          <>
            <strong className="font-semibold text-studio-ink-soft">Tip:</strong> only the project name is required. Only
            Published projects appear on the site.
          </>
        }
        progress={progress}
      >
        {readOnly ? <ViewOnlyBanner>You can look at this project, but your role can&apos;t change it.</ViewOnlyBanner> : null}
        <div aria-live="polite" className="space-y-3 empty:hidden">
          {save.error ? (
            <Banner tone="critical" title="Not saved">
              {Object.keys(errors).length ? "Fix the highlighted fields and save again." : save.error.message}
            </Banner>
          ) : null}
          {titleMissing ? <Banner tone="warning">Add a project name before saving.</Banner> : null}
          {notice && !dirty ? <Banner tone="success">{notice}</Banner> : null}
          {filesLeft.length && !dirty ? (
            <Banner tone="warning" title="Some files were not copied">
              These still link to the client&apos;s website, which is on a temporary address. Download and upload them
              here so they keep working:
              <ul className="mt-1 list-disc pl-5">
                {filesLeft.map((file) => (
                  <li key={file}>{file}</li>
                ))}
              </ul>
            </Banner>
          ) : null}
        </div>

        {/* Open another project (navigation only — not a project field) ------ */}
        {importState === "loading" ? <Banner tone="info">Loading the project from the website…</Banner> : null}
        {importState === "error" ? (
          <Banner tone="critical" title="Not imported">
            {importError}
          </Banner>
        ) : null}
        {imported ? (
          <Banner tone="info" title="Imported from the website">
            {imported.title || "This project"} was filled in from the website and is not saved yet. Review each section, then
            save. Its photos and floor plans are copied into our storage when you save.
            {imported.link ? (
              <>
                {" "}
                <a href={imported.link} target="_blank" rel="noreferrer" className="font-medium underline underline-offset-2">
                  View it on the website
                </a>
              </>
            ) : null}
          </Banner>
        ) : null}

        <Card className="studio-no-print">
          <CardHeader
            title="Open another project"
            description="Jump to one of our projects, start a blank one, or bring one in from the website."
            headingLevel={3}
          />
          <div role="tablist" aria-label="Where to open a project from" className="mt-4 inline-flex rounded-lg border border-studio-line p-0.5">
            {(
              [
                ["ours", "Our projects"],
                // Importing fills the form for saving, so readers only get "Our projects".
                ...(readOnly ? [] : ([["website", "From the website"]] as const)),
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                id={fid(`tab-${value}`)}
                aria-selected={loaderTab === value}
                aria-controls={fid(`panel-${value}`)}
                onClick={() => setLoaderTab(value)}
                className={cn(
                  "min-h-9 rounded-md px-3 text-caption font-medium transition-colors",
                  loaderTab === value ? "bg-studio-ink text-white" : "text-studio-muted hover:text-studio-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <div role="tabpanel" id={fid(`panel-${loaderTab}`)} aria-labelledby={fid(`tab-${loaderTab}`)} className="mt-4">
            {loaderTab === "ours" ? (
              <ProjectLoader currentId={saved?.id ?? null} confirmLeave={confirmLeave} />
            ) : (
              <WebsiteImport currentId={saved?.id ?? null} confirmLeave={confirmLeave} />
            )}
          </div>
        </Card>

        <fieldset disabled={readOnly} className="min-w-0 space-y-[17px]">
        {/* 01 Project overview -------------------------------------------- */}
        <CardSection
          id="overview"
          number={1}
          title="Project overview"
          description="Main information buyers see first on the project listing."
          actions={<StatusBadge tone="neutral" dot={false}>Buyer-facing essentials</StatusBadge>}
        >
          <FieldGrid>
            <FieldCell span="full">
              <Field label="Project title" htmlFor={fid("title")} required error={errors.title ?? (titleMissing ? "Add a project title." : undefined)}>
                <Input
                  id={fid("title")}
                  value={form.title}
                  placeholder="e.g. Cavallo — Nobleton"
                  onChange={(e) => set("title", e.target.value)}
                  maxLength={500}
                  required
                />
              </Field>
            </FieldCell>
            <Field label="Project status" htmlFor={fid("stage")} required error={errors.sales_stage}>
              <StudioSelect id={fid("stage")} value={form.salesStage} onChange={(e) => set("salesStage", e.target.value as PreconSalesStage | "")}>
                <option value="">Choose an option</option>
                {SALES_STAGES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </StudioSelect>
            </Field>
            <Field label="Developer / Builder" htmlFor={fid("developer")} error={errors.developer_name}>
              <Input
                id={fid("developer")}
                value={form.developer}
                placeholder="Developer / builder name"
                onChange={(e) => set("developer", e.target.value)}
                maxLength={255}
              />
            </Field>
            <Field label="Starting from (CAD)" htmlFor={fid("price")} error={errors.price}>
              <Input
                id={fid("price")}
                inputMode="decimal"
                value={form.numbers.price}
                placeholder="699000"
                onChange={(e) => setNumber("price", e.target.value)}
              />
            </Field>
            {rangeInput("bedrooms", "Bedrooms", "e.g. 3-4")}
            {rangeInput("bathrooms", "Washrooms", "e.g. 3-6")}
            {rangeInput("area", "Living area", "e.g. 2,060 - 2,689 sq ft")}
            {rangeInput("garages", "Garage", "e.g. 1-2")}
            <Field label="Last updated" htmlFor={fid("last_updated")} error={errors.last_updated}>
              <Input
                id={fid("last_updated")}
                type="date"
                value={/^\d{4}-\d{2}-\d{2}$/.test(form.meta.last_updated ?? "") ? form.meta.last_updated : ""}
                onChange={(e) => setMeta("last_updated", e.target.value)}
              />
            </Field>
            <FieldCell span="full">
              <div className="space-y-1.5">
                <p className="text-small font-medium text-ink">Overview / project description</p>
                {readOnly ? (
                  <ArticleBody html={form.body} emptyMessage="No description yet." />
                ) : (
                  <RichTextEditor value={form.body} onChange={(html) => set("body", html)} onUploadError={setUploadError} />
                )}
              </div>
            </FieldCell>
            <FieldCell span="full">
              <HomeTypePicker records={form.homeTypes} onChange={(homeTypes) => set("homeTypes", homeTypes)} error={errors[HOME_TYPES_META_KEY]} />
            </FieldCell>
          </FieldGrid>
        </CardSection>

        {/* 02 Location & project details ---------------------------------- */}
        <CardSection id="location" number={2} title="Location & project details" description="Address, community, closing and ownership details.">
          <FieldGrid>
            <FieldCell span="half">
              <Field label="Street address / intersection" htmlFor={fid("address")} error={errors.address}>
                <Input
                  id={fid("address")}
                  value={form.address}
                  placeholder="Street address or major intersection"
                  onChange={(e) => set("address", e.target.value)}
                />
              </Field>
            </FieldCell>
            {metaInput("city", "City", undefined, "e.g. Caledon")}
            {metaInput("province", "Province", undefined, "Ontario")}
            {metaInput("postal_code", "Postal code", undefined, "L0G 1N0")}
            {metaInput("neighbourhood", "Community / neighbourhood", undefined, "Community name")}
            {metaInput("closing_min", "Minimum closing", undefined, "e.g. 2027")}
            {metaInput("closing_max", "Maximum closing", undefined, "e.g. 2028")}
            {metaField(META_FIELD.ownership_type)}
            {numberInput("latitude", "Latitude", "Places the project on Google Maps / Street View.")}
            {numberInput("longitude", "Longitude")}
            {metaInput("location_display", "Location shown to visitors", "Optional, e.g. Vaughan Metropolitan Centre")}
            <FieldCell span="full">
              <PinFinder
                address={form.address}
                city={preconCity(form.meta.city, form.title)}
                latitude={form.numbers.latitude}
                longitude={form.numbers.longitude}
                onFound={(lat, lng) => setForm((f) => ({ ...f, numbers: { ...f.numbers, latitude: lat, longitude: lng } }))}
              />
            </FieldCell>
          </FieldGrid>
        </CardSection>

        {/* 03 Home types, specifications & pricing ------------------------- */}
        <CardSection
          id="home-types"
          number={3}
          title="Home types, specifications & pricing"
          description="Each selected home type gets its own specifications, starting price and lot/garage details. Upload files in section 09."
          actions={<StatusBadge tone="neutral" dot={false}>Dynamic home-type records</StatusBadge>}
        >
          <HomeTypeCards records={form.homeTypes} onChange={(homeTypes) => set("homeTypes", homeTypes)} />
          <details className="rounded-[10px] border border-studio-line p-3" open={form.homeTypes.length === 0 && PROJECT_WIDE_FIELDS.some((f) => (form.meta[f.key] ?? "").trim())}>
            <summary className="cursor-pointer text-caption font-medium text-studio-ink">Project-wide details (used when there are no home types)</summary>
            <FieldGrid className="mt-3">
              <Field label="Lot size" htmlFor={fid("lot_size_text")} hint="As it should read, e.g. 40 x 110 ft">
                <Input
                  id={fid("lot_size_text")}
                  value={form.meta.lot_size_text || form.numbers.lot_size}
                  onChange={(e) => {
                    const value = e.target.value;
                    setMeta("lot_size_text", value);
                    // The numeric column keeps a plain number only; text like "40 x 110" lives in meta.
                    setNumber("lot_size", parseNumber(value) === null ? "" : value);
                  }}
                />
              </Field>
              {PROJECT_WIDE_FIELDS.map((field) => (
                <FieldCell key={field.key}>{metaField(field)}</FieldCell>
              ))}
            </FieldGrid>
          </details>
        </CardSection>

        {/* 04 Deposit structure -------------------------------------------- */}
        <CardSection
          id="deposit"
          number={4}
          title="Deposit structure"
          description="Add a deposit schedule for as many home types as you need — each one becomes a column on the public listing."
          actions={<StatusBadge tone="neutral" dot={false}>Multiple structures</StatusBadge>}
        >
          <DepositPlansEditor
            plans={form.depositPlans}
            homeTypeNames={homeTypeNames}
            onChange={(depositPlans) => set("depositPlans", depositPlans)}
            error={errors[DEPOSIT_PLANS_META_KEY]}
          />
          {(form.meta.deposit_structure ?? "").trim() ? (
            <details className="rounded-[10px] border border-studio-line p-3">
              <summary className="cursor-pointer text-caption font-medium text-studio-ink">Older one-line deposit text</summary>
              <div className="mt-3">{metaField(META_FIELD.deposit_structure)}</div>
              <p className="mt-2 text-caption text-studio-muted">Used only when there are no deposit structures above.</p>
            </details>
          ) : null}
        </CardSection>

        {/* 05 Incentives & special offers ---------------------------------- */}
        <CardSection
          id="incentives"
          number={5}
          title="Incentives & special offers"
          description="Enter the buyer offers and builder incentives separately for each home type."
        >
          <PerTypeLists
            records={form.homeTypes}
            field="incentives"
            noun="incentives"
            placeholder={"Builder decor dollars\nDiscount off purchase price\nIncluded upgrades"}
            onChange={(homeTypes) => set("homeTypes", homeTypes)}
          />
          {linesField("incentives", "All home types — incentives", "Offers for the whole project. One per line.")}
        </CardSection>

        {/* 06 Key features ------------------------------------------------- */}
        <CardSection
          id="features"
          number={6}
          title="Key features"
          description="Enter the key selling points separately for each home type, or once for the whole project."
        >
          <PerTypeLists
            records={form.homeTypes}
            field="key_features"
            noun="key features"
            placeholder={"Modern architecture\nOpen-concept layouts\nPremium finishes"}
            onChange={(homeTypes) => set("homeTypes", homeTypes)}
          />
          {linesField(
            "key_features",
            "All home types — key features",
            "Features for the whole project. One per line. Left blank, this block stays off the public page.",
            "Modern architecture\nOpen-concept layouts\nPremium finishes",
          )}
        </CardSection>

        {/* 07 Location highlights ------------------------------------------ */}
        <CardSection
          id="amenities"
          number={7}
          title="Location highlights"
          description="Add amenities as individual details, matching the front-end amenity tiles."
        >
          {linesField(
            "amenities",
            "Location highlights / notes",
            "One per line. Optional description after a dash, e.g. Parks & Trails — Nearby green spaces and walking paths.",
            "Describe nearby destinations and travel convenience...",
          )}
        </CardSection>

        {/* 08 Project photos & gallery ------------------------------------- */}
        <CardSection
          id="photos"
          number={8}
          title="Project photos & gallery"
          description="Add as many photos as you need. Give each a label (cover image, rendering, lifestyle…) and upload a file or paste a URL. The first photo is the cover; drag to reorder."
          actions={images ? <StatusBadge tone="neutral" dot={false}>{images} photo{images === 1 ? "" : "s"}</StatusBadge> : null}
        >
          {readOnly ? null : (
          <UploadZone
            title="Upload project images"
            description="JPG, PNG or WebP · unlimited images, up to 25 MB each. Drop many at once — they upload in parallel."
            accept="image/jpeg,image/png,image/webp,image/gif"
            onFiles={(files) => photoQueue.add(files)}
            buttonLabel="Choose photos"
          >
            <label className="flex items-center gap-2 text-caption text-studio-muted">
              <input
                type="checkbox"
                checked={optimizePhotos}
                onChange={(e) => setOptimizePhotos(e.target.checked)}
                className="h-4 w-4 accent-studio-ink"
              />
              Resize large photos to 2560px before upload
            </label>
          </UploadZone>
          )}
          {readOnly ? null : (
          <PhotoUrlAdder
            id={fid("photo-url")}
            onAdd={(url, label) =>
              setForm((f) => ({ ...f, attachments: [...f.attachments, { url, title: label, mimeType: imageMimeOf(url) }] }))
            }
          />
          )}
          <UploadQueueList
            items={photoQueue.items}
            onCancel={photoQueue.cancel}
            onRetry={photoQueue.retry}
            onClearFinished={photoQueue.clearFinished}
          />
          {uploadError ? <Banner tone="critical">{uploadError}</Banner> : null}
          {errors.attachments ? <p className="text-caption text-negative">{errors.attachments}</p> : null}
          {form.attachments.length === 0 ? (
            <p className="text-center text-caption text-studio-muted">Nothing added yet.</p>
          ) : (
            <SortablePhotoGrid
              items={form.attachments}
              busyIndex={cropBusy}
              onMove={(from, to) =>
                setForm((f) => {
                  const list = [...f.attachments];
                  const [item] = list.splice(from, 1);
                  list.splice(to, 0, item);
                  return { ...f, attachments: list };
                })
              }
              onCaption={(index, title) =>
                setForm((f) => ({ ...f, attachments: f.attachments.map((a, i) => (i === index ? { ...a, title } : a)) }))
              }
              onRemove={(index) => set("attachments", form.attachments.filter((_, i) => i !== index))}
              onCrop={setCropIndex}
            />
          )}
          <CropDialog
            open={cropIndex !== null}
            src={cropIndex !== null ? (form.attachments[cropIndex]?.url ?? null) : null}
            name={cropIndex !== null ? fileNameOf(form.attachments[cropIndex]?.url ?? "") : "photo.jpg"}
            onClose={() => setCropIndex(null)}
            onApply={(file) => applyCrop(file)}
          />
        </CardSection>

        {/* 09 Documents & files -------------------------------------------- */}
        <CardSection
          id="documents"
          number={9}
          title="Documents & files"
          description="One place for every file — price lists, floor plans, finishes guides, site maps and more. Label each file with its home type or purpose. Visitors unlock them after verifying their phone."
        >
          <DocumentsEditor
            documents={form.documents}
            homeTypeNames={homeTypeNames}
            onChange={setDocuments}
            error={errors[DOCUMENTS_META_KEY]}
          />
        </CardSection>

        {/* 10 SEO & publishing --------------------------------------------- */}
        <CardSection id="seo" number={10} title="SEO & publishing" description="Set the public URL and control listing visibility.">
          <FieldGrid>
            <FieldCell span="full">
              <Field label="URL slug" htmlFor={fid("slug")} hint={`Example: cavallo-nobleton. Leave blank to generate it from the title. Page address: ${urlPreview}`} error={errors.slug}>
                <Input
                  id={fid("slug")}
                  value={form.slug}
                  placeholder="project-name-city"
                  onChange={(e) => set("slug", e.target.value)}
                  maxLength={500}
                />
              </Field>
            </FieldCell>
            <FieldCell span="half">
              <Field label="SEO page title" htmlFor={fid("seo_title")} error={errors.seo_title}>
                <Input
                  id={fid("seo_title")}
                  value={form.meta.seo_title ?? ""}
                  placeholder="Project name | Pre-Construction Homes in City"
                  onChange={(e) => setMeta("seo_title", e.target.value)}
                />
              </Field>
            </FieldCell>
            <Field label="Listing visibility" htmlFor={fid("status")} hint="Only Published projects appear on the site." error={errors.status}>
              <StudioSelect id={fid("status")} value={form.status} onChange={(e) => set("status", e.target.value as PreconStatus)}>
                {PRECON_STATUSES.filter((option) => statusOptions.includes(option.value)).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </StudioSelect>
            </Field>
            <FieldCell span="full">
              <Field label="SEO meta description" htmlFor={fid("seo_description")} error={errors.seo_description}>
                <Textarea
                  id={fid("seo_description")}
                  value={form.meta.seo_description ?? ""}
                  placeholder="Short search description..."
                  maxLength={320}
                  onChange={(e) => setMeta("seo_description", e.target.value)}
                  className="min-h-20"
                />
              </Field>
            </FieldCell>
            {form.excerpt.trim() ? (
              <FieldCell span="full">
                <Field label="Short summary" htmlFor={fid("excerpt")} hint="Older field: shown when the page has no description." error={errors.excerpt}>
                  <Textarea id={fid("excerpt")} value={form.excerpt} onChange={(e) => set("excerpt", e.target.value)} className="min-h-16" />
                </Field>
              </FieldCell>
            ) : null}
          </FieldGrid>

          <InsetBlock title="Search result preview">
            <div className="rounded-lg bg-white p-3">
              <p className="truncate text-caption text-[#4d5156]">{urlPreview}</p>
              <p className="mt-0.5 truncate text-[1.0625rem] leading-snug text-[#1a0dab]">
                {(form.meta.seo_title ?? "").trim() || form.title.trim() || "Project title"}
              </p>
              <p className="mt-0.5 line-clamp-2 text-caption text-[#4d5156]">
                {(form.meta.seo_description ?? "").trim() || form.excerpt.trim() || "Add an SEO meta description — it is the text under the title in search results."}
              </p>
            </div>
          </InsetBlock>

          <div className="flex flex-col gap-3 rounded-[10px] border border-studio-line p-[13px] sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p id={fid("featured-label")} className="text-small font-semibold text-studio-ink">
                Feature on the homepage
              </p>
              <p className="text-caption text-studio-muted">Shows this project in the homepage pre-construction row.</p>
            </div>
            <div className="flex items-center gap-3">
              {form.isFeatured ? (
                <label className="flex items-center gap-2 text-caption text-studio-muted">
                  Position
                  <input
                    inputMode="numeric"
                    aria-describedby={fid("order-hint")}
                    value={form.numbers.featured_order}
                    onChange={(e) => setNumber("featured_order", e.target.value)}
                    placeholder="1"
                    className="h-9 w-16 rounded-lg border border-studio-input bg-white px-2 text-center text-small text-studio-ink"
                  />
                </label>
              ) : null}
              <Switch aria-labelledby={fid("featured-label")} checked={form.isFeatured} onCheckedChange={(v) => set("isFeatured", v)} />
            </div>
          </div>
          {form.isFeatured ? (
            <p id={fid("order-hint")} className="-mt-2 text-caption text-studio-muted">
              1 shows first. Leave blank to sort by newest.
              {errors.featured_order ? <span className="ml-1 text-negative">{errors.featured_order}</span> : null}
            </p>
          ) : null}

          {saved && canDelete ? (
            <div className="flex flex-col gap-3 rounded-[10px] border border-studio-danger-line bg-studio-danger-soft/50 p-[13px] sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-small font-semibold text-studio-danger">Delete this project</p>
                <p className="text-caption text-studio-muted">
                  Permanent. To hide it but keep its history, set the status to Archived instead.
                </p>
              </div>
              <StudioButton variant="danger-outline" size="sm" onClick={() => setConfirmDelete(true)}>
                Delete project
              </StudioButton>
            </div>
          ) : null}
        </CardSection>

        {/* 10 Other ------------------------------------------------------ */}
        <CardSection
          id="other"
          number={11}
          title="Other details"
          description="Extra fields from imports (floor plan collections, etc.). Keys use lowercase and underscores."
        >
          {form.extra.length === 0 ? (
            <p className="text-caption text-studio-muted">No extra details.</p>
          ) : (
            <div className="space-y-2">
              {form.extra.map((row, index) => (
                <div key={index} className="grid gap-2 sm:grid-cols-[14rem_minmax(0,1fr)_auto]">
                  <Input
                    aria-label={`Detail ${index + 1} key`}
                    value={row.key}
                    placeholder="key_name"
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        extra: f.extra.map((r, i) => (i === index ? { ...r, key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_") } : r)),
                      }))
                    }
                    className="h-10 font-mono text-caption"
                  />
                  <Textarea
                    aria-label={`Detail ${index + 1} value`}
                    value={row.value}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, extra: f.extra.map((r, i) => (i === index ? { ...r, value: e.target.value } : r)) }))
                    }
                    className="min-h-10 py-2 font-mono text-caption"
                    rows={row.value.length > 80 ? 4 : 1}
                  />
                  <IconAction label={`Remove detail ${index + 1}`} onClick={() => set("extra", form.extra.filter((_, i) => i !== index))} danger>
                    <Trash2 className="h-3.5 w-3.5" />
                  </IconAction>
                </div>
              ))}
            </div>
          )}
          {errors.meta ? <p className="text-caption text-negative">{errors.meta}</p> : null}
          {readOnly ? null : (
            <StudioButton size="sm" variant="secondary" onClick={() => set("extra", [...form.extra, { key: "", value: "" }])}>
              <Plus className="h-3.5 w-3.5" aria-hidden />
              Add detail
            </StudioButton>
          )}
          {saved ? (
            <p className="text-caption text-studio-subtle">
              Project #{saved.id}
              {saved.wpId ? ` · import ID ${saved.wpId}` : ""}
              {saved.assignmentCount ? ` · ${saved.assignmentCount} linked assignment(s)` : ""}
            </p>
          ) : null}
        </CardSection>
        </fieldset>
      </EditorLayout>

      <ConfirmDialog
        open={confirmPublish}
        onClose={() => setConfirmPublish(false)}
        onConfirm={() => {
          setConfirmPublish(false);
          void submit("publish");
        }}
        title="Publish this project?"
        confirmLabel="Publish project"
        busy={save.isPending}
      >
        <p>
          <strong className="text-ink">{form.title || "This project"}</strong> will appear on the public
          pre-construction pages for anyone to find.
        </p>
        {progress < 1 ? (
          <p className="mt-2 text-caption text-ink-muted">
            {Math.round(progress * 100)}% of the key fields are filled in. You can publish now and finish the rest later.
          </p>
        ) : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => {
          setConfirmDelete(false);
          setDeleteError(null);
        }}
        onConfirm={() => void confirmRemove()}
        title="Delete this project?"
        confirmLabel="Delete project"
        tone="danger"
        busy={remove.isPending}
        error={deleteError}
      >
        <p>
          <strong className="text-ink">{saved?.title}</strong> and its photos and details will be permanently deleted.
          {isLive && " It is live now, so its page will stop working."} To hide it but keep its history, set the status
          to Archived instead.
        </p>
      </ConfirmDialog>
    </form>
  );
}

function IconAction({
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
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-studio-line text-studio-muted transition-colors disabled:pointer-events-none disabled:opacity-35",
        danger ? "hover:border-studio-danger-line hover:bg-studio-danger-soft hover:text-studio-danger" : "hover:bg-studio-hover hover:text-studio-ink",
      )}
    >
      {children}
    </button>
  );
}

const fileNameOf = (url: string) => decodeURIComponent(url.split("?")[0].split("/").pop() || "") || "photo.jpg";

const imageMimeOf = (url: string) => {
  const ext = url.split("?")[0].split(".").pop()?.toLowerCase() ?? "";
  return { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", avif: "image/avif" }[ext] ?? "image/jpeg";
};

/** 08 · "or paste a URL": adds a photo by link, with an optional label. */
function PhotoUrlAdder({ id, onAdd }: { id: string; onAdd: (url: string, label: string) => void }) {
  const [url, setUrl] = useState("");
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  function add() {
    const value = url.trim();
    if (!/^https?:\/\/\S+$/i.test(value)) {
      setError("Paste a full image link starting with https://");
      return;
    }
    onAdd(value, label.trim() || fileLabel(value));
    setUrl("");
    setLabel("");
    setError(null);
  }
  return (
    <div className="rounded-[10px] border border-studio-line p-3">
      <p className="text-caption font-medium text-studio-ink">Or add a photo by URL</p>
      <datalist id={`${id}-labels`}>
        {PHOTO_LABELS.map((option) => (
          <option key={option} value={option} />
        ))}
      </datalist>
      <div className="mt-2 grid gap-2 min-[700px]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto]">
        <div className="relative">
          <Link2 className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-studio-subtle" aria-hidden />
          <Input
            id={id}
            type="url"
            aria-label="Photo URL"
            value={url}
            placeholder="https://…/photo.jpg"
            className="pl-8"
            onChange={(e) => {
              setUrl(e.target.value);
              setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
          />
        </div>
        <Input
          aria-label="Photo label"
          value={label}
          list={`${id}-labels`}
          placeholder="Label, e.g. Exterior render"
          onChange={(e) => setLabel(e.target.value)}
        />
        <StudioButton variant="secondary" onClick={add} disabled={!url.trim()}>
          <Plus className="h-3.5 w-3.5" aria-hidden />
          Add photo
        </StudioButton>
      </div>
      {error ? (
        <p className="mt-1.5 text-caption text-studio-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
