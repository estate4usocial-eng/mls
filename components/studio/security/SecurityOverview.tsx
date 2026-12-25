"use client";

import Link from "next/link";
import { ArrowRight, FileClock, KeyRound, ShieldAlert, ShieldCheck, ShieldOff, ShieldX, UserX, Users } from "lucide-react";
import { Card, CardHeader, StatCard, StatGrid, StatusBadge } from "@/components/studio/ui";
import { formatDateTime, timeAgo } from "@/components/studio/users/format";
import { Skeleton } from "@/components/ui/States";
import { can } from "@/lib/auth/permissions";
import { useChainVerification, useSecurityOverview } from "@/lib/queries/access";
import { auditActionLabel, type AuditEntry } from "@/lib/studio/access";
import { formatNumber } from "@/lib/utils/format";
import { EmptyPanel, OutcomeBadge, QueryErrorBanner, type SecurityViewer } from "./shared";

function ChainBadge({ viewer, fallbackOk }: { viewer: SecurityViewer; fallbackOk: boolean | undefined }) {
  const canAudit = can(viewer, "audit.view");
  const verify = useChainVerification(viewer.id, canAudit);

  if (canAudit && verify.isPending) {
    return (
      <div className="flex items-center gap-3">
        <Skeleton className="h-10 w-10 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-56" />
        </div>
      </div>
    );
  }

  const result = verify.data;
  const ok = result ? result.ok : fallbackOk;
  const Icon = ok === undefined ? ShieldAlert : ok ? ShieldCheck : ShieldX;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span
        className={
          ok === undefined
            ? "grid h-10 w-10 place-items-center rounded-full bg-studio-chip text-studio-muted"
            : ok
              ? "grid h-10 w-10 place-items-center rounded-full bg-studio-success-soft text-studio-success"
              : "grid h-10 w-10 place-items-center rounded-full bg-studio-danger-soft text-studio-danger"
        }
        aria-hidden
      >
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 font-semibold text-studio-ink">
          {ok === undefined ? "Integrity unknown" : ok ? "Audit log intact" : "Audit log tampering detected"}
          {ok === undefined ? null : (
            <StatusBadge tone={ok ? "success" : "danger"}>{ok ? "Chain verified" : "Chain broken"}</StatusBadge>
          )}
        </p>
        <p className="mt-0.5 text-caption text-studio-muted">
          {result
            ? result.ok
              ? `${formatNumber(result.checked)} entries checked. Each entry's hash matches the one before it.`
              : `The hash chain breaks at entry #${result.first_broken_id ?? "?"} after ${formatNumber(result.checked)} checked. An entry was changed or removed outside the app.`
            : verify.isError
              ? verify.error instanceof Error
                ? verify.error.message
                : "Could not verify the chain."
              : "Every audit entry carries the hash of the one before it, so an edit or deletion breaks the chain."}
        </p>
      </div>
      {result && !result.ok && result.first_broken_id ? (
        <Link href="/studio/security/audit" className="text-caption font-semibold text-studio-danger hover:underline">
          Open audit log
        </Link>
      ) : null}
    </div>
  );
}

function RecentList({ entries, linkToAudit }: { entries: AuditEntry[]; linkToAudit: boolean }) {
  const now = new Date();
  if (entries.length === 0) {
    return <EmptyPanel icon={<FileClock className="h-5 w-5" />} title="No activity yet">Staff sign-ins and changes will appear here.</EmptyPanel>;
  }
  return (
    <ul className="mt-2 divide-y divide-studio-line-soft">
      {entries.map((entry) => (
        <li key={entry.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-small font-semibold text-studio-ink">
              {auditActionLabel(entry.action)}
              {entry.target_repr ? <span className="font-normal text-studio-ink-soft"> · {entry.target_repr}</span> : null}
            </p>
            <p className="mt-0.5 truncate text-caption text-studio-muted">
              {entry.actor_email || "System"}
              {entry.actor_role ? ` · ${entry.actor_role}` : ""}
              {entry.ip ? ` · ${entry.ip}` : ""}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <OutcomeBadge outcome={entry.outcome} />
            <time className="whitespace-nowrap text-caption text-studio-subtle" dateTime={entry.created_at} title={formatDateTime(entry.created_at)}>
              {timeAgo(entry.created_at, now)}
            </time>
          </div>
        </li>
      ))}
      {linkToAudit ? (
        <li className="pt-3">
          <Link href="/studio/security/audit" className="inline-flex items-center gap-1 text-caption font-semibold text-studio-ink hover:underline">
            Full audit log <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </li>
      ) : null}
    </ul>
  );
}

function OverviewSkeleton() {
  return (
    <div role="status" aria-label="Loading security overview" className="space-y-5">
      <StatGrid>
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="space-y-3 rounded-studio-card border border-studio-line bg-white p-[18px] shadow-studio">
            <Skeleton className="h-2.5 w-24" />
            <Skeleton className="h-7 w-16" />
            <Skeleton className="h-3 w-28" />
          </div>
        ))}
      </StatGrid>
      <Card>
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton key={index} className="h-10 w-full" />
          ))}
        </div>
      </Card>
    </div>
  );
}

export function SecurityOverview({ viewer }: { viewer: SecurityViewer }) {
  const overview = useSecurityOverview(viewer.id);
  const canTeam = can(viewer, "team.view");
  const canAudit = can(viewer, "audit.view");

  if (overview.isPending) return <OverviewSkeleton />;
  if (overview.isError) {
    return <QueryErrorBanner title="Couldn't load the security overview" error={overview.error} onRetry={() => void overview.refetch()} />;
  }

  const data = overview.data;
  // Phase 2: members who haven't set up an authenticator yet (older backends omit it).
  const withoutMfa = typeof data.staff_without_mfa === "number" ? data.staff_without_mfa : 0;
  const alarming = data.denied_24h > 0 || data.failed_logins_24h > 0 || withoutMfa > 0;

  const mfaCard =
    withoutMfa > 0 ? (
      <StatCard
        label="Without two-step"
        value={formatNumber(withoutMfa)}
        icon={ShieldOff}
        tone="warning"
        hint="Must set it up at their next sign-in"
        href={canTeam ? "/studio/security/team" : undefined}
      />
    ) : null;

  const stats = (
    <>
        <StatCard
          label="Team members"
          value={formatNumber(data.staff_total)}
          icon={Users}
          hint={data.suspended_total ? `${formatNumber(data.suspended_total)} suspended` : "None suspended"}
          href={canTeam ? "/studio/security/team" : undefined}
        />
        <StatCard
          label="Roles"
          value={formatNumber(data.roles_total)}
          icon={KeyRound}
          tone="accent"
          hint="Permission sets"
          href={canTeam ? "/studio/security/roles" : undefined}
        />
        <StatCard
          label="Events · 24 h"
          value={formatNumber(data.events_24h)}
          icon={FileClock}
          hint={data.denied_24h ? `${formatNumber(data.denied_24h)} access denied` : "No access denied"}
          tone={data.denied_24h ? "warning" : "default"}
          href={canAudit ? "/studio/security/audit" : undefined}
        />
        <StatCard
          label="Failed sign-ins · 24 h"
          value={formatNumber(data.failed_logins_24h)}
          icon={UserX}
          hint="Wrong password on a staff email"
          tone={data.failed_logins_24h ? "warning" : "default"}
          href={canAudit ? "/studio/security/audit?action=auth.login_failed" : undefined}
        />
      {mfaCard}
    </>
  );

  return (
    <div className="space-y-5">
      {mfaCard ? (
        // Five tiles: StatGrid's four columns would leave the fifth alone on a row.
        <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">{stats}</div>
      ) : (
        <StatGrid>{stats}</StatGrid>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        {canAudit ? (
          <Card>
            <CardHeader title="Recent activity" description="The last 10 entries in the audit log." />
            <RecentList entries={data.recent} linkToAudit={canAudit} />
          </Card>
        ) : (
          <Card>
            <CardHeader
              title="Recent activity"
              description="Audit log entries are visible to people with audit log access."
            />
          </Card>
        )}

        <div className="space-y-5">
          <Card>
            <CardHeader title="Audit log integrity" headingLevel={3} />
            <div className="mt-4">
              <ChainBadge viewer={viewer} fallbackOk={data.chain_ok} />
            </div>
          </Card>
          {alarming ? (
            <Card className="border-[#ecdcb4] bg-studio-warning-soft">
              <CardHeader
                title="Worth a look"
                headingLevel={3}
                description={[
                  data.denied_24h || data.failed_logins_24h
                    ? [
                        data.denied_24h ? `${formatNumber(data.denied_24h)} denied request${data.denied_24h === 1 ? "" : "s"}` : null,
                        data.failed_logins_24h
                          ? `${formatNumber(data.failed_logins_24h)} failed sign-in${data.failed_logins_24h === 1 ? "" : "s"}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" and ")
                        .concat(" in the last 24 hours.")
                    : null,
                  withoutMfa
                    ? `${formatNumber(withoutMfa)} team member${withoutMfa === 1 ? " hasn't" : "s haven't"} set up two-step verification.`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" ")}
              />
              {canAudit ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {data.denied_24h ? (
                    <Link href="/studio/security/audit?outcome=denied" className="text-caption font-semibold text-studio-ink hover:underline">
                      See denied requests
                    </Link>
                  ) : null}
                  {data.failed_logins_24h ? (
                    <Link href="/studio/security/audit?action=auth.login_failed" className="text-caption font-semibold text-studio-ink hover:underline">
                      See failed sign-ins
                    </Link>
                  ) : null}
                </div>
              ) : null}
              {withoutMfa && canTeam ? (
                <div className="mt-2">
                  <Link href="/studio/security/team" className="text-caption font-semibold text-studio-ink hover:underline">
                    See who hasn&apos;t set it up
                  </Link>
                </div>
              ) : null}
            </Card>
          ) : null}
          <Card>
            <CardHeader title="How access works" headingLevel={3} />
            <ul className="mt-3 space-y-2 text-caption text-studio-ink-soft">
              <li>Each team member has one role. The role decides which screens and actions they can use.</li>
              <li>The Owner can grant or revoke single permissions for one person, and suspend any account.</li>
              <li>Suspending an account or removing someone from the team signs them out at once.</li>
              <li>Everyone signs in with a code from an authenticator app, and sensitive changes ask for a fresh code.</li>
              <li>Every sign-in, change and refused request is written to a tamper-evident audit log.</li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
