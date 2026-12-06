import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Clock, Home, KeyRound, MessageSquareText, ShieldCheck, TrendingUp } from "lucide-react";
import { ContactForm } from "@/components/contact/ContactForm";
import { Eyebrow } from "@/components/ui/Badge";

export const metadata: Metadata = {
  title: "Contact HomeAtlas",
  description: "Reach HomeAtlas about buying, selling or renting in the GTA. Send us a message and our team will get back to you.",
  alternates: { canonical: "/contact" },
};

const HELP_WITH = [
  { icon: Home, title: "Buying a home", body: "Shortlists, showings and offer strategy." },
  { icon: TrendingUp, title: "Selling your home", body: "Pricing, marketing and negotiation." },
  { icon: KeyRound, title: "Renting or leasing", body: "Find a place or a reliable tenant." },
  { icon: Building2, title: "New construction", body: "Pre-construction projects and assignments." },
] as const;

const NEXT_STEPS = [
  { title: "We read your message", body: "A real person on our team reviews every enquiry." },
  { title: "We get in touch", body: "By email or phone, whichever you prefer." },
  { title: "We plan your next step", body: "Clear advice for your goals, with no pressure." },
] as const;

export default function ContactPage() {
  return (
    <>
      <section className="relative isolate overflow-hidden bg-navy">
        <div
          className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_85%_0%,rgba(201,169,106,0.22),transparent_55%),radial-gradient(ellipse_at_0%_100%,rgba(255,255,255,0.06),transparent_50%)]"
          aria-hidden
        />
        <div className="container-page pb-28 pt-14 sm:pt-16 lg:pb-36 lg:pt-20">
          <Eyebrow>Contact us</Eyebrow>
          <h1 className="mt-3 max-w-2xl text-display text-white">Let&rsquo;s talk about your next move.</h1>
          <p className="mt-4 max-w-xl text-body leading-relaxed text-white/70">
            Buying, selling, renting or just exploring the GTA market? Tell us what you have in mind and a HomeAtlas
            advisor will get back to you.
          </p>
          <ul className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-small text-white/75">
            <li className="flex items-center gap-2">
              <Clock className="size-4 text-gold" aria-hidden />
              Reply within one business day
            </li>
            <li className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-gold" aria-hidden />
              No obligation, no pressure
            </li>
            <li className="flex items-center gap-2">
              <MessageSquareText className="size-4 text-gold" aria-hidden />
              Email or phone, your choice
            </li>
          </ul>
        </div>
      </section>

      <section className="bg-surface-alt pb-16 sm:pb-20">
        <div className="container-page grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.55fr)] lg:gap-12">
          {/* Form first on small screens; it sits on the right from lg up. */}
          <div className="relative -mt-20 lg:order-2 lg:-mt-24">
            <ContactForm />
          </div>

          <aside className="space-y-10 lg:order-1 lg:pt-14">
            <div>
              <h2 className="text-h3 text-ink">How we can help</h2>
              <ul className="mt-5 space-y-4">
                {HELP_WITH.map(({ icon: Icon, title, body }) => (
                  <li key={title} className="flex gap-4">
                    <span className="grid size-10 shrink-0 place-items-center rounded-control bg-surface text-navy shadow-card ring-1 ring-line">
                      <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden />
                    </span>
                    <div className="min-w-0 pt-0.5">
                      <p className="text-small font-semibold text-ink">{title}</p>
                      <p className="text-small text-ink-muted">{body}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="border-t border-line pt-8">
              <h2 className="text-h3 text-ink">What happens next</h2>
              <ol className="mt-5">
                {NEXT_STEPS.map((step, index) => (
                  <li key={step.title} className="relative flex gap-4 pb-6 last:pb-0">
                    {index < NEXT_STEPS.length - 1 ? (
                      <span className="absolute left-[15px] top-9 h-[calc(100%-2.25rem)] w-px bg-line" aria-hidden />
                    ) : null}
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-navy text-caption font-semibold text-white">
                      {index + 1}
                    </span>
                    <div className="min-w-0 pt-1">
                      <p className="text-small font-semibold text-ink">{step.title}</p>
                      <p className="text-small text-ink-muted">{step.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <div className="rounded-surface border border-line bg-surface p-5">
              <p className="text-small font-semibold text-ink">Looking for a number first?</p>
              <p className="mt-1 text-small text-ink-muted">
                Get an instant estimate of your home&rsquo;s value, or browse what&rsquo;s for sale today.
              </p>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-small font-medium">
                <Link href="/home-evaluation" className="text-navy underline-offset-2 hover:underline">
                  Free home evaluation →
                </Link>
                <Link href="/listings?transaction_type=sale" className="text-navy underline-offset-2 hover:underline">
                  Browse homes →
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
