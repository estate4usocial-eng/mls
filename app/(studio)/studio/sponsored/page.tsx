import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SponsoredManager } from "@/components/studio/sponsored/SponsoredManager";
import { apiFetch } from "@/lib/api/client";
import type { SponsoredStudioBody } from "@/lib/api/sponsored";
import { requireStudioPermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Sponsored listings" };
export const dynamic = "force-dynamic";

export default async function SponsoredPage() {
  const session = await requireStudioPermission("promotions.view");
  if (!session) notFound();
  let initial: SponsoredStudioBody | null = null;
  let loadError: string | null = null;
  try {
    initial = await apiFetch<SponsoredStudioBody>("/api/home/studio/sponsored/", { token: session.token });
  } catch {
    loadError = "We couldn't load sponsored listings. If the backend was just updated, run its migrations, then refresh.";
  }
  return <SponsoredManager initial={initial} loadError={loadError} />;
}
