import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CommunityPhotosManager } from "@/components/studio/site/CommunityPhotosManager";
import { Banner, PageHeader } from "@/components/studio/ui";
import { apiFetch } from "@/lib/api/client";
import { requireStudioPermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "City photos" };
export const dynamic = "force-dynamic";

export default async function CommunitiesPage() {
  const session = await requireStudioPermission("media.view");
  if (!session) notFound();

  let rows: Array<Record<string, unknown>> = [];
  try {
    const body = await apiFetch<{ results: Array<Record<string, unknown>> }>(
      "/api/home/studio/community-images/",
      { token: session.token },
    );
    rows = body.results ?? [];
  } catch {
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Editorial"
          title="City photos"
          description="Photos for the city tiles on the homepage and the Cities page."
        />
        <Banner tone="critical" title="Could not load saved city photos">
          Refresh to try again.
        </Banner>
      </div>
    );
  }

  return <CommunityPhotosManager rows={rows} />;
}
