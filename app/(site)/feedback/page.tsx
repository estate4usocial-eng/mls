import type { Metadata } from "next";
import { FeedbackForm } from "@/components/feedback/FeedbackForm";
import { Eyebrow } from "@/components/ui/Badge";

export const metadata: Metadata = {
  title: "Feedback",
  description: "Tell HomeAtlas what's working, what's broken and what you'd like to see next.",
  alternates: { canonical: "/feedback" },
};

export default function FeedbackPage() {
  return (
    <section className="bg-surface-alt py-12 sm:py-16">
      <div className="container-page max-w-2xl">
        <div className="rounded-surface border border-line bg-surface p-6 shadow-card sm:p-10">
          <Eyebrow>Feedback</Eyebrow>
          <h1 className="mt-2 text-h1 text-ink">Help us improve HomeAtlas</h1>
          <p className="mt-3 text-body text-ink-muted">
            Thank you for using HomeAtlas. Share your suggestions, problems or encouragement. We read every
            message carefully.
          </p>
          <div className="mt-8">
            <FeedbackForm />
          </div>
        </div>
      </div>
    </section>
  );
}
