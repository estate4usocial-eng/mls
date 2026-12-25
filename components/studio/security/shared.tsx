import Link from "next/link";
import { AlertTriangle, RefreshCw, Search, X } from "lucide-react";
import type { ReactNode } from "react";
import { Banner, StatusBadge } from "@/components/studio/ui";
import { StudioButton } from "@/components/studio/StudioButton";
import { ACTION_LABELS, can, type ActionKey, type PermissionSubject } from "@/lib/auth/permissions";
import { OWNER_ROLE_KEY, outcomeTone, type AccessMember, type AccessRole } from "@/lib/studio/access";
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
              "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-studio-accent-dark",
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

/** Small uppercase heading that separates groups on a page ("Your personal settings"). */
export function SectionLabel({ children, description, className }: { children: ReactNode; description?: ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <h2 className="text-[0.6875rem] font-bold uppercase tracking-[0.14em] text-studio-muted">{children}</h2>
      {description ? <p className="mt-1 text-small text-studio-muted">{description}</p> : null}
    </div>
  );
}

/** Search box used by the Team and Audit log toolbars. */
export function SearchField({
  value,
  onChange,
  placeholder,
  label,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  /** Accessible name for the input. */
  label: string;
  className?: string;
}) {
  return (
    <div className={cn("relative min-w-0", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-studio-subtle" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="h-9 w-full rounded-lg border border-studio-input bg-white pl-9 pr-9 text-small text-studio-ink placeholder:text-studio-subtle focus:border-studio-accent-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-studio-accent/30 [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-md text-studio-subtle hover:bg-studio-hover hover:text-studio-ink focus-visible:outline-2 focus-visible:outline-studio-accent-dark"
          aria-label="Clear search"
        >
          <X className="h-3.5 w-3.5" aria-hidden />
        </button>
      ) : null}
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

export function MemberAvatar({
  label,
  self,
  owner,
  size = "md",
}: {
  label: string;
  self?: boolean;
  owner?: boolean;
  size?: "sm" | "md";
}) {
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-full font-semibold tracking-wide",
        size === "sm" ? "h-7 w-7 text-[0.625rem]" : "h-9 w-9 text-caption",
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

/** Active / Suspended. */
export function MemberStatusBadge({ member }: { member: Pick<AccessMember, "is_suspended" | "suspension_reason"> }) {
  return member.is_suspended ? <SuspendedBadge reason={member.suspension_reason} /> : <StatusBadge tone="success">Active</StatusBadge>;
}

/** Two-step verification on / not set up; nothing on a backend that doesn't report it. */
export function TwoStepBadge({ enrolled }: { enrolled: boolean | undefined }) {
  if (enrolled === undefined) return null;
  return enrolled ? (
    <span title="Signs in with a code from an authenticator app.">
      <StatusBadge tone="success">Two-step on</StatusBadge>
    </span>
  ) : (
    <span title="They'll be asked to set it up at their next sign-in.">
      <StatusBadge tone="warning">No two-step</StatusBadge>
    </span>
  );
}

/** Plain name for a permission action ("permanent_delete" → "Permanently delete"). */
export function actionName(action: string, fallback?: string): string {
  return ACTION_LABELS[action as ActionKey] ?? (fallback || action.replace(/_/g, " "));
}

/** Marker for actions that ask for a fresh two-step code (Export, Permanently delete). */
export function SensitiveMark({ className }: { className?: string }) {
  return (
    <span
      className={cn("inline-flex items-center gap-1 text-[0.625rem] font-semibold uppercase tracking-[0.06em] text-studio-warning", className)}
      title="Sensitive: asks for a fresh two-step code"
    >
      <AlertTriangle className="h-3 w-3" aria-hidden />
      Sensitive
    </span>
  );
}

/**
 * Role picker as a list of radio cards, each with the role's one-line
 * description, so the choice is clear without knowing the role names.
 */
export function RolePicker({
  name,
  legend,
  roles,
  value,
  onChange,
  currentKey,
  isDisabled,
  required,
  hint,
}: {
  name: string;
  legend: string;
  roles: AccessRole[];
  value: string;
  onChange: (key: string) => void;
  /** Marks the member's current role. */
  currentKey?: string;
  isDisabled?: (role: AccessRole) => boolean;
  required?: boolean;
  hint?: ReactNode;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-small font-semibold text-studio-ink">
        {legend}
        {required ? <span className="ml-0.5 text-studio-danger" aria-hidden>*</span> : null}
      </legend>
      {hint ? <p className="-mt-0.5 mb-2 text-caption text-studio-muted">{hint}</p> : null}
      {roles.length === 0 ? (
        <p className="rounded-[10px] border border-studio-line bg-studio-soft px-3 py-3 text-small text-studio-muted">No roles available.</p>
      ) : (
        <div className="max-h-[22rem] space-y-2 overflow-y-auto pr-0.5">
          {roles.map((role) => {
            const disabled = isDisabled?.(role) ?? false;
            const checked = value === role.key;
            const id = `${name}-${role.key}`;
            return (
              <label
                key={role.key}
                htmlFor={id}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-[10px] border px-3 py-2.5 transition-colors",
                  "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-studio-accent-dark",
                  checked ? "border-studio-ink bg-studio-soft" : "border-studio-line bg-white hover:border-studio-input hover:bg-studio-hover",
                  disabled && "cursor-not-allowed opacity-55 hover:border-studio-line hover:bg-white",
                )}
              >
                <input
                  id={id}
                  type="radio"
                  name={name}
                  value={role.key}
                  checked={checked}
                  disabled={disabled}
                  required={required}
                  onChange={() => onChange(role.key)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-studio-ink"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5 text-small font-semibold text-studio-ink">
                    {role.name}
                    {currentKey === role.key ? (
                      <StatusBadge dot={false} className="h-5 px-2">
                        Current
                      </StatusBadge>
                    ) : null}
                  </span>
                  <span className="mt-0.5 block text-caption text-studio-muted">
                    {role.description || (role.is_owner || role.key === OWNER_ROLE_KEY ? "Full access to everything." : "No description yet.")}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}
