import type { Metadata } from "next";
import Image from "next/image";
import { KeyRound, LockKeyhole, ShieldCheck } from "lucide-react";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { Eyebrow } from "@/components/ui/Badge";
import heroImage from "@/public/images/hero/hero-bg.jpg";

export const metadata: Metadata = {
  title: "Choose a new password",
  robots: { index: false },
};

const ASSURANCES = [
  { icon: LockKeyhole, title: "One-time link", body: "Your reset link works once and expires after an hour." },
  { icon: ShieldCheck, title: "Stored securely", body: "Your password is encrypted. No one at HomeAtlas can see it." },
  { icon: KeyRound, title: "Saved searches stay put", body: "Your watched homes and alerts are kept exactly as they were." },
];

/**
 * Landing page for the "Forgot password?" email, which links to
 * `/reset-password?token=<uuid>`. The token is only spent when the form is
 * submitted, so opening the link (or a mail scanner prefetching it) is harmless.
 */
export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const raw = (await searchParams).token;
  const token = (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? "";

  return (
    <section className="bg-navy-tint py-10 sm:py-14">
      <div className="container-page">
        <div className="mx-auto grid max-w-5xl overflow-hidden rounded-surface border border-line bg-surface shadow-pop lg:grid-cols-[1.05fr_1fr]">
          {/* Brand panel */}
          <div className="relative hidden overflow-hidden bg-navy text-white lg:block">
            <Image
              src={heroImage}
              alt=""
              fill
              sizes="(min-width: 1024px) 520px, 0px"
              className="object-cover opacity-25"
              priority
            />
            <div className="absolute inset-0 bg-gradient-to-br from-navy-deep/95 via-navy/85 to-navy-soft/70" />
            <div className="relative flex h-full flex-col justify-between gap-10 p-10 xl:p-12">
              <div>
                <Eyebrow>Account security</Eyebrow>
                <h2 className="mt-3 text-h1 text-white">Back to your home search in a minute.</h2>
                <p className="mt-3 max-w-sm text-body text-white/70">
                  Choose a new password and pick up right where you left off.
                </p>
              </div>
              <ul className="space-y-5">
                {ASSURANCES.map(({ icon: Icon, title, body }) => (
                  <li key={title} className="flex gap-4">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-gold/15 text-gold ring-1 ring-gold/30">
                      <Icon className="h-5 w-5" aria-hidden />
                    </span>
                    <div>
                      <p className="text-small font-semibold text-white">{title}</p>
                      <p className="mt-0.5 text-small text-white/65">{body}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <div className="absolute inset-x-0 bottom-0 h-1 bg-gold" />
          </div>

          {/* Form */}
          <div className="p-6 sm:p-10 xl:p-12">
            <span className="flex h-12 w-12 items-center justify-center rounded-control bg-gold-soft text-gold-ink">
              <KeyRound className="h-6 w-6" aria-hidden />
            </span>
            <Eyebrow className="mt-6">Reset password</Eyebrow>
            <h1 className="mt-2 text-h1 text-ink">Choose a new password</h1>
            <p className="mt-2 text-body text-ink-muted">
              Make it something you haven&rsquo;t used here before.
            </p>
            <ResetPasswordForm token={token} />
          </div>
        </div>
      </div>
    </section>
  );
}
