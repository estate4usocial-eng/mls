import Link from "next/link";
import { RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { Banner, StatusBadge } from "@/components/studio/ui";
import { StudioButton } from "@/components/studio/StudioButton";
import { can, type PermissionSubject } from "@/lib/auth/permissions";
import { OWNER_ROLE_KEY, outcomeTone, type AccessMember } from "@/lib/studio/access";
import type { StaffViewer } from "@/lib/studio/staffRules";
import type { AuthUser } from "@/lib/types/domain";
import { cn } from "@/lib/utils/cn";

/**
 * Pieces shared by the four Security screens. The viewer (id, owner flag,
 * permissions) comes from the server-rendered page, so every screen knows on
 * its first paint which controls to show.
 */

export type SecurityViewer = StaffViewer & { email: string };

/** The serializable viewer a server page hands to the Security client screens. */
export function toSecurityViewer(user: AuthUser): SecurityViewer {
  return {
    id: user.id,
    email: user.email,
    isOwner: user.isOwner,
    isSuspended: user.isSuspended,
    permissions: [...user.permissions],
  };
}

const SECTIONS = [
  { href: "/studio/security", label: "Overview", allowed: (v: PermissionSubject) => can(v, "team.view") || can(v, "audit.view") },
  { href: "/studio/security/team", label: "Team", allowed: (v: PermissionSubject) => can(v, "team.view") },
  { href: "/studio/security/roles", label: "Roles and permissions", allowed: (v: PermissionSubject) => can(v, "team.view") },
  { href: "/studio/security/audit", label: "Audit log", allowed: (v: PermissionSubject) => can(v, "audit.view") },
] as const;

/** Tabs across the Security section, filtered to what the viewer may open. */
export function SecurityTabs({ viewer, active }: { viewer: PermissionSubject; active: string }) {
  const items = SECTIONS.filter((section) => section.allowed(viewer));
  if (items.length < 2) return null;
  return (
    <nav aria-label="Security sections" className="-mb-px flex gap-1 overflow-x-auto border-b border-studio-line">
      {items.map((item) => {
        const current = item.href === active;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "inline-flex h-10 shrink-0 items-center border-b-2 px-3 text-small font-medium transition-colors",
              current
                ? "border-studio-ink text-studio-ink"
                : "border-transparent text-studio-muted hover:border-studio-line hover:text-studio-ink",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Error banner for a failed query, with the backend's message and a retry. */
export function QueryErrorBanner({
  error,
  onRetry,
  title = "Couldn't load this",
}: {
  error: unknown;
  onRetry?: () => void;
  title?: string;
}) {
  const message = error instanceof Error ? error.message : "Something went wrong. Please try again.";
  return (
    <Banner
      tone="critical"
      title={title}
      action={
        onRetry ? (
          <StudioButton variant="secondary" size="xs" onClick={onRetry}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden />
            Retry
          </StudioButton>
        ) : undefined
      }
    >
      {message}
    </Banner>
  );
}

/** Centered empty state inside a card. */
export function EmptyPanel({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      {icon ? (
        <span className="mb-3 grid h-11 w-11 place-items-center rounded-full bg-studio-chip text-studio-muted" aria-hidden>
          {icon}
        </span>
      ) : null}
      <p className="text-[1rem] font-semibold text-studio-ink">{title}</p>
      {children ? <p className="mt-1 max-w-sm text-small text-studio-muted">{children}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

function initials(source: string) {
  const text = source.trim();
  if (!text) return "?";
  const words = text.split(/[\s@._-]+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[1][0] : text.slice(0, 2);
  return letters.toUpperCase();
}

export function MemberAvatar({ label, self, owner }: { label: string; self?: boolean; owner?: boolean }) {
  return (
    <span
      className={cn(
        "grid h-9 w-9 shrink-0 place-items-center rounded-full text-caption font-semibold tracking-wide",
        self ? "bg-studio-ink text-white" : owner ? "bg-studio-accent-soft text-studio-accent-dark" : "bg-studio-chip text-studio-ink-soft",
      )}
      aria-hidden="true"
    >
      {initials(label)}
    </span>
  );
}

export function RoleBadge({ role, isOwner }: { role: AccessMember["role"]; isOwner?: boolean }) {
  if (!role) return <StatusBadge tone="neutral">No role</StatusBadge>;
  const tone = role.key === OWNER_ROLE_KEY || isOwner ? "ink" : role.key === "manager" ? "accent" : "neutral";
  return (
    <StatusBadge tone={tone} dot={false}>
      {role.name}
    </StatusBadge>
  );
}

export function OutcomeBadge({ outcome }: { outcome: string }) {
  const label = outcome === "success" ? "Success" : outcome === "denied" ? "Denied" : outcome === "failed" ? "Failed" : outcome || "—";
  return <StatusBadge tone={outcomeTone(outcome)}>{label}</StatusBadge>;
}

export function SuspendedBadge({ reason }: { reason?: string }) {
  return (
    <span title={reason ? `Reason: ${reason}` : undefined}>
      <StatusBadge tone="danger">Suspended</StatusBadge>
    </span>
  );
}
