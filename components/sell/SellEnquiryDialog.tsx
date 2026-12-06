"use client";

import { useState, type FormEvent } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { Stepper } from "@/components/ui/Stepper";
import { PROPERTY_TYPES as LISTING_PROPERTY_TYPES } from "@/components/sell/form";
import { useSubmitInquiry } from "@/lib/queries/inquiries";
import { formatPrice } from "@/lib/utils/format";
import { validateEmail, validateName, validatePhone } from "@/lib/utils/validation";
import { toast } from "@/lib/ui/toast";

/** CMA = Realtor analysis. General = assignment selling enquiry. */
export type SellEnquiryKind = "cma" | "general";

const CMA_STEPS = ["Property", "Contact"];
const GENERAL_STEPS = ["Assignment", "Contact"];

const PROPERTY_TYPES = ["", ...LISTING_PROPERTY_TYPES];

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
 * Stepped enquiry dialog for sell-page cards.
 * CMA: property → contact. General (assignments only): assignment details → contact.
 */
export function SellEnquiryDialog({
  kind,
  onClose,
}: {
  kind: SellEnquiryKind;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const submitInquiry = useSubmitInquiry();
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);

  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [note, setNote] = useState("");

  const [address, setAddress] = useState("");
  const [propertyType, setPropertyType] = useState("");
  const [beds, setBeds] = useState("");
  const [baths, setBaths] = useState("");
  const [sqft, setSqft] = useState("");
  const [condition, setCondition] = useState("");

  const [project, setProject] = useState("");
  const [builder, setBuilder] = useState("");
  const [unit, setUnit] = useState("");
  const [agreementDate, setAgreementDate] = useState("");
  const [originalPrice, setOriginalPrice] = useState("");
  const [depositPaid, setDepositPaid] = useState("");
  const [assignmentFee, setAssignmentFee] = useState("");
  const [occupancy, setOccupancy] = useState("");

  const steps = kind === "cma" ? CMA_STEPS : GENERAL_STEPS;
  const lastStep = steps.length - 1;
  const title =
    kind === "cma" ? "Request a comparative market analysis" : "Sell your assignment";
  const description =
    kind === "cma"
      ? "A professional Realtor will review nearby solds and follow up within one business day."
      : "Share your pre-construction contract details and our team will follow up.";

  function validateContact(): string | null {
    return validateName(name) ?? validateEmail(email) ?? validatePhone(phone);
  }

  function validateStep(current: number): string | null {
    if (kind === "cma") {
      if (current === 0) {
        if (!address.trim()) return "Enter the property address.";
        if (beds.trim() && !Number.isFinite(Number(beds))) return "Enter a valid bedroom count.";
        if (baths.trim() && !Number.isFinite(Number(baths))) return "Enter a valid bathroom count.";
        if (sqft.trim() && (!Number.isFinite(Number(sqft)) || Number(sqft) <= 0)) {
          return "Enter a valid interior area.";
        }
        return null;
      }
      if (current === 1) return validateContact();
      return null;
    }

    if (current === 0) {
      if (!project.trim()) return "Enter the project name.";
      if (!builder.trim()) return "Enter the builder name.";
      if (!unit.trim()) return "Enter the unit / lot number.";
      if (!propertyType.trim()) return "Choose a property type.";
      if (!agreementDate.trim()) return "Enter the date of agreement.";
      if (!occupancy.trim()) return "Enter the expected occupancy date.";
      if (parseMoney(originalPrice) === null) return "Enter a valid original purchase price.";
      if (parseMoney(depositPaid) === null) return "Enter a valid deposit paid to date.";
      if (parseMoney(assignmentFee) === null) return "Enter a valid assignment fee.";
      if (sqft.trim() && (!Number.isFinite(Number(sqft)) || Number(sqft) <= 0)) {
        return "Enter a valid interior area.";
      }
      return null;
    }

    if (current === 1) return validateContact();
    return null;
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

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const issue = validateStep(lastStep);
    if (issue) {
      toast.error(issue);
      return;
    }

    const names = splitName(name);
    const original = parseMoney(originalPrice);
    const deposit = parseMoney(depositPaid);
    const fee = parseMoney(assignmentFee);

    try {
      if (kind === "cma") {
        await submitInquiry.mutateAsync({
          ...names,
          email: email.trim(),
          phone: phone.trim(),
          intent: "sell_valuation",
          message: [
            "Sell page — Realtor comparative market analysis request.",
            `Property: ${address.trim()}`,
            propertyType ? `Type: ${propertyType}` : null,
            beds ? `Beds: ${beds}` : null,
            baths ? `Baths: ${baths}` : null,
            sqft ? `Interior: ${sqft} sq ft` : null,
            condition ? `Condition: ${condition}` : null,
            note.trim() || null,
          ]
            .filter(Boolean)
            .join("\n"),
          preferred_locations: "",
          page_url: typeof window !== "undefined" ? window.location.href : undefined,
          listing_key: "",
          metadata_json: {
            flow: "valuation",
            source_page: "/sell",
            entry: "cma_card",
            property_context: {
              address: address.trim(),
              type: propertyType || null,
              beds: beds || null,
              baths: baths || null,
              sqft: sqft || null,
              condition: condition || null,
            },
          },
        });
      } else {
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
            propertyType ? `Property type: ${propertyType}` : null,
            agreementDate.trim() ? `Date of agreement: ${agreementDate.trim()}` : null,
            occupancy.trim() ? `Expected occupancy: ${occupancy.trim()}` : null,
            original != null ? `Original purchase price: ${formatPrice(original)}` : null,
            deposit != null ? `Deposit paid to date: ${formatPrice(deposit)}` : null,
            fee != null ? `Assignment fee: ${formatPrice(fee)}` : null,
            sqft ? `Interior area: ${sqft} sq ft` : null,
            note.trim() ? `Message: ${note.trim()}` : null,
          ]
            .filter(Boolean)
            .join("\n"),
          preferred_locations: "",
          page_url: typeof window !== "undefined" ? window.location.href : undefined,
          listing_key: "",
          metadata_json: {
            flow: "assignment",
            source_page: "/sell",
            entry: "general_enquiry_card",
            purpose: "assignment",
            property_context: {
              project_name: project.trim(),
              builder_name: builder.trim(),
              unit_lot: unit.trim(),
              property_type: propertyType || null,
              agreement_date: agreementDate.trim() || null,
              expected_occupancy: occupancy.trim() || null,
              original_purchase_price: original,
              deposit_paid: deposit,
              assignment_fee: fee,
              interior_area_sqft: sqft || null,
              message: note.trim() || null,
            },
          },
        });
      }
      toast.success("Request sent.", "A HomeAtlas advisor will follow up within one business day.");
      setDone(true);
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "Could not send your request.");
    }
  }

  if (done) {
    return (
      <Modal
        open
        onClose={onClose}
        size="md"
        title="Request received"
        footer={
          <div className="flex justify-end">
            <Button variant="primary" onClick={onClose}>
              Close
            </Button>
          </div>
        }
      >
        <p className="text-small text-ink-muted">
          Thank you. A HomeAtlas advisor will follow up within one business day.
        </p>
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
              {kind === "cma" ? "Request market analysis" : "Send enquiry"}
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
          <PropertyFields
            address={address}
            setAddress={setAddress}
            propertyType={propertyType}
            setPropertyType={setPropertyType}
            beds={beds}
            setBeds={setBeds}
            baths={baths}
            setBaths={setBaths}
            sqft={sqft}
            setSqft={setSqft}
            condition={condition}
            setCondition={setCondition}
            autofocus
          />
        )}

        {kind === "general" && step === 0 && (
          <AssignmentFields
            project={project}
            setProject={setProject}
            builder={builder}
            setBuilder={setBuilder}
            unit={unit}
            setUnit={setUnit}
            propertyType={propertyType}
            setPropertyType={setPropertyType}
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
            sqft={sqft}
            setSqft={setSqft}
            note={note}
            setNote={setNote}
          />
        )}

        {step === 1 && (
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
              <Input
                id="enq-phone"
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                required
              />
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
                  placeholder="Best time to call, timeline, questions"
                />
              </Field>
            )}
          </div>
        )}
      </form>
    </Modal>
  );
}

function PropertyFields({
  address,
  setAddress,
  propertyType,
  setPropertyType,
  beds,
  setBeds,
  baths,
  setBaths,
  sqft,
  setSqft,
  condition,
  setCondition,
  askingPrice,
  setAskingPrice,
  askingLabel,
  autofocus,
}: {
  address: string;
  setAddress: (value: string) => void;
  propertyType: string;
  setPropertyType: (value: string) => void;
  beds: string;
  setBeds: (value: string) => void;
  baths: string;
  setBaths: (value: string) => void;
  sqft: string;
  setSqft: (value: string) => void;
  condition: string;
  setCondition: (value: string) => void;
  askingPrice?: string;
  setAskingPrice?: (value: string) => void;
  askingLabel?: string;
  autofocus?: boolean;
}) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field label="Property address" htmlFor="enq-address" required className="sm:col-span-2">
        <Input
          id="enq-address"
          data-autofocus={autofocus || undefined}
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          placeholder="Street, city, postal code"
          required
        />
      </Field>
      <Field label="Property type" htmlFor="enq-type">
        <Select
          id="enq-type"
          value={propertyType}
          onChange={(event) => setPropertyType(event.target.value)}
        >
          {PROPERTY_TYPES.map((type) => (
            <option key={type || "any"} value={type}>
              {type || "Select type"}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Approx. interior (sq ft)" htmlFor="enq-sqft">
        <Input
          id="enq-sqft"
          inputMode="numeric"
          value={sqft}
          onChange={(event) => setSqft(event.target.value.replace(/[^0-9]/g, ""))}
          placeholder="e.g. 1800"
        />
      </Field>
      <Field label="Bedrooms" htmlFor="enq-beds">
        <Input
          id="enq-beds"
          inputMode="decimal"
          value={beds}
          onChange={(event) => setBeds(event.target.value)}
          placeholder="e.g. 3"
        />
      </Field>
      <Field label="Bathrooms" htmlFor="enq-baths">
        <Input
          id="enq-baths"
          inputMode="decimal"
          value={baths}
          onChange={(event) => setBaths(event.target.value)}
          placeholder="e.g. 2"
        />
      </Field>
      {setAskingPrice && askingPrice !== undefined && (
        <Field label={askingLabel ?? "Asking price"} htmlFor="enq-asking" className="sm:col-span-2">
          <Input
            id="enq-asking"
            inputMode="decimal"
            value={askingPrice}
            onChange={(event) => setAskingPrice(event.target.value)}
            placeholder="$"
          />
        </Field>
      )}
      <Field label="Condition / notes" htmlFor="enq-condition" className="sm:col-span-2">
        <Input
          id="enq-condition"
          value={condition}
          onChange={(event) => setCondition(event.target.value)}
          placeholder="Renovations, timing, anything an advisor should know"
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
      <Field label="Interior area (sq ft)" htmlFor="asg-sqft">
        <Input
          id="asg-sqft"
          inputMode="numeric"
          value={sqft}
          onChange={(event) => setSqft(event.target.value.replace(/[^0-9]/g, ""))}
          placeholder="e.g. 850"
        />
      </Field>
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
