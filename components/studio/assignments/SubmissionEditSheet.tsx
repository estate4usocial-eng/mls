"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import { Pencil } from "lucide-react";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { StudioButton } from "@/components/studio/StudioButton";
import { Banner } from "@/components/studio/ui/Banner";
import { isCondoApartment, PROPERTY_TYPES } from "@/components/sell/form";
import { Field, Input, NumericInput, Select, Textarea } from "@/components/ui/Field";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { SideSheet } from "@/components/ui/SideSheet";
import { getFilterSchema } from "@/lib/api/properties";
import type { ReviewSubmission, SubmissionEditInput } from "@/lib/api/studioAdmin";
import { PRECON_OWNERSHIP_VALUES } from "@/lib/precon/stages";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { DEFAULT_FILTER_SCHEMA, type FilterSchema } from "@/lib/search/filterSchema";
import { HttpError } from "@/lib/queries/fetcher";
import { useUpdateSubmission } from "@/lib/queries/studioAdmin";
import { validatePhone } from "@/lib/utils/validation";

type Kind = "text" | "textarea" | "lines" | "money" | "int" | "decimal" | "coordinate" | "date" | "email" | "tel" | "select";

/**
 * Same layout as the public assignment form (components/sell/form.ts): a condo
 * apartment has a floor and a locker (both required); any other home has
 * storeys and a garage. Lot size is no longer asked, so it shows only on a
 * house that already has one.
 */
type Layout = "condo" | "house" | "house-if-set";

type FieldDef = {
  key: keyof SubmissionEditInput;
  label: string;
  kind: Kind;
  required?: boolean;
  wide?: boolean;
  hint?: string;
  options?: readonly string[];
  /** For "select": the empty choice's label; omit to make a value required. */
  emptyLabel?: string;
  assignmentOnly?: boolean;
  layout?: Layout;
};

type SectionDef = { title: string; note?: string; assignmentOnly?: boolean; fields: FieldDef[] };

const SECTIONS: SectionDef[] = [
  {
    title: "Property",
    fields: [
      { key: "address_line_1", label: "Address", kind: "text", required: true, wide: true },
      { key: "address_line_2", label: "Unit / suite", kind: "text" },
      { key: "city", label: "City", kind: "text", required: true },
      { key: "province", label: "Province", kind: "text" },
      { key: "postal_code", label: "Postal code", kind: "text" },
      // Map pin override; the hint is filled in per submission (pinHint).
      { key: "latitude", label: "Latitude", kind: "coordinate", assignmentOnly: true },
      { key: "longitude", label: "Longitude", kind: "coordinate", assignmentOnly: true },
      { key: "property_type", label: "Property type", kind: "select", required: true },
      {
        key: "ownership_title",
        label: "Ownership",
        kind: "select",
        assignmentOnly: true,
        options: PRECON_OWNERSHIP_VALUES,
        emptyLabel: "Not specified",
      },
      { key: "bedrooms", label: "Bedrooms", kind: "decimal" },
      { key: "bathrooms", label: "Bathrooms", kind: "decimal" },
      { key: "storeys", label: "Storeys", kind: "int", assignmentOnly: true, layout: "house", hint: "Levels in the home, e.g. 2." },
      { key: "floors", label: "Floor", kind: "text", required: true, assignmentOnly: true, layout: "condo", hint: "The floor the unit is on." },
      { key: "parking", label: "Parking", kind: "text", assignmentOnly: true },
      { key: "locker", label: "Locker", kind: "text", required: true, assignmentOnly: true, layout: "condo", hint: "Locker details, or None." },
      { key: "garage", label: "Garage", kind: "text", assignmentOnly: true, layout: "house" },
      { key: "lot_size", label: "Lot size", kind: "text", assignmentOnly: true, layout: "house-if-set" },
      { key: "interior_area_sqft", label: "Interior area (sq ft)", kind: "int" },
      { key: "available_from", label: "Available from", kind: "date" },
      { key: "description", label: "Description", kind: "textarea", wide: true },
    ],
  },
  {
    title: "Pricing",
    fields: [
      { key: "asking_price", label: "Asking price", kind: "money", hint: "Shown publicly." },
      { key: "maintenance_fees", label: "Maintenance fees / month", kind: "money", assignmentOnly: true },
    ],
  },
  {
    title: "Assignment",
    assignmentOnly: true,
    fields: [
      { key: "project_name", label: "Project name", kind: "text", wide: true },
      { key: "builder_name", label: "Builder", kind: "text" },
      { key: "agreement_date", label: "Date of agreement", kind: "date" },
      { key: "occupancy_date", label: "Occupancy date", kind: "date" },
      { key: "original_purchase_price", label: "Original purchase price", kind: "money", hint: "Private." },
      { key: "deposit_paid", label: "Deposit paid", kind: "money", hint: "Shown publicly." },
      { key: "assignment_fee", label: "Assignment fee", kind: "money", hint: "Shown publicly." },
      { key: "signing_amount", label: "Signing amount", kind: "money", hint: "Shown publicly." },
    ],
  },
  {
    title: "Incentives & features",
    assignmentOnly: true,
    note: "One item per line. Shown on the public page.",
    fields: [
      { key: "incentives", label: "Incentives", kind: "lines", wide: true },
      { key: "key_features", label: "Key features & finishes", kind: "lines", wide: true },
      { key: "amenities", label: "Amenities", kind: "lines", wide: true },
    ],
  },
  {
    title: "Submitter",
    note: "Private contact details. Used for review emails.",
    fields: [
      { key: "contact_name", label: "Name", kind: "text", required: true },
      { key: "contact_email", label: "Email", kind: "email", required: true },
      { key: "contact_phone", label: "Phone", kind: "tel", required: true },
    ],
  },
];

const NUMERIC: ReadonlySet<Kind> = new Set(["money", "int", "decimal", "coordinate"]);
const COORDINATE_KEYS = ["latitude", "longitude"] as const;
// The Ontario box the backend accepts (serializers_studio.PIN_*_RANGE).
const PIN_RANGE = { latitude: [41.5, 57], longitude: [-95.5, -74] } as const;

function pinHint(s: ReviewSubmission, key: string) {
  if (key === "latitude") {
    return s.coordinatesManual
      ? "Pin set by hand. Clear both to place it from the address again."
      : "Placed from the address. Enter both to move the pin.";
  }
  return "West is negative, e.g. -79.7624.";
}

/** Both or neither, inside Ontario. Errors keyed by field. */
function pinErrors(values: Record<string, string>): Record<string, string> {
  const errors: Record<string, string> = {};
  const lat = values.latitude.trim();
  const lng = values.longitude.trim();
  if (!lat && !lng) return errors;
  for (const key of COORDINATE_KEYS) {
    const raw = values[key].trim();
    const other = key === "latitude" ? "longitude" : "latitude";
    if (!raw) {
      errors[key] = `Enter the ${key} too, or clear the ${other}.`;
      continue;
    }
    const value = Number(raw);
    const [min, max] = PIN_RANGE[key];
    if (!Number.isFinite(value)) errors[key] = "Enter a number, e.g. 43.6532.";
    else if (value < min || value > max) errors[key] = `Enter an Ontario ${key}, between ${min} and ${max}.`;
  }
  return errors;
}

/** The submission's current values as form strings, keyed by backend field. */
function initialValues(s: ReviewSubmission): Record<string, string> {
  const n = (value: number | null) => (value === null ? "" : String(value));
  const d = (value: string | null) => (value ? value.slice(0, 10) : "");
  return {
    address_line_1: s.address,
    address_line_2: s.addressLine2,
    city: s.city,
    province: s.province,
    postal_code: s.postalCode,
    property_type: s.propertyType,
    ownership_title: s.ownershipTitle,
    bedrooms: n(s.bedrooms),
    bathrooms: n(s.bathrooms),
    storeys: n(s.storeys),
    floors: s.floors,
    parking: s.parking,
    locker: s.locker,
    garage: s.garage,
    lot_size: s.lotSize,
    maintenance_fees: n(s.maintenanceFees),
    interior_area_sqft: n(s.interiorAreaSqft),
    asking_price: n(s.askingPrice),
    available_from: d(s.availableFrom),
    description: s.description,
    incentives: s.incentives.join("\n"),
    amenities: s.amenities.join("\n"),
    key_features: s.keyFeatures.join("\n"),
    project_name: s.projectName,
    builder_name: s.builderName,
    agreement_date: d(s.agreementDate),
    occupancy_date: d(s.occupancyDate),
    original_purchase_price: n(s.originalPurchasePrice),
    deposit_paid: n(s.depositPaid),
    assignment_fee: n(s.assignmentFee),
    signing_amount: n(s.signingAmount),
    contact_name: s.contactName,
    contact_email: s.contactEmail,
    contact_phone: s.contactPhone,
    latitude: s.latitude === null ? "" : String(s.latitude),
    longitude: s.longitude === null ? "" : String(s.longitude),
  };
}

function toPayloadValue(kind: Kind, raw: string): string | number | string[] | null {
  if (kind === "lines") {
    return raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  }
  const value = raw.trim();
  if (NUMERIC.has(kind)) {
    if (!value) return null;
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return null;
    // The backend keeps 6 decimal places (about 10 cm).
    return kind === "coordinate" ? Math.round(parsed * 1e6) / 1e6 : parsed;
  }
  if (kind === "date") return value || null;
  return value;
}

/**
 * "Edit details" button plus a side sheet where staff correct what the
 * submitter entered. Only changed fields are sent; status, consents and the
 * submitter's account are not editable here. Approved listings update live.
 */
export function SubmissionEditSheet({ submission }: { submission: ReviewSubmission }) {
  const formId = useId();
  const feedback = useStudioFeedback();
  const update = useUpdateSubmission(submission.id);
  const isAssignment = submission.purpose === "assignment";
  const original = useMemo(() => initialValues(submission), [submission]);

  const { data: schema = DEFAULT_FILTER_SCHEMA } = useMlsQuery<FilterSchema>(
    ["listings", "filter-schema"],
    () => getFilterSchema(),
    DEFAULT_FILTER_SCHEMA,
  );
  // The same property type list the public form offers.
  const propertyTypes =
    isAssignment && schema.option_sets.assignment_property_types.length
      ? schema.option_sets.assignment_property_types
      : PROPERTY_TYPES;

  const [open, setOpen] = useState(false);
  const [values, setValues] = useState(original);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const condo = isCondoApartment(values.property_type);
  const wasCondo = isCondoApartment(original.property_type);
  const shows = (field: FieldDef) => {
    if (!isAssignment && field.assignmentOnly) return false;
    if (!isAssignment || !field.layout) return true;
    if (field.layout === "condo") return condo;
    if (field.layout === "house") return !condo;
    return !condo && original[field.key].trim() !== "";
  };
  const sections = SECTIONS.filter((section) => isAssignment || !section.assignmentOnly)
    .map((section) => ({
      ...section,
      fields: section.fields
        .filter(shows)
        .map((field) =>
          field.key === "property_type"
            ? { ...field, options: propertyTypes }
            : field.kind === "coordinate"
              ? { ...field, hint: pinHint(submission, field.key) }
              : field,
        ),
    }))
    .filter((section) => section.fields.length > 0);
  const allFields = sections.flatMap((section) => section.fields);
  const changed = allFields.filter((field) => values[field.key].trim() !== original[field.key].trim());
  // Switching between a condo apartment and a house clears the details the
  // new type doesn't have, as the public form does, so the public page never
  // shows a condo with storeys or a house with a locker.
  const layoutClears: Record<string, string | number | null> = {};
  if (isAssignment && condo !== wasCondo) {
    const stale = condo ? ["storeys", "garage", "lot_size"] : ["floors", "locker"];
    for (const key of stale) {
      if (original[key].trim() !== "") layoutClears[key] = key === "storeys" ? null : "";
    }
  }

  function openSheet() {
    setValues(original);
    setErrors({});
    setFormError(null);
    setOpen(true);
  }

  async function requestClose() {
    if (changed.length && !update.isPending) {
      const discard = await feedback.confirm({
        title: "Discard your changes?",
        message: `You have ${changed.length} unsaved ${changed.length === 1 ? "change" : "changes"}.`,
        destructive: true,
        confirmLabel: "Discard",
      });
      if (!discard) return;
    }
    setOpen(false);
  }

  function set(key: string, value: string) {
    setValues((current) => ({ ...current, [key]: value }));
    if (errors[key]) {
      setErrors((current) => {
        const next = { ...current };
        delete next[key];
        return next;
      });
    }
  }

  async function save() {
    setFormError(null);
    const nextErrors: Record<string, string> = {};
    // Floor and locker are checked when the edit touches the type or them, so
    // an older condo missing them can still get an unrelated fix.
    const layoutTouched = changed.some((field) => ["property_type", "floors", "locker"].includes(field.key));
    for (const field of allFields) {
      if (field.layout && !layoutTouched) continue;
      if (field.required && !values[field.key].trim()) nextErrors[field.key] = `${field.label} is required.`;
    }
    // A changed phone must be Canadian or US; an older one left alone still saves.
    for (const field of changed) {
      if (field.kind !== "tel" || nextErrors[field.key] || !values[field.key].trim()) continue;
      const problem = validatePhone(values[field.key]);
      if (problem) nextErrors[field.key] = problem;
    }
    const pinTouched = changed.some((field) => field.kind === "coordinate");
    const pinProblems = pinTouched ? pinErrors(values) : {};
    if (Object.keys(nextErrors).length || Object.keys(pinProblems).length) {
      setErrors({ ...nextErrors, ...pinProblems });
      setFormError(Object.keys(nextErrors).length ? "Check the highlighted fields." : "Check the map pin.");
      return;
    }
    if (!changed.length) {
      setOpen(false);
      return;
    }
    const payload: Record<string, string | number | string[] | null> = { ...layoutClears };
    for (const field of changed) payload[field.key] = toPayloadValue(field.kind, values[field.key]);
    // The pin is a pair: send both coordinates when either changes.
    if (pinTouched) {
      for (const key of COORDINATE_KEYS) payload[key] = toPayloadValue("coordinate", values[key]);
    }

    try {
      await update.mutateAsync(payload as SubmissionEditInput);
      feedback.toast(
        submission.status === "approved" ? "Saved. The public listing shows the changes." : "Saved changes.",
      );
      setOpen(false);
    } catch (error) {
      if (error instanceof HttpError && Object.keys(error.fieldErrors).length) {
        setErrors(error.fieldErrors);
      }
      const message = error instanceof Error ? error.message : "Could not save those changes.";
      setFormError(message);
      feedback.toast(message, { error: true });
    }
  }

  return (
    <>
      <StudioButton variant="secondary" size="md" onClick={openSheet}>
        <Pencil className="h-4 w-4" aria-hidden />
        Edit details
      </StudioButton>

      <SideSheet
        open={open}
        onClose={() => void requestClose()}
        title="Edit submission details"
        description={
          submission.status === "approved"
            ? "This listing is live. Saved changes appear on the public page right away."
            : "Correct what the submitter entered. Status and consents don't change."
        }
        className="sm:[&>[role=dialog]]:max-w-2xl"
        footer={
          <div className="flex items-center justify-between gap-3">
            <p className="text-caption text-ink-muted">
              {changed.length ? `${changed.length} unsaved ${changed.length === 1 ? "change" : "changes"}` : "No changes yet"}
            </p>
            <div className="flex gap-2">
              <StudioButton variant="ghost" size="md" onClick={() => void requestClose()} disabled={update.isPending}>
                Cancel
              </StudioButton>
              <StudioButton
                variant="primary"
                size="md"
                type="submit"
                form={formId}
                disabled={update.isPending || !changed.length}
              >
                {update.isPending ? "Saving…" : "Save changes"}
              </StudioButton>
            </div>
          </div>
        }
      >
        <form
          id={formId}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
          className="space-y-7"
        >
          {formError ? <Banner tone="critical">{formError}</Banner> : null}
          {sections.map((section) => (
            <fieldset key={section.title} className="space-y-4">
              <legend className="text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-studio-muted">
                {section.title}
              </legend>
              {section.note ? <p className="-mt-2 text-caption text-ink-muted">{section.note}</p> : null}
              <div className="grid gap-4 sm:grid-cols-2">
                {section.fields.map((field) => (
                  <EditField
                    key={field.key}
                    id={`${formId}-${field.key}`}
                    field={field}
                    value={values[field.key]}
                    error={errors[field.key]}
                    onChange={(value) => set(field.key, value)}
                  />
                ))}
              </div>
            </fieldset>
          ))}
        </form>
      </SideSheet>
    </>
  );
}

function EditField({
  id,
  field,
  value,
  error,
  onChange,
}: {
  id: string;
  field: FieldDef;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  const listId = field.options ? `${id}-options` : undefined;
  let control: ReactNode;
  if (field.kind === "textarea" || field.kind === "lines") {
    control = <Textarea id={id} rows={5} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={Boolean(error)} />;
  } else if (field.kind === "tel") {
    control = <PhoneInput id={id} value={value} onValueChange={onChange} aria-invalid={Boolean(error)} />;
  } else if (field.kind === "select") {
    const options = field.options ?? [];
    control = (
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={Boolean(error)}>
        {field.emptyLabel !== undefined ? (
          <option value="">{field.emptyLabel}</option>
        ) : (
          <option value="" disabled>
            Choose…
          </option>
        )}
        {/* A value saved earlier that is not in the list stays selectable. */}
        {value && !options.includes(value) ? <option value={value}>{value}</option> : null}
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </Select>
    );
  } else if (field.kind === "coordinate") {
    // Plain text: NumericInput drops the minus sign longitudes need.
    control = (
      <Input
        id={id}
        inputMode="decimal"
        placeholder={field.key === "latitude" ? "e.g. 43.6532" : "e.g. -79.3832"}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^\d.-]/g, ""))}
        aria-invalid={Boolean(error)}
      />
    );
  } else if (NUMERIC.has(field.kind)) {
    control = (
      <NumericInput
        id={id}
        decimals={field.kind === "int" ? 0 : field.kind === "money" ? 2 : 1}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={Boolean(error)}
      />
    );
  } else {
    control = (
      <>
        <Input
          id={id}
          type={field.kind === "date" ? "date" : field.kind === "email" ? "email" : "text"}
          value={value}
          list={listId}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={Boolean(error)}
        />
        {field.options ? (
          <datalist id={listId}>
            {field.options.map((option) => (
              <option key={option} value={option} />
            ))}
          </datalist>
        ) : null}
      </>
    );
  }
  return (
    <Field
      label={field.label}
      htmlFor={id}
      hint={field.hint}
      error={error}
      required={field.required}
      className={field.wide ? "sm:col-span-2" : undefined}
    >
      {control}
    </Field>
  );
}
