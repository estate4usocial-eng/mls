import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RailPinBoard } from "@/components/studio/pins/RailPinBoard";
import { apiFetch } from "@/lib/api/client";
import { requireStudioPermission } from "@/lib/auth/session";
import { isPinRail, railConfig, type RailPinBody } from "@/lib/studio/rails";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/studio/pins/[rail]">): Promise<Metadata> {
  const { rail } = await params;
  return { title: isPinRail(rail) ? `${railConfig(rail).label} pins` : "Homepage pins" };
}

/** Pin board for a computed homepage rail (New assignments, Sold below, Profitable). */
export default async function RailPinsPage({ params }: PageProps<"/studio/pins/[rail]">) {
  const session = await requireStudioPermission("listings.view");
  if (!session) notFound();
  const { rail } = await params;
  if (!isPinRail(rail)) notFound();

  let initial: RailPinBody = { pins: [], results: [] };
  let loadError: string | null = null;
  try {
    initial = await apiFetch<RailPinBody>(`/api/mls/studio/rail-pins/${rail}/`, { token: session.token });
  } catch {
    loadError = "We couldn't load this rail. If the backend was just updated, run its migrations, then refresh.";
  }
  // Keyed so switching rails starts from fresh state.
  return <RailPinBoard key={rail} rail={rail} initial={initial} loadError={loadError} />;
}
