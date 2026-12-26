/**
 * Plain-English sentences for audit log entries ("Changed Jane's role from
 * Editor to Manager"), for the Security screens. The actor is shown next to the
 * sentence, so the sentence starts with the verb. Anything not recognised falls
 * back to the action label and the target, so a new backend action still reads
 * sensibly without a frontend release.
 */

import { MODULE_LABELS, type ModuleKey } from "@/lib/auth/permissions";
import { auditActionLabel, auditPath, changeRows, humanizeKey, type AuditEntry } from "@/lib/studio/access";

type EntryFacts = Pick<AuditEntry, "action" | "target_repr" | "module" | "changes" | "metadata">;

/** "editor" → "Editor"; anything with spaces or capitals is kept as written. */
function readable(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (typeof record.name === "string") return record.name;
    if (typeof record.key === "string") return readable(record.key);
    return "";
  }
  const text = String(value).trim();
  return /^[a-z][a-z0-9_]*$/.test(text) ? humanizeKey(text) : text;
}

function change(entry: EntryFacts, ...fields: string[]): { from: string; to: string } | null {
  const rows = changeRows(entry.changes);
  for (const field of fields) {
    const row = rows.find((item) => item.field === field);
    if (row) return { from: readable(row.from), to: readable(row.to) };
  }
  return null;
}

function hasChange(entry: EntryFacts, ...fields: string[]): boolean {
  const rows = changeRows(entry.changes);
  return rows.some((row) => fields.includes(row.field));
}

function possessive(name: string): string {
  return `${name}'s`;
}

/** Module label for the entry ("Blog"), or "". */
export function auditModuleLabel(module: string | null | undefined): string {
  if (!module) return "";
  return MODULE_LABELS[module as ModuleKey] ?? humanizeKey(module);
}

/** One sentence for what an audit entry records, without the actor. */
export function describeAuditEntry(entry: EntryFacts): string {
  const target = (entry.target_repr ?? "").trim();
  const action = entry.action ?? "";
  const [family = "", verb = ""] = action.split(".", 2);
  const moduleLabel = auditModuleLabel(entry.module);

  switch (action) {
    case "auth.login":
      return "Signed in";
    case "auth.login_failed":
      return target ? `Failed sign-in attempt for ${target}` : "Failed sign-in attempt";
    case "auth.logout":
      return "Signed out";
    case "auth.reauth":
      return "Confirmed their identity with a code";
    case "access.denied": {
      const where = moduleLabel || auditPath(entry);
      return where ? `Was blocked from ${where} (no permission)` : "Was blocked from an action they don't have permission for";
    }
    case "role.create":
      return target ? `Created the ${target} role` : "Created a role";
    case "role.delete":
      return target ? `Deleted the ${target} role` : "Deleted a role";
    case "role.update": {
      const renamed = change(entry, "name");
      if (renamed && renamed.from && renamed.to) return `Renamed the ${renamed.from} role to ${renamed.to}`;
      if (hasChange(entry, "permissions")) return target ? `Changed permissions for the ${target} role` : "Changed a role's permissions";
      return target ? `Updated the ${target} role` : "Updated a role";
    }
    case "account.suspend":
      return target ? `Suspended ${target}` : "Suspended an account";
    case "account.reinstate":
      return target ? `Reinstated ${target}` : "Reinstated an account";
    case "account.revoke_sessions":
      return target ? `Signed ${target} out everywhere` : "Signed an account out everywhere";
    case "account.reset_mfa":
      return target ? `Reset two-step verification for ${target}` : "Reset two-step verification";
    case "customers.archive":
      return target ? `Archived ${target}'s account` : "Archived a customer account";
    case "customers.restore":
      return target ? `Restored ${target}'s account` : "Restored a customer account";
    case "customers.delete":
      return target ? `Permanently deleted ${target}'s account` : "Permanently deleted a customer account";
    default:
      break;
  }

  if (family === "staff" || family === "team") {
    const role = change(entry, "role");
    if (verb === "add" || verb === "create") {
      const as = role?.to ? ` as ${role.to}` : "";
      return target ? `Added ${target} to the team${as}` : `Added a team member${as}`;
    }
    if (verb === "remove" || verb === "delete") {
      return target ? `Removed ${target} from the team` : "Removed a team member";
    }
    if (role && role.to) {
      const who = target ? `${possessive(target)} role` : "a team member's role";
      return role.from ? `Changed ${who} from ${role.from} to ${role.to}` : `Changed ${who} to ${role.to}`;
    }
    if (verb === "role_change") {
      return target ? `Changed ${possessive(target)} role` : "Changed a team member's role";
    }
    if (hasChange(entry, "granted", "revoked")) {
      return target ? `Changed individual permissions for ${target}` : "Changed a team member's individual permissions";
    }
    if (verb === "update" || verb === "change" || verb === "edit") {
      return target ? `Changed access for ${target}` : "Changed a team member's access";
    }
  }

  if (family === "api") {
    const what = target || (moduleLabel ? `an item in ${moduleLabel}` : "an item");
    if (verb === "post") return `Created ${what}`;
    if (verb === "put" || verb === "patch") return `Updated ${what}`;
    if (verb === "delete") return `Deleted ${what}`;
  }

  const label = auditActionLabel(action);
  return target ? `${label}: ${target}` : label;
}
