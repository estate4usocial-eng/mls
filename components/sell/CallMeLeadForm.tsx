"use client";

import { useState, type FormEvent } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { useSubmitInquiry } from "@/lib/queries/inquiries";
import { cn } from "@/lib/utils/cn";
import { validateEmail, validateName, validatePhone } from "@/lib/utils/validation";
import { toast, toastFormErrors } from "@/lib/ui/toast";

type CallMeIntent = "sell_valuation" | "sell_assignment";

function splitName(full: string) {
  const [first = "", ...rest] = full.trim().split(/\s+/);
  return { first_name: first || "Seller", last_name: rest.join(" ") };
}

/**
 * Compact “prefer we call you” / advisor review lead form.
 * Reuses existing inquiry intents — no new backend choices.
 */
export function CallMeLeadForm({
  intent,
  sourcePage,
  headline,
  blurb,
  submitLabel,
  messageLines,
  metadata,
  onCancel,
  className,
  bare,
}: {
  intent: CallMeIntent;
  sourcePage: string;
  headline: string;
  blurb: string;
  submitLabel: string;
  messageLines: string[];
  metadata?: Record<string, unknown>;
  onCancel?: () => void;
  className?: string;
  /** Skip outer border/padding when nested inside a parent panel. */
  bare?: boolean;
}) {
  const { user } = useAuth();
  const submitInquiry = useSubmitInquiry();
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    const nameError = validateName(name);
    const emailError = validateEmail(email);
    const phoneError = validatePhone(phone);
    if (nameError) nextErrors.name = nameError;
    if (emailError) nextErrors.email = emailError;
    if (phoneError) nextErrors.phone = phoneError;

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      toastFormErrors(nextErrors);
      return;
    }
    setErrors({});

    try {
      const names = splitName(name);
      await submitInquiry.mutateAsync({
        ...names,
        email: email.trim(),
        phone: phone.trim(),
        intent,
        message: [...messageLines, note.trim() || null].filter(Boolean).join("\n"),
        preferred_locations: "",
        page_url: typeof window !== "undefined" ? window.location.href : undefined,
        listing_key: "",
        metadata_json: {
          flow: intent === "sell_assignment" ? "assignment" : "valuation",
          source_page: sourcePage,
          ...metadata,
        },
      });
      toast.success("Request sent.", "A HomeAtlas advisor will follow up within one business day.");
      setDone(true);
    } catch (caught) {
      toast.error(
        caught instanceof Error ? caught.message : "Could not send your request.",
      );
    }
  }

  const shell = cn(
    !bare && "rounded-surface border border-line bg-surface p-6 md:p-8",
    className,
  );

  if (done) {
    return (
      <div className={shell}>
        <h3 className="text-h3 text-ink">Thank you — we received your request</h3>
        <p className="mt-2 max-w-lg text-small text-ink-muted">
          A HomeAtlas advisor will follow up within one business day.
        </p>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={handleSubmit} className={cn(shell, "space-y-5")}>
      <div>
        <h3 className="text-h3 text-ink">{headline}</h3>
        <p className="mt-1.5 max-w-lg text-small text-ink-muted">{blurb}</p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Full name" htmlFor="callme-name" required error={errors.name}>
          <Input
            id="callme-name"
            name="name"
            autoComplete="name"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (errors.name) setErrors((current) => ({ ...current, name: "" }));
            }}
            aria-invalid={errors.name ? true : undefined}
          />
        </Field>
        <Field label="Phone" htmlFor="callme-phone" required error={errors.phone}>
          <Input
            id="callme-phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            value={phone}
            onChange={(event) => {
              setPhone(event.target.value);
              if (errors.phone) setErrors((current) => ({ ...current, phone: "" }));
            }}
            aria-invalid={errors.phone ? true : undefined}
          />
        </Field>
        <Field
          label="Email"
          htmlFor="callme-email"
          required
          error={errors.email}
          className="sm:col-span-2"
        >
          <Input
            id="callme-email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (errors.email) setErrors((current) => ({ ...current, email: "" }));
            }}
            aria-invalid={errors.email ? true : undefined}
          />
        </Field>
        <Field label="Anything we should know?" htmlFor="callme-note" className="sm:col-span-2">
          <Input
            id="callme-note"
            name="note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Best time to call, timeline, questions"
          />
        </Field>
      </div>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="primary" className="min-w-40" loading={submitInquiry.isPending}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel} disabled={submitInquiry.isPending}>
            Back
          </Button>
        )}
      </div>
    </form>
  );
}
