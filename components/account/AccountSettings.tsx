"use client";

import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useAuth } from "@/components/providers/AuthProvider";
import { AlertsPanel } from "@/components/watched/AlertsPanel";
import { ChangePasswordSection } from "@/components/account/ChangePasswordSection";
import { DeleteAccountSection } from "@/components/account/DeleteAccountSection";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { EmptyState, PropertyGridSkeleton } from "@/components/ui/States";
import { updateProfileRequest } from "@/lib/queries/auth";
import { useWatchedOverview } from "@/lib/queries/watched";
import { qk } from "@/lib/queries/keys";
import { HttpError } from "@/lib/queries/fetcher";
import type { AuthUser } from "@/lib/types/domain";
import { validateEmail, validateName, validatePhone } from "@/lib/utils/validation";

/**
 * Signed-in account hub: profile fields, password, and the same notification
 * preferences used on /watched?tab=alerts and the signup accordion.
 *
 * A changed email or phone is verified again before it takes effect: a new
 * email waits as `pendingEmail` until its link is opened, and a new phone is
 * saved by the SMS code flow (verify-otp/ stores it once the code checks out).
 */
export function AccountSettings() {
  const { user, openAuth, setSignedInUser, verifyPhone } = useAuth();
  const queryClient = useQueryClient();
  const overviewQuery = useWatchedOverview(Boolean(user));

  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    email?: string;
    phone?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [formNotice, setFormNotice] = useState<string | null>(null);

  // Reload the fields whenever the user changes (saved, verified, signed in),
  // adjusting state during render rather than in an effect.
  const [shownUser, setShownUser] = useState(user);
  if (user !== shownUser) {
    setShownUser(user);
    if (user) {
      setName(user.name);
      setEmail(user.email);
      setPhone(user.phone ?? "");
    }
  }

  const saveProfile = useMutation({ mutationFn: updateProfileRequest });

  function adopt(next: AuthUser | null | undefined) {
    if (!next) return;
    setSignedInUser(next);
    queryClient.setQueryData(qk.auth.me, next);
  }

  /** Text a code to the new number; the account switches to it once verified. */
  async function confirmNewPhone(nextPhone: string): Promise<string> {
    const verified = await verifyPhone(nextPhone);
    if (verified) return "Your new phone number is verified and saved.";
    setPhone(user?.phone ?? "");
    return "Your phone number was not changed. It changes once you enter the code we text to the new number.";
  }

  if (!user) {
    return (
      <EmptyState
        title="Sign in to manage your account"
        description="Update your profile and choose how you want to hear about homes you watch."
        action={{ label: "Sign in", onClick: () => openAuth("login") }}
      />
    );
  }

  async function handleProfileSubmit(event: FormEvent) {
    event.preventDefault();
    if (!user) return;
    const nextErrors = {
      name: validateName(name) ?? undefined,
      email: validateEmail(email) ?? undefined,
      phone: validatePhone(phone) ?? undefined,
    };
    setFieldErrors(nextErrors);
    if (nextErrors.name || nextErrors.email || nextErrors.phone) return;

    setFormNotice(null);
    setFormError(null);

    // Only what changed. The phone is not sent here: it is changed through
    // the SMS code flow below, so it is never saved unverified.
    const update: { name?: string; email?: string } = {};
    if (name.trim() !== user.name) update.name = name.trim();
    if (email.trim().toLowerCase() !== user.email.toLowerCase()) update.email = email.trim();
    const nextPhone = phone.trim() !== (user.phone ?? "") ? phone.trim() : null;

    const notices: string[] = [];
    if (Object.keys(update).length > 0) {
      try {
        const data = await saveProfile.mutateAsync(update);
        adopt(data.user);
        if (data.emailVerificationSent) {
          setEmail(data.user?.email ?? user.email);
          notices.push(
            data.detail ??
              "We sent a confirmation link to your new email. Your email changes once you open it.",
          );
        } else {
          notices.push("Profile saved.");
        }
      } catch (error) {
        setFormError(error instanceof HttpError ? error.message : "Could not save profile.");
        return;
      }
    }
    if (nextPhone) notices.push(await confirmNewPhone(nextPhone));
    setFormNotice(notices.join(" "));
  }

  async function resendEmailChange() {
    if (!user?.pendingEmail) return;
    setFormError(null);
    try {
      const data = await saveProfile.mutateAsync({ email: user.pendingEmail });
      adopt(data.user);
      setFormNotice(`We sent a new confirmation link to ${user.pendingEmail}.`);
    } catch (error) {
      setFormError(error instanceof HttpError ? error.message : "Could not resend the link.");
    }
  }

  const dirty =
    name.trim() !== user.name ||
    email.trim().toLowerCase() !== user.email.toLowerCase() ||
    phone.trim() !== (user.phone ?? "");

  return (
    <div className="space-y-10">
      <section className="rounded-surface border border-line bg-surface p-5 sm:p-6">
        <h2 className="text-h3 text-ink">Profile</h2>
        <p className="mt-1 text-caption text-ink-muted">
          Your name and contact details on HomeAtlas.
        </p>

        <form onSubmit={handleProfileSubmit} className="mt-5 max-w-lg space-y-4" noValidate>
          <Field label="Full name" htmlFor="account-name" required error={fieldErrors.name}>
            <Input
              id="account-name"
              name="name"
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-invalid={fieldErrors.name ? true : undefined}
            />
          </Field>

          <Field
            label="Email"
            htmlFor="account-email"
            required
            hint="A new email is confirmed by a link we send to it. Until then, your current email stays in use."
            error={fieldErrors.email}
          >
            <Input
              id="account-email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-invalid={fieldErrors.email ? true : undefined}
            />
          </Field>

          {user.pendingEmail && (
            <div className="rounded-control border border-line bg-surface-alt px-3.5 py-2.5 text-caption text-ink">
              Waiting for you to confirm <strong>{user.pendingEmail}</strong>. Open the link we
              emailed to it to switch your account over.{" "}
              <button
                type="button"
                onClick={() => void resendEmailChange()}
                disabled={saveProfile.isPending}
                className="font-medium text-navy underline underline-offset-2 hover:text-gold disabled:text-ink-subtle"
              >
                Resend link
              </button>
            </div>
          )}

          <Field
            label="Phone"
            htmlFor="account-phone"
            required
            hint={
              user.phoneVerified
                ? "Verified. A new number is confirmed by a code we text to it."
                : "Not verified yet."
            }
            error={fieldErrors.phone}
          >
            <PhoneInput
              id="account-phone"
              value={phone}
              onValueChange={setPhone}
              aria-invalid={fieldErrors.phone ? true : undefined}
            />
          </Field>

          {!user.phoneVerified && user.phone && phone.trim() === user.phone && (
            <button
              type="button"
              onClick={() =>
                void verifyPhone(user.phone ?? undefined).then((verified) => {
                  if (verified) setFormNotice("Your phone number is verified.");
                })
              }
              className="text-caption font-medium text-navy underline underline-offset-2 hover:text-gold"
            >
              Verify this number
            </button>
          )}

          {formError && (
            <p role="alert" className="text-caption text-negative">
              {formError}
            </p>
          )}
          {formNotice && (
            <p role="status" className="text-caption text-positive">
              {formNotice}
            </p>
          )}

          <Button
            type="submit"
            variant="primary"
            loading={saveProfile.isPending}
            disabled={!dirty || saveProfile.isPending}
          >
            Save profile
          </Button>
        </form>
      </section>

      <ChangePasswordSection />

      <section>
        <div className="mb-4">
          <h2 className="text-h3 text-ink">Notification preferences</h2>
          <p className="mt-1 text-caption text-ink-muted">
            Same choices as when you created your account. You can also manage them under{" "}
            <Link href="/watched?tab=alerts" className="font-medium text-navy underline underline-offset-2">
              Saved homes → Alerts
            </Link>
            .
          </p>
        </div>

        {overviewQuery.isPending && !overviewQuery.data ? (
          <PropertyGridSkeleton count={1} />
        ) : (
          <AlertsPanel overview={overviewQuery.data ?? null} />
        )}
      </section>

      <DeleteAccountSection />
    </div>
  );
}
