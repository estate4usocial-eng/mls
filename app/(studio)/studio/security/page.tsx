import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MySecurity } from "@/components/studio/security/MySecurity";
import { SecurityOverview } from "@/components/studio/security/SecurityOverview";
import { SecurityTabs, toSecurityViewer } from "@/components/studio/security/shared";
import { PageHeader } from "@/components/studio/ui";
import { canAny } from "@/lib/auth/permissions";
import { requireStudioAccess } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Security" };
export const dynamic = "force-dynamic";

/**
 * Security overview: team and audit counts, chain integrity, recent activity
 * (team.view or audit.view) and "My security" (every Studio member: their own
 * two-step verification, backup codes and recent sign-ins).
 */
export default async function SecurityOverviewPage() {
  const session = await requireStudioAccess();
  if (!session) notFound();
  const viewer = toSecurityViewer(session.user);
  const seesOverview = canAny(session.user, ["team.view", "audit.view"]);

  if (!seesOverview) {
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Security"
          title="My security"
          description="Two-step verification, backup codes and recent sign-ins."
        />
        <MySecurity viewer={viewer} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Security"
        title="Security"
        description="Who can reach the Studio, what they did in the last day, and whether the audit trail is intact."
      />
      <SecurityTabs viewer={viewer} active="/studio/security" />
      <SecurityOverview viewer={viewer} />
      <MySecurity viewer={viewer} />
    </div>
  );
}
