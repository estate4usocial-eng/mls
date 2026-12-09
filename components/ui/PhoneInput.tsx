"use client";

import { useId, useState, type ComponentPropsWithoutRef } from "react";
import { TelInput, type ControlSize } from "@/components/ui/Field";
import { DIAL_COUNTRIES, joinPhone, splitPhone } from "@/lib/utils/phone";
import { cn } from "@/lib/utils/cn";

/**
 * Phone field with a country code picker (Canada first) and the number.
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

  return (
    <div className={cn("flex w-full min-w-0 max-w-full gap-2", className)}>
      <label className="sr-only" htmlFor={`${inputId}-country`}>
        Country code
      </label>
      <div className="relative w-[6.75rem] max-w-[42%] shrink-0 overflow-hidden">
        <select
          id={`${inputId}-country`}
          value={country}
          disabled={disabled}
          onChange={(event) => {
            setCountry(event.target.value);
            report(event.target.value, national);
          }}
          className={cn(
            // Fixed width + max-width: iOS Safari ignores width alone and grows
            // with the selected option text, blowing out /sell/list rows.
            "box-border w-full max-w-full cursor-pointer appearance-none rounded-control border border-line bg-surface pl-2.5 pr-7 font-sans text-control font-normal text-ink transition-colors",
            "hover:border-ink-subtle focus-visible:border-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/15 disabled:opacity-60",
            ariaInvalid && "border-danger",
            selectHeight,
          )}
        >
          {DIAL_COUNTRIES.map((c) => (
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
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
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
  );
}
