"use client";

import { useState, type FormEvent } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { useSubmitInquiry } from "@/lib/queries/inquiries";

type CallMeIntent = "sell_valuation" | "sell_assignment";

function splitName(full: string) {
  const [first = "", ...rest] = full.trim().split(/\s+/);
  return { first_name: first || "Seller", last_name: rest.join(" ") };
}

/**
 * Compact “prefer we call you” / advisor CMA lead form.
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
}: {
  intent: CallMeIntent;
  sourcePage: string;
  headline: string;
  blurb: string;
  submitLabel: string;
  messageLines: string[];
  metadata?: Record<string, unknown>;
  onCancel?: () => void;
}) {
  const { user } = useAuth();
  const submitInquiry = useSubmitInquiry();
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!name.trim() || !email.trim() || !phone.trim()) {
      setError("Name, email, and phone are required.");
      return;
    }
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
      setDone(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not send your request.");
    }
  }

  if (done) {
    return (
      <div className="rounded-surface border border-line bg-surface p-6 text-center shadow-card">
        <h3 className="text-h3 text-ink">Thanks — we got your request</h3>
        <p className="mt-2 text-small text-ink-muted">
          A HomeAtlas advisor will contact you within one business day.
        </p>
      </div>
    );
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="space-y-4 rounded-surface border border-line bg-surface p-6 shadow-card"
    >
      <div>
        <h3 className="text-h3 text-ink">{headline}</h3>
        <p className="mt-1 text-small text-ink-muted">{blurb}</p>
      </div>

      {error && (
        <p role="alert" className="rounded-control bg-negative-soft px-4 py-3 text-small text-negative">
          {error}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" htmlFor="callme-name" required>
          <Input
            id="callme-name"
            name="name"
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </Field>
        <Field label="Phone" htmlFor="callme-phone" required>
          <Input
            id="callme-phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            required
          />
        </Field>
        <Field label="Email" htmlFor="callme-email" required className="sm:col-span-2">
          <Input
            id="callme-email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </Field>
        <Field label="Anything we should know?" htmlFor="callme-note" className="sm:col-span-2">
          <Input
            id="callme-note"
            name="note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Best time to call, timeline, etc."
          />
        </Field>
      </div>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="primary" className="flex-1" loading={submitInquiry.isPending}>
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
