"use client";

import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Field, PasswordInput } from "@/components/ui/Field";
import { changePasswordRequest } from "@/lib/queries/auth";
import { HttpError } from "@/lib/queries/fetcher";
import {
  PASSWORD_MIN_LENGTH,
  validateNewPassword,
  validatePasswordPresence,
} from "@/lib/utils/validation";

type FieldName = "currentPassword" | "newPassword" | "confirmPassword";
type Errors = Partial<Record<FieldName, string>>;

/**
 * Signed-in password change (backend `password/change/`).
 *
 * Asks for the current password, so an open session on a shared computer
 * cannot be used to take the account over. Google / Facebook accounts that
 * never had a password get "Set a password" instead, without that field.
 */
export function ChangePasswordSection() {
  const { user, refresh } = useAuth();
  const hasPassword = user?.hasPassword ?? true;

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const change = useMutation({
    mutationFn: changePasswordRequest,
    onSuccess: async (data) => {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setErrors({});
      setFormError(null);
      setNotice(data.detail ?? "Your password has been changed.");
      // A social account now has a password: the form should ask for it next time.
      if (!hasPassword) await refresh();
    },
    onError: (error) => {
      setNotice(null);
      if (error instanceof HttpError && Object.keys(error.fieldErrors).length > 0) {
        setErrors(error.fieldErrors as Errors);
        setFormError(null);
        return;
      }
      setFormError(error instanceof HttpError ? error.message : "Could not change your password.");
    },
  });

  if (!user) return null;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const next: Errors = {
      currentPassword: hasPassword ? validatePasswordPresence(currentPassword) ?? undefined : undefined,
      newPassword:
        validateNewPassword(newPassword, { email: user?.email, name: user?.name }) ?? undefined,
      confirmPassword:
        confirmPassword !== newPassword ? "The passwords don't match." : undefined,
    };
    if (!next.newPassword && hasPassword && newPassword === currentPassword) {
      next.newPassword = "Choose a password different from your current one.";
    }
    setErrors(next);
    if (next.currentPassword || next.newPassword || next.confirmPassword) return;

    setNotice(null);
    setFormError(null);
    change.mutate(hasPassword ? { currentPassword, newPassword } : { newPassword });
  }

  const clear = (field: FieldName) =>
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));

  return (
    <section className="rounded-surface border border-line bg-surface p-5 sm:p-6">
      <h2 className="text-h3 text-ink">{hasPassword ? "Change password" : "Set a password"}</h2>
      <p className="mt-1 text-caption text-ink-muted">
        {hasPassword
          ? "Enter your current password, then choose a new one."
          : "You signed up with Google or Facebook. Set a password to also sign in with your email."}
      </p>

      <form onSubmit={handleSubmit} className="mt-5 max-w-lg space-y-4" noValidate>
        {hasPassword && (
          <Field
            label="Current password"
            htmlFor="account-current-password"
            required
            error={errors.currentPassword}
          >
            <PasswordInput
              id="account-current-password"
              name="current-password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => {
                setCurrentPassword(event.target.value);
                clear("currentPassword");
              }}
              aria-invalid={errors.currentPassword ? true : undefined}
            />
          </Field>
        )}

        <Field
          label="New password"
          htmlFor="account-new-password"
          required
          hint={errors.newPassword ? undefined : `At least ${PASSWORD_MIN_LENGTH} characters.`}
          error={errors.newPassword}
        >
          <PasswordInput
            id="account-new-password"
            name="new-password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(event) => {
              setNewPassword(event.target.value);
              clear("newPassword");
            }}
            aria-invalid={errors.newPassword ? true : undefined}
          />
        </Field>

        <Field
          label="Confirm new password"
          htmlFor="account-confirm-password"
          required
          error={errors.confirmPassword}
        >
          <PasswordInput
            id="account-confirm-password"
            name="confirm-password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              clear("confirmPassword");
            }}
            aria-invalid={errors.confirmPassword ? true : undefined}
          />
        </Field>

        {formError && (
          <p role="alert" className="text-caption text-negative">
            {formError}
          </p>
        )}
        {notice && (
          <p role="status" className="text-caption text-positive">
            {notice}
          </p>
        )}

        <Button
          type="submit"
          variant="primary"
          loading={change.isPending}
          disabled={change.isPending || !newPassword}
        >
          {hasPassword ? "Change password" : "Set password"}
        </Button>
      </form>
    </section>
  );
}
