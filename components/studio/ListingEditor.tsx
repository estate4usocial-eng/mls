"use client";

import { useRouter } from "next/navigation";
import { useId, useMemo, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check as CheckIcon, ExternalLink, Trash2 } from "lucide-react";
import { RichTextEditor } from "@/components/studio/RichTextEditor";
import { StudioBack } from "@/components/studio/chrome";
import { PinFinder } from "@/components/studio/PinFinder";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { ListingStatusPill } from "@/components/studio/StudioPills";
import { StudioButton, StudioLinkButton } from "@/components/studio/StudioButton";
import {
  Banner,
  CardSection,
  EditorLayout,
  FieldCell,
  FieldGrid,
  InsetBlock,
  StatusBadge,
} from "@/components/studio/ui";
import { UploadZone } from "@/components/studio/ui/UploadZone";
import { ConfirmDialog } from "@/components/ui/Dialogs";
import { StudioSelect } from "@/components/studio/StudioSelect";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { Switch } from "@/components/ui/Switch";
import {
  generateListingKey,
  LISTING_MARKET_STATUSES,
  LISTING_PROPERTY_TYPES,
  LISTING_PUBLISH_STATUSES,
  type ListingPublishStatus,
  type StudioListing,
  type StudioListingInput,
} from "@/lib/api/estateListings";
import { HttpError } from "@/lib/queries/fetcher";
import { useDeleteListing, useSaveListing, useUploadListingMedia } from "@/lib/queries/studioAdmin";
import { estateListingPath, slugify } from "@/lib/seo/urls";
import { cn } from "@/lib/utils/cn";

type NumberKey =
  | "listPrice"
  | "secondPrice"
  | "bedrooms"
  | "bathrooms"
  | "rooms"
  | "garages"
  | "buildingArea"
  | "landArea"
  | "yearBuilt"
  | "kitchens"
  | "taxAnnualAmount"
  | "taxYear"
  | "latitude"
  | "longitude";

interface FormState {
  title: string;
  listingKey: string;
  slug: string;
  publishStatus: ListingPublishStatus;
  standardStatus: string;
  propertyType: string;
  description: string;
  address: string;
  city: string;
  stateOrProvince: string;
  postalCode: string;
  country: string;
  pricePrefix: string;
  afterPrice: string;
  pricePlaceholder: string;
  enablePricePlaceholder: boolean;
  sizePostfix: string;
  lotSize: string;
  garageSize: string;
  basement: string;
  exteriorFeatures: string;
  developer: string;
  listingId: string;
  customTags: string;
  expiresAt: string;
  isFeatured: boolean;
  images: string[];
  numbers: Record<NumberKey, string>;
}

function numText(value: number | null | undefined): string {
  return value === null || value === undefined ? "" : String(value);
}

function parseNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function initialState(listing: StudioListing | null): FormState {
  return {
    title: listing?.title ?? "",
    listingKey: listing?.listingKey ?? "",
    slug: listing?.slug ?? "",
    publishStatus: (LISTING_PUBLISH_STATUSES.find((s) => s.value === listing?.publishStatus)?.value ??
      "draft") as ListingPublishStatus,
    standardStatus: listing?.standardStatus || "Active",
    propertyType: listing?.propertyType ?? "",
    description: listing?.description ?? "",
    address: listing?.address ?? "",
    city: listing?.city ?? "",
    stateOrProvince: listing?.stateOrProvince || "ON",
    postalCode: listing?.postalCode ?? "",
    country: listing?.country || "Canada",
    pricePrefix: listing?.pricePrefix ?? "",
    afterPrice: listing?.afterPrice ?? "",
    pricePlaceholder: listing?.pricePlaceholder ?? "",
    enablePricePlaceholder: listing?.enablePricePlaceholder ?? false,
    sizePostfix: listing?.sizePostfix || "sqft",
    lotSize: listing?.lotSize ?? "",
    garageSize: listing?.garageSize ?? "",
    basement: listing?.basement ?? "",
    exteriorFeatures: listing?.exteriorFeatures ?? "",
    developer: listing?.developer ?? "",
    listingId: listing?.listingId ?? "",
    customTags: listing?.customTags ?? "",
    expiresAt: listing?.expiresAt ? listing.expiresAt.slice(0, 10) : "",
    isFeatured: listing?.isFeatured ?? false,
    images: listing?.images ?? [],
    numbers: {
      listPrice: numText(listing?.listPrice),
      secondPrice: numText(listing?.secondPrice),
      bedrooms: numText(listing?.bedrooms),
      bathrooms: numText(listing?.bathrooms),
      rooms: numText(listing?.rooms),
      garages: numText(listing?.garages),
      buildingArea: numText(listing?.buildingArea),
      landArea: numText(listing?.landArea),
      yearBuilt: numText(listing?.yearBuilt),
      kitchens: numText(listing?.kitchens),
      taxAnnualAmount: numText(listing?.taxAnnualAmount),
      taxYear: numText(listing?.taxYear),
      latitude: numText(listing?.latitude),
      longitude: numText(listing?.longitude),
    },
  };
}

export function buildListingPayload(form: FormState): StudioListingInput {
  const n = form.numbers;
  const title = form.title.trim();
  return {
    listing_key: form.listingKey.trim() || generateListingKey(),
    property_title: title,
    property_slug: form.slug.trim() || slugify(title),
    property_description: form.description,
    publish_status: form.publishStatus,
    standard_status: form.standardStatus || "Active",
    is_featured: form.isFeatured,
    list_price: parseNumber(n.listPrice),
    second_price: parseNumber(n.secondPrice),
    price_prefix: form.pricePrefix.trim(),
    after_price: form.afterPrice.trim(),
    price_placeholder: form.pricePlaceholder.trim(),
    enable_price_placeholder: form.enablePricePlaceholder,
    unparsed_address: form.address.trim(),
    city: form.city.trim(),
    state_or_province: form.stateOrProvince.trim() || "ON",
    postal_code: form.postalCode.trim(),
    country: form.country.trim() || "Canada",
    latitude: parseNumber(n.latitude),
    longitude: parseNumber(n.longitude),
    bedrooms_total: parseNumber(n.bedrooms),
    bathrooms_total_integer: parseNumber(n.bathrooms),
    rooms: parseNumber(n.rooms),
    garages: parseNumber(n.garages),
    garage_size: form.garageSize.trim(),
    building_area_total: parseNumber(n.buildingArea),
    size_postfix: form.sizePostfix.trim() || "sqft",
    land_area: parseNumber(n.landArea),
    lot_size: form.lotSize.trim(),
    year_built: parseNumber(n.yearBuilt),
    kitchens: parseNumber(n.kitchens),
    tax_annual_amount: parseNumber(n.taxAnnualAmount),
    tax_year: parseNumber(n.taxYear),
    basement: form.basement.trim(),
    exterior_features: form.exteriorFeatures.trim(),
    developer: form.developer.trim(),
    listing_id: form.listingId.trim(),
    custom_tags: form.customTags.trim(),
    expires_at: form.expiresAt.trim() || null,
    featured_image_url: form.images[0] ?? "",
    image_urls: form.images,
    type: form.propertyType ? [form.propertyType] : [],
    // "status" is an alias of publish_status on the backend; the term key is property_status.
    property_status: form.standardStatus ? [form.standardStatus] : [],
  };
}

const SECTIONS = [
  { id: "basics", label: "Basics" },
  { id: "location", label: "Location" },
  { id: "pricing", label: "Pricing" },
  { id: "details", label: "Home details" },
  { id: "photos", label: "Photos" },
  { id: "publishing", label: "Publishing" },
];

/** Numeric home facts, in the original order and with the original labels. */
const DETAIL_NUMBERS = [
  ["bedrooms", "Bedrooms"],
  ["bathrooms", "Bathrooms"],
  ["rooms", "Total rooms"],
  ["garages", "Garages / parking"],
  ["kitchens", "Kitchens"],
  ["yearBuilt", "Year built"],
  ["buildingArea", "Living area"],
  ["landArea", "Land area"],
  ["taxAnnualAmount", "Annual taxes ($)"],
  ["taxYear", "Tax year"],
] as const satisfies ReadonlyArray<readonly [NumberKey, string]>;

/** The publish checklist; also drives the progress bar. */
function checklist(form: FormState) {
  return [
    { label: "Title", ok: Boolean(form.title.trim()) },
    { label: "Address or city", ok: Boolean(form.address.trim() || form.city.trim()) },
    { label: "Price or placeholder", ok: Boolean(form.numbers.listPrice.trim()) || form.enablePricePlaceholder },
    { label: "At least one photo", ok: form.images.length > 0 },
    { label: "Description", ok: Boolean(form.description.replace(/<[^>]+>/g, "").trim()) },
  ];
}

export function ListingEditor({ listing }: { listing: StudioListing | null }) {
  const id = useId();
  const router = useRouter();
  const feedback = useStudioFeedback();
  const save = useSaveListing();
  const remove = useDeleteListing();
  const upload = useUploadListingMedia();

  const [saved, setSaved] = useState<StudioListing | null>(listing);
  const [form, setForm] = useState<FormState>(() => initialState(listing));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const dirty = useMemo(
    () => JSON.stringify(buildListingPayload(form)) !== JSON.stringify(buildListingPayload(initialState(saved))),
    [form, saved],
  );
  const checks = checklist(form);
  const progress = checks.filter((c) => c.ok).length / checks.length;

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setNotice(null);
  }

  function setNumber(key: NumberKey, value: string) {
    setForm((prev) => ({ ...prev, numbers: { ...prev.numbers, [key]: value } }));
    setNotice(null);
  }

  async function submit(statusOverride?: ListingPublishStatus) {
    setErrors({});
    setNotice(null);
    const next = statusOverride ? { ...form, publishStatus: statusOverride } : form;
    if (statusOverride) setForm(next);
    if (!next.title.trim()) {
      setErrors({ title: "Add a title so buyers know what this home is." });
      document.getElementById(fid("title"))?.focus();
      return;
    }
    try {
      const result = await save.mutateAsync({
        id: saved?.id ?? null,
        payload: buildListingPayload(next),
      });
      setSaved(result);
      setForm(initialState(result));
      const message =
        statusOverride === "publish" || next.publishStatus === "publish" ? "Published." : "Saved.";
      setNotice(message);
      feedback.toast(message);
      if (!saved) router.replace(`/studio/listings/${result.id}`);
    } catch (error) {
      if (error instanceof HttpError && Object.keys(error.fieldErrors).length) {
        setErrors(error.fieldErrors);
      }
      feedback.toast(error instanceof Error ? error.message : "Could not save listing.", { error: true });
    }
  }

  async function uploadFiles(files: FileList | null) {
    if (!files?.length) return;
    setUploadError(null);
    try {
      const uploaded: string[] = [];
      for (const file of Array.from(files)) {
        const asset = await upload.mutateAsync(file);
        uploaded.push(asset.url);
      }
      setForm((prev) => ({ ...prev, images: [...prev.images, ...uploaded] }));
      setNotice(null);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Could not upload that photo.");
    }
  }

  function moveImage(index: number, direction: -1 | 1) {
    const next = index + direction;
    if (next < 0 || next >= form.images.length) return;
    setForm((prev) => {
      const images = [...prev.images];
      const [item] = images.splice(index, 1);
      images.splice(next, 0, item);
      return { ...prev, images };
    });
  }

  async function confirmRemove() {
    if (!saved) return;
    setDeleteError(null);
    try {
      await remove.mutateAsync(saved.id);
      router.push("/studio/listings");
      router.refresh();
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : "Could not delete the listing.");
    }
  }

  const fid = (name: string) => `${id}-${name}`;
  const isLive = saved?.publishStatus === "publish";
  const titleOk = Boolean(form.title.trim());

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <EditorLayout
        back={<StudioBack href="/studio/listings">All brokerage listings</StudioBack>}
        eyebrow="Listings · Brokerage inventory"
        title={saved ? saved.title || "Untitled listing" : "New brokerage listing"}
        meta={saved ? <ListingStatusPill status={saved.publishStatus} /> : null}
        description={
          saved
            ? `Listing #${saved.id}${saved.listingKey ? ` · ${saved.listingKey}` : ""}${dirty ? " · unsaved changes" : ""}`
            : "Homes your team adds here — not from the MLS® feed. Only the title is required."
        }
        actions={
          <>
            {isLive && saved ? (
              <StudioLinkButton href={estateListingPath(saved.id)} target="_blank" rel="noopener" variant="secondary" size="md">
                <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                View on site
              </StudioLinkButton>
            ) : null}
            <StudioButton
              type="submit"
              variant={form.publishStatus === "publish" ? "primary" : "secondary"}
              size="md"
              loading={save.isPending}
              disabled={!titleOk}
            >
              Save
            </StudioButton>
            {form.publishStatus !== "publish" ? (
              <StudioButton size="md" onClick={() => setConfirmPublish(true)} disabled={save.isPending || !titleOk}>
                Save and publish
              </StudioButton>
            ) : null}
          </>
        }
        sections={SECTIONS}
        sectionsTitle="Listing sections"
        sectionsNote={
          <>
            <strong className="font-semibold text-studio-ink-soft">Tip:</strong> only the title is required. Only Published
            listings appear on the public site.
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
          {notice && !dirty ? <Banner tone="success">{notice}</Banner> : null}
        </div>

        {/* 01 Basics ----------------------------------------------------- */}
        <CardSection id="basics" number={1} title="Basics" description="What buyers see first — the name, ID, and story of the home.">
          <FieldGrid columns={2}>
            <FieldCell span="full">
              <Field label="Listing title" htmlFor={fid("title")} required error={errors.title || errors.property_title}>
                <Input
                  id={fid("title")}
                  value={form.title}
                  onChange={(e) => set("title", e.target.value)}
                  placeholder="e.g. Bright 3-bed freehold in Milton"
                  maxLength={500}
                  required
                />
              </Field>
            </FieldCell>
            <Field
              label="Listing key"
              htmlFor={fid("key")}
              hint="Unique ID. Leave blank on a new listing and we generate one."
              error={errors.listing_key}
            >
              <Input
                id={fid("key")}
                value={form.listingKey}
                onChange={(e) => set("listingKey", e.target.value)}
                placeholder="Auto on save"
                disabled={Boolean(saved)}
              />
            </Field>
            <Field label="Your reference / board ID" htmlFor={fid("listingId")} hint="Optional internal or board number.">
              <Input id={fid("listingId")} value={form.listingId} onChange={(e) => set("listingId", e.target.value)} />
            </Field>
            <FieldCell span="full">
              <Field label="URL slug" htmlFor={fid("slug")} hint="Leave blank to generate from the title.">
                <Input id={fid("slug")} value={form.slug} onChange={(e) => set("slug", e.target.value)} maxLength={255} />
              </Field>
            </FieldCell>
            <FieldCell span="full">
              <div className="space-y-1.5">
                <p className="text-small font-medium text-studio-ink">Description</p>
                <p className="text-caption text-studio-muted">Tell the story of the home — rooms, finishes, neighbourhood.</p>
                <RichTextEditor value={form.description} onChange={(html) => set("description", html)} onUploadError={setUploadError} />
              </div>
            </FieldCell>
          </FieldGrid>
        </CardSection>

        {/* 02 Location --------------------------------------------------- */}
        <CardSection id="location" number={2} title="Location" description="Street address and map pin.">
          <FieldGrid>
            <FieldCell span="full">
              <Field label="Street address" htmlFor={fid("address")} error={errors.unparsed_address}>
                <Input
                  id={fid("address")}
                  value={form.address}
                  onChange={(e) => set("address", e.target.value)}
                  placeholder="123 Main St"
                />
              </Field>
            </FieldCell>
            <Field label="City" htmlFor={fid("city")}>
              <Input id={fid("city")} value={form.city} onChange={(e) => set("city", e.target.value)} />
            </Field>
            <Field label="Province / state" htmlFor={fid("province")}>
              <Input id={fid("province")} value={form.stateOrProvince} onChange={(e) => set("stateOrProvince", e.target.value)} />
            </Field>
            <Field label="Postal code" htmlFor={fid("postal")}>
              <Input id={fid("postal")} value={form.postalCode} onChange={(e) => set("postalCode", e.target.value)} />
            </Field>
            <Field label="Country" htmlFor={fid("country")}>
              <Input id={fid("country")} value={form.country} onChange={(e) => set("country", e.target.value)} />
            </Field>
            <Field label="Latitude" htmlFor={fid("lat")} hint="Places the home on the map.">
              <Input
                id={fid("lat")}
                inputMode="decimal"
                value={form.numbers.latitude}
                onChange={(e) => setNumber("latitude", e.target.value)}
              />
            </Field>
            <Field label="Longitude" htmlFor={fid("lng")}>
              <Input
                id={fid("lng")}
                inputMode="decimal"
                value={form.numbers.longitude}
                onChange={(e) => setNumber("longitude", e.target.value)}
              />
            </Field>
            <FieldCell span="full">
              <PinFinder
                address={form.address}
                city={form.city}
                latitude={form.numbers.latitude}
                longitude={form.numbers.longitude}
                onFound={(lat, lng) =>
                  setForm((f) => ({ ...f, numbers: { ...f.numbers, latitude: lat, longitude: lng } }))
                }
              />
            </FieldCell>
          </FieldGrid>
        </CardSection>

        {/* 03 Pricing ---------------------------------------------------- */}
        <CardSection id="pricing" number={3} title="Pricing" description="Asking price and how it should read on the card.">
          <FieldGrid columns={2}>
            <Field label="List price ($)" htmlFor={fid("price")} error={errors.list_price}>
              <Input
                id={fid("price")}
                inputMode="decimal"
                value={form.numbers.listPrice}
                onChange={(e) => setNumber("listPrice", e.target.value)}
                placeholder="899000"
              />
            </Field>
            <Field label="Second price ($)" htmlFor={fid("second")} hint="Optional — e.g. lease amount.">
              <Input
                id={fid("second")}
                inputMode="decimal"
                value={form.numbers.secondPrice}
                onChange={(e) => setNumber("secondPrice", e.target.value)}
              />
            </Field>
            <Field label="Price prefix" htmlFor={fid("prefix")} hint='e.g. "From" or "Asking".'>
              <Input id={fid("prefix")} value={form.pricePrefix} onChange={(e) => set("pricePrefix", e.target.value)} />
            </Field>
            <Field label="After price" htmlFor={fid("after")} hint='e.g. "/mo" or "+ HST".'>
              <Input id={fid("after")} value={form.afterPrice} onChange={(e) => set("afterPrice", e.target.value)} />
            </Field>
          </FieldGrid>
          <ToggleRow
            labelId={fid("placeholder-label")}
            title="Use a price placeholder instead"
            description="Shows custom text like “Contact for price” instead of a number."
            checked={form.enablePricePlaceholder}
            onChange={(checked) => set("enablePricePlaceholder", checked)}
          />
          {form.enablePricePlaceholder ? (
            <Field label="Placeholder text" htmlFor={fid("placeholder")}>
              <Input
                id={fid("placeholder")}
                value={form.pricePlaceholder}
                onChange={(e) => set("pricePlaceholder", e.target.value)}
                placeholder="Contact for price"
              />
            </Field>
          ) : null}
        </CardSection>

        {/* 04 Home details ----------------------------------------------- */}
        <CardSection id="details" number={4} title="Home details" description="Beds, baths, size, and the facts that belong on the listing card.">
          <FieldGrid>
            <Field label="Property type" htmlFor={fid("type")}>
              <StudioSelect id={fid("type")} value={form.propertyType} onChange={(e) => set("propertyType", e.target.value)}>
                <option value="">Select type</option>
                {LISTING_PROPERTY_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </StudioSelect>
            </Field>
            {DETAIL_NUMBERS.map(([key, label]) => (
              <Field key={key} label={label} htmlFor={fid(key)}>
                <Input
                  id={fid(key)}
                  inputMode="decimal"
                  value={form.numbers[key]}
                  onChange={(e) => setNumber(key, e.target.value)}
                />
              </Field>
            ))}
            <Field label="Size unit" htmlFor={fid("sizeUnit")} hint="Shown after living area.">
              <Input id={fid("sizeUnit")} value={form.sizePostfix} onChange={(e) => set("sizePostfix", e.target.value)} />
            </Field>
          </FieldGrid>
          <FieldGrid>
            <Field label="Lot size (text)" htmlFor={fid("lot")}>
              <Input
                id={fid("lot")}
                value={form.lotSize}
                onChange={(e) => set("lotSize", e.target.value)}
                placeholder="e.g. 40 x 100 ft"
              />
            </Field>
            <Field label="Garage size" htmlFor={fid("garageSize")}>
              <Input id={fid("garageSize")} value={form.garageSize} onChange={(e) => set("garageSize", e.target.value)} />
            </Field>
            <Field label="Basement" htmlFor={fid("basement")}>
              <Input
                id={fid("basement")}
                value={form.basement}
                onChange={(e) => set("basement", e.target.value)}
                placeholder="Finished, walk-out…"
              />
            </Field>
            <FieldCell span="full">
              <Field label="Exterior features" htmlFor={fid("exterior")} hint="Comma-separated is fine.">
                <Textarea
                  id={fid("exterior")}
                  value={form.exteriorFeatures}
                  onChange={(e) => set("exteriorFeatures", e.target.value)}
                  className="min-h-20"
                />
              </Field>
            </FieldCell>
            <Field label="Builder / developer" htmlFor={fid("developer")}>
              <Input id={fid("developer")} value={form.developer} onChange={(e) => set("developer", e.target.value)} />
            </Field>
            <FieldCell span="half">
              <Field label="Tags" htmlFor={fid("tags")} hint="Comma-separated labels, e.g. Waterfront, Luxury.">
                <Input id={fid("tags")} value={form.customTags} onChange={(e) => set("customTags", e.target.value)} />
              </Field>
            </FieldCell>
          </FieldGrid>
        </CardSection>

        {/* 05 Photos ----------------------------------------------------- */}
        <CardSection
          id="photos"
          number={5}
          title="Photos"
          description="The first photo is the cover on cards and the listing page. Use the arrows to reorder."
          actions={
            form.images.length ? (
              <StatusBadge tone="neutral" dot={false}>
                {form.images.length} photo{form.images.length === 1 ? "" : "s"}
              </StatusBadge>
            ) : null
          }
        >
          <UploadZone
            title="Upload listing photos"
            description="JPG, PNG, WebP, or GIF. Clear exterior and interior shots work best."
            accept="image/jpeg,image/png,image/webp,image/gif"
            onFiles={(files) => void uploadFiles(files)}
            busy={upload.isPending}
            buttonLabel="Upload photos"
          />
          {uploadError ? <Banner tone="critical">{uploadError}</Banner> : null}
          {form.images.length === 0 ? (
            <p className="text-center text-caption text-studio-muted">No photos yet.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 min-[900px]:grid-cols-3 2xl:grid-cols-4">
              {form.images.map((url, index) => (
                <li key={`${url}-${index}`} className="overflow-hidden rounded-[10px] border border-studio-line bg-white">
                  <div className="relative aspect-[4/3] bg-studio-soft">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" />
                    <span className="absolute left-2 top-2 flex gap-1.5">
                      <span className="grid h-6 min-w-6 place-items-center rounded-full bg-studio-ink/80 px-1.5 text-[0.6875rem] font-semibold tabular-nums text-white">
                        {index + 1}
                      </span>
                      {index === 0 ? (
                        <span className="inline-flex h-6 items-center rounded-full bg-studio-accent px-2 text-[0.6875rem] font-semibold text-studio-ink">
                          Cover
                        </span>
                      ) : null}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 p-2">
                    <p className="min-w-0 flex-1 truncate text-[0.6875rem] text-studio-muted" title={url}>
                      {fileNameOf(url)}
                    </p>
                    <IconAction label="Move earlier" onClick={() => moveImage(index, -1)} disabled={index === 0}>
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </IconAction>
                    <IconAction label="Move later" onClick={() => moveImage(index, 1)} disabled={index === form.images.length - 1}>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </IconAction>
                    <IconAction label="Remove" danger onClick={() => set("images", form.images.filter((_, i) => i !== index))}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </IconAction>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardSection>

        {/* 06 Publishing ------------------------------------------------- */}
        <CardSection id="publishing" number={6} title="Publishing" description="Visibility, market status, expiry, and featuring.">
          <FieldGrid>
            <Field label="Visibility" htmlFor={fid("publish")} hint="Only Published listings appear on the public site.">
              <StudioSelect
                id={fid("publish")}
                value={form.publishStatus}
                onChange={(e) => set("publishStatus", e.target.value as ListingPublishStatus)}
              >
                {LISTING_PUBLISH_STATUSES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </StudioSelect>
            </Field>
            <Field label="Market status" htmlFor={fid("market")}>
              <StudioSelect id={fid("market")} value={form.standardStatus} onChange={(e) => set("standardStatus", e.target.value)}>
                {LISTING_MARKET_STATUSES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </StudioSelect>
            </Field>
            <Field label="Expires on" htmlFor={fid("expires")} hint="Optional. Leave blank for no expiry.">
              <Input
                id={fid("expires")}
                type="date"
                value={form.expiresAt}
                onChange={(e) => set("expiresAt", e.target.value)}
              />
            </Field>
          </FieldGrid>

          <ToggleRow
            labelId={fid("featured-label")}
            title="Featured"
            description="Highlight this home in brokerage rails."
            checked={form.isFeatured}
            onChange={(checked) => set("isFeatured", checked)}
          />

          <InsetBlock title="Checklist" description="Recommended before publishing — none of these block saving.">
            <ul className="grid grid-cols-1 gap-2 min-[600px]:grid-cols-2 min-[900px]:grid-cols-3">
              {checks.map((check) => (
                <Check key={check.label} ok={check.ok}>
                  {check.label}
                </Check>
              ))}
            </ul>
          </InsetBlock>

          {saved ? (
            <div className="flex flex-col gap-3 rounded-[10px] border border-studio-danger-line bg-studio-danger-soft/50 p-[13px] sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-small font-semibold text-studio-danger">Delete this listing</p>
                <p className="text-caption text-studio-muted">
                  Permanent. To hide it without deleting, set visibility to Draft or Private.
                </p>
              </div>
              <StudioButton variant="danger-outline" size="sm" onClick={() => setConfirmDelete(true)}>
                Delete listing
              </StudioButton>
            </div>
          ) : null}

          {saved ? (
            <p className="text-caption text-studio-subtle">
              Listing #{saved.id}
              {saved.listingKey ? ` · ${saved.listingKey}` : ""}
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
        title="Publish this listing?"
        confirmLabel="Save and publish"
        busy={save.isPending}
      >
        <p>
          <strong className="text-studio-ink">{form.title || "This listing"}</strong> will appear on the public site
          for anyone to find.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => {
          setConfirmDelete(false);
          setDeleteError(null);
        }}
        onConfirm={() => void confirmRemove()}
        title="Delete this listing?"
        confirmLabel="Delete listing"
        tone="danger"
        busy={remove.isPending}
        error={deleteError}
      >
        <p>
          <strong className="text-studio-ink">{saved?.title}</strong> and its photos will be permanently deleted.
          {isLive && " It is live now, so its public page will stop working."} To hide it without deleting, set visibility
          to Draft or Private.
        </p>
      </ConfirmDialog>
    </form>
  );
}

const fileNameOf = (url: string) => decodeURIComponent(url.split("?")[0].split("/").pop() || "") || url;

function ToggleRow({
  labelId,
  title,
  description,
  checked,
  onChange,
}: {
  labelId: string;
  title: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-[10px] border border-studio-line p-[13px]">
      <div className="min-w-0">
        <p id={labelId} className="text-small font-semibold text-studio-ink">
          {title}
        </p>
        <p className="text-caption text-studio-muted">{description}</p>
      </div>
      <Switch aria-labelledby={labelId} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

function Check({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2 text-small">
      <span
        aria-hidden="true"
        className={cn(
          "grid h-5 w-5 shrink-0 place-items-center rounded-full",
          ok ? "bg-studio-success-soft text-studio-success" : "border border-studio-line bg-white text-studio-subtle",
        )}
      >
        {ok ? <CheckIcon className="h-3 w-3" strokeWidth={3} /> : <span className="h-1 w-1 rounded-full bg-current" />}
      </span>
      <span className={ok ? "text-studio-ink" : "text-studio-muted"}>
        {children}
        <span className="sr-only">{ok ? " — done" : " — missing"}</span>
      </span>
    </li>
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
        "grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-studio-line text-studio-muted transition-colors disabled:pointer-events-none disabled:opacity-35",
        danger ? "hover:border-studio-danger-line hover:bg-studio-danger-soft hover:text-studio-danger" : "hover:bg-studio-hover hover:text-studio-ink",
      )}
    >
      {children}
    </button>
  );
}
