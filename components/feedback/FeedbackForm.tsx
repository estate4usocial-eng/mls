"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2 } from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { validateEmail } from "@/lib/utils/validation";

const MAX_LENGTH = 5000;

type Errors = Partial<Record<"message" | "email", string>>;

/**
 * Feedback page form: a free-text message and an optional reply email.
 * Posts to /api/home/feedback (stored for the team; never a sales lead).
 */
export function FeedbackForm() {
  const { user } = useAuth();
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const canSubmit = message.trim().length > 0 && !sending;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFailure(null);
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const text = message.trim();

    const nextErrors: Errors = {
      message: text.length < 5 ? "Please tell us a little more." : undefined,
      email: email ? (validateEmail(email) ?? undefined) : undefined,
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;

    setSending(true);
    try {
      const response = await fetch("/api/home/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          email,
          pageUrl: document.referrer || window.location.href,
          website: String(data.get("website") ?? ""),
        }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as
          | { error?: string; fieldErrors?: Errors }
          | null;
        if (body?.fieldErrors && Object.keys(body.fieldErrors).length > 0) setErrors(body.fieldErrors);
        setFailure(
          response.status === 429
            ? "You've sent a lot of feedback in a short time. Please try again later."
            : body?.error || "We couldn't send your feedback. Please try again.",
        );
        return;
      }
      setSent(true);
    } catch {
      setFailure("We couldn't send your feedback. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <div className="rounded-surface border border-positive/30 bg-positive-soft p-8 text-center" role="status">
        <CheckCircle2 className="mx-auto size-10 text-positive" aria-hidden />
        <h2 className="mt-3 text-h3 text-ink">Thank you for your feedback</h2>
        <p className="mt-1.5 text-small text-ink-muted">
          Our team reads every message. If you left an email, we&rsquo;ll reply when we can.
        </p>
        <Button
          variant="secondary"
          size="sm"
          className="mt-5"
          onClick={() => {
            setMessage("");
            setSent(false);
          }}
        >
          Send more feedback
        </Button>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-6">
      {failure ? (
        <p role="alert" className="rounded-control bg-negative-soft px-3 py-2 text-caption text-negative">
          {failure}
        </p>
      ) : null}

      <Field
        label="Your feedback"
        htmlFor="feedback-message"
        required
        error={errors.message}
        hint={`${message.length.toLocaleString("en-CA")} / ${MAX_LENGTH.toLocaleString("en-CA")}`}
      >
        <Textarea
          id="feedback-message"
          name="message"
          rows={7}
          maxLength={MAX_LENGTH}
          value={message}
          onChange={(event) => {
            setMessage(event.target.value);
            if (errors.message) setErrors((current) => ({ ...current, message: undefined }));
          }}
          placeholder="Please provide as much detail as possible"
          aria-invalid={Boolean(errors.message)}
        />
      </Field>

      <div>
        <p className="mb-2 text-small font-medium text-ink">If you&rsquo;d like a reply, leave your email.</p>
        <Field label="Email (optional)" htmlFor="feedback-email" error={errors.email}>
          <Input
            id="feedback-email"
            name="email"
            type="email"
            autoComplete="email"
            defaultValue={user?.email ?? ""}
            placeholder="you@example.com"
            aria-invalid={Boolean(errors.email)}
          />
        </Field>
      </div>

      {/* Honeypot: invisible to people, tempting to bots. */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="feedback-website">Website</label>
        <input id="feedback-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <Button type="submit" variant="primary" size="lg" block loading={sending} disabled={!canSubmit}>
        Submit feedback
      </Button>
    </form>
  );
}
