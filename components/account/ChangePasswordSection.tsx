"use client";

import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Field, PasswordInput } from "@/components/ui/Field";
import {
  FormStatus,
  SettingsBody,
  SettingsFooter,
  SettingsSection,
} from "@/components/account/SettingsSection";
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
    <SettingsSection
      id="password"
      title={hasPassword ? "Password" : "Set a password"}
      description={
        hasPassword
          ? "Change the password you use to sign in with your email."
          : "You signed up with Google or Facebook. Add a password to also sign in with your email."
      }
    >
      <form onSubmit={handleSubmit} noValidate>
        <SettingsBody className="space-y-5">
          {hasPassword && (
            <Field
              label="Current password"
              htmlFor="account-current-password"
              required
              error={errors.currentPassword}
              className="sm:max-w-[calc(50%-0.625rem)]"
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

          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              label="New password"
              htmlFor="account-new-password"
              required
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
          </div>
        </SettingsBody>

        <SettingsFooter
          status={
            <FormStatus
              error={formError}
              notice={notice}
              fallback={`Use at least ${PASSWORD_MIN_LENGTH} characters.`}
            />
          }
        >
          <Button
            type="submit"
            variant="primary"
            size="sm"
            className="px-4 text-small"
            loading={change.isPending}
            disabled={change.isPending || !newPassword}
          >
            {hasPassword ? "Update password" : "Set password"}
          </Button>
        </SettingsFooter>
      </form>
    </SettingsSection>
  );
}
