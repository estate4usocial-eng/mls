"use client";

import { useState, type FormEvent } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { Stepper } from "@/components/ui/Stepper";
import { useSubmitInquiry } from "@/lib/queries/inquiries";
import { cn } from "@/lib/utils/cn";
import { validateEmail, validateName, validatePhone } from "@/lib/utils/validation";

const STEPS = ["Preferences", "Contact"];

const BUYER_INTENTS = [
  { value: "fthb", label: "FTHB" },
  { value: "investor", label: "Investor" },
  { value: "upsizer", label: "Upsizer" },
  { value: "downsizer", label: "Downsizer" },
] as const;

const HOME_TYPES = [
  { value: "detached", label: "Detached" },
  { value: "semi", label: "Semi-Detached" },
  { value: "townhome", label: "Townhome" },
  { value: "condo", label: "Condo" },
  { value: "any", label: "Any / Not sure" },
] as const;

const LOOKING_FOR = [
  { value: "precon", label: "Pre-con" },
  { value: "resale", label: "Resale" },
  { value: "both", label: "Both" },
] as const;

const PRICE_RANGES = [
  { value: "under_600k", label: "Less than $600K" },
  { value: "600_800k", label: "$600K – $800K" },
  { value: "800_900k", label: "$800K – $900K" },
  { value: "900k_1m", label: "$900K – $1M" },
  { value: "1m_plus", label: "$1M+" },
] as const;

const BEDROOMS = [
  { value: "1+", label: "1+" },
  { value: "2+", label: "2+" },
  { value: "3+", label: "3+" },
  { value: "4+", label: "4+" },
  { value: "5+", label: "5+" },
] as const;

const MOVE_IN = [
  { value: "ready", label: "Ready to Move" },
  { value: "within_6m", label: "Within 6 Months" },
  { value: "6_12m", label: "6–12 Months" },
  { value: "1y_plus", label: "More than a Year" },
] as const;

type Intent = (typeof BUYER_INTENTS)[number]["value"];
type HomeType = (typeof HOME_TYPES)[number]["value"];
type LookingFor = (typeof LOOKING_FOR)[number]["value"];
type PriceRange = (typeof PRICE_RANGES)[number]["value"];
type Beds = (typeof BEDROOMS)[number]["value"];
type MoveIn = (typeof MOVE_IN)[number]["value"];

type PrefErrors = Partial<
  Record<"intent" | "homeType" | "lookingFor" | "location" | "priceRange" | "beds" | "moveIn", string>
>;
type ContactErrors = Partial<Record<"name" | "phone" | "email", string>>;

function splitName(full: string) {
  const [first = "", ...rest] = full.trim().split(/\s+/);
  return { first_name: first || "Buyer", last_name: rest.join(" ") };
}

function labelOf<T extends string>(
  options: ReadonlyArray<{ value: T; label: string }>,
  value: T | null,
): string {
  return options.find((option) => option.value === value)?.label ?? "";
}

/**
 * Homepage / footer buyer enquiry. Captures purchase intent and preferences,
 * then posts through the shared inquiries API as intent `buy`.
 */
export function BuyerEnquiryDialog({
  onClose,
  sourcePage,
}: {
  onClose: () => void;
  sourcePage?: string;
}) {
  const { user } = useAuth();
  const submit = useSubmitInquiry();
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);

  const [intent, setIntent] = useState<Intent | null>(null);
  const [homeType, setHomeType] = useState<HomeType | null>(null);
  const [lookingFor, setLookingFor] = useState<LookingFor | null>(null);
  const [location, setLocation] = useState("");
  const [priceRange, setPriceRange] = useState<PriceRange | null>(null);
  const [beds, setBeds] = useState<Beds | null>(null);
  const [moveIn, setMoveIn] = useState<MoveIn | null>(null);

  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [details, setDetails] = useState("");

  const [prefErrors, setPrefErrors] = useState<PrefErrors>({});
  const [contactErrors, setContactErrors] = useState<ContactErrors>({});
  const [failure, setFailure] = useState<string | null>(null);

  function validatePreferences(): boolean {
    const next: PrefErrors = {
      intent: intent ? undefined : "Choose your buyer intent.",
      homeType: homeType ? undefined : "Choose a home type.",
      lookingFor: lookingFor ? undefined : "Choose pre-con, resale, or both.",
      location: location.trim() ? undefined : "Enter a preferred location.",
      priceRange: priceRange ? undefined : "Choose a price range.",
      beds: beds ? undefined : "Choose bedrooms.",
      moveIn: moveIn ? undefined : "Choose an ideal move-in date.",
    };
    setPrefErrors(next);
    return !Object.values(next).some(Boolean);
  }

  function validateContact(): boolean {
    const next: ContactErrors = {
      name: validateName(name) ?? undefined,
      phone: validatePhone(phone) ?? undefined,
      email: validateEmail(email) ?? undefined,
    };
    setContactErrors(next);
    return !Object.values(next).some(Boolean);
  }

  function handleNext(event: FormEvent) {
    event.preventDefault();
    if (!validatePreferences()) return;
    setStep(1);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFailure(null);
    if (!validateContact()) return;
    if (!intent || !homeType || !lookingFor || !priceRange || !beds || !moveIn) {
      setStep(0);
      validatePreferences();
      return;
    }

    const names = splitName(name);
    const message = [
      "Homepage buyer enquiry",
      "",
      `Intent to buy: ${labelOf(BUYER_INTENTS, intent)}`,
      `Type of home: ${labelOf(HOME_TYPES, homeType)}`,
      `Looking for: ${labelOf(LOOKING_FOR, lookingFor)}`,
      `Preferred location: ${location.trim()}`,
      `Price range: ${labelOf(PRICE_RANGES, priceRange)}`,
      `Bedrooms: ${beds}`,
      `Ideal move-in: ${labelOf(MOVE_IN, moveIn)}`,
      details.trim() ? `Additional details: ${details.trim()}` : null,
    ]
      .filter(Boolean)
      .join("\n");

    try {
      await submit.mutateAsync({
        ...names,
        email: email.trim(),
        phone: phone.trim(),
        intent: "buy",
        message,
        preferred_locations: location.trim(),
        page_url: typeof window !== "undefined" ? window.location.href : undefined,
        listing_key: "",
        metadata_json: {
          source: "footer_buyer_enquiry",
          page: sourcePage ?? "/",
          buyer_intent: intent,
          home_type: homeType,
          looking_for: lookingFor,
          preferred_location: location.trim(),
          price_range: priceRange,
          bedrooms: beds,
          move_in: moveIn,
        },
      });
      setDone(true);
    } catch (caught) {
      setFailure(caught instanceof Error ? caught.message : "Something went wrong. Please try again.");
    }
  }

  if (done) {
    return (
      <Modal
        open
        onClose={onClose}
        size="md"
        title="Enquiry sent"
        description="Thanks — a HomeAtlas advisor will follow up within one business day."
        footer={
          <Button variant="primary" onClick={onClose}>
            Close
          </Button>
        }
      >
        <p className="text-small text-ink-muted">
          We received your preferences for {location.trim() || "your search"} and will be in touch shortly.
        </p>
      </Modal>
    );
  }

  const onLast = step === 1;

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Send us an enquiry"
      description="Tell us what you’re looking for and we’ll help you find the right home."
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button
            variant="secondary"
            onClick={step === 0 ? onClose : () => setStep(0)}
            disabled={submit.isPending}
          >
            {step === 0 ? "Cancel" : "Back"}
          </Button>
          {onLast ? (
            <Button
              variant="primary"
              form="buyer-enquiry-form"
              type="submit"
              loading={submit.isPending}
            >
              Send enquiry
            </Button>
          ) : (
            <Button variant="primary" form="buyer-enquiry-form" type="submit">
              Continue
            </Button>
          )}
        </div>
      }
    >
      <Stepper className="mb-6" steps={STEPS} current={step} variant="bar" />

      <form
        id="buyer-enquiry-form"
        noValidate
        onSubmit={onLast ? handleSubmit : handleNext}
        className="space-y-5"
      >
        {failure ? (
          <p role="alert" className="rounded-control bg-negative-soft px-3 py-2 text-caption text-negative">
            {failure}
          </p>
        ) : null}

        {step === 0 ? (
          <>
            <ChipGroup
              label="Intent to buy a property"
              required
              error={prefErrors.intent}
              options={BUYER_INTENTS}
              value={intent}
              onChange={(value) => {
                setIntent(value);
                setPrefErrors((current) => ({ ...current, intent: undefined }));
              }}
            />
            <ChipGroup
              label="Type of home"
              required
              error={prefErrors.homeType}
              options={HOME_TYPES}
              value={homeType}
              onChange={(value) => {
                setHomeType(value);
                setPrefErrors((current) => ({ ...current, homeType: undefined }));
              }}
            />
            <ChipGroup
              label="What are you looking for"
              required
              error={prefErrors.lookingFor}
              options={LOOKING_FOR}
              value={lookingFor}
              onChange={(value) => {
                setLookingFor(value);
                setPrefErrors((current) => ({ ...current, lookingFor: undefined }));
              }}
            />
            <Field label="Preferred location" htmlFor="buyer-enq-location" required error={prefErrors.location}>
              <Input
                id="buyer-enq-location"
                name="location"
                autoComplete="address-level2"
                placeholder="e.g. Mississauga, Vaughan, Downtown Toronto"
                value={location}
                onChange={(event) => {
                  setLocation(event.target.value);
                  setPrefErrors((current) => ({ ...current, location: undefined }));
                }}
                aria-invalid={Boolean(prefErrors.location)}
              />
            </Field>
            <ChipGroup
              label="Price range"
              required
              error={prefErrors.priceRange}
              options={PRICE_RANGES}
              value={priceRange}
              onChange={(value) => {
                setPriceRange(value);
                setPrefErrors((current) => ({ ...current, priceRange: undefined }));
              }}
            />
            <ChipGroup
              label="Bedrooms"
              required
              error={prefErrors.beds}
              options={BEDROOMS}
              value={beds}
              onChange={(value) => {
                setBeds(value);
                setPrefErrors((current) => ({ ...current, beds: undefined }));
              }}
            />
            <ChipGroup
              label="Ideal move-in date"
              required
              error={prefErrors.moveIn}
              options={MOVE_IN}
              value={moveIn}
              onChange={(value) => {
                setMoveIn(value);
                setPrefErrors((current) => ({ ...current, moveIn: undefined }));
              }}
            />
          </>
        ) : (
          <>
            <Field label="Full name" htmlFor="buyer-enq-name" required error={contactErrors.name}>
              <Input
                id="buyer-enq-name"
                name="name"
                autoComplete="name"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setContactErrors((current) => ({ ...current, name: undefined }));
                }}
                aria-invalid={Boolean(contactErrors.name)}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Phone" htmlFor="buyer-enq-phone" required error={contactErrors.phone}>
                <PhoneInput
                  id="buyer-enq-phone"
                  name="phone"
                  required
                  value={phone}
                  onValueChange={(next) => {
                    setPhone(next);
                    setContactErrors((current) => ({ ...current, phone: undefined }));
                  }}
                  aria-invalid={Boolean(contactErrors.phone)}
                />
              </Field>
              <Field label="Email" htmlFor="buyer-enq-email" required error={contactErrors.email}>
                <Input
                  id="buyer-enq-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setContactErrors((current) => ({ ...current, email: undefined }));
                  }}
                  aria-invalid={Boolean(contactErrors.email)}
                />
              </Field>
            </div>
            <Field label="Any additional details" htmlFor="buyer-enq-details">
              <Textarea
                id="buyer-enq-details"
                name="details"
                rows={4}
                placeholder="Schools, commute, must-haves, timeline notes…"
                value={details}
                onChange={(event) => setDetails(event.target.value)}
              />
            </Field>
          </>
        )}
      </form>
    </Modal>
  );
}

function ChipGroup<T extends string>({
  label,
  required,
  error,
  options,
  value,
  onChange,
}: {
  label: string;
  required?: boolean;
  error?: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T | null;
  onChange: (value: T) => void;
}) {
  const errorId = `${label.replace(/\s+/g, "-").toLowerCase()}-error`;
  return (
    <fieldset aria-describedby={error ? errorId : undefined}>
      <legend className="text-small font-medium text-ink">
        {label}
        {required ? (
          <span className="ml-0.5 text-negative" aria-hidden="true">
            *
          </span>
        ) : null}
      </legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(option.value)}
              className={cn(
                "h-10 rounded-control border px-3 text-caption font-semibold transition-colors",
                active
                  ? "border-navy bg-navy text-white"
                  : "border-line bg-surface-alt text-ink hover:border-navy/50",
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      {error ? (
        <p id={errorId} role="alert" className="mt-1.5 text-caption text-negative">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
