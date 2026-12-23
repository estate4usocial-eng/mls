import { redirect } from "next/navigation";

/**
 * The backend's emails link to `/verify-email?token=<uuid>` (sign-up
 * verification and email-change confirmation). The page that consumes the
 * token lives at `/verify-email/<token>`; forward to it.
 */
export default async function VerifyEmailQueryPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const raw = (await searchParams).token;
  const token = (Array.isArray(raw) ? raw[0] : raw)?.trim();
  redirect(token ? `/verify-email/${encodeURIComponent(token)}` : "/");
}
