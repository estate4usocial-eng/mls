import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Banner, PageHeader } from "@/components/studio/ui";
import { ConnectionsEditor } from "@/components/studio/ConnectionsEditor";
import { getStudioConnections } from "@/lib/api/integrations";
import { requireStudioPermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Connections" };
export const dynamic = "force-dynamic";

export default async function StudioConnectionsPage() {
  const session = await requireStudioPermission("integrations.view");
  if (!session) notFound();

  let error = "";
  let initial = null;
  try {
    initial = await getStudioConnections(session.token);
  } catch {
    error = "Could not load connections. Refresh to try again.";
  }

  if (error || !initial) {
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Settings"
          title="Connections"
          description="Keys and addresses the live site uses. Saved values override the server; Remove clears only that setting."
        />
        <Banner tone="critical">{error || "Could not load connections."}</Banner>
      </div>
    );
  }

  return <ConnectionsEditor initial={initial} />;
}
