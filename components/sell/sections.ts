import type { FieldErrors, FieldKey, ListingForm } from "@/components/sell/form";

export type SectionId = "basics" | "address" | "size" | "contract" | "highlights" | "pricing" | "contact" | "photos";

export interface ListingSection {
  id: SectionId;
  title: string;
  /** Form fields, plus "photos" (the media rule, not a form field). */
  fields: Array<FieldKey | "photos">;
}

const ALL: ListingSection[] = [
  { id: "basics", title: "Listing basics", fields: ["purpose", "submitter_type", "property_type"] },
  { id: "address", title: "Address", fields: ["address_line_1", "address_line_2", "city", "postal_code"] },
  {
    id: "size",
    title: "Size & rooms",
    fields: [
      "bedrooms", "bathrooms", "storeys", "floors", "parking", "locker", "garage",
      "lot_size", "maintenance_fees", "interior_area_sqft",
    ],
  },
  {
    id: "contract",
    title: "Assignment contract",
    fields: [
      "project_name", "builder_name", "agreement_date", "occupancy_date",
      "original_purchase_price", "deposit_paid", "assignment_fee", "signing_amount",
    ],
  },
  {
    id: "highlights",
    title: "Incentives & features",
    fields: ["incentives", "amenities", "key_features"],
  },
  { id: "pricing", title: "Pricing", fields: ["asking_price", "available_from", "description"] },
  { id: "contact", title: "Contact", fields: ["contact_name", "contact_email", "contact_phone"] },
  { id: "photos", title: "Photos & declarations", fields: ["photos", "consent_to_advertise", "ownership_confirmed", "publication_consent"] },
];

/** The form's sections in page order; the contract section is for assignments only. */
export function listingSections(form: Pick<ListingForm, "purpose">): ListingSection[] {
  return ALL.filter(
    (section) => (section.id !== "contract" && section.id !== "highlights") || form.purpose === "assignment",
  );
}

/** 1-based position of a section on the page, for its numbered header. */
export function sectionNumber(id: SectionId, form: Pick<ListingForm, "purpose">): number {
  return listingSections(form).findIndex((section) => section.id === id) + 1;
}

export const sectionAnchor = (id: SectionId) => `listing-section-${id}`;

/** A section is complete when the client-side checks find nothing in it. */
export function sectionComplete(section: ListingSection, errors: FieldErrors): boolean {
  return section.fields.every((field) => !errors[field]);
}
