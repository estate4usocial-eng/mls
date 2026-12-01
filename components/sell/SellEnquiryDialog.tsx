"use client";

import { useState, type FormEvent } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { PURPOSE_OPTIONS } from "@/components/sell/purposeOptions";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { OptionCardGroup } from "@/components/ui/OptionCard";
import { Stepper } from "@/components/ui/Stepper";
import type { SubmissionPurpose } from "@/lib/api/listingSubmissions";
import { useSubmitInquiry } from "@/lib/queries/inquiries";
import { formatPrice } from "@/lib/utils/format";

/** CMA = Realtor analysis. General = sale / rent / assignment enquiry (user chooses). */
export type SellEnquiryKind = "cma" | "general";

const CMA_STEPS = ["Property", "Contact"];
const GENERAL_STEPS = ["Type", "Details", "Contact"];

const PROPERTY_TYPES = [
  "",
  "Detached",
  "Semi-detached",
  "Townhouse",
  "Condo apt",
  "Condo townhouse",
  "Other",
];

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
 * CMA: property → contact. General: type → details → contact.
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
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const [purpose, setPurpose] = useState<SubmissionPurpose | null>(null);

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
  const [unit, setUnit] = useState("");
  const [originalPrice, setOriginalPrice] = useState("");
  const [askingPrice, setAskingPrice] = useState("");
  const [occupancy, setOccupancy] = useState("");

  const steps = kind === "cma" ? CMA_STEPS : GENERAL_STEPS;
  const lastStep = steps.length - 1;
  const title =
    kind === "cma" ? "Request a comparative market analysis" : "Send a selling enquiry";
  const description =
    kind === "cma"
      ? "A professional Realtor will review nearby solds and follow up within one business day."
      : "Choose sale, rent, or assignment — then share a few details. Our team will follow up.";

  function validateStep(current: number): string | null {
    if (kind === "cma") {
      if (current === 0 && !address.trim()) return "Enter the property address.";
      if (current === 1 && (!name.trim() || !email.trim() || !phone.trim())) {
        return "Name, email, and phone are required.";
      }
      return null;
    }

    if (current === 0 && !purpose) return "Choose what you are enquiring about.";

    if (current === 1) {
      if (purpose === "assignment") {
        if (!project.trim()) return "Enter the project or building name.";
        if (!unit.trim()) return "Enter the unit number.";
        if (askingPrice.trim() && parseMoney(askingPrice) === null) {
          return "Enter a valid asking price.";
        }
        if (originalPrice.trim() && parseMoney(originalPrice) === null) {
          return "Enter a valid original purchase price.";
        }
        return null;
      }
      if (!address.trim()) return "Enter the property address.";
      return null;
    }

    if (current === 2 && (!name.trim() || !email.trim() || !phone.trim())) {
      return "Name, email, and phone are required.";
    }
    return null;
  }

  function goBack() {
    setError(null);
    setStep((current) => Math.max(0, current - 1));
  }

  function handleNext(event: FormEvent) {
    event.preventDefault();
    const issue = validateStep(step);
    if (issue) {
      setError(issue);
      return;
    }
    setError(null);
    setStep((current) => Math.min(lastStep, current + 1));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const issue = validateStep(lastStep);
    if (issue) {
      setError(issue);
      return;
    }
    setError(null);

    const names = splitName(name);
    const asking = parseMoney(askingPrice);
    const original = parseMoney(originalPrice);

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
        const assignment = purpose === "assignment";
        await submitInquiry.mutateAsync({
          ...names,
          email: email.trim(),
          phone: phone.trim(),
          intent: assignment ? "sell_assignment" : "sell_valuation",
          message: [
            `[Sell page — ${purpose} enquiry]`,
            assignment ? `Project: ${project.trim()}` : `Property: ${address.trim()}`,
            assignment ? `Unit: ${unit.trim()}` : null,
            !assignment && propertyType ? `Type: ${propertyType}` : null,
            !assignment && beds ? `Beds: ${beds}` : null,
            !assignment && baths ? `Baths: ${baths}` : null,
            original != null ? `Original purchase: ${formatPrice(original)}` : null,
            asking != null ? `Asking price: ${formatPrice(asking)}` : null,
            occupancy.trim() ? `Occupancy / closing: ${occupancy.trim()}` : null,
            note.trim() || null,
          ]
            .filter(Boolean)
            .join("\n"),
          preferred_locations: "",
          page_url: typeof window !== "undefined" ? window.location.href : undefined,
          listing_key: "",
          metadata_json: {
            flow: assignment ? "assignment" : "listing_enquiry",
            source_page: "/sell",
            entry: "general_enquiry_card",
            purpose,
            property_context: assignment
              ? {
                  project: project.trim(),
                  unit: unit.trim(),
                  original_purchase_price: original,
                  asking_price: asking,
                  occupancy_or_closing: occupancy.trim() || null,
                }
              : {
                  address: address.trim(),
                  type: propertyType || null,
                  beds: beds || null,
                  baths: baths || null,
                  asking_price: asking,
                },
          },
        });
      }
      setDone(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not send your request.");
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

      {error && (
        <p role="alert" className="mb-4 rounded-control bg-negative-soft px-4 py-3 text-small text-negative">
          {error}
        </p>
      )}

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
          <OptionCardGroup
            name="enquiry-purpose"
            label="What are you enquiring about?"
            options={PURPOSE_OPTIONS}
            value={purpose}
            onChange={setPurpose}
          />
        )}

        {kind === "general" && step === 1 && purpose === "assignment" && (
          <AssignmentFields
            project={project}
            setProject={setProject}
            unit={unit}
            setUnit={setUnit}
            occupancy={occupancy}
            setOccupancy={setOccupancy}
            originalPrice={originalPrice}
            setOriginalPrice={setOriginalPrice}
            askingPrice={askingPrice}
            setAskingPrice={setAskingPrice}
          />
        )}

        {kind === "general" && step === 1 && purpose && purpose !== "assignment" && (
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
            askingPrice={askingPrice}
            setAskingPrice={setAskingPrice}
            askingLabel={purpose === "rent" ? "Expected monthly rent" : "Asking price"}
            autofocus
          />
        )}

        {((kind === "cma" && step === 1) || (kind === "general" && step === 2)) && (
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
            <Field label="Anything else we should know?" htmlFor="enq-note" className="sm:col-span-2">
              <Input
                id="enq-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Best time to call, timeline, questions"
              />
            </Field>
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
  unit,
  setUnit,
  occupancy,
  setOccupancy,
  originalPrice,
  setOriginalPrice,
  askingPrice,
  setAskingPrice,
}: {
  project: string;
  setProject: (value: string) => void;
  unit: string;
  setUnit: (value: string) => void;
  occupancy: string;
  setOccupancy: (value: string) => void;
  originalPrice: string;
  setOriginalPrice: (value: string) => void;
  askingPrice: string;
  setAskingPrice: (value: string) => void;
}) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field label="Project / building" htmlFor="asg-project" required className="sm:col-span-2">
        <Input
          id="asg-project"
          data-autofocus
          value={project}
          onChange={(event) => setProject(event.target.value)}
          placeholder="Development name"
          required
        />
      </Field>
      <Field label="Unit number" htmlFor="asg-unit" required>
        <Input
          id="asg-unit"
          value={unit}
          onChange={(event) => setUnit(event.target.value)}
          placeholder="e.g. 1208"
          required
        />
      </Field>
      <Field label="Occupancy / closing" htmlFor="asg-occ">
        <Input
          id="asg-occ"
          value={occupancy}
          onChange={(event) => setOccupancy(event.target.value)}
          placeholder="e.g. Q3 2027 or date"
        />
      </Field>
      <Field label="Original purchase price" htmlFor="asg-original">
        <Input
          id="asg-original"
          inputMode="decimal"
          value={originalPrice}
          onChange={(event) => setOriginalPrice(event.target.value)}
          placeholder="$"
        />
      </Field>
      <Field label="Asking price" htmlFor="asg-asking">
        <Input
          id="asg-asking"
          inputMode="decimal"
          value={askingPrice}
          onChange={(event) => setAskingPrice(event.target.value)}
          placeholder="$"
        />
      </Field>
    </div>
  );
}
