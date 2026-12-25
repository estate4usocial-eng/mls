import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HighReturnManager } from "@/components/studio/site/HighReturnManager";
import { apiFetch } from "@/lib/api/client";
import { requireStudioPermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "High return homes" };
export const dynamic = "force-dynamic";

export default async function HighReturnPage() {
  const session = await requireStudioPermission("listings.view");
  if (!session) notFound();
  let initial = { pins: [], results: [] };
  try {
    initial = await apiFetch("/api/mls/studio/high-return/", { token: session.token });
  } catch {
    initial = { pins: [], results: [] };
  }
  // Rail tabs live in the manager's page header, matching the generic pin board.
  return <HighReturnManager initial={initial} />;
}
