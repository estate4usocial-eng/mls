import type {
  ListingSubmission,
  ListingSubmissionInput,
  SubmissionPurpose,
  SubmitterType,
} from "@/lib/api/listingSubmissions";
import {
  DEFAULT_ASSIGNMENT_PROPERTY_TYPES,
} from "@/lib/search/filterSchema";
import type { AuthUser } from "@/lib/types/domain";
import { formatPostal, normalizePostal } from "@/lib/utils/postal";
import { validateEmail, validateName, validatePhone } from "@/lib/utils/validation";

/**
 * Wizard form model.
 *
 * Keys are the backend field names so a server `{field: [msg]}` error lands on
 * the matching input with no translation table. Every value is held as the
 * string the input shows; conversion to the API shape happens in `payloadFor`.
 */
export interface ListingForm {
  purpose: SubmissionPurpose | null;
  submitter_type: SubmitterType;
  property_type: string;
  ownership_title: string;
  address_line_1: string;
  address_line_2: string;
  city: string;
  postal_code: string;
  bedrooms: string;
  bathrooms: string;
  storeys: string;
  floors: string;
  parking: string;
  locker: string;
  garage: string;
  lot_size: string;
  maintenance_fees: string;
  interior_area_sqft: string;
  project_name: string;
  builder_name: string;
  agreement_date: string;
  occupancy_date: string;
  original_purchase_price: string;
  deposit_paid: string;
  assignment_fee: string;
  signing_amount: string;
  /** One item per line in the form; sent as lists. */
  incentives: string;
  amenities: string;
  key_features: string;
  asking_price: string;
  available_from: string;
  description: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  consent_to_advertise: boolean;
  ownership_confirmed: boolean;
  publication_consent: boolean;
}

export type FieldKey = keyof ListingForm;
export type FieldErrors = Partial<Record<string, string>>;

/** Shared props for the step components. */
export interface StepProps {
  form: ListingForm;
  errors: FieldErrors;
  set: <K extends FieldKey>(key: K, value: ListingForm[K]) => void;
}

/** Stable input id per field, also used to focus the first invalid input. */
export const fieldId = (key: FieldKey) => `listing-${key.replace(/_/g, "-")}`;

/** id + aria wiring matching the ids `Field` renders for its hint / error. */
export function controlProps(key: FieldKey, errors: FieldErrors) {
  const id = fieldId(key);
  return {
    id,
    name: key,
    "aria-invalid": errors[key] ? true : undefined,
    "aria-describedby": errors[key] ? `${id}-error` : undefined,
  };
}

export const PROPERTY_TYPES = DEFAULT_ASSIGNMENT_PROPERTY_TYPES;

export const SUBMITTER_TYPES: Array<{ value: SubmitterType; label: string }> = [
  { value: "owner", label: "I own the property" },
  { value: "agent", label: "I'm the listing agent" },
  { value: "builder", label: "I'm the builder" },
];

export const STEP_LABELS = ["Details", "Pricing & contact", "Photos & submit"];

/** Which step owns each field, so a server error can send the user back to it. */
const STEP_FIELDS: FieldKey[][] = [
  [
    "purpose", "submitter_type", "property_type", "ownership_title", "address_line_1",
    "address_line_2", "city", "postal_code", "bedrooms", "bathrooms", "storeys", "floors",
    "parking", "locker", "garage", "lot_size", "maintenance_fees", "interior_area_sqft",
    "project_name", "builder_name", "agreement_date", "occupancy_date",
    "original_purchase_price", "deposit_paid", "assignment_fee", "signing_amount",
    "incentives", "amenities", "key_features",
  ],
  ["asking_price", "available_from", "description", "contact_name", "contact_email", "contact_phone"],
  ["consent_to_advertise", "ownership_confirmed", "publication_consent"],
];

export function stepOfField(field: string): number | null {
  const index = STEP_FIELDS.findIndex((fields) => (fields as string[]).includes(field));
  return index === -1 ? null : index;
}

/** Optional URL/query prefs for a fresh listing (purpose deep-link, evaluation handoff). */
export interface ListingFormPrefs {
  purpose?: SubmissionPurpose | null;
  address_line_1?: string;
  city?: string;
  postal_code?: string;
}

export function emptyForm(user: AuthUser | null, prefs?: ListingFormPrefs | null): ListingForm {
  return {
    purpose: prefs?.purpose ?? null,
    submitter_type: "owner",
    property_type: "",
    ownership_title: "",
    address_line_1: prefs?.address_line_1?.trim() ?? "",
    address_line_2: "",
    city: prefs?.city?.trim() ?? "",
    postal_code: prefs?.postal_code?.trim() ?? "",
    bedrooms: "",
    bathrooms: "",
    storeys: "",
    floors: "",
    parking: "",
    locker: "",
    garage: "",
    lot_size: "",
    maintenance_fees: "",
    interior_area_sqft: "",
    project_name: "",
    builder_name: "",
    agreement_date: "",
    occupancy_date: "",
    original_purchase_price: "",
    deposit_paid: "",
    assignment_fee: "",
    signing_amount: "",
    incentives: "",
    amenities: "",
    key_features: "",
    asking_price: "",
    available_from: "",
    description: "",
    contact_name: user?.name ?? "",
    contact_email: user?.email ?? "",
    contact_phone: user?.phone ?? "",
    consent_to_advertise: false,
    ownership_confirmed: false,
    publication_consent: false,
  };
}

/** DRF decimals arrive as "4.0" / "650000.00"; show them without noise. */
function decimalText(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "";
  const n = Number(value);
  return Number.isFinite(n) ? String(n) : "";
}

export function formFromSubmission(s: ListingSubmission, user: AuthUser | null): ListingForm {
  const base = emptyForm(user);
  return {
    ...base,
    purpose: s.purpose,
    submitter_type: s.submitter_type,
    property_type: s.property_type ?? "",
    ownership_title: s.ownership_title ?? "",
    address_line_1: s.address_line_1 ?? "",
    address_line_2: s.address_line_2 ?? "",
    city: s.city ?? "",
    postal_code: s.postal_code ? formatPostal(s.postal_code.replace(/\s+/g, "")) : "",
    bedrooms: decimalText(s.bedrooms),
    bathrooms: decimalText(s.bathrooms),
    storeys: decimalText(s.storeys),
    floors: s.floors ?? "",
    parking: s.parking ?? "",
    locker: s.locker ?? "",
    garage: s.garage ?? "",
    lot_size: s.lot_size ?? "",
    maintenance_fees: decimalText(s.maintenance_fees),
    interior_area_sqft: decimalText(s.interior_area_sqft),
    project_name: s.project_name ?? "",
    builder_name: s.builder_name ?? "",
    agreement_date: s.agreement_date ?? "",
    occupancy_date: s.occupancy_date ?? "",
    original_purchase_price: decimalText(s.original_purchase_price),
    deposit_paid: decimalText(s.deposit_paid),
    assignment_fee: decimalText(s.assignment_fee),
    signing_amount: decimalText(s.signing_amount),
    incentives: (s.incentives ?? []).join("\n"),
    amenities: (s.amenities ?? []).join("\n"),
    key_features: (s.key_features ?? []).join("\n"),
    asking_price: decimalText(s.asking_price),
    available_from: s.available_from ?? "",
    description: s.description ?? "",
    contact_name: s.contact_name || base.contact_name,
    contact_email: s.contact_email || base.contact_email,
    contact_phone: s.contact_phone || base.contact_phone,
    consent_to_advertise: Boolean(s.consent_to_advertise),
    ownership_confirmed: Boolean(s.ownership_confirmed),
    publication_consent: Boolean(s.publication_consent),
  };
}

const orNull = (value: string) => (value.trim() === "" ? null : value.trim());

/** "One per line" text → trimmed, de-duplicated list. */
export function linesToList(value: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of value.split(/\r?\n/)) {
    const text = line.replace(/^[\s\-*•]+/, "").replace(/\s+/g, " ").trim();
    if (!text || seen.has(text.toLowerCase())) continue;
    seen.add(text.toLowerCase());
    out.push(text);
  }
  return out;
}

/**
 * Condo apartments have a floor and a locker; every other home has storeys
 * and a garage. Mirrors `is_condo_apartment` in the backend serializer.
 */
export function isCondoApartment(propertyType: string): boolean {
  const text = propertyType.toLowerCase();
  return (text.includes("condo") && !text.includes("town")) || text.includes("apartment");
}

/**
 * API payload for one step. Step 0 also carries the contact fields because the
 * backend requires them to create the draft; they are prefilled from the
 * account, and step 1 lets the user change them.
 */
export function payloadFor(step: number, form: ListingForm): Partial<ListingSubmissionInput> {
  const contact = {
    contact_name: form.contact_name.trim(),
    contact_email: form.contact_email.trim(),
    contact_phone: form.contact_phone.trim(),
  };
  if (step === 0) {
    const assignment = form.purpose === "assignment";
    const condo = isCondoApartment(form.property_type);
    const sqft = orNull(form.interior_area_sqft);
    const storeys = orNull(form.storeys);
    return {
      purpose: form.purpose ?? undefined,
      submitter_type: form.submitter_type,
      property_type: form.property_type,
      // Asked (optionally) on assignments only; other listings keep what they have.
      ...(assignment ? { ownership_title: form.ownership_title.trim() } : {}),
      address_line_1: form.address_line_1.trim(),
      address_line_2: form.address_line_2.trim(),
      city: form.city.trim(),
      postal_code: normalizePostal(form.postal_code) ? formatPostal(normalizePostal(form.postal_code)!) : "",
      bedrooms: orNull(form.bedrooms),
      bathrooms: orNull(form.bathrooms),
      // A condo apartment has a floor and a locker; any other home has
      // storeys and a garage. Lot size is no longer asked: a value saved
      // earlier is kept for a house and cleared for a condo.
      storeys: assignment && !condo && storeys !== null ? Number(storeys) : null,
      floors: assignment && condo ? form.floors.trim() : "",
      parking: assignment ? form.parking.trim() : "",
      locker: assignment && condo ? form.locker.trim() : "",
      garage: assignment && !condo ? form.garage.trim() : "",
      lot_size: assignment && !condo ? form.lot_size.trim() : "",
      maintenance_fees: assignment ? orNull(form.maintenance_fees) : null,
      interior_area_sqft: sqft === null ? null : Number(sqft),
      // Switching away from "assignment" clears its details so a sale listing
      // never carries a stale purchase price into review.
      project_name: assignment ? form.project_name.trim() : "",
      builder_name: assignment ? form.builder_name.trim() : "",
      agreement_date: assignment ? orNull(form.agreement_date) : null,
      occupancy_date: assignment ? orNull(form.occupancy_date) : null,
      original_purchase_price: assignment ? orNull(form.original_purchase_price) : null,
      deposit_paid: assignment ? orNull(form.deposit_paid) : null,
      assignment_fee: assignment ? orNull(form.assignment_fee) : null,
      signing_amount: assignment ? orNull(form.signing_amount) : null,
      incentives: assignment ? linesToList(form.incentives) : [],
      amenities: assignment ? linesToList(form.amenities) : [],
      key_features: assignment ? linesToList(form.key_features) : [],
      ...contact,
    };
  }
  if (step === 1) {
    return {
      asking_price: orNull(form.asking_price),
      available_from: orNull(form.available_from),
      description: form.description.trim(),
      ...contact,
    };
  }
  return {
    consent_to_advertise: form.purpose === "assignment" ? form.consent_to_advertise : false,
    ownership_confirmed: form.ownership_confirmed,
    publication_consent: form.publication_consent,
  };
}

function moneyError(value: string, label: string): string | null {
  const raw = value.trim();
  if (!raw) return `Enter ${label}.`;
  const amount = Number(raw);
  if (!Number.isFinite(amount)) return `Enter a valid ${label}.`;
  if (amount <= 0) return `${label[0].toUpperCase()}${label.slice(1)} must be greater than zero.`;
  if (amount > 100_000_000) return `That ${label} looks too high.`;
  return null;
}

function optionalNumberError(
  value: string,
  label: string,
  { max, decimals = false }: { max: number; decimals?: boolean },
): string | null {
  if (!value.trim()) return null;
  const amount = Number(value);
  if (!Number.isFinite(amount)) return `Enter a valid ${label}.`;
  if (amount < 0) return `${label[0].toUpperCase()}${label.slice(1)} can't be negative.`;
  if (amount > max) return `That ${label} looks too high.`;
  if (!decimals && !Number.isInteger(amount)) return `Enter a whole number for ${label}.`;
  return null;
}

function requiredNumberError(
  value: string,
  label: string,
  { max, decimals = false }: { max: number; decimals?: boolean },
): string | null {
  if (!value.trim()) return `Enter ${label}.`;
  return optionalNumberError(value, label, { max, decimals });
}

function dateError(value: string, label: string, required: boolean): string | null {
  const raw = value.trim();
  if (!raw) return required ? `Enter ${label}.` : null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return `Enter a valid ${label}.`;
  const time = Date.parse(raw);
  if (!Number.isFinite(time)) return `Enter a valid ${label}.`;
  return null;
}

/** Client-side checks per step. Mirrors the serializer; the server still decides. */
export function validateStep(step: number, form: ListingForm): FieldErrors {
  const errors: FieldErrors = {};
  const need = (key: FieldKey, message: string) => {
    const value = form[key];
    if (typeof value === "string" ? !value.trim() : !value) errors[key] = message;
  };

  if (step === 0) {
    need("purpose", "Choose what you're listing.");
    need("submitter_type", "Choose who is submitting this listing.");
    need("property_type", "Choose a property type.");
    need("address_line_1", "Enter the street address.");
    need("city", "Enter the city.");
    need("postal_code", "Enter a postal code.");
    if (form.postal_code.trim()) {
      const code = normalizePostal(form.postal_code);
      if (!code || code.length !== 6) {
        errors.postal_code = "Enter a full postal code, like L7A 3K9.";
      }
    }

    const beds = requiredNumberError(form.bedrooms, "bedrooms", { max: 99, decimals: true });
    if (beds) errors.bedrooms = beds;
    const baths = requiredNumberError(form.bathrooms, "bathrooms", { max: 99, decimals: true });
    if (baths) errors.bathrooms = baths;
    const sqft = requiredNumberError(form.interior_area_sqft, "interior area", { max: 100_000 });
    if (sqft) errors.interior_area_sqft = sqft;

    if (form.purpose === "assignment") {
      // As in the serializer: floor and locker are required for a condo
      // apartment only; unit, storeys, garage, parking, assignment fee and
      // maintenance fee are optional for every home.
      const condo = isCondoApartment(form.property_type);
      need("project_name", "Enter the pre-construction project name.");
      need("builder_name", "Enter the builder name.");
      if (condo) {
        need("floors", "Enter the floor the unit is on.");
        need("locker", "Enter locker details (or None).");
      }
      const occupancy = dateError(form.occupancy_date, "the expected occupancy date", true);
      if (occupancy) errors.occupancy_date = occupancy;
      const agreement = dateError(form.agreement_date, "the agreement date", true);
      if (agreement) errors.agreement_date = agreement;
      const original = moneyError(form.original_purchase_price, "the original purchase price");
      if (original) errors.original_purchase_price = original;
      const deposit = moneyError(form.deposit_paid, "deposit paid");
      if (deposit) errors.deposit_paid = deposit;
      const fee = form.assignment_fee.trim() ? moneyError(form.assignment_fee, "assignment fee") : null;
      if (fee) errors.assignment_fee = fee;
      const signing = moneyError(form.signing_amount, "the signing amount");
      if (signing) errors.signing_amount = signing;
      if (!condo) {
        const storeys = optionalNumberError(form.storeys, "the number of storeys", { max: 99 });
        if (storeys) errors.storeys = storeys;
      }
      const fees = optionalNumberError(form.maintenance_fees, "the maintenance fee", {
        max: 100_000,
        decimals: true,
      });
      if (fees) errors.maintenance_fees = fees;
    }
  } else if (step === 1) {
    const price = moneyError(
      form.asking_price,
      form.purpose === "rent" ? "the monthly rent" : "an asking price",
    );
    if (price) errors.asking_price = price;
    const available = dateError(
      form.available_from,
      form.purpose === "rent" ? "the available-from date" : "the possession date",
      true,
    );
    if (available) errors.available_from = available;
    need("description", "Enter a short description.");
    if (form.description.trim().length > 5000) {
      errors.description = "Keep the description under 5,000 characters.";
    }
    const name = validateName(form.contact_name);
    const email = validateEmail(form.contact_email);
    const phone = validatePhone(form.contact_phone);
    if (name) errors.contact_name = name;
    if (email) errors.contact_email = email;
    if (phone) errors.contact_phone = phone;
  } else {
    if (form.purpose === "assignment" && !form.consent_to_advertise) {
      errors.consent_to_advertise = "Confirm you consent to advertising this assignment.";
    }
    if (!form.ownership_confirmed) {
      errors.ownership_confirmed = "Confirm you own or are authorized to list this property.";
    }
    if (!form.publication_consent) {
      errors.publication_consent = "Consent is required before we can publish the listing.";
    }
  }
  return errors;
}

/** Full-page form payload (details + pricing + declarations). */
export function payloadAll(form: ListingForm): Partial<ListingSubmissionInput> {
  return {
    ...payloadFor(0, form),
    ...payloadFor(1, form),
    ...payloadFor(2, form),
  };
}

/** Client-side checks for the full listing form. */
export const PHOTO_REQUIRED = "Add at least one photo of the property.";

/**
 * Assignments need at least one photo: queued in the form or already
 * uploaded. Kept apart from validateAll because photos are not form fields.
 */
export function validatePhotos(form: Pick<ListingForm, "purpose">, photoCount: number): FieldErrors {
  return form.purpose === "assignment" && photoCount === 0 ? { photos: PHOTO_REQUIRED } : {};
}

export function validateAll(form: ListingForm): FieldErrors {
  return {
    ...validateStep(0, form),
    ...validateStep(1, form),
    ...validateStep(2, form),
  };
}
