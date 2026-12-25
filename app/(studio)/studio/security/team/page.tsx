import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SecurityTeam } from "@/components/studio/security/SecurityTeam";
import { SecurityTabs, toSecurityViewer } from "@/components/studio/security/shared";
import { can } from "@/lib/auth/permissions";
import { requireStudioPermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Team" };
export const dynamic = "force-dynamic";

type PageProps = { searchParams: Promise<{ add?: string }> };

/** Staff accounts: roles, status, overrides, suspension. */
export default async function SecurityTeamPage({ searchParams }: PageProps) {
  const session = await requireStudioPermission("team.view");
  if (!session) notFound();
  const viewer = toSecurityViewer(session.user);
  const params = await searchParams;

  const openAdd = params.add === "1" && can(session.user, "team.add");

  return (
    <SecurityTeam
      // Remount when ?add=1 arrives (e.g. from the Create menu while already here).
      key={openAdd ? "add" : "list"}
      viewer={viewer}
      openAddOnMount={openAdd}
      tabs={<SecurityTabs viewer={viewer} active="/studio/security/team" />}
    />
  );
}
