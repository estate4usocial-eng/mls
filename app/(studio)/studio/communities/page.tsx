import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CommunityPhotosManager } from "@/components/studio/site/CommunityPhotosManager";
import { Banner, PageHeader } from "@/components/studio/ui";
import { apiFetch } from "@/lib/api/client";
import { requireStudioAccess } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Community photos" };
export const dynamic = "force-dynamic";

export default async function CommunitiesPage() {
  const session = await requireStudioAccess();
  if (!session?.user.isStaff) notFound();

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
          title="Community photos"
          description="Photos for the community tiles on the homepage and /communities."
        />
        <Banner tone="critical" title="Could not load saved community photos">
          Refresh to try again.
        </Banner>
      </div>
    );
  }

  return <CommunityPhotosManager rows={rows} />;
}
