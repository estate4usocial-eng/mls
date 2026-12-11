"use client";

import { useState, type FormEvent } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button, LinkButton } from "@/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { FileDropzone } from "@/components/ui/FileDropzone";
import { OptionCardGroup } from "@/components/ui/OptionCard";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { Modal } from "@/components/ui/Modal";
import { Stepper } from "@/components/ui/Stepper";
import { PROPERTY_TYPES as LISTING_PROPERTY_TYPES } from "@/components/sell/form";
import { PURPOSE_OPTIONS } from "@/components/sell/purposeOptions";
import { useSubmitInquiry } from "@/lib/queries/inquiries";
import { formatPrice } from "@/lib/utils/format";
import { ACCEPTED_TYPES, prepareUpload, RAW_MAX_BYTES } from "@/lib/utils/imageResize";
import { validateEmail, validateName, validatePhone } from "@/lib/utils/validation";
import { toast } from "@/lib/ui/toast";

/** CMA = Realtor market analysis (sale or rent). General = assignment selling enquiry. */
export type SellEnquiryKind = "cma" | "general";

/** Whether the owner wants to sell the home or lease it out. */
export type EnquiryListingType = "sale" | "rent";

/** Details already known (e.g. from a home evaluation) to prefill the property step. */
export interface EnquiryPrefill {
  address?: string;
  propertyType?: string;
  beds?: string;
  baths?: string;
  sqft?: string;
}

/** Where the enquiry came from, recorded on the lead. */
export interface EnquirySource {
  page: string;
  entry: string;
  /** Extra lines appended to the lead message (e.g. the estimate). */
  messageLines?: string[];
  /** Extra keys merged into metadata.property_context. */
  context?: Record<string, unknown>;
}

const CMA_STEPS = ["Listing type", "Property", "Contact"];
const GENERAL_STEPS = ["Assignment", "Contact"];

const PROPERTY_TYPES = ["", ...LISTING_PROPERTY_TYPES];

const LISTING_TYPE_OPTIONS = PURPOSE_OPTIONS.filter(
  (option): option is (typeof PURPOSE_OPTIONS)[number] & { value: EnquiryListingType } =>
    option.value === "sale" || option.value === "rent",
).map((option) => ({
  ...option,
  description:
    option.value === "sale"
      ? "Find out what your home could sell for."
      : "Find out what your home could rent for.",
}));

const SALE_TIMELINES = ["", "As soon as possible", "Within 3 months", "3 to 6 months", "6 months or more", "Just exploring"];
const FURNISHING = ["", "Unfurnished", "Partially furnished", "Furnished"];

type PropertyState = {
  address: string;
  propertyType: string;
  beds: string;
  baths: string;
  sqft: string;
  price: string;
  timeline: string;
  furnished: string;
  availableFrom: string;
  condition: string;
};

type PropertyKey = keyof PropertyState;

function splitName(full: string) {
  const [first = "", ...rest] = full.trim().split(/\s+/);
  return { first_name: first || "Seller", last_name: rest.join(" ") };
}

function parseMoney(raw: string): number | null {
  const normalized = raw.replace(/[^0-9.]/g, "");
  if (!normalized) return null;
  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Stepped enquiry dialog used on /sell, /home-evaluation, and the homepage footer.
 * CMA: sale or rent → property (fields follow the choice) → contact.
 * General (assignments only): assignment details → contact.
 */
export function SellEnquiryDialog({
  kind,
  onClose,
  prefill,
  source,
  initialListingType = null,
}: {
  kind: SellEnquiryKind;
  onClose: () => void;
  prefill?: EnquiryPrefill;
  source?: EnquirySource;
  initialListingType?: EnquiryListingType | null;
}) {
  const { user } = useAuth();
  const submitInquiry = useSubmitInquiry();
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);

  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [note, setNote] = useState("");

  const [listingType, setListingType] = useState<EnquiryListingType | null>(initialListingType);
  const [property, setProperty] = useState<PropertyState>({
    address: prefill?.address ?? "",
    propertyType: prefill?.propertyType && LISTING_PROPERTY_TYPES.includes(prefill.propertyType) ? prefill.propertyType : "",
    beds: prefill?.beds ?? "",
    baths: prefill?.baths ?? "",
    sqft: prefill?.sqft ?? "",
    price: "",
    timeline: "",
    furnished: "",
    availableFrom: "",
    condition: "",
  });
  const setPropertyField = (key: PropertyKey, value: string) =>
    setProperty((current) => ({ ...current, [key]: value }));

  const [project, setProject] = useState("");
  const [builder, setBuilder] = useState("");
  const [unit, setUnit] = useState("");
  const [assignmentType, setAssignmentType] = useState("");
  const [assignmentSqft, setAssignmentSqft] = useState("");
  const [agreementDate, setAgreementDate] = useState("");
  const [originalPrice, setOriginalPrice] = useState("");
  const [depositPaid, setDepositPaid] = useState("");
  const [assignmentFee, setAssignmentFee] = useState("");
  const [occupancy, setOccupancy] = useState("");
  const [floorPlan, setFloorPlan] = useState<File | null>(null);
  const [preparingPlan, setPreparingPlan] = useState(false);

  /** Images are resized to fit the upload cap; PDFs over 4 MB are refused. */
  async function chooseFloorPlan(files: File[], rejected: Array<{ name: string; reason: string }>) {
    if (rejected.length) toast.error(`${rejected[0].name}: ${rejected[0].reason}`);
    const file = files[0];
    if (!file) return;
    setPreparingPlan(true);
    try {
      setFloorPlan(await prepareUpload(file));
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "That file couldn't be added.");
    } finally {
      setPreparingPlan(false);
    }
  }

  const steps = kind === "cma" ? CMA_STEPS : GENERAL_STEPS;
  const lastStep = steps.length - 1;
  const rent = listingType === "rent";

  const title =
    kind === "general"
      ? "Sell your assignment"
      : listingType === null || step === 0
        ? "Request a market analysis"
        : rent
          ? "Request a rental market analysis"
          : "Request a comparative market analysis";
  const description =
    kind === "general"
      ? "Share your pre-construction contract details and our team will follow up."
      : step === 0
        ? "Tell us whether you plan to sell or rent out the home. A Realtor will review nearby comparables and follow up within one business day."
        : rent
          ? "A Realtor will review nearby leases and follow up with a rent range within one business day."
          : "A Realtor will review nearby sales and follow up with a price range within one business day.";

  function validateContact(): string | null {
    return validateName(name) ?? validateEmail(email) ?? validatePhone(phone);
  }

  function validateStep(current: number): string | null {
    if (kind === "cma") {
      if (current === 0) return listingType ? null : "Choose whether you want to sell or rent out the home.";
      if (current === 1) {
        const { address, beds, baths, sqft, price } = property;
        if (!address.trim()) return "Enter the property address.";
        if (beds.trim() && !Number.isFinite(Number(beds))) return "Enter a valid bedroom count.";
        if (baths.trim() && !Number.isFinite(Number(baths))) return "Enter a valid bathroom count.";
        if (sqft.trim() && (!Number.isFinite(Number(sqft)) || Number(sqft) <= 0)) {
          return "Enter a valid interior area.";
        }
        if (price.trim() && parseMoney(price) === null) {
          return rent ? "Enter a valid monthly rent." : "Enter a valid price.";
        }
        return null;
      }
      return validateContact();
    }

    if (current === 0) {
      if (!project.trim()) return "Enter the project name.";
      if (!builder.trim()) return "Enter the builder name.";
      if (!unit.trim()) return "Enter the unit / lot number.";
      if (!assignmentType.trim()) return "Choose a property type.";
      if (!agreementDate.trim()) return "Enter the date of agreement.";
      if (!occupancy.trim()) return "Enter the expected occupancy date.";
      if (parseMoney(originalPrice) === null) return "Enter a valid original purchase price.";
      if (parseMoney(depositPaid) === null) return "Enter a valid deposit paid to date.";
      if (parseMoney(assignmentFee) === null) return "Enter a valid assignment fee.";
      if (!assignmentSqft.trim() || !Number.isFinite(Number(assignmentSqft)) || Number(assignmentSqft) <= 0) {
        return "Enter the interior area in sq ft.";
      }
      if (preparingPlan) return "The floor plan is still being prepared.";
      return null;
    }

    return validateContact();
  }

  function goBack() {
    setStep((current) => Math.max(0, current - 1));
  }

  function handleNext(event: FormEvent) {
    event.preventDefault();
    const issue = validateStep(step);
    if (issue) {
      toast.error(issue);
      return;
    }
    setStep((current) => Math.min(lastStep, current + 1));
  }

  async function submitMarketAnalysis(names: { first_name: string; last_name: string }) {
    const p = property;
    const price = parseMoney(p.price);
    const typeLabel = rent ? "For rent" : "For sale";
    await submitInquiry.mutateAsync({
      ...names,
      email: email.trim(),
      phone: phone.trim(),
      intent: "sell_valuation",
      message: [
        rent ? "Rental market analysis request." : "Comparative market analysis request.",
        `Listing type: ${typeLabel}`,
        `Property: ${p.address.trim()}`,
        p.propertyType ? `Type: ${p.propertyType}` : null,
        p.beds ? `Beds: ${p.beds}` : null,
        p.baths ? `Baths: ${p.baths}` : null,
        p.sqft ? `Interior: ${p.sqft} sq ft` : null,
        price != null ? `${rent ? "Expected rent" : "Expected price"}: ${formatPrice(price)}${rent ? "/month" : ""}` : null,
        !rent && p.timeline ? `Timeline: ${p.timeline}` : null,
        rent && p.furnished ? `Furnishing: ${p.furnished}` : null,
        rent && p.availableFrom ? `Available from: ${p.availableFrom}` : null,
        p.condition.trim() ? `Notes: ${p.condition.trim()}` : null,
        ...(source?.messageLines ?? []),
        note.trim() || null,
      ]
        .filter(Boolean)
        .join("\n"),
      preferred_locations: "",
      page_url: typeof window !== "undefined" ? window.location.href : undefined,
      listing_key: "",
      metadata_json: {
        flow: "valuation",
        source_page: source?.page ?? "/sell",
        entry: source?.entry ?? "cma_card",
        listing_type: listingType,
        property_context: {
          address: p.address.trim(),
          type: p.propertyType || null,
          beds: p.beds || null,
          baths: p.baths || null,
          sqft: p.sqft || null,
          expected_price: !rent ? price : null,
          expected_rent: rent ? price : null,
          timeline: !rent ? p.timeline || null : null,
          furnished: rent ? p.furnished || null : null,
          available_from: rent ? p.availableFrom || null : null,
          condition: p.condition.trim() || null,
          ...(source?.context ?? {}),
        },
      },
    });
  }

  async function submitAssignment(names: { first_name: string; last_name: string }) {
    const original = parseMoney(originalPrice);
    const deposit = parseMoney(depositPaid);
    const fee = parseMoney(assignmentFee);
    await submitInquiry.mutateAsync({
      ...names,
      email: email.trim(),
      phone: phone.trim(),
      intent: "sell_assignment",
      message: [
        "[Sell page — assignment enquiry]",
        `Project: ${project.trim()}`,
        builder.trim() ? `Builder: ${builder.trim()}` : null,
        `Unit / Lot: ${unit.trim()}`,
        assignmentType ? `Property type: ${assignmentType}` : null,
        agreementDate.trim() ? `Date of agreement: ${agreementDate.trim()}` : null,
        occupancy.trim() ? `Expected occupancy: ${occupancy.trim()}` : null,
        original != null ? `Original purchase price: ${formatPrice(original)}` : null,
        deposit != null ? `Deposit paid to date: ${formatPrice(deposit)}` : null,
        fee != null ? `Assignment fee: ${formatPrice(fee)}` : null,
        assignmentSqft ? `Interior area: ${assignmentSqft} sq ft` : null,
        floorPlan ? `Floor plan: attached (${floorPlan.name})` : null,
        note.trim() ? `Message: ${note.trim()}` : null,
      ]
        .filter(Boolean)
        .join("\n"),
      preferred_locations: "",
      page_url: typeof window !== "undefined" ? window.location.href : undefined,
      listing_key: "",
      metadata_json: {
        flow: "assignment",
        source_page: source?.page ?? "/sell",
        entry: source?.entry ?? "general_enquiry_card",
        purpose: "assignment",
        property_context: {
          project_name: project.trim(),
          builder_name: builder.trim(),
          unit_lot: unit.trim(),
          property_type: assignmentType || null,
          agreement_date: agreementDate.trim() || null,
          expected_occupancy: occupancy.trim() || null,
          original_purchase_price: original,
          deposit_paid: deposit,
          assignment_fee: fee,
          interior_area_sqft: assignmentSqft || null,
          floor_plan_attached: Boolean(floorPlan),
          message: note.trim() || null,
        },
      },
      attachment: floorPlan,
    });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const issue = validateStep(lastStep);
    if (issue) {
      toast.error(issue);
      return;
    }
    const names = splitName(name);
    try {
      if (kind === "cma") await submitMarketAnalysis(names);
      else await submitAssignment(names);
      toast.success("Request sent.", "A HomeAtlas advisor will follow up within one business day.");
      setDone(true);
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "Could not send your request.");
    }
  }

  if (done) {
    const assignment = kind === "general";
    return (
      <Modal
        open
        onClose={onClose}
        size="md"
        title="Request received"
        footer={
          <div className="flex justify-end">
            <Button variant={assignment ? "secondary" : "primary"} onClick={onClose}>
              Close
            </Button>
          </div>
        }
      >
        <p className="text-small text-ink-muted">
          Thank you. A HomeAtlas advisor will follow up within one business day.
        </p>
        {assignment ? (
          <div className="mt-5 rounded-xl border border-gold/40 bg-gold/10 p-4 sm:p-5">
            <p className="text-[15px] font-semibold text-ink">List your assignment for free</p>
            <p className="mt-1 text-small text-ink-muted">
              Want buyers to find it sooner? Publish your assignment on HomeAtlas at no cost. Our team reviews it
              before it goes live.
            </p>
            <LinkButton href="/sell/list" variant="primary" className="mt-4" onClick={onClose}>
              List my assignment for free
            </LinkButton>
          </div>
        ) : null}
      </Modal>
    );
  }

  const onLast = step === lastStep;

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={title}
      description={description}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button
            variant="secondary"
            onClick={step === 0 ? onClose : goBack}
            disabled={submitInquiry.isPending}
          >
            {step === 0 ? "Cancel" : "Back"}
          </Button>
          {onLast ? (
            <Button
              variant="primary"
              form="sell-enquiry-form"
              type="submit"
              loading={submitInquiry.isPending}
            >
              {kind === "general" ? "Send enquiry" : rent ? "Request rental analysis" : "Request market analysis"}
            </Button>
          ) : (
            <Button variant="primary" form="sell-enquiry-form" type="submit">
              Continue
            </Button>
          )}
        </div>
      }
    >
      <Stepper className="mb-6" steps={steps} current={step} variant="bar" />

      <form
        id="sell-enquiry-form"
        noValidate
        onSubmit={onLast ? handleSubmit : handleNext}
        className="space-y-5"
      >
        {kind === "cma" && step === 0 && (
          <OptionCardGroup
            name="enq-listing-type"
            label="Are you planning to sell or rent out this home?"
            options={LISTING_TYPE_OPTIONS}
            value={listingType}
            onChange={setListingType}
            columns={2}
          />
        )}

        {kind === "cma" && step === 1 && listingType && (
          <PropertyFields listingType={listingType} value={property} onChange={setPropertyField} />
        )}

        {kind === "general" && step === 0 && (
          <AssignmentFields
            project={project}
            setProject={setProject}
            builder={builder}
            setBuilder={setBuilder}
            unit={unit}
            setUnit={setUnit}
            propertyType={assignmentType}
            setPropertyType={setAssignmentType}
            agreementDate={agreementDate}
            setAgreementDate={setAgreementDate}
            occupancy={occupancy}
            setOccupancy={setOccupancy}
            originalPrice={originalPrice}
            setOriginalPrice={setOriginalPrice}
            depositPaid={depositPaid}
            setDepositPaid={setDepositPaid}
            assignmentFee={assignmentFee}
            setAssignmentFee={setAssignmentFee}
            sqft={assignmentSqft}
            setSqft={setAssignmentSqft}
            floorPlan={floorPlan}
            preparingPlan={preparingPlan}
            onFloorPlan={chooseFloorPlan}
            onRemoveFloorPlan={() => setFloorPlan(null)}
            note={note}
            setNote={setNote}
          />
        )}

        {step === lastStep && (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Full name" htmlFor="enq-name" required>
              <Input
                id="enq-name"
                data-autofocus
                autoComplete="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
              />
            </Field>
            <Field label="Phone" htmlFor="enq-phone" required>
              <PhoneInput id="enq-phone" value={phone} onValueChange={setPhone} required />
            </Field>
            <Field label="Email" htmlFor="enq-email" required className="sm:col-span-2">
              <Input
                id="enq-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </Field>
            {kind === "cma" && (
              <Field label="Message" htmlFor="enq-note" className="sm:col-span-2">
                <Textarea
                  id="enq-note"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Best time to call, questions"
                />
              </Field>
            )}
          </div>
        )}
      </form>
    </Modal>
  );
}

/** Property step: shared basics, then sale-only or rent-only fields. */
function PropertyFields({
  listingType,
  value,
  onChange,
}: {
  listingType: EnquiryListingType;
  value: PropertyState;
  onChange: (key: PropertyKey, value: string) => void;
}) {
  const rent = listingType === "rent";
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:gap-x-5">
      <Field label="Property address" htmlFor="enq-address" required className="col-span-2">
        <Input
          id="enq-address"
          data-autofocus
          value={value.address}
          onChange={(event) => onChange("address", event.target.value)}
          placeholder="Street, city, postal code"
          autoComplete="street-address"
          required
        />
      </Field>
      <Field label="Property type" htmlFor="enq-type" className="col-span-2 sm:col-span-1">
        <Select id="enq-type" value={value.propertyType} onChange={(event) => onChange("propertyType", event.target.value)}>
          {PROPERTY_TYPES.map((type) => (
            <option key={type || "any"} value={type}>
              {type || "Select type"}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Approx. interior (sq ft)" htmlFor="enq-sqft" className="col-span-2 sm:col-span-1">
        <Input
          id="enq-sqft"
          inputMode="numeric"
          value={value.sqft}
          onChange={(event) => onChange("sqft", event.target.value.replace(/[^0-9]/g, ""))}
          placeholder="e.g. 1800"
        />
      </Field>
      <Field label="Bedrooms" htmlFor="enq-beds">
        <Input
          id="enq-beds"
          inputMode="decimal"
          value={value.beds}
          onChange={(event) => onChange("beds", event.target.value)}
          placeholder="e.g. 3"
        />
      </Field>
      <Field label="Bathrooms" htmlFor="enq-baths">
        <Input
          id="enq-baths"
          inputMode="decimal"
          value={value.baths}
          onChange={(event) => onChange("baths", event.target.value)}
          placeholder="e.g. 2"
        />
      </Field>

      {rent ? (
        <>
          <Field label="Expected monthly rent (optional)" htmlFor="enq-price" className="col-span-2 sm:col-span-1">
            <Input
              id="enq-price"
              inputMode="decimal"
              value={value.price}
              onChange={(event) => onChange("price", event.target.value)}
              placeholder="$ per month"
            />
          </Field>
          <Field label="Furnishing" htmlFor="enq-furnished" className="col-span-2 sm:col-span-1">
            <Select id="enq-furnished" value={value.furnished} onChange={(event) => onChange("furnished", event.target.value)}>
              {FURNISHING.map((option) => (
                <option key={option || "none"} value={option}>
                  {option || "Select"}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Available from" htmlFor="enq-available" className="col-span-2">
            <Input
              id="enq-available"
              type="date"
              value={value.availableFrom}
              onChange={(event) => onChange("availableFrom", event.target.value)}
            />
          </Field>
        </>
      ) : (
        <>
          <Field label="Price you have in mind (optional)" htmlFor="enq-price" className="col-span-2 sm:col-span-1">
            <Input
              id="enq-price"
              inputMode="decimal"
              value={value.price}
              onChange={(event) => onChange("price", event.target.value)}
              placeholder="$"
            />
          </Field>
          <Field label="When do you plan to sell?" htmlFor="enq-timeline" className="col-span-2 sm:col-span-1">
            <Select id="enq-timeline" value={value.timeline} onChange={(event) => onChange("timeline", event.target.value)}>
              {SALE_TIMELINES.map((option) => (
                <option key={option || "none"} value={option}>
                  {option || "Select timeline"}
                </option>
              ))}
            </Select>
          </Field>
        </>
      )}

      <Field label={rent ? "Notes for the Realtor" : "Condition / notes"} htmlFor="enq-condition" className="col-span-2">
        <Input
          id="enq-condition"
          value={value.condition}
          onChange={(event) => onChange("condition", event.target.value)}
          placeholder={
            rent
              ? "Parking, utilities, pets, anything a tenant would ask about"
              : "Renovations, upgrades, anything an advisor should know"
          }
        />
      </Field>
    </div>
  );
}

function AssignmentFields({
  project,
  setProject,
  builder,
  setBuilder,
  unit,
  setUnit,
  propertyType,
  setPropertyType,
  agreementDate,
  setAgreementDate,
  occupancy,
  setOccupancy,
  originalPrice,
  setOriginalPrice,
  depositPaid,
  setDepositPaid,
  assignmentFee,
  setAssignmentFee,
  sqft,
  setSqft,
  floorPlan,
  preparingPlan,
  onFloorPlan,
  onRemoveFloorPlan,
  note,
  setNote,
}: {
  project: string;
  setProject: (value: string) => void;
  builder: string;
  setBuilder: (value: string) => void;
  unit: string;
  setUnit: (value: string) => void;
  propertyType: string;
  setPropertyType: (value: string) => void;
  agreementDate: string;
  setAgreementDate: (value: string) => void;
  occupancy: string;
  setOccupancy: (value: string) => void;
  originalPrice: string;
  setOriginalPrice: (value: string) => void;
  depositPaid: string;
  setDepositPaid: (value: string) => void;
  assignmentFee: string;
  setAssignmentFee: (value: string) => void;
  sqft: string;
  setSqft: (value: string) => void;
  floorPlan: File | null;
  preparingPlan: boolean;
  onFloorPlan: (files: File[], rejected: Array<{ name: string; reason: string }>) => void;
  onRemoveFloorPlan: () => void;
  note: string;
  setNote: (value: string) => void;
}) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field label="Project name" htmlFor="asg-project" required>
        <Input
          id="asg-project"
          data-autofocus
          value={project}
          onChange={(event) => setProject(event.target.value)}
          placeholder="e.g. The Pinnacle Condos"
          required
        />
      </Field>
      <Field label="Builder name" htmlFor="asg-builder" required>
        <Input
          id="asg-builder"
          value={builder}
          onChange={(event) => setBuilder(event.target.value)}
          placeholder="Developer / builder"
          required
        />
      </Field>
      <Field label="Date of agreement" htmlFor="asg-agreement" required>
        <Input
          id="asg-agreement"
          type="date"
          value={agreementDate}
          onChange={(event) => setAgreementDate(event.target.value)}
          required
        />
      </Field>
      <Field label="Expected occupancy" htmlFor="asg-occ" required>
        <Input
          id="asg-occ"
          type="date"
          value={occupancy}
          onChange={(event) => setOccupancy(event.target.value)}
          required
        />
      </Field>
      <Field label="Original purchase price" htmlFor="asg-original" required>
        <Input
          id="asg-original"
          inputMode="decimal"
          value={originalPrice}
          onChange={(event) => setOriginalPrice(event.target.value)}
          placeholder="$"
          required
        />
      </Field>
      <Field label="Deposit paid to date" htmlFor="asg-deposit" required>
        <Input
          id="asg-deposit"
          inputMode="decimal"
          value={depositPaid}
          onChange={(event) => setDepositPaid(event.target.value)}
          placeholder="$"
          required
        />
      </Field>
      <Field label="Assignment fee" htmlFor="asg-fee" required>
        <Input
          id="asg-fee"
          inputMode="decimal"
          value={assignmentFee}
          onChange={(event) => setAssignmentFee(event.target.value)}
          placeholder="$"
          required
        />
      </Field>
      <Field label="Unit / Lot No." htmlFor="asg-unit" required>
        <Input
          id="asg-unit"
          value={unit}
          onChange={(event) => setUnit(event.target.value)}
          placeholder="e.g. 1208"
          required
        />
      </Field>
      <Field label="Property type" htmlFor="asg-type" required>
        <Select
          id="asg-type"
          value={propertyType}
          onChange={(event) => setPropertyType(event.target.value)}
          required
        >
          {PROPERTY_TYPES.map((type) => (
            <option key={type || "any"} value={type}>
              {type || "Select type"}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Interior area (sq ft)" htmlFor="asg-sqft" required>
        <Input
          id="asg-sqft"
          inputMode="numeric"
          value={sqft}
          onChange={(event) => setSqft(event.target.value.replace(/[^0-9]/g, ""))}
          placeholder="e.g. 850"
          required
        />
      </Field>
      <div className="sm:col-span-2">
        <FileDropzone
          label="Upload floor plan"
          hint={preparingPlan ? "Preparing the file…" : "One file: PDF (up to 4 MB), JPEG, PNG or WebP. Optional."}
          accept={ACCEPTED_TYPES}
          maxBytes={RAW_MAX_BYTES}
          maxFiles={1}
          items={floorPlan ? [{ id: "floor-plan", file: floorPlan, status: "queued" }] : []}
          onAdd={onFloorPlan}
          onRemove={onRemoveFloorPlan}
          disabled={preparingPlan}
        />
      </div>
      <Field label="Message" htmlFor="asg-message" className="sm:col-span-2">
        <Textarea
          id="asg-message"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Anything else an advisor should know"
        />
      </Field>
    </div>
  );
}
