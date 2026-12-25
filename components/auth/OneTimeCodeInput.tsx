"use client";

import { forwardRef } from "react";
import { Input } from "@/components/ui/Field";
import { formatBackupCodeInput, sanitizeTotpInput } from "@/lib/auth/mfa";
import { cn } from "@/lib/utils/cn";

/**
 * The code field for two-step verification: a 6-digit authenticator code, or
 * (`kind="backup"`) a one-time backup code in `xxxx-xxxx` form. What is typed or
 * pasted is cleaned as it arrives (spaces, dashes and labels dropped), so the
 * parent always holds a well-formed value.
 *
 * `autoComplete="one-time-code"` lets phones offer the code; `inputMode`
 * raises the numeric keypad for the 6-digit code.
 */
export const OneTimeCodeInput = forwardRef<
  HTMLInputElement,
  {
    id: string;
    value: string;
    onValueChange: (value: string) => void;
    kind?: "totp" | "backup";
    disabled?: boolean;
    invalid?: boolean;
    describedBy?: string;
    autoFocus?: boolean;
    className?: string;
  }
>(function OneTimeCodeInput(
  { id, value, onValueChange, kind = "totp", disabled, invalid, describedBy, autoFocus, className },
  ref,
) {
  const totp = kind === "totp";
  return (
    <Input
      ref={ref}
      id={id}
      name={totp ? "otp" : "backup-code"}
      type="text"
      inputMode={totp ? "numeric" : "text"}
      autoComplete={totp ? "one-time-code" : "off"}
      autoCapitalize="off"
      autoCorrect="off"
      spellCheck={false}
      pattern={totp ? "[0-9]{6}" : "[a-z0-9]{4}-[a-z0-9]{4}"}
      maxLength={totp ? 6 : 9}
      placeholder={totp ? "123456" : "abcd-1234"}
      value={value}
      disabled={disabled}
      onChange={(event) => onValueChange(totp ? sanitizeTotpInput(event.target.value) : formatBackupCodeInput(event.target.value))}
      aria-invalid={invalid ? true : undefined}
      aria-describedby={describedBy}
      data-autofocus={autoFocus ? true : undefined}
      className={cn("text-center font-mono text-[1.25rem] tracking-[0.35em] placeholder:tracking-[0.35em]", className)}
    />
  );
});
