"use client";

import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/providers/AuthProvider";
import { AlertsPanel } from "@/components/watched/AlertsPanel";
import { ChangePasswordSection } from "@/components/account/ChangePasswordSection";
import { DeleteAccountSection } from "@/components/account/DeleteAccountSection";
import {
  FormStatus,
  SettingsBody,
  SettingsFooter,
  SettingsSection,
} from "@/components/account/SettingsSection";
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

  const phoneUnchanged = phone.trim() === (user.phone ?? "");

  return (
    <div className="grid gap-8 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-12">
      <SectionNav />

      <div className="min-w-0 max-w-3xl space-y-6">
        <SettingsSection
          id="profile"
          title="Profile"
          description="Your name and the contact details our team uses to reach you."
        >
          <form onSubmit={handleProfileSubmit} noValidate>
            <SettingsBody className="space-y-5">
              {user.pendingEmail && (
                <div className="flex flex-col gap-2 rounded-control border border-gold/40 bg-gold-soft/60 px-4 py-3 text-small text-ink sm:flex-row sm:items-center sm:justify-between">
                  <span>
                    Confirm <strong className="font-semibold">{user.pendingEmail}</strong> from the
                    link we emailed to it. Until then, {user.email} stays in use.
                  </span>
                  <button
                    type="button"
                    onClick={() => void resendEmailChange()}
                    disabled={saveProfile.isPending}
                    className="shrink-0 text-small font-medium text-navy underline underline-offset-2 hover:text-navy-soft disabled:text-ink-subtle"
                  >
                    Resend link
                  </button>
                </div>
              )}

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

              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  label="Email"
                  htmlFor="account-email"
                  required
                  hint="A new address is confirmed by email first."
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

                <div className="min-w-0 space-y-1.5">
                  <Field label="Phone" htmlFor="account-phone" required error={fieldErrors.phone}>
                    <PhoneInput
                      id="account-phone"
                      value={phone}
                      onValueChange={setPhone}
                      aria-invalid={fieldErrors.phone ? true : undefined}
                    />
                  </Field>
                  {!fieldErrors.phone && (
                    <p className="text-caption text-ink-muted">
                      {user.phoneVerified && phoneUnchanged ? (
                        <span className="text-positive">Verified</span>
                      ) : !phoneUnchanged ? (
                        "A new number is confirmed by a text message."
                      ) : (
                        <>
                          Not verified.{" "}
                          {user.phone && (
                            <button
                              type="button"
                              onClick={() =>
                                void verifyPhone(user.phone ?? undefined).then((verified) => {
                                  if (verified) setFormNotice("Your phone number is verified.");
                                })
                              }
                              className="font-medium text-navy underline underline-offset-2 hover:text-navy-soft"
                            >
                              Verify now
                            </button>
                          )}
                        </>
                      )}
                    </p>
                  )}
                </div>
              </div>
            </SettingsBody>

            <SettingsFooter status={<FormStatus error={formError} notice={formNotice} />}>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                className="px-4 text-small"
                loading={saveProfile.isPending}
                disabled={!dirty || saveProfile.isPending}
              >
                Save changes
              </Button>
            </SettingsFooter>
          </form>
        </SettingsSection>

        <ChangePasswordSection />

        <div id="notifications" className="scroll-mt-28">
          {overviewQuery.isPending && !overviewQuery.data ? (
            <PropertyGridSkeleton count={1} />
          ) : (
            <AlertsPanel overview={overviewQuery.data ?? null} />
          )}
        </div>

        <DeleteAccountSection />
      </div>
    </div>
  );
}

const SECTIONS = [
  { id: "profile", label: "Profile" },
  { id: "password", label: "Password" },
  { id: "notifications", label: "Notifications" },
  { id: "delete-account", label: "Delete account" },
] as const;

/** In-page links; a sticky column on desktop, hidden on small screens. */
function SectionNav() {
  return (
    <nav aria-label="Account sections" className="hidden lg:block">
      <ul className="sticky top-28 space-y-0.5 border-l border-line">
        {SECTIONS.map((section) => (
          <li key={section.id}>
            <a
              href={`#${section.id}`}
              className="-ml-px block border-l border-transparent py-1.5 pl-4 text-small text-ink-muted transition-colors hover:border-ink-subtle hover:text-ink"
            >
              {section.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
