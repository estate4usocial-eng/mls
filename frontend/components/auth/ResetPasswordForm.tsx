"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Check } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Field, PasswordInput } from "@/components/ui/Field";
import { useAuth } from "@/components/providers/AuthProvider";
import { resetPasswordRequest } from "@/lib/queries/auth";
import { HttpError, NETWORK_ERROR_STATUS } from "@/lib/queries/fetcher";
import { PASSWORD_MIN_LENGTH, validateNewPassword } from "@/lib/utils/validation";
import { cn } from "@/lib/utils/cn";

type Outcome = { kind: "done"; message: string } | { kind: "expired"; message: string } | null;

/**
 * New password + confirm, for the link in the "Forgot password?" email.
 * A dead link (expired, used, or replaced by a newer email) points back to
 * "Forgot password?" so the user can get a fresh one.
 */
export function ResetPasswordForm({ token }: { token: string }) {
  const { openAuth } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome>(
    token ? null : { kind: "expired", message: "This reset link is incomplete. Please request a new one." },
  );
  const reset = useMutation({ mutationFn: resetPasswordRequest });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found: { password?: string; confirm?: string } = {};
    const passwordError = validateNewPassword(password);
    if (passwordError) found.password = passwordError;
    else if (confirm !== password) found.confirm = "The passwords don't match.";
    setErrors(found);
    if (found.password || found.confirm) {
      document.getElementById(found.password ? "reset-password" : "reset-confirm")?.focus();
      return;
    }

    setError(null);
    try {
      const body = await reset.mutateAsync({ token, password });
      setOutcome({ kind: "done", message: body?.detail ?? "Your password has been reset. You can now sign in." });
    } catch (caught) {
      if (caught instanceof HttpError && caught.status !== NETWORK_ERROR_STATUS) {
        if (caught.fieldErrors.password) {
          setErrors({ password: caught.fieldErrors.password });
          return;
        }
        if ((caught.payload as { expired?: boolean } | undefined)?.expired) {
          setOutcome({ kind: "expired", message: caught.message });
          return;
        }
        setError(caught.message);
        return;
      }
      setError("Network error. Please try again.");
    }
  }

  if (outcome) {
    const done = outcome.kind === "done";
    return (
      <div className="mt-8 space-y-4 text-center">
        <div
          role={done ? "status" : "alert"}
          className={
            done
              ? "rounded-control border border-positive/30 bg-positive-soft px-4 py-3"
              : "rounded-control border border-negative/30 bg-negative-soft px-4 py-3"
          }
        >
          <p className={done ? "text-small text-positive" : "text-small text-negative"}>{outcome.message}</p>
        </div>
        <Button variant="primary" block onClick={() => openAuth("login")}>
          {done ? "Sign in" : "Send a new link"}
        </Button>
        {!done && (
          <p className="text-caption text-ink-muted">
            In the sign-in window, choose &ldquo;Forgot password?&rdquo;.
          </p>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
      {error && (
        <div role="alert" className="rounded-control border border-negative/30 bg-negative-soft px-4 py-3">
          <p className="text-small text-negative">{error}</p>
        </div>
      )}
      <Field
        label="New password"
        htmlFor="reset-password"
        required
        error={errors.password}
      >
        <PasswordInput
          id="reset-password"
          name="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
          }}
          aria-invalid={errors.password ? true : undefined}
          aria-describedby={errors.password ? "reset-password-error" : undefined}
        />
      </Field>
      <Field label="Confirm new password" htmlFor="reset-confirm" required error={errors.confirm}>
        <PasswordInput
          id="reset-confirm"
          name="confirm"
          autoComplete="new-password"
          value={confirm}
          onChange={(event) => {
            setConfirm(event.target.value);
            if (errors.confirm) setErrors((prev) => ({ ...prev, confirm: undefined }));
          }}
          aria-invalid={errors.confirm ? true : undefined}
          aria-describedby={errors.confirm ? "reset-confirm-error" : undefined}
        />
      </Field>
      <ul className="grid gap-2 rounded-control bg-surface-alt px-4 py-3 sm:grid-cols-2" aria-label="Password requirements">
        <Rule met={password.length >= PASSWORD_MIN_LENGTH}>At least {PASSWORD_MIN_LENGTH} characters</Rule>
        <Rule met={/[^0-9]/.test(password)}>Not only numbers</Rule>
        <Rule met={confirm.length > 0 && confirm === password}>Passwords match</Rule>
      </ul>
      <Button type="submit" variant="primary" block loading={reset.isPending}>
        Save new password
      </Button>
      <p className="text-center text-small text-ink-muted">
        Remembered it?{" "}
        <button
          type="button"
          onClick={() => openAuth("login")}
          className="font-semibold text-navy underline underline-offset-2 hover:text-gold"
        >
          Sign in
        </button>
      </p>
    </form>
  );
}

/** One live requirement under the password fields: grey until met, then green. */
function Rule({ met, children }: { met: boolean; children: ReactNode }) {
  return (
    <li className={cn("flex items-center gap-2 text-caption", met ? "text-positive" : "text-ink-muted")}>
      <span
        className={cn(
          "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
          met ? "border-positive bg-positive text-white" : "border-line-strong bg-surface",
        )}
      >
        {met && <Check className="h-3 w-3" strokeWidth={3} aria-hidden />}
      </span>
      <span>
        {children}
        <span className="sr-only">{met ? " (met)" : " (not met yet)"}</span>
      </span>
    </li>
  );
}
