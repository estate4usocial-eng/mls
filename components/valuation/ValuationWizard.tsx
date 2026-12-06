"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { CallMeLeadForm } from "@/components/sell/CallMeLeadForm";
import { SoldLockedEmptyState } from "@/components/sold/SoldLockedOverlay";
import { Button, LinkButton } from "@/components/ui/Button";
import { AvmReport } from "@/components/valuation/AvmReport";
import { SoldTrendChart } from "@/components/valuation/SoldTrendChart";
import { Input, NumericInput } from "@/components/ui/Field";
import { Badge, Eyebrow } from "@/components/ui/Badge";
import { formatPrice, formatPercent } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import { AUTOCOMPLETE_MIN_CHARS } from "@/lib/api/valuation";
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

const HERO_IMAGE = "/images/home/modern-toronto-residence.png";

function parseRequiredNumber(
  raw: FormDataEntryValue | null,
  label: string,
  max: number,
): { value: number | null; error?: string } {
  const text = String(raw ?? "").trim();
  if (!text) return { value: null, error: `Enter ${label}.` };
  const parsed = Number(text);
  if (!Number.isFinite(parsed)) return { value: null, error: `Enter a valid ${label}.` };
  if (parsed < 0) return { value: null, error: `${label} can't be negative.` };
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
  const [result, setResult] = useState<ValuationResult | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const lookup = useValuationLookup();
  const estimate = useValuationEstimate();
  const busy = lookup.isPending || estimate.isPending;

  function handleSelectAddress(suggestion: AddressSuggestion) {
    estimate.reset();
    setResult(null);
    setFieldErrors({});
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
    const beds = parseRequiredNumber(data.get("beds"), "bedrooms", 20);
    const baths = parseRequiredNumber(data.get("baths"), "bathrooms", 20);
    const livingArea = parseRequiredNumber(data.get("livingArea"), "interior area", 100_000);
    const parking = parseRequiredNumber(data.get("parking"), "parking", 20);

    if (beds.error) nextErrors.beds = beds.error;
    if (baths.error) nextErrors.baths = baths.error;
    if (livingArea.error) nextErrors.livingArea = livingArea.error;
    if (parking.error) nextErrors.parking = parking.error;

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      toastFormErrors(nextErrors);
      if (nextErrors.address) document.getElementById("val-address")?.focus();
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

    lookup.reset();
    estimate.mutate(
      {
        listingKey: subject.listingKey,
        address: subject.address,
        latitude: subject.latitude,
        longitude: subject.longitude,
        postalCode: subject.postalCode,
        city: subject.city,
        propertySubType: subject.propertySubType,
        bedroomsTotal: beds.value,
        bathroomsTotal: baths.value,
        livingArea: livingArea.value,
        parkingTotal: parking.value,
      },
      {
        onSuccess: (estimated) => {
          setResult(estimated);
          toast.success("Estimate ready.");
        },
        onError: () => {
          toast.error("We couldn't produce an estimate right now.");
        },
      },
    );
  }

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
      <section className="bg-surface-alt py-10 sm:py-14">
        <div className="container-page">
          <ResultCard
            result={result}
            subject={subject}
            onRestart={() => {
              setResult(null);
              setSubject(null);
              setFieldErrors({});
            }}
          />
        </div>
      </section>
    );
  }

  return (
    <>
      <section className="border-b border-line bg-surface-alt">
        <div className="container-page flex items-center justify-between gap-6 py-5 sm:py-6">
          <div className="min-w-0 max-w-xl">
            <Eyebrow>Home evaluation</Eyebrow>
            <h1 className="mt-1.5 text-h1 text-ink">
              What is your home worth <span className="text-navy">today?</span>
            </h1>
            <p className="mt-1.5 text-small text-ink-muted">
              Instant estimate from comparable sales and local market data across the GTA.
            </p>
          </div>

          <div className="relative hidden h-24 w-40 shrink-0 overflow-hidden rounded-control border border-line sm:block lg:h-28 lg:w-48">
            <Image
              src={HERO_IMAGE}
              alt="Modern Toronto residence"
              fill
              priority
              sizes="192px"
              className="object-cover object-center"
            />
          </div>
        </div>
      </section>

      <section className="bg-surface pb-10 pt-5 sm:pb-12 sm:pt-6">
        <div className="container-page">
        <form
          noValidate
          onSubmit={handleEstimate}
          className="rounded-surface border border-line bg-surface shadow-card"
        >
          <div className="rounded-t-surface border-b border-line bg-surface-alt px-4 py-3 sm:px-5">
            <h2 className="text-small font-semibold text-ink">Property details</h2>
            <p className="mt-0.5 text-caption text-ink-muted">
              Select an address, confirm a few attributes, then get your estimate.
            </p>
          </div>

          <div className="relative z-20 space-y-5 px-4 py-4 sm:px-5 sm:py-5">
            <AddressStep
              onSelect={handleSelectAddress}
              onClear={clearSubject}
              busy={busy}
              selected={subject}
              error={fieldErrors.address}
            />

            <div
              className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-4"
              key={subject?.listingKey ?? "empty"}
            >

              <SpecField label="Bedrooms" htmlFor="val-beds" required error={fieldErrors.beds} icon={<BedIcon />}>
                <NumericInput
                  id="val-beds"
                  name="beds"
                  size="sm"
                  min={0}
                  max={20}
                  required
                  placeholder="Beds"
                  defaultValue={subject?.bedroomsTotal ?? ""}
                  disabled={!subject || busy}
                  aria-invalid={fieldErrors.beds ? true : undefined}
                  className="!pl-9"
                />
              </SpecField>

              <SpecField label="Bathrooms" htmlFor="val-baths" required error={fieldErrors.baths} icon={<BathIcon />}>
                <NumericInput
                  id="val-baths"
                  name="baths"
                  size="sm"
                  min={0}
                  max={20}
                  required
                  placeholder="Baths"
                  defaultValue={subject?.bathroomsTotal ?? ""}
                  disabled={!subject || busy}
                  aria-invalid={fieldErrors.baths ? true : undefined}
                  className="!pl-9"
                />
              </SpecField>

              <SpecField
                label="Area (sq ft)"
                htmlFor="val-area"
                required
                error={fieldErrors.livingArea}
                icon={<AreaIcon />}
              >
                <NumericInput
                  id="val-area"
                  name="livingArea"
                  size="sm"
                  min={0}
                  max={100000}
                  required
                  placeholder="Enter area"
                  defaultValue={subject?.livingArea ?? ""}
                  disabled={!subject || busy}
                  aria-invalid={fieldErrors.livingArea ? true : undefined}
                  className="!pl-9"
                />
              </SpecField>

              <SpecField label="Parking" htmlFor="val-parking" required error={fieldErrors.parking} icon={<CarIcon />}>
                <NumericInput
                  id="val-parking"
                  name="parking"
                  size="sm"
                  min={0}
                  max={20}
                  required
                  placeholder="Spaces"
                  defaultValue={subject?.parkingTotal ?? ""}
                  disabled={!subject || busy}
                  aria-invalid={fieldErrors.parking ? true : undefined}
                  className="!pl-9"
                />
              </SpecField>
            </div>
          </div>

          <div className="relative z-0 flex flex-col gap-3 rounded-b-surface border-t border-line bg-surface-alt px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <p className="flex items-center gap-2 text-caption text-ink-muted">
              <ShieldIcon className="shrink-0 text-navy" />
              Your information is secure and never shared with buyers.
            </p>
            <Button type="submit" variant="primary" size="sm" className="min-w-40" loading={busy}>
              Get my estimate
              <ArrowIcon />
            </Button>
          </div>
        </form>
        </div>
      </section>
    </>
  );
}

/** Address search with a debounced, keyboard-navigable suggestion list. */
function AddressStep({
  onSelect,
  onClear,
  busy,
  selected,
  error,
}: {
  onSelect: (suggestion: AddressSuggestion) => void;
  onClear: () => void;
  busy: boolean;
  selected: ValuationSubject | null;
  error?: string;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const listId = useId();
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedLabel = selected
    ? [selected.address, selected.city, selected.postalCode].filter(Boolean).join(", ")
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

  let status = "Choose an address from the suggestions — typed addresses are not accepted.";
  let statusTone: "muted" | "subtle" | "negative" = "subtle";
  if (error) {
    status = error;
    statusTone = "negative";
  } else if (busy) {
    status = "Looking up property details…";
    statusTone = "muted";
  } else if (selectedLabel) {
    status = `Selected: ${selectedLabel}`;
    statusTone = "muted";
  } else if (loading) {
    status = "Searching…";
    statusTone = "muted";
  } else if (query.trim().length > 0 && query.trim().length < AUTOCOMPLETE_MIN_CHARS) {
    status = `Keep typing — suggestions appear after ${AUTOCOMPLETE_MIN_CHARS} characters.`;
    statusTone = "subtle";
  } else if (
    !loading &&
    query.trim().length >= AUTOCOMPLETE_MIN_CHARS &&
    suggestions.length === 0
  ) {
    status = "No matching address found. Choose a home from the MLS® catalogue.";
    statusTone = "muted";
  }

  return (
    <div className="relative" ref={containerRef}>
      <label htmlFor="val-address" className="text-small font-semibold text-ink">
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
            if (selected) onClear();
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
              <li key={`${suggestion.listingKey}-${index}`} role="none">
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
          statusTone === "subtle" && "text-ink-subtle",
        )}
      >
        {status}
      </p>
    </div>
  );
}

function SpecField({
  label,
  htmlFor,
  required,
  error,
  icon,
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  error?: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={htmlFor} className="block text-caption font-semibold text-ink">
        {label}
        {required && (
          <span className="ml-0.5 text-negative" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-ink-muted">
          {icon}
        </span>
        {children}
      </div>
      {/* Fixed-height error slot so invalid states don't shift the grid. */}
      <p
        className={cn("h-4 text-caption", error ? "text-negative" : "invisible")}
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

function BedIcon() {
  return (
    <svg {...iconProps()}>
      <path
        d="M3 11h18v7H3v-7Zm2-4h6a2 2 0 0 1 2 2v2H5V7Zm10 0h4v4h-4V7ZM3 18h18"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function BathIcon() {
  return (
    <svg {...iconProps()}>
      <path
        d="M5 12h14v3a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4v-3Zm2-5.5A2.5 2.5 0 0 1 9.5 4H11v3"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function AreaIcon() {
  return (
    <svg {...iconProps()}>
      <path
        d="M4 9V4h5M20 15v5h-5M20 9V4h-5M4 15v5h5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CarIcon() {
  return (
    <svg {...iconProps()}>
      <path
        d="M4 14h16l-1.5-5.5A2 2 0 0 0 16.6 7H7.4a2 2 0 0 0-1.9 1.5L4 14Zm0 0v3m16-3v3M7.5 17.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm9 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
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

function listHrefFromSubject(subject: ValuationSubject | null): string {
  const params = new URLSearchParams({ purpose: "sale" });
  if (subject?.address) params.set("address", subject.address);
  if (subject?.city) params.set("city", subject.city);
  if (subject?.postalCode) params.set("postal", subject.postalCode);
  return `/sell/list?${params.toString()}`;
}

function NextStepsPanel({
  listHref,
  showAdvisor,
  onShowAdvisor,
  onHideAdvisor,
  address,
  subject,
  result,
  recovery = false,
}: {
  listHref: string;
  showAdvisor: boolean;
  onShowAdvisor: () => void;
  onHideAdvisor: () => void;
  address: string;
  subject: ValuationSubject | null;
  result: ValuationResult;
  /** Estimate failed — lead with advisor review. */
  recovery?: boolean;
}) {
  if (showAdvisor) {
    return (
      <div className="rounded-surface border border-line bg-surface p-6 md:p-8">
        <CallMeLeadForm
          bare
          intent="sell_valuation"
          sourcePage="/home-evaluation"
          headline="Request a free advisor review"
          blurb="An advisor will review nearby solds and follow up with a firmer number within one business day."
          submitLabel="Request advisor review"
          messageLines={[
            "Home evaluation — advisor review request.",
            address ? `Property: ${address}` : null,
            result.market > 0 ? `Estimate mid: ${formatPrice(result.market)}` : null,
            result.market > 0
              ? `Estimate range: ${formatPrice(result.low)} – ${formatPrice(result.high)}`
              : null,
          ].filter(Boolean) as string[]}
          metadata={{
            property_context: {
              address: address || null,
              city: subject?.city || null,
              postal_code: subject?.postalCode || null,
              estimate_market: result.market > 0 ? result.market : null,
              estimate_low: result.market > 0 ? result.low : null,
              estimate_high: result.market > 0 ? result.high : null,
            },
          }}
          onCancel={onHideAdvisor}
        />
      </div>
    );
  }

  return (
    <div className="rounded-surface border border-line bg-surface p-6 md:p-8">
      <h3 className="text-h3 text-ink">{recovery ? "Get help from an advisor" : "Next steps"}</h3>
      <p className="mt-1.5 max-w-xl text-small text-ink-muted">
        {recovery
          ? "An advisor can still review this property and call you with a professional opinion."
          : "Ready to list, or want an advisor to review this estimate with you?"}
      </p>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        {recovery ? (
          <>
            <Button variant="primary" onClick={onShowAdvisor}>
              Request a free advisor review
            </Button>
            <LinkButton href={listHref} variant="secondary">
              Start a listing anyway
            </LinkButton>
          </>
        ) : (
          <>
            <LinkButton href={listHref} variant="primary">
              Ready to sell? Start listing
            </LinkButton>
            <Button variant="secondary" onClick={onShowAdvisor}>
              Request a free advisor review
            </Button>
          </>
        )}
      </div>
    </div>
  );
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
  const [showAdvisor, setShowAdvisor] = useState(false);
  const soldLocked = !user || result.soldLocked;
  const address = subject?.address ?? "";
  const listHref = listHrefFromSubject(subject);

  const nextSteps = (recovery = false) => (
    <NextStepsPanel
      listHref={listHref}
      showAdvisor={showAdvisor}
      onShowAdvisor={() => setShowAdvisor(true)}
      onHideAdvisor={() => setShowAdvisor(false)}
      address={address}
      subject={subject}
      result={result}
      recovery={recovery}
    />
  );

  // A zero market value means every fallback (sold, proxy, active, trend) failed.
  if (result.market <= 0) {
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="rounded-surface border border-line bg-surface p-6 md:p-8">
          <h2 className="text-h2 text-ink">We can&rsquo;t estimate this home yet</h2>
          <p className="mt-2 text-small text-ink-muted">
            {friendlyEstimateMessage(result.message)}
          </p>
          <div className="mt-5">
            <Button variant="secondary" onClick={onRestart}>
              Try another address
            </Button>
          </div>
        </div>
        {nextSteps(true)}
      </div>
    );
  }

  const trendPct =
    result.trendPct90d !== 0
      ? result.trendPct90d
      : result.trendPct12m !== 0
        ? result.trendPct12m
        : result.trendPct30d;
  const trendLabel =
    result.trendPct90d !== 0
      ? "90-day sold trend"
      : result.trendPct12m !== 0
        ? "12-month sold trend"
        : "30-day trend";
  return (
    <div className="space-y-8">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <div className="rounded-surface border border-line bg-surface p-6 shadow-card sm:p-8 lg:p-10">
          <Eyebrow>Estimated value</Eyebrow>
          <p className="mt-4 text-display text-ink sm:text-[3.25rem] sm:leading-none">
            {formatPrice(result.market)}
          </p>
          <p className="mt-3 text-body text-ink-muted">
            Likely range {formatPrice(result.low)} – {formatPrice(result.high)}
          </p>
          <p className="mt-2 text-small text-ink-subtle">{address}</p>

          {result.ai.used && result.ai.suggested != null && (
            <p className="mt-4 max-w-2xl text-small text-ink-soft">
              AI suggested {formatPrice(result.ai.suggested)}
              {result.ai.rationale ? ` — ${result.ai.rationale}` : ""}
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-2">
            {result.beta && <Badge tone="warm">Beta model</Badge>}
            {result.sparse && <Badge tone="negative">Low confidence</Badge>}
            {result.confidence && !result.sparse && (
              <Badge tone="positive">{result.confidence} confidence</Badge>
            )}
            {result.ai.used && <Badge tone="neutral">Hybrid estimate + AI</Badge>}
            {trendPct !== 0 && (
              <Badge tone="neutral">
                {trendLabel} {formatPercent(trendPct)}
              </Badge>
            )}
          </div>

          {result.sparse && (
            <p className="mt-5 rounded-control bg-surface-alt px-4 py-3 text-caption text-ink-muted">
              Fewer than five comparable sales were found nearby, so treat this
              range as indicative only. An advisor can give you a firmer number.
            </p>
          )}
        </div>

        {soldLocked ? (
          <SoldLockedEmptyState
            title="Sign in to view local sold trends"
            description="Median sold prices for nearby homes are available after you sign in."
          />
        ) : (
          result.trendSeries.filter((point) => point.medianSoldPrice != null && point.month)
            .length >= 2 && (
            <div className="rounded-surface border border-line bg-surface p-6 shadow-card sm:p-8">
              <h3 className="text-h3 text-ink">Local sold trend</h3>
              <p className="mt-1 text-caption text-ink-muted">
                Median sold price for similar homes nearby. Use the chart to see how
                that median moved month by month.
              </p>
              <SoldTrendChart
                points={result.trendSeries}
                trendPct={trendPct}
                trendLabel={trendLabel}
              />
            </div>
          )
        )}
      </div>

      {nextSteps()}

      <AvmReport result={result} subjectListingKey={subject?.listingKey ?? null} />

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
        <p className="max-w-3xl text-caption text-ink-subtle">
          This automated estimate blends recent sold comps, local sold-market
          trends, and AI adjustments. It is not a formal appraisal or an offer
          to purchase.
        </p>
        <Button variant="secondary" onClick={onRestart}>
          Evaluate another home
        </Button>
      </div>
    </div>
  );
}
