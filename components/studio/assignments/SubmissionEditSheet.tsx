"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import { Pencil } from "lucide-react";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { StudioButton } from "@/components/studio/StudioButton";
import { Banner } from "@/components/studio/ui/Banner";
import { PROPERTY_TYPES } from "@/components/sell/form";
import { Field, Input, NumericInput, Textarea } from "@/components/ui/Field";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { SideSheet } from "@/components/ui/SideSheet";
import type { ReviewSubmission, SubmissionEditInput } from "@/lib/api/studioAdmin";
import { HttpError } from "@/lib/queries/fetcher";
import { useUpdateSubmission } from "@/lib/queries/studioAdmin";

type Kind = "text" | "textarea" | "lines" | "money" | "int" | "decimal" | "date" | "email" | "tel";

type FieldDef = {
  key: keyof SubmissionEditInput;
  label: string;
  kind: Kind;
  required?: boolean;
  wide?: boolean;
  hint?: string;
  options?: readonly string[];
  assignmentOnly?: boolean;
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
      { key: "property_type", label: "Property type", kind: "text", required: true, options: PROPERTY_TYPES },
      { key: "bedrooms", label: "Bedrooms", kind: "decimal" },
      { key: "bathrooms", label: "Bathrooms", kind: "decimal" },
      { key: "storeys", label: "Storeys", kind: "int", assignmentOnly: true, hint: "Houses and townhomes." },
      { key: "floors", label: "Floor", kind: "text", assignmentOnly: true, hint: "Condo apartments." },
      { key: "parking", label: "Parking", kind: "text", assignmentOnly: true },
      { key: "locker", label: "Locker", kind: "text", assignmentOnly: true },
      { key: "garage", label: "Garage", kind: "text", assignmentOnly: true },
      { key: "lot_size", label: "Lot size", kind: "text", assignmentOnly: true },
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

const NUMERIC: ReadonlySet<Kind> = new Set(["money", "int", "decimal"]);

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
    return Number.isFinite(parsed) ? parsed : null;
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

  const [open, setOpen] = useState(false);
  const [values, setValues] = useState(original);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const sections = SECTIONS.filter((section) => isAssignment || !section.assignmentOnly).map((section) => ({
    ...section,
    fields: section.fields.filter((field) => isAssignment || !field.assignmentOnly),
  }));
  const allFields = sections.flatMap((section) => section.fields);
  const changed = allFields.filter((field) => values[field.key].trim() !== original[field.key].trim());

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
    for (const field of allFields) {
      if (field.required && !values[field.key].trim()) nextErrors[field.key] = `${field.label} is required.`;
    }
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      setFormError("Fill in the required fields.");
      return;
    }
    if (!changed.length) {
      setOpen(false);
      return;
    }
    const payload: Record<string, string | number | string[] | null> = {};
    for (const field of changed) payload[field.key] = toPayloadValue(field.kind, values[field.key]);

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
