"use client";

import { canViewSold } from "@/lib/sold/gate";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { SellEnquiryDialog } from "@/components/sell/SellEnquiryDialog";
import { SoldLockedEmptyState } from "@/components/sold/SoldLockedOverlay";
import { Button } from "@/components/ui/Button";
import {
  AvmReport,
  confidenceHint,
  confidenceLabel,
  ReportSection,
} from "@/components/valuation/AvmReport";
import { SoldTrendChart } from "@/components/valuation/SoldTrendChart";
import {
  clearReport,
  readReport,
  saveReport,
  subscribeReport,
} from "@/components/valuation/reportStore";
import { Input, NumericInput, Select } from "@/components/ui/Field";
import { Eyebrow } from "@/components/ui/Badge";
import { formatDate, formatPrice, formatPercent } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import { AUTOCOMPLETE_MIN_CHARS, fullAddress, subjectFromPlace } from "@/lib/api/valuation";
import type {
  AddressSuggestion,
  ValuationResult,
  ValuationSubject,
} from "@/lib/api/valuation";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { fetchJson } from "@/lib/queries/fetcher";
import {
  useAddressAutocomplete,
  useValuationEstimate,
  useValuationLookup,
} from "@/lib/queries/valuation";
import { toast, toastFormErrors } from "@/lib/ui/toast";

/** Below this a "home" is a typo; the smallest condos are around 250 sq ft. */
const MIN_AREA_SQFT = 100;

function parseRequiredNumber(
  raw: FormDataEntryValue | null,
  label: string,
  max: number,
  min = 0,
): { value: number | null; error?: string } {
  const text = String(raw ?? "").trim();
  if (!text) return { value: null, error: `Enter ${label}.` };
  const parsed = Number(text);
  if (!Number.isFinite(parsed)) return { value: null, error: `Enter a valid ${label}.` };
  if (parsed < 0) return { value: null, error: `${label} can't be negative.` };
  if (parsed < min) return { value: null, error: `That ${label} looks too low.` };
  if (parsed > max) return { value: null, error: `That ${label} looks too high.` };
  return { value: parsed };
}

/**
 * Single-page home evaluation for /home-evaluation.
 *
 * Address + attributes on one form; the estimate view replaces the form after submit.
 * Calls run through /api/valuation/* so the browser never needs the backend origin.
 */
export function ValuationWizard() {
  const [subject, setSubject] = useState<ValuationSubject | null>(null);
  // The report lives in sessionStorage so it survives leaving the page and coming back.
  const stored = useSyncExternalStore(subscribeReport, readReport, () => null);
  const result = stored?.result ?? null;
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const lookup = useValuationLookup();
  const estimate = useValuationEstimate();
  const busy = lookup.isPending || estimate.isPending;

  function handleSelectAddress(suggestion: AddressSuggestion) {
    estimate.reset();
    clearReport();
    setFieldErrors({});
    // Not in our listings: the address is the record, the owner adds the rest.
    const place = subjectFromPlace(suggestion);
    if (place) {
      lookup.reset();
      setSubject(place);
      toast.success("Address found.", "Tell us a little about the home, then get your estimate.");
      return;
    }
    lookup.mutate(suggestion, {
      onSuccess: async (data) => {
        let next: ValuationSubject = {
          ...data,
          // Autocomplete may already carry coords the lookup row lacks.
          latitude: data.latitude ?? suggestion.latitude,
          longitude: data.longitude ?? suggestion.longitude,
        };
        if (next.latitude == null || next.longitude == null) {
          const query = [next.address, next.city, "Ontario", "Canada"]
            .filter(Boolean)
            .join(", ");
          try {
            const places = await fetchJson<
              Array<{ latitude: number; longitude: number }>
            >(`/api/geocode?q=${encodeURIComponent(query)}`);
            const place = places[0];
            if (place) {
              next = {
                ...next,
                latitude: place.latitude,
                longitude: place.longitude,
              };
            }
          } catch {
            // Estimate endpoint also geocodes; continue without blocking.
          }
        }
        setSubject(next);
        setFieldErrors((current) => {
          if (!current.address) return current;
          const nextErrors = { ...current };
          delete nextErrors.address;
          return nextErrors;
        });
        toast.success("Address matched.", "Confirm the details below, then get your estimate.");
      },
      onError: () => {
        setSubject(null);
        toast.error("We couldn't find details for that address.");
      },
    });
  }

  function handleEstimate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextErrors: Record<string, string> = {};
    if (!subject) {
      nextErrors.address = "Choose an address from the suggestions.";
    }

    const data = new FormData(event.currentTarget);
    // Asked only when no listing record says what kind of home it is.
    const homeType = String(data.get("homeType") ?? "") || subject?.propertySubType || "";
    if (subject && !subject.listingKey && !homeType) nextErrors.homeType = "Choose the home type.";
    const beds = parseRequiredNumber(data.get("beds"), "bedrooms", 20);
    const baths = parseRequiredNumber(data.get("baths"), "bathrooms", 20);
    const livingArea = parseRequiredNumber(data.get("livingArea"), "interior area", 100_000, MIN_AREA_SQFT);
    const parking = parseRequiredNumber(data.get("parking"), "parking", 20);

    // A half bath counts as a room in the sold records: 2.5 is three.
    if (baths.value != null) baths.value = Math.ceil(baths.value);

    if (beds.error) nextErrors.beds = beds.error;
    if (baths.error) nextErrors.baths = baths.error;
    if (livingArea.error) nextErrors.livingArea = livingArea.error;
    if (parking.error) nextErrors.parking = parking.error;

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      toastFormErrors(nextErrors);
      if (nextErrors.address) document.getElementById("val-address")?.focus();
      else if (nextErrors.homeType) document.getElementById("val-type")?.focus();
      else if (nextErrors.beds) document.getElementById("val-beds")?.focus();
      else if (nextErrors.baths) document.getElementById("val-baths")?.focus();
      else if (nextErrors.livingArea) document.getElementById("val-area")?.focus();
      else if (nextErrors.parking) document.getElementById("val-parking")?.focus();
      return;
    }
    if (!subject || beds.value == null || baths.value == null || livingArea.value == null || parking.value == null) {
      return;
    }
    setFieldErrors({});

    // What the owner confirmed is what the report and any enquiry describe.
    const confirmed: ValuationSubject = {
      ...subject,
      propertySubType: homeType,
      bedroomsTotal: beds.value,
      bathroomsTotal: baths.value,
      livingArea: livingArea.value,
      parkingTotal: parking.value,
    };
    lookup.reset();
    estimate.mutate(
      {
        listingKey: subject.listingKey,
        address: subject.address,
        latitude: subject.latitude,
        longitude: subject.longitude,
        postalCode: subject.postalCode,
        city: subject.city,
        propertySubType: confirmed.propertySubType,
        bedroomsTotal: beds.value,
        bathroomsTotal: baths.value,
        livingArea: livingArea.value,
        parkingTotal: parking.value,
      },
      {
        onSuccess: (estimated) => {
          saveReport(confirmed, {
            ...estimated,
            // Without a listing the backend has no address to echo back.
            subjectDetails: {
              ...estimated.subjectDetails,
              address: estimated.subjectDetails.address ?? confirmed.address,
              city: estimated.subjectDetails.city ?? confirmed.city,
            },
          });
          window.scrollTo({ top: 0 });
          toast.success("Estimate ready.");
        },
        onError: () => {
          toast.error("We couldn't produce an estimate right now.");
        },
      },
    );
  }

  /** The address text changed: whatever was matched, or wrong with it, no longer applies. */
  function clearSubject() {
    if (subject) setSubject(null);
    if (fieldErrors.address) {
      setFieldErrors((current) => {
        const next = { ...current };
        delete next.address;
        return next;
      });
    }
  }

  if (result) {
    return (
      <ResultCard
        result={result}
        subject={stored?.subject ?? subject}
        onRestart={() => {
          clearReport();
          setSubject(null);
          setFieldErrors({});
        }}
      />
    );
  }

  const detailsLocked = !subject || busy;

  return (
    <>
      <section className="border-b border-line bg-surface-alt">
        <div className="container-page grid gap-7 py-7 sm:py-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:items-start lg:gap-12 lg:py-14">
          <div className="min-w-0 lg:sticky lg:top-28 lg:pt-3">
            <Eyebrow className="!text-gold-ink">Free home evaluation</Eyebrow>
            <h1 className="mt-2 text-[34px] font-semibold leading-[1.05] tracking-[-0.03em] text-ink sm:text-[48px]">
              What is your home worth <span className="text-navy">today?</span>
            </h1>
            <p className="mt-3 max-w-lg text-[15px] text-ink-soft">
              An instant estimate built from recent sales of similar homes nearby and local market
              trends across the GTA.
            </p>

            <ol className="mt-7 hidden space-y-4 lg:block" aria-label="How it works">
              {HOW_IT_WORKS.map((step, index) => (
                <li key={step.title} className="flex gap-3">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full border border-line-strong bg-surface text-[12px] font-semibold text-navy">
                    {index + 1}
                  </span>
                  <div>
                    <p className="text-[15px] font-semibold text-ink">{step.title}</p>
                    <p className="mt-0.5 text-[13px] text-ink-soft">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>

            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-ink-soft lg:mt-8">
              {TRUST_POINTS.map((point) => (
                <li key={point} className="flex items-center gap-1.5">
                  <CheckIcon className="shrink-0 text-positive" />
                  {point}
                </li>
              ))}
            </ul>
          </div>

          <form
            noValidate
            onSubmit={handleEstimate}
            aria-labelledby="val-form-title"
            className="min-w-0 rounded-surface border border-line-strong bg-surface shadow-card"
          >
            <div className="border-b border-line px-4 py-4 sm:px-6">
              <h2 id="val-form-title" className="text-[16px] font-semibold tracking-[-0.01em] text-ink">
                Get your estimate
              </h2>
              <p className="mt-0.5 text-[13px] text-ink-muted">Two quick steps. It takes about a minute.</p>
            </div>

            <div className="relative z-20 space-y-6 px-4 py-5 sm:px-6">
              <fieldset className="min-w-0">
                <StepLegend number={1} title="Find your home" done={subject !== null} />
                <div className="mt-3">
                  <AddressStep
                    onSelect={handleSelectAddress}
                    onClear={clearSubject}
                    busy={busy}
                    estimating={estimate.isPending}
                    selected={subject}
                    error={fieldErrors.address}
                  />
                </div>
              </fieldset>

              <div className="border-t border-line pt-5">
              <fieldset className="min-w-0" aria-describedby="val-details-hint">
                <StepLegend number={2} title="Confirm the details" done={false} muted={!subject} />
                <p id="val-details-hint" className="mt-1 text-[13px] text-ink-muted">
                  {subject
                    ? subject.listingKey
                      ? "We filled in what the listing records show. Correct anything that has changed."
                      : "We don't have a past listing for this home, so tell us about it."
                    : "Choose your address first. We'll fill in what we know about the home."}
                </p>

                <div
                  className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 lg:grid-cols-4"
                  key={subject ? (subject.listingKey ?? `${subject.address}|${subject.city}`) : "empty"}
                >
                  {subject && !subject.listingKey ? (
                    <div className="col-span-2 lg:col-span-4">
                      <SpecField label="Home type" htmlFor="val-type" required error={fieldErrors.homeType}>
                        <Select
                          id="val-type"
                          name="homeType"
                          required
                          defaultValue={subject.propertySubType}
                          disabled={detailsLocked}
                          aria-invalid={fieldErrors.homeType ? true : undefined}
                        >
                          <option value="">Choose a home type</option>
                          {HOME_TYPES.map((type) => (
                            <option key={type.value} value={type.value}>
                              {type.label}
                            </option>
                          ))}
                        </Select>
                      </SpecField>
                    </div>
                  ) : null}
                  <SpecField label="Bedrooms" htmlFor="val-beds" required error={fieldErrors.beds}>
                    <NumericInput
                      id="val-beds"
                      name="beds"
                      min={0}
                      max={20}
                      required
                      placeholder="Beds"
                      defaultValue={subject?.bedroomsTotal ?? ""}
                      disabled={detailsLocked}
                      aria-invalid={fieldErrors.beds ? true : undefined}
                    />
                  </SpecField>

                  <SpecField label="Bathrooms" htmlFor="val-baths" required error={fieldErrors.baths}>
                    <NumericInput
                      id="val-baths"
                      name="baths"
                      min={0}
                      max={20}
                      decimals={1}
                      required
                      placeholder="Baths"
                      defaultValue={subject?.bathroomsTotal ?? ""}
                      disabled={detailsLocked}
                      aria-invalid={fieldErrors.baths ? true : undefined}
                    />
                  </SpecField>

                  <SpecField label="Area (sq ft)" htmlFor="val-area" required error={fieldErrors.livingArea}>
                    <NumericInput
                      id="val-area"
                      name="livingArea"
                      max={100000}
                      required
                      placeholder="Sq ft"
                      defaultValue={subject?.livingArea ?? ""}
                      disabled={detailsLocked}
                      aria-invalid={fieldErrors.livingArea ? true : undefined}
                    />
                  </SpecField>

                  <SpecField label="Parking" htmlFor="val-parking" required error={fieldErrors.parking}>
                    <NumericInput
                      id="val-parking"
                      name="parking"
                      min={0}
                      max={20}
                      required
                      placeholder="Spaces"
                      defaultValue={subject?.parkingTotal ?? ""}
                      disabled={detailsLocked}
                      aria-invalid={fieldErrors.parking ? true : undefined}
                    />
                  </SpecField>
                </div>
              </fieldset>
              </div>
            </div>

            <div className="relative z-0 flex flex-col-reverse gap-3 rounded-b-surface border-t border-line-strong bg-surface-alt px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <p className="flex items-center gap-2 text-caption text-ink-soft">
                <ShieldIcon className="shrink-0 text-navy" />
                Your information is secure and never shared with buyers.
              </p>
              <Button type="submit" variant="primary" className="w-full sm:w-auto sm:min-w-44" loading={busy}>
                Get my estimate
                <ArrowIcon />
              </Button>
            </div>
          </form>
        </div>
      </section>

      <section className="bg-surface py-10 sm:py-14" aria-labelledby="val-report-title">
        <div className="container-page">
          <h2 id="val-report-title" className="text-[22px] font-semibold tracking-[-0.01em] text-ink sm:text-[24px]">
            What&apos;s in your report
          </h2>
          <p className="mt-1.5 max-w-2xl text-[15px] text-ink-muted">
            A market guide you can act on, not just a single number.
          </p>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {REPORT_ITEMS.map((item) => (
              <li key={item.title} className="rounded-surface border border-line bg-surface p-5">
                <span className="grid size-9 place-items-center rounded-control bg-navy-tint text-navy">{item.icon}</span>
                <p className="mt-4 text-[15px] font-semibold text-ink">{item.title}</p>
                <p className="mt-1 text-[13px] text-ink-muted">{item.body}</p>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-[13px] text-ink-muted">
            Sold prices and comparables need a free account under MLS® rules. Estimates are not a
            formal appraisal.
          </p>
        </div>
      </section>
    </>
  );
}

/** TRREB property types: the comparable search matches sold homes on these. */
const HOME_TYPES = [
  { value: "Detached", label: "Detached house" },
  { value: "Semi-Detached", label: "Semi-detached house" },
  { value: "Att/Row/Townhouse", label: "Freehold townhouse" },
  { value: "Condo Townhouse", label: "Condo townhouse" },
  { value: "Condo Apartment", label: "Condo apartment" },
  { value: "Duplex", label: "Duplex or multiplex" },
];

const homeTypeLabel = (value: string | null | undefined) =>
  HOME_TYPES.find((type) => type.value === value)?.label ?? value;

const HOW_IT_WORKS = [
  { title: "Find your home", body: "Search your address and pick it from the list. It doesn't need to have been listed before." },
  { title: "Confirm a few details", body: "Bedrooms, bathrooms, size and parking. We prefill what we can." },
  { title: "See your estimate", body: "Value, likely range and the nearby sales behind it." },
];

const TRUST_POINTS = ["Free, no obligation", "Instant result", "Never shared with buyers"];

const REPORT_ITEMS: Array<{ title: string; body: string; icon: ReactNode }> = [
  {
    title: "Estimated value and range",
    body: "A single best estimate, the range a sale would likely land in, and how confident the model is.",
    icon: <TagIcon />,
  },
  {
    title: "Sold comparables",
    body: "Your home side by side with the closest recent sales, feature by feature.",
    icon: <ColumnsIcon />,
  },
  {
    title: "Local sold trend",
    body: "How the median sold price for similar homes nearby has moved month by month.",
    icon: <TrendIcon />,
  },
  {
    title: "Homes for sale nearby",
    body: "Similar homes on the market now, so you can see your competition.",
    icon: <HomeIcon />,
  },
];

function StepLegend({
  number,
  title,
  done,
  muted = false,
}: {
  number: number;
  title: string;
  done: boolean;
  muted?: boolean;
}) {
  return (
    <legend className={cn("flex items-center gap-2.5 text-[14px] font-semibold", muted ? "text-ink-muted" : "text-ink")}>
      <span
        className={cn(
          "grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold",
          done ? "bg-positive text-white" : muted ? "bg-line-soft text-ink-muted" : "bg-navy text-white",
        )}
        aria-hidden="true"
      >
        {done ? <CheckIcon /> : number}
      </span>
      {title}
      {done ? <span className="sr-only">(done)</span> : null}
    </legend>
  );
}

/** Address search with a debounced, keyboard-navigable suggestion list. */
function AddressStep({
  onSelect,
  onClear,
  busy,
  estimating,
  selected,
  error,
}: {
  onSelect: (suggestion: AddressSuggestion) => void;
  onClear: () => void;
  busy: boolean;
  estimating: boolean;
  selected: ValuationSubject | null;
  error?: string;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const listId = useId();
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedLabel = selected
    ? fullAddress(selected)
    : null;

  // Keep the input in sync after a successful lookup.
  const [syncedKey, setSyncedKey] = useState<string | null>(null);
  const subjectKey = selected
    ? `${selected.listingKey ?? ""}:${selected.address}:${selected.city}`
    : null;
  if (subjectKey && subjectKey !== syncedKey && selectedLabel) {
    setSyncedKey(subjectKey);
    setQuery(selectedLabel);
  }
  if (!selected && syncedKey) {
    setSyncedKey(null);
  }

  const debouncedQuery = useDebouncedValue(query, 250);
  const autocomplete = useAddressAutocomplete(debouncedQuery);
  const loading = autocomplete.isFetching;
  // Below the minimum there are no suggestions, even if an older set is cached.
  const suggestions =
    query.trim().length >= AUTOCOMPLETE_MIN_CHARS && autocomplete.isEnabled
      ? (autocomplete.data ?? NO_SUGGESTIONS)
      : NO_SUGGESTIONS;

  // A fresh set of suggestions opens the list and resets the highlight
  // (adjusting state during render rather than in an effect).
  const [shownData, setShownData] = useState(autocomplete.data);
  if (autocomplete.data !== shownData) {
    setShownData(autocomplete.data);
    if (autocomplete.data && !autocomplete.isPlaceholderData && !selected) {
      setOpen(true);
      setHighlight(-1);
    }
  }
  // Clearing the query below the minimum closes the list.
  if (open && suggestions.length === 0 && query.trim().length < AUTOCOMPLETE_MIN_CHARS) {
    setOpen(false);
  }

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  function choose(suggestion: AddressSuggestion) {
    setQuery(suggestion.label);
    setOpen(false);
    setHighlight(-1);
    onSelect(suggestion);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      // Never submit free text — only accept a highlighted suggestion.
      event.preventDefault();
      if (open && suggestions.length > 0 && highlight >= 0) {
        choose(suggestions[highlight]);
      }
      return;
    }
    if (!open || suggestions.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlight((h) => (h + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlight((h) => (h - 1 + suggestions.length) % suggestions.length);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  let status = "Start with your street number, then pick your address from the list.";
  let statusTone: "muted" | "subtle" | "negative" | "positive" = "subtle";
  if (error) {
    status = error;
    statusTone = "negative";
  } else if (busy) {
    status = estimating ? "Working out your estimate…" : "Looking up property details…";
    statusTone = "muted";
  } else if (selectedLabel) {
    status = `Matched: ${selectedLabel}`;
    statusTone = "positive";
  } else if (loading) {
    status = "Searching…";
    statusTone = "muted";
  } else if (autocomplete.isError && query.trim().length >= AUTOCOMPLETE_MIN_CHARS) {
    // A failed or timed-out search is not "no match".
    status = "Address search didn't respond. Please try again in a moment.";
    statusTone = "negative";
  } else if (query.trim().length > 0 && query.trim().length < AUTOCOMPLETE_MIN_CHARS) {
    status = `Keep typing — suggestions appear after ${AUTOCOMPLETE_MIN_CHARS} characters.`;
    statusTone = "subtle";
  } else if (
    !loading &&
    query.trim().length >= AUTOCOMPLETE_MIN_CHARS &&
    suggestions.length === 0
  ) {
    status = "No matching address yet. Try the street number, street name and city.";
    statusTone = "muted";
  }

  return (
    <div className="relative" ref={containerRef}>
      <label htmlFor="val-address" className="text-[14px] font-semibold text-ink">
        Property address
        <span className="ml-0.5 text-negative" aria-hidden="true">
          *
        </span>
      </label>
      <div className="relative mt-2">
        <span className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-navy">
          <PinIcon />
        </span>
        <Input
          id="val-address"
          size="md"
          data-autofocus
          value={query}
          onChange={(event) => {
            const next = event.target.value;
            setQuery(next);
            if (selected || error) onClear();
            setOpen(next.trim().length >= AUTOCOMPLETE_MIN_CHARS);
          }}
          onKeyDown={onKeyDown}
          onFocus={() => !selected && suggestions.length > 0 && setOpen(true)}
          placeholder="Start typing, then choose from the list…"
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-invalid={error ? true : undefined}
          aria-describedby="val-address-status"
          aria-activedescendant={
            highlight >= 0 ? `${listId}-option-${highlight}` : undefined
          }
          disabled={busy}
          className="!pl-10"
        />

        {open && suggestions.length > 0 && !selected && (
          <ul
            id={listId}
            role="listbox"
            aria-label="Address suggestions"
            className="absolute left-0 right-0 top-full z-50 mt-1 max-h-64 overflow-auto rounded-control border border-line bg-surface shadow-pop"
          >
            {suggestions.map((suggestion, index) => (
              <li key={`${suggestion.listingKey ?? suggestion.label}-${index}`} role="none">
                <button
                  type="button"
                  id={`${listId}-option-${index}`}
                  role="option"
                  aria-selected={index === highlight}
                  onMouseEnter={() => setHighlight(index)}
                  onClick={() => choose(suggestion)}
                  className={cn(
                    "block w-full px-4 py-2.5 text-left text-small transition-colors",
                    index === highlight ? "bg-navy-tint text-ink" : "text-ink-soft hover:bg-surface-alt",
                  )}
                >
                  {suggestion.label}
                </button>
              </li>
            ))}
            {suggestions.some((suggestion) => suggestion.place) ? (
              <li role="presentation" className="border-t border-line px-4 py-1.5 text-[11px] text-ink-muted">
                Some addresses © OpenStreetMap contributors
              </li>
            ) : null}
          </ul>
        )}
      </div>

      {/* Fixed-height status slot — avoids layout shift when messages change. */}
      <p
        id="val-address-status"
        role={error ? "alert" : "status"}
        className={cn(
          "mt-1.5 h-5 truncate text-caption",
          statusTone === "negative" && "text-negative",
          statusTone === "muted" && "text-ink-muted",
          statusTone === "subtle" && "text-ink-muted",
          statusTone === "positive" && "font-medium text-positive",
        )}
      >
        {statusTone === "positive" ? <CheckIcon className="mr-1 inline-block align-[-3px]" /> : null}
        {status}
      </p>
    </div>
  );
}

/** Same label + control chrome as the /sell/list form fields. */
function SpecField({
  label,
  htmlFor,
  required,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={htmlFor} className="block text-[14px] font-semibold leading-snug text-ink">
        {label}
        {required && (
          <span className="ml-0.5 text-negative" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {/* Fixed-height error slot so invalid states don't shift the grid. */}
      <p
        className={cn("min-h-5 text-[13px] leading-snug", error ? "text-negative" : "invisible")}
        role={error ? "alert" : undefined}
      >
        {error || "\u00a0"}
      </p>
    </div>
  );
}

function iconProps(className?: string) {
  return {
    width: 16,
    height: 16,
    viewBox: "0 0 24 24",
    fill: "none",
    "aria-hidden": true as const,
    className,
  };
}

function PinIcon() {
  return (
    <svg {...iconProps()}>
      <path
        d="M12 21s7-5.2 7-11a7 7 0 1 0-14 0c0 5.8 7 11 7 11Z"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <circle cx="12" cy="10" r="2.2" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function ShieldIcon({ className }: { className?: string }) {
  return (
    <svg {...iconProps(className)}>
      <path
        d="M12 3 5 6v5c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9V6l-7-3Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg {...iconProps()}>
      <path
        d="M5 12h14m-5-5 5 5-5 5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg {...iconProps(className)} width={14} height={14}>
      <path d="m5 12.5 4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function TagIcon() {
  return (
    <svg {...iconProps()} width={18} height={18}>
      <path d="M3 12V4h8l9 9-8 8-9-9Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="7.5" cy="8.5" r="1.5" fill="currentColor" />
    </svg>
  );
}

function ColumnsIcon() {
  return (
    <svg {...iconProps()} width={18} height={18}>
      <path d="M4 5h16v14H4V5Zm5.5 0v14m5-14v14" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

function TrendIcon() {
  return (
    <svg {...iconProps()} width={18} height={18}>
      <path d="m4 16 5-5 4 4 7-7m0 0h-5m5 0v5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function HomeIcon() {
  return (
    <svg {...iconProps()} width={18} height={18}>
      <path d="M4 11 12 4l8 7v9h-5v-6H9v6H4v-9Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

const NO_SUGGESTIONS: AddressSuggestion[] = [];

function friendlyEstimateMessage(message: string | null | undefined): string {
  const fallback =
    "We couldn't find enough nearby sold or active listings to price this home. Try another address, or request a free advisor review.";
  if (!message) return fallback;
  if (/latitude|longitude|geolocat/i.test(message)) {
    return "We couldn't locate this address on the map. Try another nearby listing, or request a free advisor review.";
  }
  return message;
}

function ResultCard({
  result,
  subject,
  onRestart,
}: {
  result: ValuationResult;
  subject: ValuationSubject | null;
  onRestart: () => void;
}) {
  const { user } = useAuth();
  const [enquiryOpen, setEnquiryOpen] = useState(false);
  const soldLocked = !canViewSold(user) || result.soldLocked;
  const address = subject?.address ?? "";
  const meta = [[subject?.city, subject?.postalCode].filter(Boolean).join(", "), homeTypeLabel(subject?.propertySubType)]
    .filter(Boolean)
    .join(" · ");
  const hasEstimate = result.market > 0;

  const enquiry = enquiryOpen ? (
    <SellEnquiryDialog
      kind="cma"
      onClose={() => setEnquiryOpen(false)}
      prefill={{
        address: subject ? fullAddress(subject) : "",
        propertyType: subject?.propertySubType ?? undefined,
        beds: subject?.bedroomsTotal != null ? String(subject.bedroomsTotal) : undefined,
        baths: subject?.bathroomsTotal != null ? String(subject.bathroomsTotal) : undefined,
        sqft: subject?.livingArea != null ? String(Math.round(subject.livingArea)) : undefined,
      }}
      source={{
        page: "/home-evaluation",
        entry: "evaluation_report",
        messageLines: hasEstimate
          ? [
              `Home evaluation estimate: ${formatPrice(result.market)}`,
              `Estimate range: ${formatPrice(result.low)} – ${formatPrice(result.high)}`,
            ]
          : ["Home evaluation: no automated estimate available."],
        context: {
          city: subject?.city || null,
          postal_code: subject?.postalCode || null,
          estimate_market: hasEstimate ? result.market : null,
          estimate_low: hasEstimate ? result.low : null,
          estimate_high: hasEstimate ? result.high : null,
        },
      }}
    />
  ) : null;

  const header = (
    <section className="border-b border-line bg-surface">
      <div className="container-page flex flex-col gap-4 py-5 sm:flex-row sm:items-end sm:justify-between sm:py-7">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-muted">
            Home evaluation report
          </p>
          <h1 className="mt-2 break-words text-[28px] font-semibold leading-[1.1] tracking-[-0.03em] text-ink sm:text-[36px]">
            {address || "Your home"}
          </h1>
          {meta ? <p className="mt-1 text-[13px] text-ink-muted">{meta}</p> : null}
        </div>
        <Button variant="secondary" size="sm" onClick={onRestart} className="self-start sm:self-auto">
          Evaluate another home
        </Button>
      </div>
    </section>
  );

  const advisor = <AdvisorPanel onRequest={() => setEnquiryOpen(true)} />;

  // A zero market value means every fallback (sold, proxy, active, trend) failed.
  if (!hasEstimate) {
    return (
      <>
        {enquiry}
        {header}
        <section className="bg-surface-alt py-8 sm:py-12">
          <div className="container-page grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
            <div className="rounded-surface border border-line-strong bg-surface p-6 sm:p-8">
              <h2 className="text-h3 text-ink">We can&rsquo;t estimate this home yet</h2>
              <p className="mt-2 max-w-xl text-small text-ink-muted">{friendlyEstimateMessage(result.message)}</p>
              <Button variant="secondary" onClick={onRestart} className="mt-5">
                Try another address
              </Button>
            </div>
            {advisor}
          </div>
        </section>
      </>
    );
  }

  // The yearly change leads: it compares like months, where 30 and 90 days
  // mostly reflect which homes happened to sell.
  const yearly = result.valuation?.marketMovementPct ?? (result.trendPct12m || null);
  const trendPct = yearly ?? (result.trendPct90d || result.trendPct30d);
  const trendLabel =
    yearly !== null ? "12-month sold trend" : result.trendPct90d !== 0 ? "90-day sold trend" : "30-day trend";
  const hasTrendChart =
    result.trendSeries.filter((point) => point.medianSoldPrice != null && point.month).length >= 2;

  return (
    <>
      {enquiry}
      {header}
      <div className="bg-surface-alt py-6 sm:py-8 lg:py-10">
        <div className="container-page grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-6">
            <ValueSummary result={result} trendPct={trendPct} trendLabel={trendLabel} />

            <div className="lg:hidden">{advisor}</div>

            {soldLocked ? (
              <ReportSection title="Local sold trend">
                <SoldLockedEmptyState
                  className="!border-0 !px-0 !py-6 !shadow-none"
                  title="Sign in to view local sold trends"
                  description="Median sold prices for similar homes nearby are available with a free account."
                />
              </ReportSection>
            ) : hasTrendChart ? (
              <ReportSection
                title="Local sold trend"
                description="Median sold price for similar homes nearby, month by month."
              >
                <SoldTrendChart points={result.trendSeries} trendPct={trendPct} trendLabel={trendLabel} />
              </ReportSection>
            ) : null}

            <AvmReport result={result} subjectListingKey={subject?.listingKey ?? null} />

            <p className="text-caption leading-relaxed text-ink-muted">
              This automated estimate is based on recent completed sales nearby, adjusted to today&rsquo;s
              market and to your home&rsquo;s features, and on your home&rsquo;s own sale history where
              reliable. It is not a formal appraisal or an offer
              to purchase. Data is provided for consumers&rsquo; personal, non-commercial use.
            </p>
          </div>

          <aside className="hidden lg:sticky lg:top-28 lg:block">{advisor}</aside>
        </div>
      </div>
    </>
  );
}

/** Report headline: the estimate, where it sits in the range, and the key figures. */
function ValueSummary({
  result,
  trendPct,
  trendLabel,
}: {
  result: ValuationResult;
  trendPct: number;
  trendLabel: string;
}) {
  const span = result.high - result.low;
  const position = span > 0 ? Math.min(100, Math.max(0, ((result.market - result.low) / span) * 100)) : 50;

  const figures: Array<{ label: string; value: ReactNode; note?: string }> = [
    {
      label: "Confidence",
      value: (
        <span className="flex items-center gap-2">
          <ConfidenceMeter stars={result.confidenceStars} />
          <span className="capitalize">{confidenceLabel(result)}</span>
        </span>
      ),
      note: confidenceHint(result),
    },
  ];
  if (result.quickSaleLow > 0 || result.quickSaleHigh > 0) {
    figures.push({
      label: "Faster-sale price",
      value: `${formatPrice(result.quickSaleLow)} – ${formatPrice(result.quickSaleHigh)}`,
      note: "A quicker close usually means pricing toward the low end.",
    });
  }
  if (trendPct !== 0) {
    figures.push({
      label: trendLabel.charAt(0).toUpperCase() + trendLabel.slice(1),
      value: (
        <span className={trendPct > 0 ? "text-positive" : "text-negative"}>{formatPercent(trendPct)}</span>
      ),
      note: "Change in the median sold price of similar homes nearby.",
    });
  }
  if (result.valuationDate) {
    figures.push({ label: "Valuation date", value: formatDate(result.valuationDate) });
  }

  const notes = [
    result.beta ? "This estimate comes from a model still in beta." : null,
  ].filter(Boolean) as string[];

  return (
    <section aria-labelledby="val-summary-title" className="overflow-hidden rounded-surface border border-line-strong bg-surface">
      <div className="grid gap-6 px-5 py-6 sm:px-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:items-end md:gap-10 lg:px-8 lg:py-8">
        <div>
          <h2 id="val-summary-title" className="text-small font-medium text-ink-muted">
            Estimated market value
          </h2>
          <p className="mt-2 text-[2.25rem] font-semibold leading-none tracking-tight text-ink tabular-nums sm:text-[2.75rem]">
            {formatPrice(result.market)}
          </p>
        </div>

        <div aria-label={`Likely range ${formatPrice(result.low)} to ${formatPrice(result.high)}`} role="group">
          <p className="text-caption font-medium text-ink-muted">Likely selling range</p>
          <div className="relative mt-3 h-1.5 rounded-full bg-navy/15">
            <span
              className="absolute -top-1.5 h-[18px] w-0.5 -translate-x-1/2 rounded-full bg-navy"
              style={{ left: `${position}%` }}
              aria-hidden="true"
            />
          </div>
          <div className="mt-2 flex justify-between gap-3 text-small font-semibold tabular-nums text-ink">
            <span>{formatPrice(result.low)}</span>
            <span>{formatPrice(result.high)}</span>
          </div>
        </div>
      </div>

      <dl
        className="grid grid-cols-1 gap-px border-t border-line bg-line sm:grid-cols-2 lg:grid-cols-[repeat(var(--figures),minmax(0,1fr))]"
        style={{ "--figures": figures.length } as React.CSSProperties}
      >
        {figures.map((figure, index) => (
          <div
            key={figure.label}
            className={cn(
              "bg-surface px-5 py-4 sm:px-6",
              figures.length % 2 === 1 && index === figures.length - 1 && "sm:col-span-2 lg:col-span-1",
            )}
          >
            <dt className="text-caption text-ink-muted">{figure.label}</dt>
            <dd className="mt-1 text-small font-semibold text-ink">{figure.value}</dd>
            {figure.note ? <dd className="mt-1 text-caption text-ink-muted">{figure.note}</dd> : null}
          </div>
        ))}
      </dl>

      {notes.length > 0 ? (
        <div className="border-t border-line bg-surface-alt/60 px-5 py-3 text-caption text-ink-soft sm:px-6">
          {notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </div>
      ) : null}
    </section>
  );
}

/** Five short bars instead of stars: reads as a measure, not a review. */
function ConfidenceMeter({ stars }: { stars: number }) {
  const filled = Math.max(0, Math.min(5, Math.round(stars)));
  return (
    <span className="flex gap-0.5" role="img" aria-label={`${filled} of 5`}>
      {Array.from({ length: 5 }, (_, index) => (
        <span
          key={index}
          className={cn("h-2 w-3.5 rounded-[2px]", index < filled ? "bg-navy" : "bg-line")}
        />
      ))}
    </span>
  );
}

/** Advisor call to action: opens the sale or rent market analysis enquiry. */
function AdvisorPanel({ onRequest }: { onRequest: () => void }) {
  return (
    <div className="rounded-surface border border-line-strong bg-surface p-5 sm:p-6">
      <h2 className="text-body font-semibold text-ink">Get a Realtor&rsquo;s opinion</h2>
      <p className="mt-1.5 text-small text-ink-muted">
        An automated estimate can&rsquo;t see your upgrades or the condition of your home. A local
        Realtor can, and will give you a firmer price, or a rent range if you plan to lease.
      </p>
      <ul className="mt-4 space-y-2 text-small text-ink-soft">
        {["For selling or renting out", "Reviewed by a licensed Realtor", "Reply within one business day"].map(
          (item) => (
            <li key={item} className="flex items-center gap-2">
              <CheckIcon className="shrink-0 text-navy" />
              {item}
            </li>
          ),
        )}
      </ul>
      <Button variant="primary" block className="mt-5" onClick={onRequest}>
        Request a market analysis
      </Button>
      <p className="mt-2.5 text-center text-caption text-ink-muted">Free, with no obligation to list.</p>
    </div>
  );
}
