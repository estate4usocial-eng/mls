"use client";

import { useId, useState, type ComponentPropsWithoutRef } from "react";
import { TelInput, type ControlSize } from "@/components/ui/Field";
import {
  DIAL_COUNTRIES,
  PHONE_COUNTRIES,
  PHONE_COUNTRIES_NOTE,
  joinPhone,
  phoneCountryError,
  splitPhone,
} from "@/lib/utils/phone";
import { cn } from "@/lib/utils/cn";

/**
 * Phone field with a country code picker (Canada first) and the number.
 * Canadian and US numbers only, site-wide: the picker offers CA and US, and a
 * note under the field says so. A stored number from elsewhere still loads
 * (its country stays in the list) and the note turns into an error.
 *
 * The value it reports is ONE string: E.164 (`+14165550123`) once the number is
 * complete, `"+91 98765"` style while it is still being typed, or `""` when
 * empty. Existing values in any shape load correctly: a leading `+code` picks
 * the country; a bare number stays under Canada.
 *
 * Works controlled (`value` + `onValueChange`) or uncontrolled (`defaultValue`
 * + `name`, read with FormData through a hidden input).
 */
export function PhoneInput({
  id,
  name,
  value,
  defaultValue,
  onValueChange,
  onBlur,
  size = "md",
  required,
  disabled,
  autoFocus,
  placeholder = "416 555 0123",
  className,
  countries = PHONE_COUNTRIES,
  showNote = true,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  onBlur?: () => void;
  size?: ControlSize;
  required?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  placeholder?: string;
  className?: string;
  /** Country codes the picker offers. Canada and the US by default. */
  countries?: string[];
  /** Show the "Canadian and US numbers only" note under the field. */
  showNote?: boolean;
} & Pick<ComponentPropsWithoutRef<"input">, "aria-invalid" | "aria-describedby">) {
  const fallbackId = useId();
  const inputId = id ?? fallbackId;
  const initial = splitPhone(value ?? defaultValue ?? "");
  const [country, setCountry] = useState(initial.country);
  const [national, setNational] = useState(initial.national);
  // What we last reported, so a parent echoing it back doesn't reset typing.
  const [emitted, setEmitted] = useState(value ?? defaultValue ?? "");
  const [seen, setSeen] = useState(value);

  // A parent that changes the value itself (form reset, profile load) wins.
  if (value !== undefined && value !== seen) {
    setSeen(value);
    if (value !== emitted) {
      const next = splitPhone(value);
      setCountry(next.country);
      setNational(next.national);
      setEmitted(value);
    }
  }

  const dial = DIAL_COUNTRIES.find((c) => c.code === country)?.dial ?? "+1";
  const combined = joinPhone(dial, national);

  function report(nextCountry: string, nextNational: string) {
    const nextDial = DIAL_COUNTRIES.find((c) => c.code === nextCountry)?.dial ?? "+1";
    const next = joinPhone(nextDial, nextNational);
    setEmitted(next);
    onValueChange?.(next);
  }

  const selectHeight = size === "sm" ? "h-9" : "h-11";
  // A stored number from another country keeps its code visible.
  const options = DIAL_COUNTRIES.filter((c) => countries.includes(c.code) || c.code === country);
  // When the form already shows an error for this field, it says it; don't repeat it here.
  const parentError = ariaInvalid === true || ariaInvalid === "true";
  const countryError = parentError ? null : phoneCountryError(combined);
  const showHelp = !parentError && (countryError !== null || showNote);
  const noteId = `${inputId}-note`;
  const describedBy = [ariaDescribedBy, showHelp ? noteId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("min-w-0", className)}>
      <div className="flex min-w-0 gap-2">
        <label className="sr-only" htmlFor={`${inputId}-country`}>
          Country code
        </label>
        <div className="relative shrink-0">
          <select
            id={`${inputId}-country`}
            value={country}
            disabled={disabled}
            onChange={(event) => {
              setCountry(event.target.value);
              report(event.target.value, national);
            }}
            className={cn(
              "w-[6.75rem] cursor-pointer appearance-none rounded-control border border-line bg-surface pl-3 pr-7 font-sans text-control font-normal text-ink transition-colors",
              "hover:border-ink-subtle focus-visible:border-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/15 disabled:opacity-60",
              ariaInvalid && "border-danger",
              selectHeight,
            )}
          >
            {options.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} {c.dial}
              </option>
            ))}
          </select>
          <svg
            className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted"
            width="12"
            height="12"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
          >
            <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <TelInput
          id={inputId}
          size={size}
          value={national}
          disabled={disabled}
          required={required}
          autoFocus={autoFocus}
          autoComplete="tel-national"
          placeholder={placeholder}
          maxLength={20}
          aria-invalid={ariaInvalid || (countryError ? true : undefined)}
          aria-describedby={describedBy}
          onChange={(event) => {
            const raw = event.target.value;
            // Someone pasting "+44 7911 123456" picks the country for them.
            if (raw.trim().startsWith("+")) {
              const parsed = splitPhone(raw);
              setCountry(parsed.country);
              setNational(parsed.national);
              report(parsed.country, parsed.national);
              return;
            }
            setNational(raw);
            report(country, raw);
          }}
          onBlur={onBlur}
          className="min-w-0 flex-1"
        />
        {name ? <input type="hidden" name={name} value={combined} /> : null}
      </div>
      {!showHelp ? null : countryError ? (
        <p id={noteId} className="mt-1 text-caption text-danger">
          {countryError}
        </p>
      ) : (
        <p id={noteId} className="mt-1 text-caption text-ink-muted">
          {PHONE_COUNTRIES_NOTE}
        </p>
      )}
    </div>
  );
}
