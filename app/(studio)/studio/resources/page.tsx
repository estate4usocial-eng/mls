import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ResourcesManager } from "@/components/studio/site/ResourcesManager";
import { PageHeader } from "@/components/studio/ui/PageHeader";
import { apiFetch } from "@/lib/api/client";
import { mapResource } from "@/lib/api/resources";
import { requireStudioPermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Resources" };
export const dynamic = "force-dynamic";

/** Studio → Resources: the files and links behind Resources & Guides. */
export default async function StudioResourcesPage() {
  const session = await requireStudioPermission("resources.view");
  if (!session) notFound();

  const body = await apiFetch<{ results?: Array<Record<string, unknown>> }>("/api/home/studio/resources/", {
    token: session.token,
  }).catch(() => ({ results: [] as Array<Record<string, unknown>> }));
  const resources = (Array.isArray(body.results) ? body.results : []).map(mapResource);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Editorial"
        title="Resources"
        description="Guides, checklists and reports for Resources & Guides, kept apart from blog posts. Upload a file (visitors read it on its own page and can download it) or link to a page. The first four shown appear on the homepage; /resources lists them all."
      />
      <ResourcesManager initial={resources} />
    </div>
  );
}
