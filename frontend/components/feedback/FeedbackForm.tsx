"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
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
      <div className="rounded-surface border border-line bg-surface px-6 py-12 text-center sm:px-10" role="status">
        <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-positive-soft">
          <Check className="size-5 text-positive" aria-hidden />
        </span>
        <h2 className="mt-4 text-h3 text-ink">Thanks, we&rsquo;ve got it</h2>
        <p className="mx-auto mt-1.5 max-w-sm text-small text-ink-muted">
          Your feedback is with the team. If you left an email, we&rsquo;ll reply there.
        </p>
        <Button
          variant="secondary"
          size="sm"
          className="mt-6 px-4 text-small"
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

  const nearLimit = message.length > MAX_LENGTH * 0.9;

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="overflow-hidden rounded-surface border border-line bg-surface"
    >
      <div className="space-y-6 px-5 py-6 sm:px-7 sm:py-7">
        {failure ? (
          <p
            role="alert"
            className="rounded-control border border-negative/25 bg-negative-soft px-3.5 py-2.5 text-small text-negative"
          >
            {failure}
          </p>
        ) : null}

        <div className="space-y-1.5">
          <Field label="Your feedback" htmlFor="feedback-message" required error={errors.message}>
            <Textarea
              id="feedback-message"
              name="message"
              rows={8}
              maxLength={MAX_LENGTH}
              value={message}
              onChange={(event) => {
                setMessage(event.target.value);
                if (errors.message) setErrors((current) => ({ ...current, message: undefined }));
              }}
              placeholder="What happened, which page you were on, and what you expected."
              aria-invalid={Boolean(errors.message)}
              aria-describedby="feedback-message-count"
            />
          </Field>
          <p
            id="feedback-message-count"
            className={`text-right text-caption tabular-nums ${nearLimit ? "text-negative" : "text-ink-subtle"}`}
          >
            {message.length.toLocaleString("en-CA")} / {MAX_LENGTH.toLocaleString("en-CA")}
          </p>
        </div>

        <Field
          label="Email"
          htmlFor="feedback-email"
          hint="Optional. Only if you'd like a reply."
          error={errors.email}
          className="sm:max-w-sm"
        >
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

        {/* Honeypot: invisible to people, tempting to bots. */}
        <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label htmlFor="feedback-website">Website</label>
          <input id="feedback-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line bg-surface-alt px-5 py-4 sm:px-7">
        <p className="text-caption text-ink-muted">
          We use this only to improve the site.{" "}
          <Link href="/privacy" className="underline underline-offset-2 hover:text-ink">
            Privacy
          </Link>
        </p>
        <Button
          type="submit"
          variant="primary"
          className="ml-auto"
          loading={sending}
          disabled={!canSubmit}
        >
          Send feedback
        </Button>
      </div>
    </form>
  );
}
