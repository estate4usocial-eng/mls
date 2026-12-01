"use client";

import { useState, type FormEvent } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { Stepper } from "@/components/ui/Stepper";
import { useSubmitInquiry } from "@/lib/queries/inquiries";
import { formatPrice } from "@/lib/utils/format";

export type SellEnquiryKind = "cma" | "assignment";

const CMA_STEPS = ["Property", "Contact"];
const ASSIGNMENT_STEPS = ["Contract", "Contact"];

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
 * Professional two-step enquiry dialog for sell-page CMA and assignment cards.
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

  // Shared contact
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [note, setNote] = useState("");

  // CMA property
  const [address, setAddress] = useState("");
  const [propertyType, setPropertyType] = useState("");
  const [beds, setBeds] = useState("");
  const [baths, setBaths] = useState("");
  const [sqft, setSqft] = useState("");
  const [condition, setCondition] = useState("");

  // Assignment contract
  const [project, setProject] = useState("");
  const [unit, setUnit] = useState("");
  const [originalPrice, setOriginalPrice] = useState("");
  const [askingPrice, setAskingPrice] = useState("");
  const [occupancy, setOccupancy] = useState("");

  const steps = kind === "cma" ? CMA_STEPS : ASSIGNMENT_STEPS;
  const title =
    kind === "cma"
      ? "Request a comparative market analysis"
      : "Enquire about selling your assignment";
  const description =
    kind === "cma"
      ? "A professional Realtor will review nearby solds and follow up within one business day."
      : "Share your contract details. Our team will contact you — this is not the full listing form.";

  function validateStep(current: number): string | null {
    if (current === 0) {
      if (kind === "cma") {
        if (!address.trim()) return "Enter the property address.";
        return null;
      }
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
    if (!name.trim() || !email.trim() || !phone.trim()) {
      return "Name, email, and phone are required.";
    }
    return null;
  }

  function handleNext(event: FormEvent) {
    event.preventDefault();
    const issue = validateStep(step);
    if (issue) {
      setError(issue);
      return;
    }
    setError(null);
    setStep(1);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const issue = validateStep(1);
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
        await submitInquiry.mutateAsync({
          ...names,
          email: email.trim(),
          phone: phone.trim(),
          intent: "sell_assignment",
          message: [
            "[Sell page — assignment sale enquiry]",
            `Project: ${project.trim()}`,
            `Unit: ${unit.trim()}`,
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
            flow: "assignment",
            source_page: "/sell",
            entry: "assignment_enquiry_card",
            property_context: {
              project: project.trim(),
              unit: unit.trim(),
              original_purchase_price: original,
              asking_price: asking,
              occupancy_or_closing: occupancy.trim() || null,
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

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={title}
      description={description}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="secondary" onClick={step === 0 ? onClose : () => setStep(0)} disabled={submitInquiry.isPending}>
            {step === 0 ? "Cancel" : "Back"}
          </Button>
          {step === 0 ? (
            <Button variant="primary" form="sell-enquiry-form" type="submit">
              Continue
            </Button>
          ) : (
            <Button
              variant="primary"
              form="sell-enquiry-form"
              type="submit"
              loading={submitInquiry.isPending}
            >
              {kind === "cma" ? "Request market analysis" : "Send enquiry"}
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
        onSubmit={step === 0 ? handleNext : handleSubmit}
        className="space-y-5"
      >
        {step === 0 && kind === "cma" && (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Property address" htmlFor="cma-address" required className="sm:col-span-2">
              <Input
                id="cma-address"
                data-autofocus
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                placeholder="Street, city, postal code"
                required
              />
            </Field>
            <Field label="Property type" htmlFor="cma-type">
              <Select
                id="cma-type"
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
            <Field label="Approx. interior (sq ft)" htmlFor="cma-sqft">
              <Input
                id="cma-sqft"
                inputMode="numeric"
                value={sqft}
                onChange={(event) => setSqft(event.target.value.replace(/[^0-9]/g, ""))}
                placeholder="e.g. 1800"
              />
            </Field>
            <Field label="Bedrooms" htmlFor="cma-beds">
              <Input
                id="cma-beds"
                inputMode="decimal"
                value={beds}
                onChange={(event) => setBeds(event.target.value)}
                placeholder="e.g. 3"
              />
            </Field>
            <Field label="Bathrooms" htmlFor="cma-baths">
              <Input
                id="cma-baths"
                inputMode="decimal"
                value={baths}
                onChange={(event) => setBaths(event.target.value)}
                placeholder="e.g. 2"
              />
            </Field>
            <Field label="Condition / notes" htmlFor="cma-condition" className="sm:col-span-2">
              <Input
                id="cma-condition"
                value={condition}
                onChange={(event) => setCondition(event.target.value)}
                placeholder="Renovations, timing, anything an advisor should know"
              />
            </Field>
          </div>
        )}

        {step === 0 && kind === "assignment" && (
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
