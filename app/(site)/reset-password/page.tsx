import type { Metadata } from "next";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { Eyebrow } from "@/components/ui/Badge";

export const metadata: Metadata = {
  title: "Choose a new password",
  robots: { index: false },
};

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
    <div className="container-page flex min-h-[60vh] flex-col items-center justify-center py-16">
      <div className="w-full max-w-sm">
        <div className="text-center">
          <Eyebrow>Forgot password</Eyebrow>
          <h1 className="mt-3 text-h1 text-ink">Choose a new password</h1>
        </div>
        <ResetPasswordForm token={token} />
      </div>
    </div>
  );
}
