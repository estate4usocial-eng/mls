import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FeaturedManager } from "@/components/studio/site/FeaturedManager";
import { apiFetch } from "@/lib/api/client";
import { requireStudioAccess } from "@/lib/auth/session";
import { RailTabs } from "@/components/studio/pins/RailTabs";

export const metadata: Metadata = { title: "Featured homes" };
export const dynamic = "force-dynamic";

export default async function FeaturedPage() {
  const session = await requireStudioAccess();
  if (!session?.user.isStaff) notFound();
  let initial = { pins: [], results: [] };
  try {
    initial = await apiFetch("/api/mls/studio/featured/", { token: session.token });
  } catch {
    initial = { pins: [], results: [] };
  }
  return (
    <div className="space-y-4">
      <RailTabs active="featured" />
      <FeaturedManager initial={initial} />
    </div>
  );
}
