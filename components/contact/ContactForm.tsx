"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { CheckCircle2 } from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { useSubmitInquiry } from "@/lib/queries/inquiries";
import { cn } from "@/lib/utils/cn";
import { validateEmail, validatePhone } from "@/lib/utils/validation";

/** "I am a" choices and the inquiry intent each one maps to. */
const ROLES = [
  { key: "buyer", label: "Buyer", intent: "buy" },
  { key: "seller", label: "Seller", intent: "sell" },
  { key: "renter", label: "Renter", intent: "rent" },
  { key: "other", label: "Other", intent: "explore" },
] as const;
type RoleKey = (typeof ROLES)[number]["key"];
const MAX_ROLES = 2;

type Errors = Partial<Record<"phone" | "email" | "roles", string>>;

/**
 * General contact form for /contact. Posts to the same inquiries endpoint as
 * the listing forms; the first chosen role sets the lead's intent, and every
 * choice plus the preferred contact method is written into the message so an
 * agent reading the email sees them too.
 */
export function ContactForm() {
  const { user } = useAuth();
  const submit = useSubmitInquiry();
  const [roles, setRoles] = useState<RoleKey[]>([]);
  const [contactBy, setContactBy] = useState<"email" | "phone">("email");
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  function toggleRole(key: RoleKey) {
    setRoles((current) => {
      if (current.includes(key)) return current.filter((role) => role !== key);
      // At the limit, the newest choice replaces the oldest.
      return current.length >= MAX_ROLES ? [...current.slice(1), key] : [...current, key];
    });
    setErrors((current) => ({ ...current, roles: undefined }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFailure(null);
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const phone = String(data.get("phone") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const note = String(data.get("message") ?? "").trim();
    const consent = data.get("consent") === "on";

    const nextErrors: Errors = {
      phone: validatePhone(phone) ?? undefined,
      email: validateEmail(email) ?? undefined,
      roles: roles.length === 0 ? "Choose at least one." : undefined,
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;

    const chosen = ROLES.filter((role) => roles.includes(role.key));
    const [firstName, ...rest] = (name || "Website visitor").split(/\s+/);
    const message = [
      note || "Contact request from the website.",
      "",
      `I am a: ${chosen.map((role) => role.label).join(", ")}`,
      `Contact me by: ${contactBy === "email" ? "Email" : "Phone"}`,
    ].join("\n");

    try {
      await submit.mutateAsync({
        first_name: firstName ?? "Website",
        last_name: rest.join(" "),
        email,
        phone,
        intent: chosen[0]?.intent ?? "explore",
        message,
        preferred_locations: "",
        page_url: typeof window !== "undefined" ? window.location.href : undefined,
        listing_key: "",
        metadata_json: {
          source: "contact_page",
          roles: chosen.map((role) => role.key),
          preferred_contact: contactBy,
          contact_consent: consent,
        },
      });
      setSent(true);
    } catch (caught) {
      setFailure(caught instanceof Error ? caught.message : "Something went wrong. Please try again.");
    }
  }

  if (sent) {
    return (
      <div className="rounded-surface border border-positive/30 bg-positive-soft p-8 text-center">
        <CheckCircle2 className="mx-auto size-10 text-positive" aria-hidden />
        <h2 className="mt-3 text-h3 text-ink">Thanks, your message is on its way</h2>
        <p className="mt-1.5 text-small text-ink-muted">
          Someone from our team will get back to you by {contactBy === "email" ? "email" : "phone"} shortly.
        </p>
      </div>
    );
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="space-y-6 rounded-surface border border-line bg-surface p-5 shadow-[0_24px_60px_-20px_rgba(15,27,45,0.28)] sm:p-8 lg:p-10"
    >
      <div className="border-b border-line pb-5">
        <h2 className="text-h2 text-ink">Send us a message</h2>
        <p className="mt-1 text-small text-ink-muted">
          Fields marked <span className="text-negative">*</span> are required.
        </p>
      </div>

      {failure ? (
        <p role="alert" className="rounded-control bg-negative-soft px-3 py-2 text-caption text-negative">
          {failure}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="contact-name">
          <Input id="contact-name" name="name" autoComplete="name" defaultValue={user?.name ?? ""} />
        </Field>
        <Field label="Phone number" htmlFor="contact-phone" required error={errors.phone}>
          <Input
            id="contact-phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            required
            defaultValue={user?.phone ?? ""}
            aria-invalid={Boolean(errors.phone)}
            aria-describedby={errors.phone ? "contact-phone-error" : undefined}
          />
        </Field>
        <Field label="Email address" htmlFor="contact-email" required error={errors.email}>
          <Input
            id="contact-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            defaultValue={user?.email ?? ""}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "contact-email-error" : undefined}
          />
        </Field>
        <fieldset className="space-y-1.5">
          <legend className="text-small font-medium text-ink">Contact me by</legend>
          <div className="flex h-11 items-center gap-5 rounded-control border border-line bg-surface-alt px-4">
            {(["email", "phone"] as const).map((method) => (
              <label key={method} className="inline-flex cursor-pointer items-center gap-2 text-small text-ink">
                <input
                  type="radio"
                  name="contactBy"
                  value={method}
                  checked={contactBy === method}
                  onChange={() => setContactBy(method)}
                  className="size-4 accent-navy"
                />
                {method === "email" ? "Email" : "Phone"}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <Field label="Message" htmlFor="contact-message">
        <Textarea
          id="contact-message"
          name="message"
          rows={4}
          placeholder="Tell us what you're looking for, or ask us anything."
        />
      </Field>

      <fieldset aria-describedby={errors.roles ? "contact-roles-error" : undefined}>
        <legend className="text-small font-medium text-ink">
          I am a<span className="ml-0.5 text-negative" aria-hidden="true">*</span>{" "}
          <span className="font-normal text-ink-muted">(choose up to {MAX_ROLES})</span>
        </legend>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {ROLES.map((role) => {
            const active = roles.includes(role.key);
            return (
              <button
                key={role.key}
                type="button"
                aria-pressed={active}
                onClick={() => toggleRole(role.key)}
                className={cn(
                  "h-11 rounded-control border text-small font-semibold transition-colors",
                  active
                    ? "border-navy bg-navy text-white"
                    : "border-line bg-surface-alt text-ink hover:border-navy/50",
                )}
              >
                {role.label}
              </button>
            );
          })}
        </div>
        {errors.roles ? (
          <p id="contact-roles-error" role="alert" className="mt-1.5 text-caption text-negative">
            {errors.roles}
          </p>
        ) : null}
      </fieldset>

      <label className="flex cursor-pointer items-start gap-3 text-caption leading-relaxed text-ink-muted">
        <input type="checkbox" name="consent" className="mt-0.5 size-4 shrink-0 accent-navy" />
        <span>
          By submitting this form, I agree to be contacted by HomeAtlas by email, phone and text about real
          estate services. Message and data rates may apply. Message frequency may vary. Consent is not a
          condition of purchase. Reply STOP to unsubscribe from calls and texts. To stop receiving emails, click
          Unsubscribe in any email. See our{" "}
          <Link href="/privacy" className="font-medium text-navy hover:underline">
            Privacy Policy
          </Link>{" "}
          and{" "}
          <Link href="/terms" className="font-medium text-navy hover:underline">
            Terms of Service
          </Link>{" "}
          for more information.
        </span>
      </label>

      <div className="flex flex-col gap-3 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-caption text-ink-muted">We reply within one business day.</p>
        <Button type="submit" variant="primary" size="lg" loading={submit.isPending} className="w-full sm:w-auto sm:px-10">
          Send message
        </Button>
      </div>
    </form>
  );
}
