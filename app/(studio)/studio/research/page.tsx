import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ResourcesManager } from "@/components/studio/site/ResourcesManager";
import { PageHeader } from "@/components/studio/ui/PageHeader";
import { apiFetch } from "@/lib/api/client";
import { mapResource } from "@/lib/api/resources";
import { requireStudioPermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Research cards" };
export const dynamic = "force-dynamic";

/** Studio → Research cards: the photo-and-link cards behind Research & Insights. */
export default async function StudioResearchPage() {
  const session = await requireStudioPermission("resources.view");
  if (!session) notFound();

  const body = await apiFetch<{ results?: Array<Record<string, unknown>> }>("/api/home/studio/resources/", {
    token: session.token,
    params: { section: "research" },
  }).catch(() => ({ results: [] as Array<Record<string, unknown>> }));
  const cards = (Array.isArray(body.results) ? body.results : []).map(mapResource);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Editorial"
        title="Research cards"
        description="The cards in Research & Insights. Each has a preview photo and opens a page on HomeAtlas, an outside link, or an uploaded file. The first three shown appear on the homepage; View All (/research) lists them all."
      />
      <ResourcesManager initial={cards} section="research" />
    </div>
  );
}
