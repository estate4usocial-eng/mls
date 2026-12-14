import type { Metadata } from "next";
import Link from "next/link";
import { FeedbackForm } from "@/components/feedback/FeedbackForm";
import { Eyebrow } from "@/components/ui/Badge";

export const metadata: Metadata = {
  title: "Feedback",
  description:
    "Tell HomeAtlas what's working, what's broken and what you'd like to see next.",
  alternates: { canonical: "/feedback" },
};

const NEXT_STEPS = [
  {
    title: "We read every message",
    body: "Feedback goes straight to the team that builds HomeAtlas, not to a sales inbox.",
  },
  {
    title: "Problems get looked at first",
    body: "Tell us the page and what you expected to happen, and we can usually find it quickly.",
  },
  {
    title: "Replies only if you ask",
    body: "Leave your email if you'd like an answer. We won't add it to any mailing list.",
  },
];

export default function FeedbackPage() {
  return (
    <>
      <header className="border-b border-line bg-surface-alt py-8 sm:py-12">
        {/* Header and body share one centered column so their edges line up. */}
        <div className="container-page">
          <div className="mx-auto max-w-5xl">
            <Eyebrow>Feedback</Eyebrow>
            <h1 className="mt-3 text-h1 text-ink">Help us improve HomeAtlas</h1>
            <p className="mt-2 max-w-2xl text-small text-ink-muted">
              Something broken, confusing or missing? Or something you like?
              Tell us. It shapes what we build next.
            </p>
          </div>
        </div>
      </header>

      <div className="container-page py-8 sm:py-12">
        <div className="mx-auto grid max-w-5xl gap-10 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-12">
          <div className="min-w-0">
            <FeedbackForm />
          </div>

          <aside className="lg:pt-1">
            <h2 className="text-small font-semibold text-ink">
              What happens next
            </h2>
            <ol className="mt-4 space-y-5">
              {NEXT_STEPS.map((step, index) => (
                <li key={step.title} className="flex gap-3.5">
                  <span
                    aria-hidden="true"
                    className="flex size-6 shrink-0 items-center justify-center rounded-full border border-line text-caption font-semibold text-ink-muted"
                  >
                    {index + 1}
                  </span>
                  <div>
                    <p className="text-small font-medium text-ink">
                      {step.title}
                    </p>
                    <p className="mt-0.5 text-caption text-ink-muted">
                      {step.body}
                    </p>
                  </div>
                </li>
              ))}
            </ol>

            <div className="mt-8 border-t border-line pt-6">
              <p className="text-small font-medium text-ink">
                Looking for help with a home?
              </p>
              <p className="mt-1 text-caption text-ink-muted">
                For buying, selling or a specific listing, our agents can help
                directly.
              </p>
              <Link
                href="/contact"
                className="mt-3 inline-block text-small font-medium text-navy underline underline-offset-2 hover:text-navy-soft"
              >
                Contact an agent
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}
