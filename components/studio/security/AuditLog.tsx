"use client";

import { Fragment, useState, type ReactNode } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, FileClock, Search, X } from "lucide-react";
import { studioTd, studioTh } from "@/components/studio/chrome";
import { StudioButton } from "@/components/studio/StudioButton";
import { StudioToolbarSelect } from "@/components/studio/StudioSelect";
import { Card, PageHeader, StatusBadge } from "@/components/studio/ui";
import { formatDateTime, timeAgo } from "@/components/studio/users/format";
import { Skeleton } from "@/components/ui/States";
import { MODULE_KEYS, MODULE_LABELS } from "@/lib/auth/permissions";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { useAuditLog } from "@/lib/queries/access";
import {
  EMPTY_AUDIT_FILTERS,
  auditActionLabel,
  auditPath,
  changeRows,
  displayValue,
  humanizeKey,
  type AuditEntry,
  type AuditFilters,
  type AuditOutcome,
} from "@/lib/studio/access";
import { cn } from "@/lib/utils/cn";
import { formatNumber } from "@/lib/utils/format";
import { EmptyPanel, OutcomeBadge, QueryErrorBanner, type SecurityViewer } from "./shared";

const KNOWN_ACTIONS = [
  "auth.login",
  "auth.login_failed",
  "auth.logout",
  "access.denied",
  "role.create",
  "role.update",
  "role.delete",
  "staff.add",
  "staff.update",
  "staff.remove",
  "account.suspend",
  "account.reinstate",
  "account.revoke_sessions",
  "api.post",
  "api.put",
  "api.patch",
  "api.delete",
];

const OUTCOMES: Array<{ value: "" | AuditOutcome; label: string }> = [
  { value: "", label: "Any outcome" },
  { value: "success", label: "Success" },
  { value: "denied", label: "Denied" },
  { value: "failed", label: "Failed" },
];

const dateInput =
  "h-9 rounded-lg border border-studio-input bg-white px-2.5 text-small text-studio-ink focus:border-studio-accent-dark focus:outline-none";

function TextFilter({
  value,
  onChange,
  placeholder,
  label,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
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
        className="h-9 w-full rounded-lg border border-studio-input bg-white pl-9 pr-8 text-small text-studio-ink placeholder:text-studio-subtle focus:border-studio-accent-dark focus:outline-none"
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          className="absolute right-1.5 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-md text-studio-subtle hover:bg-studio-hover hover:text-studio-ink"
          aria-label={`Clear ${label.toLowerCase()}`}
        >
          <X className="h-3.5 w-3.5" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-studio-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-small text-studio-ink">{children}</dd>
    </div>
  );
}

function EntryDetails({ entry }: { entry: AuditEntry }) {
  const changes = changeRows(entry.changes);
  const metadata = entry.metadata ?? {};
  const method = typeof metadata.method === "string" ? metadata.method : "";
  const status = typeof metadata.status === "number" || typeof metadata.status === "string" ? String(metadata.status) : "";
  const view = typeof metadata.view === "string" ? metadata.view : typeof metadata.view_name === "string" ? metadata.view_name : "";
  const path = auditPath(entry);
  const hasMetadata = Object.keys(metadata).length > 0;

  return (
    <div className="space-y-4 bg-studio-soft px-4 py-4 sm:px-6">
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-4">
        <Detail label="Entry">#{entry.id}</Detail>
        <Detail label="When">{formatDateTime(entry.created_at)}</Detail>
        <Detail label="Actor">
          {entry.actor_email || "System / anonymous"}
          {entry.actor_id ? <span className="text-studio-muted"> · id {entry.actor_id}</span> : null}
          {entry.actor_role ? <span className="text-studio-muted"> · {entry.actor_role}</span> : null}
        </Detail>
        <Detail label="Module">{entry.module ? humanizeKey(entry.module) : "—"}</Detail>
        <Detail label="Target">
          {entry.target_repr || "—"}
          {entry.target_type ? (
            <span className="block text-caption text-studio-muted">
              {entry.target_type}
              {entry.target_id ? ` #${entry.target_id}` : ""}
            </span>
          ) : null}
        </Detail>
        <Detail label="Request">
          {path || method ? (
            <span className="font-mono text-caption">
              {[method, path].filter(Boolean).join(" ")}
              {status ? ` → ${status}` : ""}
            </span>
          ) : (
            "—"
          )}
          {view ? <span className="block text-caption text-studio-muted">{view}</span> : null}
        </Detail>
        <Detail label="IP address">{entry.ip || "—"}</Detail>
        <Detail label="Browser">
          <span className="text-caption">{entry.user_agent || "—"}</span>
        </Detail>
      </dl>

      <div>
        <p className="text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-studio-muted">Changes</p>
        {changes.length === 0 ? (
          <p className="mt-1 text-small text-studio-muted">No field changes recorded.</p>
        ) : (
          <div className="mt-1.5 overflow-x-auto rounded-lg border border-studio-line bg-white">
            <table className="w-full min-w-[32rem] border-collapse text-left text-caption">
              <thead>
                <tr className="text-studio-muted">
                  <th scope="col" className="border-b border-studio-line px-3 py-2 font-semibold">Field</th>
                  <th scope="col" className="border-b border-studio-line px-3 py-2 font-semibold">Before</th>
                  <th scope="col" className="border-b border-studio-line px-3 py-2 font-semibold">After</th>
                </tr>
              </thead>
              <tbody>
                {changes.map((row) => (
                  <tr key={row.field} className="align-top">
                    <td className="border-b border-studio-line-soft px-3 py-2 font-semibold text-studio-ink">{humanizeKey(row.field)}</td>
                    <td className="border-b border-studio-line-soft px-3 py-2 text-studio-danger">
                      <span className="break-all">{displayValue(row.from)}</span>
                    </td>
                    <td className="border-b border-studio-line-soft px-3 py-2 text-studio-success">
                      <span className="break-all">{displayValue(row.to)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {hasMetadata ? (
        <details className="group">
          <summary className="cursor-pointer text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-studio-muted hover:text-studio-ink">
            Raw metadata
          </summary>
          <pre className="mt-1.5 max-h-72 overflow-auto rounded-lg border border-studio-line bg-white p-3 text-[0.75rem] leading-relaxed text-studio-ink-soft">
            {JSON.stringify(metadata, null, 2)}
          </pre>
        </details>
      ) : null}
    </div>
  );
}

function RowsSkeleton() {
  return (
    <div role="status" aria-label="Loading audit log" className="divide-y divide-studio-line-soft">
      {Array.from({ length: 8 }).map((_, index) => (
        <div key={index} className="flex items-center gap-4 px-4 py-3.5">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-3 w-40" />
          <Skeleton className="h-3 flex-1" />
          <Skeleton className="h-6 w-20" />
        </div>
      ))}
    </div>
  );
}

export function AuditLog({
  viewer,
  initial,
  tabs,
}: {
  viewer: SecurityViewer;
  initial: Partial<AuditFilters>;
  /** Section tabs, rendered under the page title. */
  tabs?: ReactNode;
}) {
  const [filters, setFilters] = useState<AuditFilters>({ ...EMPTY_AUDIT_FILTERS, ...initial });
  const [expanded, setExpanded] = useState<number | null>(null);
  const q = useDebouncedValue(filters.q.trim(), 350);
  const actor = useDebouncedValue(filters.actor.trim(), 350);
  const effective: AuditFilters = { ...filters, q, actor };
  const log = useAuditLog(viewer.id, effective);

  function update(patch: Partial<AuditFilters>) {
    setExpanded(null);
    // Any filter change starts again from the first page.
    setFilters((current) => ({ ...current, ...patch, page: "page" in patch ? (patch.page ?? 1) : 1 }));
  }

  const active =
    Boolean(filters.q || filters.actor || filters.module || filters.action || filters.outcome || filters.since || filters.until);
  const actionOptions = [
    { value: "", label: "Any action" },
    ...(filters.action && !KNOWN_ACTIONS.includes(filters.action) ? [filters.action] : []).concat(KNOWN_ACTIONS).map((action) => ({
      value: action,
      label: `${auditActionLabel(action)} (${action})`,
    })),
  ];
  const moduleOptions = [
    { value: "", label: "Any module" },
    ...MODULE_KEYS.map((key) => ({ value: key, label: MODULE_LABELS[key] })),
    ...(filters.module && !MODULE_KEYS.includes(filters.module as (typeof MODULE_KEYS)[number])
      ? [{ value: filters.module, label: humanizeKey(filters.module) }]
      : []),
  ];

  const data = log.data;
  const now = new Date();

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Security"
        title="Audit log"
        description="Every staff sign-in, change and refused request, newest first. Entries can't be edited or deleted."
        meta={data ? <StatusBadge dot={false}>{formatNumber(data.count)} entries</StatusBadge> : undefined}
      />
      {tabs}

      <Card padded={false} className="overflow-hidden">
        <div className="space-y-2 border-b border-studio-line p-3 sm:px-4">
          <div className="flex flex-wrap items-center gap-2">
            <TextFilter
              value={filters.q}
              onChange={(value) => update({ q: value })}
              placeholder="Search action, target, email or path"
              label="Search the audit log"
              className="min-w-[14rem] flex-1 sm:max-w-sm"
            />
            <TextFilter
              value={filters.actor}
              onChange={(value) => update({ actor: value })}
              placeholder="Actor email or id"
              label="Actor"
              className="w-full sm:w-56"
            />
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <StudioToolbarSelect label="Outcome" value={filters.outcome} options={OUTCOMES} onChange={(value) => update({ outcome: value as AuditFilters["outcome"] })} />
              <StudioToolbarSelect label="Module" value={filters.module} options={moduleOptions} onChange={(value) => update({ module: value })} />
              <StudioToolbarSelect label="Action" value={filters.action} options={actionOptions} onChange={(value) => update({ action: value })} />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-caption text-studio-muted">
            <label className="inline-flex items-center gap-1.5">
              From
              <input type="date" value={filters.since} max={filters.until || undefined} onChange={(event) => update({ since: event.target.value })} className={dateInput} />
            </label>
            <label className="inline-flex items-center gap-1.5">
              to
              <input type="date" value={filters.until} min={filters.since || undefined} onChange={(event) => update({ until: event.target.value })} className={dateInput} />
            </label>
            {active ? (
              <button
                type="button"
                onClick={() => update({ ...EMPTY_AUDIT_FILTERS })}
                className="inline-flex h-9 items-center rounded-lg px-2.5 font-medium text-studio-muted hover:bg-studio-hover hover:text-studio-ink"
              >
                Clear filters
              </button>
            ) : null}
          </div>
        </div>

        {log.isError ? (
          <div className="p-4">
            <QueryErrorBanner title="Couldn't load the audit log" error={log.error} onRetry={() => void log.refetch()} />
          </div>
        ) : log.isPending || !data ? (
          <RowsSkeleton />
        ) : data.results.length === 0 ? (
          <EmptyPanel icon={<FileClock className="h-5 w-5" />} title={active ? "No entries match" : "No entries yet"}>
            {active ? "Try a wider date range or fewer filters." : "Staff sign-ins and changes will appear here."}
          </EmptyPanel>
        ) : (
          <div className={cn(log.isPlaceholderData && "opacity-60 transition-opacity")}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[58rem] border-collapse text-left text-small">
                <thead>
                  <tr>
                    <th scope="col" className={cn(studioTh, "w-10")}>
                      <span className="sr-only">Details</span>
                    </th>
                    <th scope="col" className={studioTh}>When</th>
                    <th scope="col" className={studioTh}>Actor</th>
                    <th scope="col" className={studioTh}>Action</th>
                    <th scope="col" className={studioTh}>Target</th>
                    <th scope="col" className={studioTh}>Outcome</th>
                  </tr>
                </thead>
                <tbody>
                  {data.results.map((entry) => {
                    const open = expanded === entry.id;
                    const path = auditPath(entry);
                    return (
                      <Fragment key={entry.id}>
                        <tr
                          className={cn("cursor-pointer transition-colors hover:bg-studio-hover/80", open && "bg-studio-hover/60")}
                          onClick={() => setExpanded(open ? null : entry.id)}
                        >
                          <td className={cn(studioTd, "pr-0")}>
                            <button
                              type="button"
                              aria-expanded={open}
                              aria-label={open ? `Hide details for entry ${entry.id}` : `Show details for entry ${entry.id}`}
                              onClick={(event) => {
                                event.stopPropagation();
                                setExpanded(open ? null : entry.id);
                              }}
                              className="grid h-7 w-7 place-items-center rounded-md text-studio-muted hover:bg-white hover:text-studio-ink"
                            >
                              <ChevronDown className={cn("h-4 w-4 transition-transform", open ? "rotate-180" : "-rotate-90")} aria-hidden />
                            </button>
                          </td>
                          <td className={cn(studioTd, "whitespace-nowrap")}>
                            <time dateTime={entry.created_at} title={formatDateTime(entry.created_at)} className="text-studio-ink">
                              {timeAgo(entry.created_at, now)}
                            </time>
                            <span className="block text-[0.6875rem] text-studio-subtle">{formatDateTime(entry.created_at)}</span>
                          </td>
                          <td className={studioTd}>
                            <span className="block max-w-[14rem] truncate font-medium text-studio-ink">{entry.actor_email || "System / anonymous"}</span>
                            {entry.actor_role ? <span className="block text-caption text-studio-muted">{entry.actor_role}</span> : null}
                          </td>
                          <td className={studioTd}>
                            <span className="block font-semibold text-studio-ink">{auditActionLabel(entry.action)}</span>
                            <span className="block font-mono text-[0.6875rem] text-studio-subtle">{entry.action}</span>
                          </td>
                          <td className={studioTd}>
                            <span className="block max-w-[18rem] truncate text-studio-ink-soft">{entry.target_repr || path || "—"}</span>
                            {entry.module ? <span className="block text-caption text-studio-muted">{humanizeKey(entry.module)}</span> : null}
                          </td>
                          <td className={studioTd}>
                            <OutcomeBadge outcome={entry.outcome} />
                          </td>
                        </tr>
                        {open ? (
                          <tr>
                            <td colSpan={6} className="border-b border-studio-line p-0">
                              <EntryDetails entry={entry} />
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t border-studio-line-soft px-4 py-3">
              <p className="text-caption text-studio-muted">
                Page <span className="font-semibold tabular-nums text-studio-ink">{data.page}</span> of{" "}
                <span className="font-semibold tabular-nums text-studio-ink">{Math.max(data.pages, 1)}</span> ·{" "}
                {formatNumber(data.count)} {data.count === 1 ? "entry" : "entries"}
              </p>
              {data.pages > 1 ? (
                <div className="ml-auto flex items-center gap-2">
                  <StudioButton
                    variant="secondary"
                    size="xs"
                    disabled={data.page <= 1 || log.isFetching}
                    onClick={() => update({ page: data.page - 1 })}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
                    Newer
                  </StudioButton>
                  <StudioButton
                    variant="secondary"
                    size="xs"
                    disabled={data.page >= data.pages || log.isFetching}
                    onClick={() => update({ page: data.page + 1 })}
                  >
                    Older
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                  </StudioButton>
                </div>
              ) : null}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
