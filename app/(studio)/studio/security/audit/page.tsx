import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AuditLog } from "@/components/studio/security/AuditLog";
import { SecurityTabs, toSecurityViewer } from "@/components/studio/security/shared";
import { requireStudioPermission } from "@/lib/auth/session";
import type { AuditFilters } from "@/lib/studio/access";

export const metadata: Metadata = { title: "Audit log" };
export const dynamic = "force-dynamic";

type Search = { actor?: string; module?: string; action?: string; outcome?: string; q?: string };

const OUTCOMES = new Set(["success", "denied", "failed"]);

/** Filterable, paginated audit log. Links can preset filters (?actor=12&outcome=denied). */
export default async function SecurityAuditPage({ searchParams }: { searchParams: Promise<Search> }) {
  const session = await requireStudioPermission("audit.view");
  if (!session) notFound();
  const viewer = toSecurityViewer(session.user);
  const params = await searchParams;
  const clip = (value: string | undefined, max = 120) => (value ?? "").trim().slice(0, max);
  const outcome = clip(params.outcome);

  const initial: Partial<AuditFilters> = {
    actor: clip(params.actor, 254),
    module: clip(params.module, 32),
    action: clip(params.action, 64),
    outcome: OUTCOMES.has(outcome) ? (outcome as AuditFilters["outcome"]) : "",
    q: clip(params.q),
  };

  return <AuditLog viewer={viewer} initial={initial} tabs={<SecurityTabs viewer={viewer} active="/studio/security/audit" />} />;
}
