import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RolesMatrix } from "@/components/studio/security/RolesMatrix";
import { SecurityTabs, toSecurityViewer } from "@/components/studio/security/shared";
import { requireStudioPermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Roles and permissions" };
export const dynamic = "force-dynamic";

/** Module x action matrix per role. Editable by the Owner only. */
export default async function SecurityRolesPage() {
  const session = await requireStudioPermission("team.view");
  if (!session) notFound();
  const viewer = toSecurityViewer(session.user);

  return <RolesMatrix viewer={viewer} tabs={<SecurityTabs viewer={viewer} active="/studio/security/roles" />} />;
}
