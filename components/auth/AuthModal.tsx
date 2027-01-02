"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Field, Input, PasswordInput } from "@/components/ui/Field";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { Tabs } from "@/components/ui/Tabs";
import { MfaStep, mfaDialogCopy, newMfaFlow, type MfaFlow } from "@/components/auth/MfaStep";
import { SocialButtons } from "@/components/auth/SocialButtons";
import { TermsScrollBox } from "@/components/legal/TermsScrollBox";
import { useAuth, type AuthMode } from "@/components/providers/AuthProvider";
import type { MfaChallenge } from "@/lib/auth/mfa";
import {
  AUTH_ERROR_PARAM,
  MFA_REDIRECT_PARAM,
  authRedirectErrorMessage,
  readMfaRedirectStep,
  type MfaRedirectStep,
} from "@/lib/auth/redirect-errors";
import { forgotPasswordRequest, resendVerificationRequest } from "@/lib/queries/auth";
import { HttpError, NETWORK_ERROR_STATUS } from "@/lib/queries/fetcher";
import type { AuthUser } from "@/lib/types/domain";
import { toast } from "@/lib/ui/toast";
import { cn } from "@/lib/utils/cn";
import {
  PASSWORD_MIN_LENGTH,
  passwordStrength,
  validateEmail,
  validateName,
  validateNewPassword,
  validatePasswordPresence,
  validatePhone,
  type PasswordStrength,
} from "@/lib/utils/validation";

/**
 * Sign in / register dialog.
 *
 * Mirrors HomeAtlasUI's AuthModal visually, wired to mls-v2 `/api/auth/`.
 * Signup includes Terms agreement and an expandable Notification Preferences
 * accordion (email + push) that is persisted on register.
 *
 * Two behaviours the reference could not have, because it had no backend:
 *  - registration ends in a "check your email" state (the API returns no tokens
 *    and the account stays inactive until the emailed link is opened)
 *  - a 403 on sign-in means "email not verified", so we offer to resend.
 *
 * Google / Facebook sit above the email form when their app ids are set (SocialButtons).
 * Facebook is a full-page redirect, so its failures arrive as `?auth_error=` on
 * the page it returns to; this modal picks that up on mount and reopens itself
 * with the message.
 *
 * Studio staff (RBAC Phase 2) get no session from the first step: the sign-in
 * routes answer with a two-step verification challenge, and the dialog moves
 * on to MfaStep (set up an authenticator, or enter its code). A Facebook
 * sign-in that needs it comes back as `?auth_mfa=verify|enroll`. Customers'
 * sign-in is unchanged.
 *
 * `authDialog.message` explains why the dialog was opened for someone (an
 * expired Studio session, a Studio call that needs two-step verification).
 *
 * Validation runs client-side first (see lib/utils/validation.ts, which mirrors
 * the backend's rules) so a typo costs nothing. Fields validate on blur and clear
 * as soon as the user starts fixing them — never on every keystroke, which would
 * shout at someone halfway through typing a valid address.
 */

type FieldName = "name" | "email" | "phone" | "password";
type Errors = Partial<Record<FieldName, string>>;

const EMPTY_FORM = { name: "", email: "", phone: "", password: "" };

const DEFAULT_EMAIL_NOTIFS = {
  recommend: true,
  watchedProperty: true,
  watchedCommunity: true,
  watchedArea: true,
};

const EMAIL_NOTIF_ROWS = [
  ["recommend", "Recommend"],
  ["watchedProperty", "Watched property"],
  ["watchedCommunity", "Watched community"],
  ["watchedArea", "Watched area"],
] as const;

const MODE_TABS: Array<{ id: AuthMode; label: string }> = [
  { id: "signup", label: "Sign up" },
  { id: "login", label: "Log in" },
];

export function AuthModal() {
  const { authDialog, openAuth, closeAuth, signIn, signUp, pending, finishMfaSignIn, refresh } = useAuth();
  const [mode, setMode] = useState<AuthMode>(authDialog.mode);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const resend = useMutation({ mutationFn: resendVerificationRequest });
  // "Forgot password?" swaps the form for a single email field.
  const [forgotOpen, setForgotOpen] = useState(false);
  const forgot = useMutation({ mutationFn: forgotPasswordRequest });

  const [values, setValues] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});
  // A redirect-flow error waiting for the dialog to open; the reset below would
  // otherwise wipe it in the same render that opens the dialog.
  const [redirectError, setRedirectError] = useState(readRedirectError);
  // Same, for a Facebook sign-in that must finish with two-step verification.
  const [redirectMfa, setRedirectMfa] = useState(readRedirectMfa);
  // The two-step verification screen, once the first sign-in step asked for it.
  const [mfa, setMfa] = useState<MfaFlow | null>(null);

  const [agreeTerms, setAgreeTerms] = useState(false);
  const [termsError, setTermsError] = useState<string | null>(null);
  const [notifExpanded, setNotifExpanded] = useState(false);
  const [emailNotifs, setEmailNotifs] = useState(DEFAULT_EMAIL_NOTIFS);
  const [pushWatchedProperty, setPushWatchedProperty] = useState(true);

  const isSignup = mode === "signup";

  // Reset transient state whenever the dialog opens or the caller switches mode.
  // Compared during render rather than in an effect so the form never paints a
  // stale error for a frame.
  const session = `${authDialog.open}:${authDialog.mode}`;
  // Mounted already open (LazyAuthModals mounts on first open, and the Studio
  // or an expired session can open it before that): reset on the first render too.
  const [lastSession, setLastSession] = useState(authDialog.open ? "" : session);
  if (session !== lastSession) {
    setLastSession(session);
    if (authDialog.open) {
      setMode(redirectMfa ? "login" : authDialog.mode);
      setError(redirectError);
      setRedirectError(null);
      setMfa(redirectMfa ? newMfaFlow({ token: null, enrolled: redirectMfa === "verify" }) : null);
      setRedirectMfa(null);
      setNotice(null);
      setUnverifiedEmail(null);
      setSent(false);
      setForgotOpen(false);
      setValues(EMPTY_FORM);
      setErrors({});
      setTouched({});
      setAgreeTerms(false);
      setTermsError(null);
      setNotifExpanded(false);
      setEmailNotifs(DEFAULT_EMAIL_NOTIFS);
      setPushWatchedProperty(true);
    }
  }

  // Opens the dialog for a redirect error picked up on load (see
  // readRedirectError), and strips the param so a reload or a shared link does
  // not replay it.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has(AUTH_ERROR_PARAM) || url.searchParams.has(MFA_REDIRECT_PARAM)) {
      url.searchParams.delete(AUTH_ERROR_PARAM);
      url.searchParams.delete(MFA_REDIRECT_PARAM);
      window.history.replaceState(window.history.state, "", url);
    }
    // Already open (e.g. for an expired session): the reset above has applied it.
    if ((redirectError || redirectMfa) && !authDialog.open) openAuth("login");
  }, [redirectError, redirectMfa, openAuth, authDialog.open]);

  /** The first step asked for two-step verification: show that screen. */
  function startMfa(challenge: MfaChallenge) {
    setError(null);
    setUnverifiedEmail(null);
    setValues((prev) => ({ ...prev, password: "" }));
    setMfa(newMfaFlow({ token: challenge.mfa_token, enrolled: challenge.enrolled, email: challenge.email }));
  }

  /** Signed in after two-step verification: adopt the user and close. */
  async function finishMfa(user: AuthUser | null, accountRestored: boolean) {
    // The route sets the cookies even if it couldn't load the profile; /me can.
    const signedIn = user ?? (await refresh());
    setMfa(null);
    if (!signedIn) {
      setError("You're signed in, but your account didn't load. Reload the page to continue.");
      return;
    }
    finishMfaSignIn(signedIn, accountRestored);
  }

  /** Leave the two-step screen for a fresh sign-in. */
  function backToSignIn() {
    setMfa(null);
    setMode("login");
    setError(null);
    setNotice(null);
  }

  function handleClose() {
    // After enrolment the session has already started; closing only skips the
    // backup-code screen, so finish signing in rather than strand the person.
    if (mfa?.stage === "codes") {
      void finishMfa(mfa.user, mfa.accountRestored);
      toast.info("Two-step verification is on.", "You can make new backup codes any time in Studio → Security.");
      return;
    }
    closeAuth();
  }

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setForgotOpen(false);
    setError(null);
    setNotice(null);
    setUnverifiedEmail(null);
    setTermsError(null);
    // Password rules differ between modes, so a stale error would be misleading.
    setErrors({});
    setTouched({});
    setValues((prev) => ({ ...prev, password: "" }));
  };

  /** Validates one field against the rules for the current mode. */
  function fieldError(name: FieldName, form = values): string | null {
    switch (name) {
      case "email":
        return validateEmail(form.email);
      case "password":
        return isSignup
          ? validateNewPassword(form.password, {
              email: form.email,
              name: form.name,
            })
          : validatePasswordPresence(form.password);
      case "name":
        return isSignup ? validateName(form.name) : null;
      case "phone":
        return isSignup ? validatePhone(form.phone) : null;
    }
  }

  function handleChange(name: FieldName, value: string) {
    const next = { ...values, [name]: value };
    setValues(next);

    // Only clear an existing error as it becomes valid; do not raise new ones
    // mid-keystroke.
    if (errors[name] && !fieldError(name, next)) {
      setErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  }

  function handleBlur(name: FieldName) {
    setTouched((prev) => ({ ...prev, [name]: true }));
    const message = fieldError(name);
    setErrors((prev) => ({ ...prev, [name]: message ?? undefined }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const names: FieldName[] = isSignup
      ? ["name", "email", "phone", "password"]
      : ["email", "password"];

    const found: Errors = {};
    for (const name of names) {
      const message = fieldError(name);
      if (message) found[name] = message;
    }

    if (isSignup && !agreeTerms) {
      setTermsError("Please agree to the Terms of Use and Privacy Policy.");
    } else {
      setTermsError(null);
    }

    if (Object.keys(found).length > 0 || (isSignup && !agreeTerms)) {
      setErrors(found);
      setTouched(Object.fromEntries(names.map((n) => [n, true])));
      // Move focus to the first problem so keyboard and screen-reader users are
      // not left guessing why submit did nothing.
      if (Object.keys(found).length > 0) {
        document.getElementById(`auth-${names.find((n) => found[n])}`)?.focus();
      } else {
        document.getElementById("auth-agree-terms")?.focus();
      }
      return;
    }

    setError(null);
    setNotice(null);
    setUnverifiedEmail(null);

    const email = values.email.trim();

    if (!isSignup) {
      const result = await signIn(email, values.password);
      if (result.mfa) {
        startMfa(result.mfa);
        return;
      }
      if (!result.ok) {
        setError(result.error ?? "Sign in failed.");
        if (result.needsVerification) setUnverifiedEmail(email);
      }
      return;
    }

    const result = await signUp({
      name: values.name.trim(),
      email,
      password: values.password,
      phone: values.phone.trim(),
      agreeTerms: true,
      emailRecommend: emailNotifs.recommend,
      emailWatchedProperty: emailNotifs.watchedProperty,
      emailWatchedCommunity: emailNotifs.watchedCommunity,
      emailWatchedArea: emailNotifs.watchedArea,
      pushWatchedProperty,
    });

    if (!result.ok) {
      setError(result.error ?? "Registration failed.");
      return;
    }
    setNotice(
      result.detail ??
        "Account created. Check your email for a verification link to finish signing up.",
    );
  }

  async function resendVerification() {
    if (!unverifiedEmail || resend.isPending) return;
    try {
      const body = await resend.mutateAsync(unverifiedEmail);
      setSent(true);
      setNotice(body?.detail ?? "Verification email sent.");
      setError(null);
    } catch (caught) {
      setError(
        caught instanceof HttpError && caught.status !== NETWORK_ERROR_STATUS
          ? caught.message
          : "Network error. Please try again.",
      );
    }
  }

  const shown = (name: FieldName) => (touched[name] ? errors[name] : undefined);

  function openForgot(open: boolean) {
    setForgotOpen(open);
    setError(null);
    setUnverifiedEmail(null);
    setErrors({});
    setTouched({});
  }

  async function handleForgotSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = validateEmail(values.email);
    if (message) {
      setErrors({ email: message });
      setTouched({ email: true });
      document.getElementById("auth-forgot-email")?.focus();
      return;
    }
    setError(null);
    try {
      const body = await forgot.mutateAsync(values.email.trim());
      // The same words whether or not the email has an account.
      setNotice(
        body?.detail ??
          "If an account exists for that email, we've sent a link to reset your password.",
      );
    } catch (caught) {
      setError(
        caught instanceof HttpError && caught.status !== NETWORK_ERROR_STATUS
          ? caught.message
          : "Network error. Please try again.",
      );
    }
  }

  const mfaCopy = mfa ? mfaDialogCopy(mfa.stage) : null;
  // Why the dialog was opened for them; not repeated when the error says the same.
  const reason = authDialog.message && authDialog.message !== error ? authDialog.message : null;

  return (
    <Modal
      open={authDialog.open}
      onClose={handleClose}
      size="sm"
      title={mfaCopy?.title ?? (forgotOpen ? "Forgot your password?" : isSignup ? "Create your account" : "Welcome back")}
      description={
        mfaCopy?.description ??
        (forgotOpen
          ? "Enter the email you signed up with and we'll send you a link to choose a new password."
          : isSignup
            ? "Save homes, track prices and get alerts on new listings."
            : "Sign in to see your saved homes and alerts.")
      }
    >
      {mfa ? (
        <MfaStep
          flow={mfa}
          onFlowChange={setMfa}
          onFinish={(user, accountRestored) => void finishMfa(user, accountRestored)}
          onBack={backToSignIn}
        />
      ) : /* Success state replaces the form — there is nothing left to submit. */
      notice && !error ? (
        <div className="space-y-4">
          <div className="rounded-control border border-positive/30 bg-positive-soft px-4 py-3">
            <p className="text-small text-positive">{notice}</p>
          </div>
          <Button variant="secondary" block onClick={closeAuth}>
            Close
          </Button>
        </div>
      ) : forgotOpen ? (
        <form onSubmit={handleForgotSubmit} className="space-y-4" noValidate>
          {error && (
            <div role="alert" className="rounded-control border border-negative/30 bg-negative-soft px-4 py-3">
              <p className="text-small text-negative">{error}</p>
            </div>
          )}
          <Field label="Email" htmlFor="auth-forgot-email" required error={shown("email")}>
            <Input
              id="auth-forgot-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={values.email}
              onChange={(event) => handleChange("email", event.target.value)}
              onBlur={() => handleBlur("email")}
              aria-invalid={shown("email") ? true : undefined}
              aria-describedby={shown("email") ? "auth-forgot-email-error" : undefined}
            />
          </Field>
          <Button type="submit" variant="primary" block loading={forgot.isPending}>
            Send reset link
          </Button>
          <button
            type="button"
            onClick={() => openForgot(false)}
            className="block w-full text-center text-caption font-semibold text-navy underline underline-offset-2 hover:text-gold"
          >
            Back to sign in
          </button>
        </form>
      ) : (
        <div className="space-y-5">
          <Tabs
            items={MODE_TABS}
            value={mode}
            onChange={(next) => {
              if (next !== mode) switchMode(next);
            }}
            variant="segmented"
            label="Sign up or log in"
            className="flex w-full *:flex-1"
          />

          {reason && (
            <div role="status" className="rounded-control border border-line bg-surface-alt px-4 py-3">
              <p className="text-small text-ink">{reason}</p>
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-control border border-negative/30 bg-negative-soft px-4 py-3">
              <p className="text-small text-negative">{error}</p>
              {unverifiedEmail && !sent && (
                <button
                  type="button"
                  onClick={resendVerification}
                  className="mt-1.5 text-caption font-semibold text-navy underline"
                >
                  Resend verification email
                </button>
              )}
            </div>
          )}

          <SocialButtons
            disabled={pending}
            onStart={() => {
              setError(null);
              setUnverifiedEmail(null);
            }}
            onError={(message) => {
              setUnverifiedEmail(null);
              setError(message);
            }}
            onMfa={startMfa}
          />

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {isSignup && (
              <Field
                label="Full name"
                htmlFor="auth-name"
                required
                error={shown("name")}
              >
                <Input
                  id="auth-name"
                  name="name"
                  autoComplete="name"
                  placeholder="Jordan Patel"
                  value={values.name}
                  onChange={(event) => handleChange("name", event.target.value)}
                  onBlur={() => handleBlur("name")}
                  aria-invalid={shown("name") ? true : undefined}
                  aria-describedby={shown("name") ? "auth-name-error" : undefined}
                />
              </Field>
            )}

            <Field label="Email" htmlFor="auth-email" required error={shown("email")}>
              <Input
                id="auth-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={values.email}
                onChange={(event) => handleChange("email", event.target.value)}
                onBlur={() => handleBlur("email")}
                aria-invalid={shown("email") ? true : undefined}
                aria-describedby={shown("email") ? "auth-email-error" : undefined}
              />
            </Field>

            {isSignup && (
              <Field
                label="Phone"
                htmlFor="auth-phone"
                required
                hint="Used for showing requests and listing alerts."
                error={shown("phone")}
              >
                <PhoneInput
                  id="auth-phone"
                  value={values.phone}
                  onValueChange={(next) => handleChange("phone", next)}
                  onBlur={() => handleBlur("phone")}
                  aria-invalid={shown("phone") ? true : undefined}
                  aria-describedby={shown("phone") ? "auth-phone-error" : undefined}
                />
              </Field>
            )}

            <Field
              label="Password"
              htmlFor="auth-password"
              required
              hint={
                isSignup && !shown("password")
                  ? `At least ${PASSWORD_MIN_LENGTH} characters.`
                  : undefined
              }
              error={shown("password")}
            >
              <PasswordInput
                id="auth-password"
                name="password"
                autoComplete={isSignup ? "new-password" : "current-password"}
                value={values.password}
                onChange={(event) => handleChange("password", event.target.value)}
                onBlur={() => handleBlur("password")}
                aria-invalid={shown("password") ? true : undefined}
                aria-describedby={shown("password") ? "auth-password-error" : undefined}
              />
            </Field>

            {!isSignup && (
              <div className="-mt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => openForgot(true)}
                  className="text-caption font-semibold text-navy underline underline-offset-2 hover:text-gold"
                >
                  Forgot password?
                </button>
              </div>
            )}

            {isSignup && values.password.length > 0 && !shown("password") && (
              <StrengthMeter strength={passwordStrength(values.password)} />
            )}

            {isSignup && (
              <>
                <TermsScrollBox className="h-32" />
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    id="auth-agree-terms"
                    type="checkbox"
                    checked={agreeTerms}
                    onChange={(event) => {
                      setAgreeTerms(event.target.checked);
                      if (event.target.checked) setTermsError(null);
                    }}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-navy)]"
                    aria-invalid={termsError ? true : undefined}
                    aria-describedby={termsError ? "auth-agree-terms-error" : undefined}
                  />
                  <span className="text-caption leading-relaxed text-ink-muted">
                    I have read and agree to the{" "}
                    <Link
                      href="/terms"
                      target="_blank"
                      className="font-medium text-navy underline underline-offset-2 hover:text-gold"
                      onClick={(event) => event.stopPropagation()}
                    >
                      Terms of Use
                    </Link>{" "}
                    and{" "}
                    <Link
                      href="/privacy"
                      target="_blank"
                      className="font-medium text-navy underline underline-offset-2 hover:text-gold"
                      onClick={(event) => event.stopPropagation()}
                    >
                      Privacy Policy
                    </Link>
                    . I have a bona fide interest in buying, selling or leasing real estate and will use this site for
                    personal, non-commercial purposes only.
                  </span>
                </label>
                {termsError && (
                  <p id="auth-agree-terms-error" className="-mt-2 text-caption text-negative" role="alert">
                    {termsError}
                  </p>
                )}

                <div className="overflow-hidden rounded-control border border-line">
                  <button
                    type="button"
                    onClick={() => setNotifExpanded((open) => !open)}
                    className="flex w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-surface-alt"
                    aria-expanded={notifExpanded}
                  >
                    <span className="text-caption font-semibold text-ink">
                      Notification Preferences
                    </span>
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      className={cn(
                        "text-ink-muted transition-transform",
                        notifExpanded && "rotate-180",
                      )}
                      aria-hidden="true"
                    >
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </button>

                  {notifExpanded && (
                    <div className="border-t border-line px-4 pb-4">
                      <p className="mt-3 mb-4 text-[11px] leading-relaxed text-ink-muted">
                        This changes how you would like to receive notifications.
                      </p>

                      <div className="mb-4">
                        <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                          Email
                        </p>
                        <div className="space-y-2">
                          {EMAIL_NOTIF_ROWS.map(([key, label]) => (
                            <label key={key} className="flex cursor-pointer items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={emailNotifs[key]}
                                onChange={(event) =>
                                  setEmailNotifs((prev) => ({
                                    ...prev,
                                    [key]: event.target.checked,
                                  }))
                                }
                                className="h-3.5 w-3.5 accent-[var(--color-navy)]"
                              />
                              <span className="text-caption text-ink-muted">{label}</span>
                            </label>
                          ))}
                        </div>
                      </div>

                      <div>
                        <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                          Push Notification
                        </p>
                        <label className="flex cursor-pointer items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={pushWatchedProperty}
                            onChange={(event) => setPushWatchedProperty(event.target.checked)}
                            className="h-3.5 w-3.5 accent-[var(--color-navy)]"
                          />
                          <span className="text-caption text-ink-muted">Watched property</span>
                        </label>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            <Button type="submit" variant="primary" block loading={pending}>
              {isSignup ? "Create account" : "Sign in"}
            </Button>
          </form>
        </div>
      )}
    </Modal>
  );
}

/*
 * Facebook sign-in fails server-side, in a Route Handler that can only
 * redirect, so the reason arrives as `?auth_error=`. Read from window.location
 * rather than useSearchParams: this modal is mounted in layouts, and that hook
 * would opt every static page under them into client rendering up to a Suspense
 * boundary (and fail the build without one).
 *
 * Used as a lazy state initializer. The server returns null and the client may
 * return a message, which is safe for hydration because the dialog renders
 * nothing until it is opened.
 */
function readRedirectError(): string | null {
  if (typeof window === "undefined") return null;
  return authRedirectErrorMessage(new URLSearchParams(window.location.search).get(AUTH_ERROR_PARAM));
}

/** `?auth_mfa=verify|enroll` after a Facebook sign-in to a staff account; same rules as above. */
function readRedirectMfa(): MfaRedirectStep | null {
  if (typeof window === "undefined") return null;
  return readMfaRedirectStep(new URLSearchParams(window.location.search).get(MFA_REDIRECT_PARAM));
}

const STRENGTH_META: Record<
  PasswordStrength,
  { label: string; bars: number; bar: string; text: string }
> = {
  weak: { label: "Weak", bars: 1, bar: "bg-negative", text: "text-negative" },
  fair: { label: "Fair", bars: 2, bar: "bg-gold", text: "text-ink-muted" },
  strong: { label: "Strong", bars: 3, bar: "bg-positive", text: "text-positive" },
};

/** Advisory only — the backend is the authority on whether a password is accepted. */
function StrengthMeter({ strength }: { strength: PasswordStrength }) {
  const meta = STRENGTH_META[strength];
  return (
    <div className="-mt-1 flex items-center gap-2">
      <div className="flex flex-1 gap-1" aria-hidden="true">
        {[0, 1, 2].map((index) => (
          <span
            key={index}
            className={cn(
              "h-1 flex-1 rounded-full transition-colors",
              index < meta.bars ? meta.bar : "bg-line",
            )}
          />
        ))}
      </div>
      <span className={cn("text-caption font-medium", meta.text)}>
        Password strength: {meta.label}
      </span>
    </div>
  );
}
