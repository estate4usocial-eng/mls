/**
 * Shapes and pure helpers for the Studio Security section, built against the
 * backend's `/api/access/` API (RBAC spec §4). The browser reaches it through
 * the same-origin proxy at `/api/studio/access/<path>`, which passes bodies and
 * status codes through unchanged, so these types are the backend's JSON as-is.
 */

import type { StudioRoleRef } from "@/lib/types/domain";

/** Same-origin proxy prefix for every access call. */
export const ACCESS_PROXY = "/api/studio/access";

export const OWNER_ROLE_KEY = "owner";
export const MANAGER_ROLE_KEY = "manager";

/* ------------------------------------------------------------------ Catalogue */

export interface CatalogueModule {
  key: string;
  label: string;
  description: string;
  actions: string[];
}

export interface CatalogueAction {
  key: string;
  label: string;
  description: string;
  sensitive: boolean;
}

export interface AccessCatalogue {
  modules: CatalogueModule[];
  actions: CatalogueAction[];
}

/* ---------------------------------------------------------------------- Roles */

export interface AccessRole {
  key: string;
  name: string;
  description: string;
  permissions: string[];
  is_owner: boolean;
  is_system: boolean;
  member_count: number;
  updated_at: string;
}

export interface RoleInput {
  name: string;
  description?: string;
  permissions: string[];
}

/* ---------------------------------------------------------------------- Staff */

export interface AccessMember {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  role: StudioRoleRef | null;
  granted: string[];
  revoked: string[];
  is_owner: boolean;
  is_suspended: boolean;
  suspended_at: string | null;
  suspension_reason: string;
  last_login: string | null;
  date_joined: string;
  permissions_count: number;
  /**
   * Phase 2: has a confirmed authenticator app. Missing from a backend that
   * predates two-step verification, which the Team table shows as unknown.
   */
  mfa_enrolled?: boolean;
}

/** `GET staff/<id>/` adds the effective permission list. */
export interface AccessMemberDetail extends AccessMember {
  permissions: string[];
}

export type StaffStatus = "" | "active" | "suspended";

export interface StaffFilters {
  q: string;
  role: string;
  status: StaffStatus;
}

export interface AddMemberInput {
  email: string;
  first_name?: string;
  last_name?: string;
  role: string;
}

export interface AddMemberResult {
  member: AccessMember;
  invited: boolean;
}

export interface MemberPatch {
  role?: string;
  granted?: string[];
  revoked?: string[];
}

export interface SuspensionResult {
  id: number;
  email: string;
  is_suspended: boolean;
  suspended_at: string | null;
  suspension_reason: string;
}

/* ---------------------------------------------------------------------- Audit */

export type AuditOutcome = "success" | "denied" | "failed";

export interface AuditEntry {
  id: number;
  created_at: string;
  actor_id: number | null;
  actor_email: string;
  actor_role: string;
  action: string;
  module: string;
  target_type: string;
  target_id: string;
  target_repr: string;
  changes: Record<string, unknown>;
  metadata: Record<string, unknown>;
  ip: string | null;
  user_agent: string;
  outcome: AuditOutcome | string;
}

export interface AuditPage {
  count: number;
  page: number;
  pages: number;
  results: AuditEntry[];
}

export interface AuditFilters {
  actor: string;
  module: string;
  action: string;
  outcome: "" | AuditOutcome;
  /** `YYYY-MM-DD` from a date input, or "". */
  since: string;
  until: string;
  q: string;
  page: number;
}

export const EMPTY_AUDIT_FILTERS: AuditFilters = {
  actor: "",
  module: "",
  action: "",
  outcome: "",
  since: "",
  until: "",
  q: "",
  page: 1,
};

export interface ChainVerification {
  ok: boolean;
  checked: number;
  first_broken_id: number | null;
}

export interface SecurityOverview {
  staff_total: number;
  suspended_total: number;
  roles_total: number;
  events_24h: number;
  denied_24h: number;
  failed_logins_24h: number;
  recent: AuditEntry[];
  chain_ok: boolean;
  /** Phase 2: team members with no confirmed authenticator yet. */
  staff_without_mfa?: number;
}

/* ------------------------------------------------- Two-step verification (Phase 2) */

/** `GET mfa/status/`: the signed-in person's own two-step verification. */
export interface MfaStatus {
  enrolled: boolean;
  confirmed_at: string | null;
  backup_codes_remaining: number;
}

/** Total backup codes a fresh set has. */
export const BACKUP_CODES_PER_SET = 10;

export type LoginMethod = "password" | "google" | "facebook" | "mfa" | "refresh_denied";

export type LoginOutcome =
  | "success"
  | "failed"
  | "mfa_required"
  | "mfa_failed"
  | "blocked_suspended"
  | "locked_out"
  | "session_expired";

/** One row of `GET me/logins/` or `GET staff/<id>/logins/`. */
export interface LoginEvent {
  id: number;
  created_at: string;
  email: string;
  ip: string | null;
  user_agent: string;
  method: LoginMethod | string;
  outcome: LoginOutcome | string;
  /** True when this sign-in passed two-step verification. */
  mfa: boolean;
}

export interface LoginPage {
  count: number;
  page: number;
  pages: number;
  results: LoginEvent[];
}

/** Login history pages hold 50 rows (spec); used when the answer omits `pages`. */
export const LOGINS_PER_PAGE = 50;

/** `POST reauth/`. */
export interface ReauthGrant {
  reauth_token: string;
  expires_in: number;
}

/* -------------------------------------------------------------------- Helpers */

/**
 * A login-history answer as `LoginPage`, whatever shape it came in: the audit
 * log's `{count, page, pages, results}`, DRF's `{count, next, previous,
 * results}`, or a bare list. Rows without an id are dropped.
 */
export function toLoginPage(payload: unknown, requestedPage = 1): LoginPage {
  const record = payload && typeof payload === "object" && !Array.isArray(payload) ? (payload as Record<string, unknown>) : null;
  const rawRows = Array.isArray(payload) ? payload : Array.isArray(record?.results) ? record.results : [];
  const results = rawRows.filter(
    (row): row is LoginEvent => Boolean(row) && typeof row === "object" && typeof (row as { id?: unknown }).id === "number",
  );
  const count = typeof record?.count === "number" ? record.count : results.length;
  const page = typeof record?.page === "number" && record.page > 0 ? record.page : Math.max(1, requestedPage);
  const pages =
    typeof record?.pages === "number" && record.pages >= 0
      ? record.pages
      : Math.max(1, Math.ceil(count / LOGINS_PER_PAGE));
  return { count, page, pages, results };
}

const LOGIN_OUTCOME_TEXT: Record<string, string> = {
  success: "Signed in",
  failed: "Wrong password",
  mfa_required: "Asked for code",
  mfa_failed: "Wrong code",
  blocked_suspended: "Blocked: suspended",
  locked_out: "Locked out",
  session_expired: "Session expired",
};

/** Plain words for a login outcome. */
export function loginOutcomeLabel(outcome: string): string {
  return LOGIN_OUTCOME_TEXT[outcome] ?? humanizeKey(outcome || "unknown");
}

/** Badge tone for a login outcome: success green, refusals red, the rest amber/neutral. */
export function loginOutcomeTone(outcome: string): "success" | "danger" | "warning" | "neutral" {
  if (outcome === "success") return "success";
  if (outcome === "failed" || outcome === "mfa_failed" || outcome === "blocked_suspended" || outcome === "locked_out") {
    return "danger";
  }
  if (outcome === "session_expired") return "warning";
  return "neutral";
}

const LOGIN_METHOD_TEXT: Record<string, string> = {
  password: "Password",
  google: "Google",
  facebook: "Facebook",
  mfa: "Two-step code",
  refresh_denied: "Session refresh",
};

export function loginMethodLabel(method: string): string {
  return LOGIN_METHOD_TEXT[method] ?? humanizeKey(method || "unknown");
}

/**
 * "Chrome on Windows" from a user-agent string, for the sign-in lists. Only a
 * rough guide for a person to recognise their own devices; the raw string is
 * kept for a tooltip.
 */
export function describeUserAgent(userAgent: string | null | undefined): string {
  const ua = (userAgent ?? "").trim();
  if (!ua) return "Unknown device";
  const browser = /Edg(?:e|A|iOS)?\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /Firefox\/|FxiOS\//.test(ua)
        ? "Firefox"
        : /Chrome\/|CriOS\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : /curl|python|okhttp|axios|node/i.test(ua)
              ? "Script"
              : "Browser";
  const os = /iPhone|iPad|iPod/.test(ua)
    ? "iOS"
    : /Android/.test(ua)
      ? "Android"
      : /Windows/.test(ua)
        ? "Windows"
        : /Mac OS X|Macintosh/.test(ua)
          ? "macOS"
          : /CrOS/.test(ua)
            ? "ChromeOS"
            : /Linux/.test(ua)
              ? "Linux"
              : "";
  return os ? `${browser} on ${os}` : browser;
}

/** Query string (with leading `?`, or "") from a flat record, dropping blanks. */
export function toQuery(params: Record<string, string | number | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined) continue;
    const text = String(value).trim();
    if (text) search.set(key, text);
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

export function staffQuery(filters: StaffFilters): string {
  return toQuery({ q: filters.q, role: filters.role, status: filters.status });
}

/**
 * Audit filters → backend query. A bare `until` date means "through the end of
 * that day", so it becomes the next day's start; dates are sent as local-midnight
 * ISO timestamps so the range matches what the person picked in their timezone.
 */
export function auditQuery(filters: AuditFilters): string {
  return toQuery({
    actor: filters.actor,
    module: filters.module,
    action: filters.action,
    outcome: filters.outcome,
    since: dayStartIso(filters.since),
    until: dayStartIso(filters.until, 1),
    q: filters.q,
    page: filters.page > 1 ? filters.page : null,
  });
}

/** Local midnight of `YYYY-MM-DD` (+ `addDays`) as ISO-8601; "" when invalid. */
export function dayStartIso(day: string, addDays = 0): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day.trim());
  if (!match) return "";
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + addDays);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

/** Full name, or the email when the account has no name. */
export function memberName(member: Pick<AccessMember, "first_name" | "last_name" | "email">): string {
  const name = `${member.first_name ?? ""} ${member.last_name ?? ""}`.trim();
  return name || member.email;
}

/** Owners first, then by role position as the roles list orders them, then email. */
export function sortMembers(members: AccessMember[], roleOrder: readonly string[] = []): AccessMember[] {
  const rank = (member: AccessMember) => {
    if (member.is_owner) return -1;
    const index = member.role ? roleOrder.indexOf(member.role.key) : -1;
    return index < 0 ? roleOrder.length : index;
  };
  return [...members].sort((a, b) => rank(a) - rank(b) || a.email.localeCompare(b.email));
}

/**
 * The message to show for a failed access call. The backend answers
 * `{"detail": "..."}`; DRF validation errors arrive as `{"field": ["..."]}`.
 */
export function errorDetail(payload: unknown, fallback: string): string {
  if (typeof payload === "string" && payload.trim() && payload.length <= 300 && !/<[a-z!/]/i.test(payload)) {
    return payload.trim();
  }
  if (!payload || typeof payload !== "object") return fallback;
  const record = payload as Record<string, unknown>;
  for (const key of ["detail", "error", "message"]) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  for (const [field, value] of Object.entries(record)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (typeof first === "string" && first.trim()) {
      return field === "non_field_errors" ? first.trim() : `${humanizeKey(field)}: ${first.trim()}`;
    }
  }
  return fallback;
}

/** `first_name` → "First name". */
export function humanizeKey(key: string): string {
  const text = key.replace(/[_.]+/g, " ").trim();
  return text ? text[0].toUpperCase() + text.slice(1) : key;
}

/** Badge tone for an audit outcome. */
export function outcomeTone(outcome: string): "success" | "danger" | "warning" | "neutral" {
  if (outcome === "success") return "success";
  if (outcome === "denied") return "danger";
  if (outcome === "failed") return "warning";
  return "neutral";
}

const ACTION_TEXT: Record<string, string> = {
  "auth.login": "Signed in",
  "auth.login_failed": "Failed sign-in",
  "auth.logout": "Signed out",
  "access.denied": "Access denied",
  "role.create": "Created a role",
  "role.update": "Updated a role",
  "role.delete": "Deleted a role",
  "staff.add": "Added a team member",
  "staff.update": "Changed a team member's access",
  "staff.remove": "Removed a team member",
  "account.suspend": "Suspended an account",
  "account.reinstate": "Reinstated an account",
  "account.revoke_sessions": "Signed an account out everywhere",
  "account.reset_mfa": "Reset two-step verification",
  "customers.archive": "Archived an account",
  "customers.restore": "Restored an account",
  "customers.delete": "Permanently deleted an account",
  "auth.reauth": "Confirmed it's them",
  "api.post": "Created",
  "api.put": "Replaced",
  "api.patch": "Updated",
  "api.delete": "Deleted",
};

/** Plain-words label for an audit action; unknown actions read as `module verb`. */
export function auditActionLabel(action: string): string {
  const known = ACTION_TEXT[action];
  if (known) return known;
  const [module, verb] = action.split(".", 2);
  if (!verb) return humanizeKey(action);
  return `${humanizeKey(verb)} · ${humanizeKey(module)}`;
}

/** The request path the audit middleware stored, when there is one. */
export function auditPath(entry: Pick<AuditEntry, "metadata">): string {
  const path = entry.metadata?.path;
  return typeof path === "string" ? path : "";
}

/** `{field: {from, to}}` change rows from an entry's `changes`, for display. */
export function changeRows(changes: Record<string, unknown> | null | undefined): Array<{
  field: string;
  from: unknown;
  to: unknown;
}> {
  if (!changes || typeof changes !== "object") return [];
  return Object.entries(changes).map(([field, value]) => {
    if (value && typeof value === "object" && ("from" in value || "to" in value)) {
      const pair = value as { from?: unknown; to?: unknown };
      return { field, from: pair.from ?? null, to: pair.to ?? null };
    }
    return { field, from: null, to: value };
  });
}

/** Compact, readable text for a JSON value in the audit detail panel. */
export function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value) && value.every((item) => typeof item === "string" || typeof item === "number")) {
    return value.length ? value.join(", ") : "—";
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}
