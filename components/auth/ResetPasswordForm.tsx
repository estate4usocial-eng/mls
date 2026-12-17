"use client";

import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Field, PasswordInput } from "@/components/ui/Field";
import { useAuth } from "@/components/providers/AuthProvider";
import { resetPasswordRequest } from "@/lib/queries/auth";
import { HttpError, NETWORK_ERROR_STATUS } from "@/lib/queries/fetcher";
import { PASSWORD_MIN_LENGTH, validateNewPassword } from "@/lib/utils/validation";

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
      <div className="mt-6 space-y-4 text-center">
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
    <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
      {error && (
        <div role="alert" className="rounded-control border border-negative/30 bg-negative-soft px-4 py-3">
          <p className="text-small text-negative">{error}</p>
        </div>
      )}
      <Field
        label="New password"
        htmlFor="reset-password"
        required
        hint={errors.password ? undefined : `At least ${PASSWORD_MIN_LENGTH} characters.`}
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
      <Button type="submit" variant="primary" block loading={reset.isPending}>
        Save new password
      </Button>
    </form>
  );
}
