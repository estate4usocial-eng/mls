"use client";

import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  FileClock,
  KeyRound,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  ShieldX,
  UserPlus,
  UserX,
  Users,
} from "lucide-react";
import { Card, CardHeader, StatCard, StatGrid } from "@/components/studio/ui";
import { formatDateTime, timeAgo } from "@/components/studio/users/format";
import { Skeleton } from "@/components/ui/States";
import { can } from "@/lib/auth/permissions";
import { useChainVerification, useSecurityOverview } from "@/lib/queries/access";
import type { AuditEntry, ChainVerification } from "@/lib/studio/access";
import { describeAuditEntry } from "@/lib/studio/auditText";
import { canAddMembers } from "@/lib/studio/staffRules";
import { cn } from "@/lib/utils/cn";
import { formatNumber } from "@/lib/utils/format";
import { OverviewBody } from "./skeletons";
import { EmptyPanel, MemberAvatar, OutcomeBadge, QueryErrorBanner, type SecurityViewer } from "./shared";

function plural(count: number, one: string, many: string) {
  return `${formatNumber(count)} ${count === 1 ? one : many}`;
}

/* ------------------------------------------------------------ Needs attention */

type Attention = {
  key: string;
  tone: "danger" | "warning";
  icon: LucideIcon;
  title: string;
  detail: string;
  href?: string;
  linkLabel?: string;
};

function AttentionPanel({ items }: { items: Attention[] }) {
  return (
    <Card>
      <CardHeader
        title="Needs attention"
        description={items.length ? "Things worth checking, most important first." : undefined}
      />
      {items.length === 0 ? (
        <div className="mt-4 flex items-start gap-3 rounded-[10px] border border-[#cfe6da] bg-studio-success-soft px-4 py-3.5">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-studio-success" aria-hidden />
          <div>
            <p className="text-small font-semibold text-studio-ink">Nothing needs your attention</p>
            <p className="mt-0.5 text-caption text-studio-ink-soft">
              Everyone has two-step verification, no one is suspended, and there were no failed sign-ins in the last 24 hours.
            </p>
          </div>
        </div>
      ) : (
        <ul className="mt-4 space-y-2">
          {items.map((item) => {
            const Icon = item.icon;
            const body = (
              <>
                <span
                  className={cn(
                    "grid h-9 w-9 shrink-0 place-items-center rounded-full",
                    item.tone === "danger" ? "bg-studio-danger-soft text-studio-danger" : "bg-studio-warning-soft text-studio-warning",
                  )}
                  aria-hidden
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-small font-semibold text-studio-ink">{item.title}</span>
                  <span className="mt-0.5 block text-caption text-studio-muted">{item.detail}</span>
                </span>
                {item.href ? (
                  <span className="inline-flex shrink-0 items-center gap-1 text-caption font-semibold text-studio-ink">
                    {item.linkLabel ?? "Review"}
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                  </span>
                ) : null}
              </>
            );
            const box = "flex items-center gap-3 rounded-[10px] border border-studio-line px-3.5 py-3";
            return (
              <li key={item.key}>
                {item.href ? (
                  <Link
                    href={item.href}
                    className={cn(
                      box,
                      "transition-colors hover:border-studio-input hover:bg-studio-hover",
                      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-studio-accent-dark",
                    )}
                  >
                    {body}
                  </Link>
                ) : (
                  <div className={box}>{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/* -------------------------------------------------------------- Quick actions */

type QuickAction = { href: string; label: string; detail: string; icon: LucideIcon };

function QuickActions({ actions }: { actions: QuickAction[] }) {
  if (actions.length === 0) return null;
  return (
    <Card>
      <CardHeader title="Quick actions" headingLevel={3} />
      <ul className="mt-3 -mx-2 space-y-0.5">
        {actions.map((action) => {
          const Icon = action.icon;
          return (
            <li key={action.href}>
              <Link
                href={action.href}
                className="group flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-studio-hover focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-studio-accent-dark"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-studio-line-soft text-studio-ink-soft" aria-hidden>
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-small font-semibold text-studio-ink">{action.label}</span>
                  <span className="block text-caption text-studio-muted">{action.detail}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-studio-subtle transition-transform group-hover:translate-x-0.5" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/* --------------------------------------------------------- Audit log check */

function IntegrityCard({
  canAudit,
  verifying,
  result,
  verifyError,
  fallbackOk,
}: {
  canAudit: boolean;
  verifying: boolean;
  result: ChainVerification | undefined;
  verifyError: unknown;
  fallbackOk: boolean | undefined;
}) {
  const ok = result ? result.ok : fallbackOk;
  const Icon = ok === undefined ? ShieldAlert : ok ? ShieldCheck : ShieldX;

  return (
    <Card>
      <CardHeader title="Audit log check" headingLevel={3} />
      {canAudit && verifying ? (
        <div className="mt-4 flex items-center gap-3" role="status" aria-label="Checking the audit log">
          <Skeleton className="h-10 w-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3 w-48" />
          </div>
        </div>
      ) : (
        <div className="mt-4 flex items-start gap-3">
          <span
            className={cn(
              "grid h-10 w-10 shrink-0 place-items-center rounded-full",
              ok === undefined
                ? "bg-studio-chip text-studio-muted"
                : ok
                  ? "bg-studio-success-soft text-studio-success"
                  : "bg-studio-danger-soft text-studio-danger",
            )}
            aria-hidden
          >
            <Icon className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-studio-ink">
              {ok === undefined ? "Couldn't check" : ok ? "Nothing has been altered" : "The log may have been altered"}
            </p>
            <p className="mt-0.5 text-caption text-studio-muted">
              {result
                ? result.ok
                  ? `All ${formatNumber(result.checked)} entries checked. No entry has been edited or deleted.`
                  : `Entry #${result.first_broken_id ?? "?"} doesn't match the entries around it. Someone may have changed the database directly. Tell your developer.`
                : verifyError
                  ? verifyError instanceof Error
                    ? verifyError.message
                    : "The check couldn't run. Try again later."
                  : "Each entry is linked to the one before it, so any edit or deletion is detected."}
            </p>
            {result && !result.ok && canAudit ? (
              <Link href="/studio/security/audit" className="mt-2 inline-block text-caption font-semibold text-studio-danger hover:underline">
                Open the audit log
              </Link>
            ) : null}
          </div>
        </div>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------ Recent activity */

function RecentList({ entries }: { entries: AuditEntry[] }) {
  const now = new Date();
  if (entries.length === 0) {
    return (
      <EmptyPanel icon={<FileClock className="h-5 w-5" />} title="No activity yet">
        Sign-ins and changes by your team will appear here.
      </EmptyPanel>
    );
  }
  return (
    <>
      <ul className="mt-3 divide-y divide-studio-line-soft">
        {entries.map((entry) => (
          <li key={entry.id} className="flex items-start gap-3 py-3">
            <MemberAvatar label={entry.actor_email || "System"} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="text-small text-studio-ink">
                <span className="font-semibold">{entry.actor_email || "System"}</span>{" "}
                <span className="text-studio-ink-soft">{lowerFirst(describeAuditEntry(entry))}</span>
              </p>
              <p className="mt-0.5 text-caption text-studio-muted">
                <time dateTime={entry.created_at} title={formatDateTime(entry.created_at)}>
                  {timeAgo(entry.created_at, now)}
                </time>
                {entry.actor_role ? ` · ${entry.actor_role}` : ""}
              </p>
            </div>
            {entry.outcome !== "success" ? (
              <div className="shrink-0">
                <OutcomeBadge outcome={entry.outcome} />
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      <Link
        href="/studio/security/audit"
        className="mt-1 inline-flex items-center gap-1 text-caption font-semibold text-studio-ink hover:underline"
      >
        See the full audit log <ArrowRight className="h-3.5 w-3.5" aria-hidden />
      </Link>
    </>
  );
}

/** "Signed in" → "signed in", leaving names and acronyms alone. */
function lowerFirst(text: string) {
  return /^[A-Z][a-z]/.test(text) ? text[0].toLowerCase() + text.slice(1) : text;
}

/* ------------------------------------------------------------------- Overview */

export function SecurityOverview({ viewer }: { viewer: SecurityViewer }) {
  const overview = useSecurityOverview(viewer.id);
  const canTeam = can(viewer, "team.view");
  const canAudit = can(viewer, "audit.view");
  const verify = useChainVerification(viewer.id, canAudit);

  if (overview.isPending) {
    return (
      <div role="status" aria-label="Loading security overview">
        <OverviewBody />
      </div>
    );
  }
  if (overview.isError) {
    return <QueryErrorBanner title="Couldn't load the security overview" error={overview.error} onRetry={() => void overview.refetch()} />;
  }

  const data = overview.data;
  // Members who haven't set up an authenticator yet (older backends omit it).
  const withoutMfa = typeof data.staff_without_mfa === "number" ? data.staff_without_mfa : 0;
  const chainOk = verify.data ? verify.data.ok : data.chain_ok;

  const attention: Attention[] = [];
  if (chainOk === false) {
    attention.push({
      key: "chain",
      tone: "danger",
      icon: ShieldX,
      title: "The audit log may have been altered",
      detail: "An entry doesn't match the ones around it. Tell your developer straight away.",
      href: canAudit ? "/studio/security/audit" : undefined,
      linkLabel: "Open log",
    });
  }
  if (withoutMfa > 0) {
    attention.push({
      key: "mfa",
      tone: "warning",
      icon: ShieldOff,
      title: `${plural(withoutMfa, "member hasn't", "members haven't")} set up two-step verification`,
      detail: "They'll be asked to set it up the next time they sign in.",
      href: canTeam ? "/studio/security/team?show=no-two-step" : undefined,
      linkLabel: "See who",
    });
  }
  if (data.failed_logins_24h > 0) {
    attention.push({
      key: "failed",
      tone: "warning",
      icon: UserX,
      title: `${plural(data.failed_logins_24h, "failed sign-in", "failed sign-ins")} in the last 24 hours`,
      detail: "A wrong password or code was entered for a team email. A few are normal; many may mean someone is guessing.",
      href: canAudit ? "/studio/security/audit?action=auth.login_failed" : undefined,
    });
  }
  if (data.denied_24h > 0) {
    attention.push({
      key: "denied",
      tone: "warning",
      icon: ShieldAlert,
      title: `${plural(data.denied_24h, "blocked request", "blocked requests")} in the last 24 hours`,
      detail: "Someone tried to do something their role doesn't allow. They may need a different role.",
      href: canAudit ? "/studio/security/audit?outcome=denied" : undefined,
    });
  }
  if (data.suspended_total > 0) {
    attention.push({
      key: "suspended",
      tone: "warning",
      icon: UserX,
      title: `${plural(data.suspended_total, "member is", "members are")} suspended`,
      detail: "They can't sign in until an Owner reinstates them.",
      href: canTeam ? "/studio/security/team?show=suspended" : undefined,
    });
  }

  const quickActions: QuickAction[] = [];
  if (canAddMembers(viewer)) {
    quickActions.push({ href: "/studio/security/team?add=1", label: "Add a team member", detail: "Invite someone by email", icon: UserPlus });
  }
  if (canTeam) {
    quickActions.push({
      href: "/studio/security/roles",
      label: viewer.isOwner ? "Manage roles" : "View roles",
      detail: viewer.isOwner ? "Choose what each role can do" : "See what each role can do",
      icon: KeyRound,
    });
  }
  if (canAudit) {
    quickActions.push({ href: "/studio/security/audit", label: "View the audit log", detail: "Every sign-in and change", icon: FileClock });
  }

  return (
    <div className="space-y-5">
      <StatGrid>
        <StatCard
          label="Team members"
          value={formatNumber(data.staff_total)}
          icon={Users}
          hint={
            data.suspended_total
              ? `People who can use the Studio · ${formatNumber(data.suspended_total)} suspended`
              : "People who can use the Studio"
          }
          href={canTeam ? "/studio/security/team" : undefined}
        />
        <StatCard
          label="Roles"
          value={formatNumber(data.roles_total)}
          icon={KeyRound}
          tone="accent"
          hint="Sets of permissions you give to people"
          href={canTeam ? "/studio/security/roles" : undefined}
        />
        <StatCard
          label="Activity · last 24 h"
          value={formatNumber(data.events_24h)}
          icon={FileClock}
          hint="Sign-ins and changes recorded in the audit log"
          href={canAudit ? "/studio/security/audit" : undefined}
        />
        <StatCard
          label="Failed sign-ins · last 24 h"
          value={formatNumber(data.failed_logins_24h)}
          icon={UserX}
          hint={data.failed_logins_24h ? "Wrong password or code on a team email" : "No wrong passwords or codes"}
          tone={data.failed_logins_24h ? "warning" : "default"}
          href={canAudit ? "/studio/security/audit?action=auth.login_failed" : undefined}
        />
      </StatGrid>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-5">
          <AttentionPanel items={attention} />
          <Card>
            <CardHeader
              title="Recent activity"
              description={canAudit ? "The latest sign-ins and changes, newest first." : "Only people with audit log access can see activity."}
            />
            {canAudit ? <RecentList entries={data.recent} /> : null}
          </Card>
        </div>

        <div className="space-y-5">
          <QuickActions actions={quickActions} />
          <IntegrityCard
            canAudit={canAudit}
            verifying={verify.isPending}
            result={verify.data}
            verifyError={verify.isError ? verify.error : null}
            fallbackOk={data.chain_ok}
          />
          <Card>
            <CardHeader title="How access works" headingLevel={3} />
            <ul className="mt-3 list-disc space-y-2 pl-4 text-caption text-studio-ink-soft marker:text-studio-subtle">
              <li>Each person has one role. The role decides what they can see and do.</li>
              <li>The Owner can give or take away single permissions for one person, and suspend any account.</li>
              <li>Suspending or removing someone signs them out straight away.</li>
              <li>Everyone signs in with a code from an authenticator app. Sensitive changes ask for a fresh code.</li>
              <li>Every sign-in and change is recorded in the audit log, which can&apos;t be edited.</li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
