"use client";

import { useRouter } from "next/navigation";
import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, ExternalLink, FileText, Plus, Printer, Trash2, UploadCloud } from "lucide-react";
import { RichTextEditor } from "@/components/studio/RichTextEditor";
import { StudioBack } from "@/components/studio/chrome";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { PreconStatusPill } from "@/components/studio/StudioPills";
import { StudioButton, StudioLinkButton } from "@/components/studio/StudioButton";
import { StudioSelect } from "@/components/studio/StudioSelect";
import { HomeTypePicker, parseHomeTypes } from "@/components/studio/precon/HomeTypePicker";
import { ProjectLoader } from "@/components/studio/precon/ProjectLoader";
import {
  Banner,
  Card,
  CardHeader,
  CardSection,
  EditorLayout,
  Eyebrow,
  FieldCell,
  FieldGrid,
  InsetBlock,
  StatusBadge,
} from "@/components/studio/ui";
import { joinList, ListEditor, splitList } from "@/components/studio/ui/ListEditor";
import { UploadZone } from "@/components/studio/ui/UploadZone";
import { ConfirmDialog } from "@/components/ui/Dialogs";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { Switch } from "@/components/ui/Switch";
import {
  isNamedMetaKey,
  PRECON_BASEMENT_OPTIONS,
  PRECON_DOCUMENT_FIELDS,
  PRECON_LOCATION_META_FIELDS,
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
import { HttpError } from "@/lib/queries/fetcher";
import { useDeletePrecon, useSavePrecon, useUploadPreconAsset } from "@/lib/queries/studioAdmin";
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
}

const numText = (value: number | null) => (value === null ? "" : String(value));

function initialState(project: StudioPrecon | null): FormState {
  const meta = project?.meta ?? {};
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
    meta: Object.fromEntries(Object.entries(meta).filter(([key]) => isNamedMetaKey(key))),
    extra: Object.entries(meta)
      .filter(([key]) => !isNamedMetaKey(key))
      .map(([key, value]) => ({ key, value })),
    attachments: project?.attachments ?? [],
  };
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
  for (const key of PRECON_NAMED_META_KEYS) {
    const value = (form.meta[key] ?? "").trim();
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
    if (!isNamedMetaKey(key) && !kept.has(key)) meta[key] = null;
  }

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
    bedrooms: parseNumber(n.bedrooms),
    bathrooms: parseNumber(n.bathrooms),
    garages: parseNumber(n.garages),
    area: parseNumber(n.area),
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

/** Delimited meta fields edited as rows; separators match lib/precon/parse.ts. */
const LIST_FIELDS: Record<string, string> = { deposit_structure: ";", incentives: "|", amenities: "|" };

const META_FIELD = Object.fromEntries(PRECON_META_FIELDS.map((f) => [f.key, f])) as Record<
  (typeof PRECON_META_FIELDS)[number]["key"],
  (typeof PRECON_META_FIELDS)[number]
>;
const LOCATION_FIELD = Object.fromEntries(PRECON_LOCATION_META_FIELDS.map((f) => [f.key, f])) as Record<
  (typeof PRECON_LOCATION_META_FIELDS)[number]["key"],
  (typeof PRECON_LOCATION_META_FIELDS)[number]
>;

const SECTIONS = [
  { id: "overview", label: "Project overview" },
  { id: "location", label: "Location & details" },
  { id: "specs", label: "Specs & pricing" },
  { id: "deposit", label: "Deposit structure" },
  { id: "incentives", label: "Incentives & offers" },
  { id: "amenities", label: "Features & amenities" },
  { id: "photos", label: "Photos & gallery" },
  { id: "documents", label: "Documents & files" },
  { id: "seo", label: "SEO & publish" },
  { id: "other", label: "Other details" },
];

/** Drop blank rows from the row-edited list fields before saving. */
function tidyLists(form: FormState): FormState {
  const meta = { ...form.meta };
  for (const [key, separator] of Object.entries(LIST_FIELDS)) {
    if (meta[key] != null) meta[key] = joinList(splitList(meta[key], separator), separator);
  }
  return { ...form, meta };
}

/** Share of the key buyer-facing fields that are filled in (drives the progress bar). */
function completion(form: FormState): number {
  const checks = [
    form.title.trim(),
    form.salesStage,
    form.developer.trim(),
    form.numbers.price.trim(),
    parseHomeTypes(form.meta.property_types ?? "").length,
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
  const upload = useUploadPreconAsset();
  const [form, setForm] = useState<FormState>(() => initialState(project));
  const [saved, setSaved] = useState<StudioPrecon | null>(project);
  const [notice, setNotice] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [triedSave, setTriedSave] = useState(false);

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
    setNotice(null);
    setTriedSave(true);
    const next = tidyLists(statusOverride ? { ...form, status: statusOverride } : form);
    if (!next.title.trim()) {
      document.getElementById(fid("title"))?.focus();
      return;
    }
    try {
      const result = await save.mutateAsync({ id: saved?.id ?? null, payload: buildPreconPayload(next, original) });
      setSaved(result);
      setForm(initialState(result));
      const message =
        result.status === "publish" ? "Saved. The public page updates within a few seconds." : "Saved.";
      setNotice(message);
      feedback.toast(message);
      if (!saved) router.replace(`/studio/precon/${result.id}`);
    } catch (error) {
      feedback.toast(error instanceof Error ? error.message : "Could not save project.", { error: true });
    }
  }

  async function uploadFiles(files: FileList | null, onDone: (asset: StudioPreconAttachment) => void) {
    setUploadError(null);
    for (const file of Array.from(files ?? [])) {
      try {
        const asset = await upload.mutateAsync(file);
        onDone({ url: asset.url, title: asset.title || file.name, mimeType: asset.mimeType });
      } catch (error) {
        setUploadError(error instanceof Error ? error.message : "Could not upload that file.");
        return;
      }
    }
  }

  function moveAttachment(index: number, delta: number) {
    setForm((f) => {
      const list = [...f.attachments];
      const target = index + delta;
      if (target < 0 || target >= list.length) return f;
      [list[index], list[target]] = [list[target], list[index]];
      return { ...f, attachments: list };
    });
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

  /** Select bound to a named meta key, keeping any imported value not in the list. */
  const metaSelect = (key: string, label: string, options: readonly string[], hint?: string) => (
    <Field label={label} htmlFor={fid(key)} hint={hint} error={errors[key]}>
      <StudioSelect id={fid(key)} value={form.meta[key] ?? ""} onChange={(e) => setMeta(key, e.target.value)}>
        <option value="">Not set</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
        {form.meta[key] && !options.includes(form.meta[key]) && <option value={form.meta[key]}>{form.meta[key]}</option>}
      </StudioSelect>
    </Field>
  );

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
            : "Enter the project details once. Fields marked * should be completed before publishing."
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
            <StudioButton variant="danger-outline" size="md" onClick={() => void resetAll()} disabled={!dirty || save.isPending}>
              Reset all
            </StudioButton>
            <StudioButton
              type="submit"
              variant={form.status === "publish" ? "primary" : "secondary"}
              size="md"
              loading={save.isPending}
            >
              {form.status === "draft" ? "Save draft" : "Save changes"}
            </StudioButton>
            {form.status !== "publish" ? (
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
            <strong className="font-semibold text-studio-ink-soft">Tip:</strong> fields marked{" "}
            <span className="text-negative">*</span> should be completed before publishing.
          </>
        }
        progress={progress}
      >
        <div aria-live="polite" className="space-y-3 empty:hidden">
          {save.error ? (
            <Banner tone="critical" title="Not saved">
              {Object.keys(errors).length ? "Fix the highlighted fields and save again." : save.error.message}
            </Banner>
          ) : null}
          {titleMissing ? <Banner tone="warning">Add a project title before saving.</Banner> : null}
          {notice && !dirty ? <Banner tone="success">{notice}</Banner> : null}
        </div>

        {/* Load existing ------------------------------------------------- */}
        <Card className="studio-no-print">
          <CardHeader title="Load existing property" description="Open another project to edit, or start from a blank one." headingLevel={3} />
          <div className="mt-4">
            <ProjectLoader currentId={saved?.id ?? null} confirmLeave={confirmLeave} />
          </div>
        </Card>

        {/* 01 Overview --------------------------------------------------- */}
        <CardSection id="overview" number={1} title="Project overview" description="Main information buyers see first on the project listing.">
          <Eyebrow>Buyer-facing essentials</Eyebrow>
          <FieldGrid>
            <FieldCell span="half">
              <Field label="Project title" htmlFor={fid("title")} required error={errors.title ?? (titleMissing ? "Add a project title." : undefined)}>
                <Input
                  id={fid("title")}
                  value={form.title}
                  onChange={(e) => set("title", e.target.value)}
                  maxLength={500}
                  required
                  placeholder="e.g. The Grand Residences"
                />
              </Field>
            </FieldCell>
            <Field label="Project status" htmlFor={fid("stage")} required hint="Sales stage shown on the listing." error={errors.sales_stage}>
              <StudioSelect id={fid("stage")} value={form.salesStage} onChange={(e) => set("salesStage", e.target.value as PreconSalesStage | "")}>
                <option value="">Not set</option>
                {SALES_STAGES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </StudioSelect>
            </Field>
            <Field label="Developer / Builder" htmlFor={fid("developer")} error={errors.developer_name}>
              <Input id={fid("developer")} value={form.developer} onChange={(e) => set("developer", e.target.value)} maxLength={255} />
            </Field>
            {numberInput("price", "Starting from (CAD)", "Numbers only, e.g. 699900", "699900")}
            <Field label="Last updated" htmlFor={fid("updated")} hint="Set automatically when you save.">
              <Input
                id={fid("updated")}
                readOnly
                value={saved?.updatedAt ? new Date(saved.updatedAt).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" }) : "Not saved yet"}
                className="bg-studio-soft text-studio-muted"
              />
            </Field>
            {numberInput("bedrooms", "Bedrooms", undefined, "e.g. 3")}
            {numberInput("bathrooms", "Washrooms", undefined, "e.g. 2.5")}
            {numberInput("area", "Living area (sq. ft.)", undefined, "e.g. 1850")}
            {numberInput("garages", "Garage", undefined, "e.g. 2")}
            <FieldCell span="full">
              <Field label="Short summary" htmlFor={fid("excerpt")} hint="One or two sentences for cards and search results." error={errors.excerpt}>
                <Textarea id={fid("excerpt")} value={form.excerpt} onChange={(e) => set("excerpt", e.target.value)} className="min-h-20" />
              </Field>
            </FieldCell>
            <FieldCell span="full">
              <div className="space-y-1.5">
                <p className="text-small font-medium text-ink">Overview / project description</p>
                <RichTextEditor value={form.body} onChange={(html) => set("body", html)} onUploadError={setUploadError} />
              </div>
            </FieldCell>
          </FieldGrid>
          <div className="border-t border-studio-line pt-5">
            <HomeTypePicker
              value={form.meta.property_types ?? ""}
              onChange={(value) => setMeta("property_types", value)}
              error={errors.property_types}
            />
          </div>
        </CardSection>

        {/* 02 Location --------------------------------------------------- */}
        <CardSection id="location" number={2} title="Location & project details" description="Address, community, closing, and map pin.">
          <FieldGrid>
            <FieldCell span="half">
              <Field label="Street address" htmlFor={fid("address")} error={errors.address}>
                <Input id={fid("address")} value={form.address} onChange={(e) => set("address", e.target.value)} placeholder="e.g. 123 Main St" />
              </Field>
            </FieldCell>
            {metaInput("city", LOCATION_FIELD.city.label, LOCATION_FIELD.city.hint, "e.g. Vaughan")}
            {metaInput("neighbourhood", "Community", LOCATION_FIELD.neighbourhood.hint)}
            {metaInput("location_display", LOCATION_FIELD.location_display.label, LOCATION_FIELD.location_display.hint)}
            {metaSelect("ownership_type", META_FIELD.ownership_type.label, PRECON_OWNERSHIP_OPTIONS)}
            {metaInput("occupancy_year", "Estimated closing / occupancy", META_FIELD.occupancy_year.hint, "e.g. 2028")}
            {numberInput("latitude", "Latitude", "Places the project on the map.", "43.6532")}
            {numberInput("longitude", "Longitude", undefined, "-79.3832")}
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

        {/* 03 Specs ------------------------------------------------------ */}
        <CardSection id="specs" number={3} title="Specifications & pricing" description="How price and costs are shown, and the build details.">
          <FieldGrid>
            {metaInput("price_display", META_FIELD.price_display.label, META_FIELD.price_display.hint, "From $699,900")}
            {metaInput("maintenance_fees", META_FIELD.maintenance_fees.label, META_FIELD.maintenance_fees.hint)}
            {metaInput("signing_amount", META_FIELD.signing_amount.label, META_FIELD.signing_amount.hint)}
            {metaInput("stories", META_FIELD.stories.label, META_FIELD.stories.hint)}
            {metaSelect("basement", META_FIELD.basement.label, PRECON_BASEMENT_OPTIONS)}
            {numberInput("lot_size", "Lot size", "e.g. 0.12 (acres) or frontage", "0.12")}
          </FieldGrid>
        </CardSection>

        {/* 04 Deposit ---------------------------------------------------- */}
        <CardSection
          id="deposit"
          number={4}
          title="Deposit structure"
          description="One milestone per row, in order. Buyers see this as a step-by-step schedule."
        >
          <ListEditor
            value={form.meta.deposit_structure ?? ""}
            onChange={(value) => setMeta("deposit_structure", value)}
            separator={LIST_FIELDS.deposit_structure}
            itemLabel="Deposit milestone"
            placeholder="e.g. $10,000 on signing"
            addLabel="Add deposit milestone"
            numbered
            emptyText="No deposit schedule yet. Add the first milestone, e.g. “$10,000 on signing”."
          />
          {errors.deposit_structure ? <p className="text-caption text-negative">{errors.deposit_structure}</p> : null}
        </CardSection>

        {/* 05 Incentives ------------------------------------------------- */}
        <CardSection id="incentives" number={5} title="Incentives & special offers" description="Limited-time offers and buyer perks, one per row.">
          <ListEditor
            value={form.meta.incentives ?? ""}
            onChange={(value) => setMeta("incentives", value)}
            separator={LIST_FIELDS.incentives}
            itemLabel="Incentive"
            placeholder="e.g. $10,000 décor credit"
            addLabel="Add incentive"
          />
        </CardSection>

        {/* 06 Amenities -------------------------------------------------- */}
        <CardSection id="amenities" number={6} title="Key features & amenities" description="Highlights of the homes and the neighbourhood, one per row.">
          <ListEditor
            value={form.meta.amenities ?? ""}
            onChange={(value) => setMeta("amenities", value)}
            separator={LIST_FIELDS.amenities}
            itemLabel="Feature"
            placeholder="e.g. Minutes to GO station"
            addLabel="Add feature"
          />
        </CardSection>

        {/* 07 Photos ----------------------------------------------------- */}
        <CardSection
          id="photos"
          number={7}
          title="Photos & gallery"
          description="The first photo is the cover image on cards and the project page."
          actions={images ? <StatusBadge tone="neutral" dot={false}>{images} photo{images === 1 ? "" : "s"}</StatusBadge> : null}
        >
          <UploadZone
            title="Upload project photos"
            description="JPG, PNG, or WebP. Drag files here or choose them; you can add several at once."
            accept="image/jpeg,image/png,image/webp,image/gif"
            busy={upload.isPending}
            onFiles={(files) => void uploadFiles(files, (asset) => setForm((f) => ({ ...f, attachments: [...f.attachments, asset] })))}
            buttonLabel="Choose photos"
          />
          {uploadError ? <Banner tone="critical">{uploadError}</Banner> : null}
          {errors.attachments ? <p className="text-caption text-negative">{errors.attachments}</p> : null}
          {form.attachments.length === 0 ? (
            <p className="text-center text-caption text-studio-muted">Nothing added yet.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-3 min-[600px]:grid-cols-2 min-[1200px]:grid-cols-3">
              {form.attachments.map((attachment, index) => (
                <li
                  key={`${attachment.url}-${index}`}
                  className="overflow-hidden rounded-[10px] border border-studio-line bg-white"
                >
                  <div className="relative aspect-[16/10] bg-studio-soft">
                    {isImage(attachment) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={attachment.url} alt={attachment.title || `Photo ${index + 1}`} className="h-full w-full object-cover" loading="lazy" />
                    ) : (
                      <span className="grid h-full w-full place-items-center text-caption font-semibold text-studio-muted">
                        <FileText className="h-6 w-6" aria-hidden />
                      </span>
                    )}
                    <span className="absolute left-2 top-2 flex gap-1.5">
                      <span className="rounded-md bg-black/60 px-1.5 py-0.5 text-[0.6875rem] font-semibold tabular-nums text-white">
                        {index + 1}
                      </span>
                      {index === 0 && isImage(attachment) ? (
                        <span className="rounded-md bg-studio-accent px-1.5 py-0.5 text-[0.6875rem] font-semibold text-[#1b1b1b]">Cover</span>
                      ) : null}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 p-2">
                    <input
                      aria-label={`Caption for file ${index + 1}`}
                      value={attachment.title}
                      placeholder="Label / caption"
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          attachments: f.attachments.map((a, i) => (i === index ? { ...a, title: e.target.value } : a)),
                        }))
                      }
                      className="h-9 min-w-0 flex-1 rounded-lg border border-studio-input bg-white px-2.5 text-caption text-studio-ink"
                    />
                    <IconAction label={`Move file ${index + 1} earlier`} onClick={() => moveAttachment(index, -1)} disabled={index === 0}>
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </IconAction>
                    <IconAction
                      label={`Move file ${index + 1} later`}
                      onClick={() => moveAttachment(index, 1)}
                      disabled={index === form.attachments.length - 1}
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                    </IconAction>
                    <IconAction label={`Remove file ${index + 1}`} onClick={() => set("attachments", form.attachments.filter((_, i) => i !== index))} danger>
                      <Trash2 className="h-3.5 w-3.5" />
                    </IconAction>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardSection>

        {/* 08 Documents -------------------------------------------------- */}
        <CardSection
          id="documents"
          number={8}
          title="Documents & files"
          description="Released only to signed-in visitors with a verified phone. Paste a link or upload a PDF."
        >
          <div className="grid grid-cols-1 gap-3 min-[900px]:grid-cols-3">
            {PRECON_DOCUMENT_FIELDS.map((field) => (
              <DocumentBlock
                key={field.key}
                id={fid(field.key)}
                label={field.label}
                value={form.meta[field.key] ?? ""}
                onChange={(value) => setMeta(field.key, value)}
                onUpload={(files) => void uploadFiles(files, (asset) => setMeta(field.key, asset.url))}
                uploading={upload.isPending}
              />
            ))}
          </div>
        </CardSection>

        {/* 09 SEO & publish ---------------------------------------------- */}
        <CardSection id="seo" number={9} title="SEO & publishing" description="How the page appears in search, and who can see it.">
          <FieldGrid>
            <FieldCell span="half">
              <Field label="URL slug" htmlFor={fid("slug")} hint={`Page address: ${urlPreview}`} error={errors.slug}>
                <Input
                  id={fid("slug")}
                  value={form.slug}
                  onChange={(e) => set("slug", e.target.value)}
                  maxLength={500}
                  placeholder="Leave blank to use the title"
                />
              </Field>
            </FieldCell>
            <Field label="Listing visibility" htmlFor={fid("status")} hint="Only Published projects appear on the site." error={errors.status}>
              <StudioSelect id={fid("status")} value={form.status} onChange={(e) => set("status", e.target.value as PreconStatus)}>
                {PRECON_STATUSES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </StudioSelect>
            </Field>
            <FieldCell span="full">
              {metaInput("seo_title", META_FIELD.seo_title.label, `${META_FIELD.seo_title.hint}. Aim for under 60 characters.`)}
            </FieldCell>
          </FieldGrid>

          <InsetBlock title="Search result preview">
            <div className="rounded-lg bg-white p-3">
              <p className="truncate text-caption text-[#4d5156]">{urlPreview}</p>
              <p className="mt-0.5 truncate text-[1.0625rem] leading-snug text-[#1a0dab]">
                {(form.meta.seo_title ?? "").trim() || form.title.trim() || "Project title"}
              </p>
              <p className="mt-0.5 line-clamp-2 text-caption text-[#4d5156]">
                {form.excerpt.trim() || "Add a short summary in Project overview — it doubles as the search description."}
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

          {saved ? (
            <div className="flex flex-col gap-3 rounded-[10px] border border-studio-danger-line bg-studio-danger-soft/50 p-[13px] sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-small font-semibold text-studio-danger">Delete this project</p>
                <p className="text-caption text-studio-muted">
                  Permanent. To hide it but keep its history, set visibility to Archived instead.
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
          number={10}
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
          <StudioButton size="sm" variant="secondary" onClick={() => set("extra", [...form.extra, { key: "", value: "" }])}>
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Add detail
          </StudioButton>
          {saved ? (
            <p className="text-caption text-studio-subtle">
              Project #{saved.id}
              {saved.wpId ? ` · import ID ${saved.wpId}` : ""}
              {saved.assignmentCount ? ` · ${saved.assignmentCount} linked assignment(s)` : ""}
            </p>
          ) : null}
        </CardSection>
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
          {isLive && " It is live now, so its page will stop working."} To hide it but keep its history, set the visibility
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

/** One gated document (reference `.upload-block`): link field + upload. */
function DocumentBlock({
  id,
  label,
  value,
  onChange,
  onUpload,
  uploading,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onUpload: (files: FileList | null) => void;
  uploading: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const fileName = value ? decodeURIComponent(value.split("?")[0].split("/").pop() || "") : "";
  return (
    <InsetBlock title={label} description={value ? "Attached — visitors unlock it after verifying." : "PDF or image. Nothing added yet."}>
      <label htmlFor={id} className="sr-only">
        {label} link
      </label>
      <input
        id={id}
        type="url"
        value={value}
        placeholder="https://…"
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full rounded-lg border border-studio-input bg-white px-2.5 text-caption text-studio-ink placeholder:text-studio-subtle"
      />
      <input
        ref={input}
        type="file"
        accept="application/pdf,image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          onUpload(e.target.files);
          e.target.value = "";
        }}
      />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <StudioButton size="xs" variant="secondary" onClick={() => input.current?.click()} disabled={uploading}>
          <UploadCloud className="h-3.5 w-3.5" aria-hidden />
          Upload
        </StudioButton>
        {value ? (
          <>
            <a
              href={value}
              target="_blank"
              rel="noreferrer"
              className="min-w-0 max-w-full truncate text-caption font-medium text-studio-ink underline-offset-2 hover:underline"
              title={value}
            >
              {fileName || "Open file"}
            </a>
            <button type="button" onClick={() => onChange("")} className="text-caption text-studio-muted hover:text-studio-danger">
              Remove
            </button>
          </>
        ) : null}
      </div>
    </InsetBlock>
  );
}
