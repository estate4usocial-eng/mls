import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FeaturedManager } from "@/components/studio/site/FeaturedManager";
import { apiFetch } from "@/lib/api/client";
import { requireStudioPermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Featured homes" };
export const dynamic = "force-dynamic";

export default async function FeaturedPage() {
  const session = await requireStudioPermission("listings.view");
  if (!session) notFound();
  let initial = { pins: [], results: [] };
  try {
    initial = await apiFetch("/api/mls/studio/featured/", { token: session.token });
  } catch {
    initial = { pins: [], results: [] };
  }
  // Rail tabs live in the manager's page header, matching the generic pin board.
  return <FeaturedManager initial={initial} />;
}
