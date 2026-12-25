"use client";

import { useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, FileClock, Search, SlidersHorizontal } from "lucide-react";
import { StudioButton } from "@/components/studio/StudioButton";
import { StudioSelect, StudioToolbarSelect } from "@/components/studio/StudioSelect";
import { Card, Chip, PageHeader, StatusBadge } from "@/components/studio/ui";
import { formatDateTime, timeAgo } from "@/components/studio/users/format";
import { Field, Input } from "@/components/ui/Field";
import { SideSheet } from "@/components/ui/SideSheet";
import { MODULE_KEYS, MODULE_LABELS } from "@/lib/auth/permissions";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { useAuditLog } from "@/lib/queries/access";
import {
  EMPTY_AUDIT_FILTERS,
  auditActionLabel,
  auditPath,
  changeRows,
  describeUserAgent,
  displayValue,
  humanizeKey,
  type AuditEntry,
  type AuditFilters,
  type AuditOutcome,
} from "@/lib/studio/access";
import { auditModuleLabel, describeAuditEntry } from "@/lib/studio/auditText";
import { cn } from "@/lib/utils/cn";
import { formatNumber } from "@/lib/utils/format";
import { AuditRowsBody } from "./skeletons";
import { EmptyPanel, MemberAvatar, OutcomeBadge, QueryErrorBanner, SearchField, type SecurityViewer } from "./shared";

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

/** Filter labels for the generic write actions, which apply to any item. */
const ACTION_FILTER_TEXT: Record<string, string> = {
  "api.post": "Created an item",
  "api.put": "Replaced an item",
  "api.patch": "Updated an item",
  "api.delete": "Deleted an item",
};

const OUTCOME_TEXT: Record<"" | AuditOutcome, string> = {
  "": "Any result",
  success: "Succeeded",
  denied: "Blocked (no permission)",
  failed: "Failed",
};

type DatePreset = "" | "today" | "7d" | "30d" | "custom";

const DATE_PRESETS: Array<{ value: DatePreset; label: string }> = [
  { value: "", label: "Any time" },
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "custom", label: "Custom dates" },
];

/** Local `YYYY-MM-DD`, `daysAgo` days before today. */
function localDay(daysAgo = 0): string {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function presetRange(preset: DatePreset): Pick<AuditFilters, "since" | "until"> {
  if (preset === "today") return { since: localDay(0), until: "" };
  if (preset === "7d") return { since: localDay(6), until: "" };
  if (preset === "30d") return { since: localDay(29), until: "" };
  return { since: "", until: "" };
}

function presetFor(filters: Pick<AuditFilters, "since" | "until">): DatePreset {
  if (!filters.since && !filters.until) return "";
  if (!filters.until) {
    if (filters.since === localDay(0)) return "today";
    if (filters.since === localDay(6)) return "7d";
    if (filters.since === localDay(29)) return "30d";
  }
  return "custom";
}

function actionFilterLabel(action: string) {
  return ACTION_FILTER_TEXT[action] ?? auditActionLabel(action);
}

/** "Signed in" → "signed in", leaving names and acronyms alone. */
function lowerFirst(text: string) {
  return /^[A-Z][a-z]/.test(text) ? text[0].toLowerCase() + text.slice(1) : text;
}

function actorText(entry: AuditEntry) {
  return entry.actor_email || "System";
}

/* -------------------------------------------------------------- Details drawer */

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 border-b border-studio-line-soft py-2.5 last:border-b-0 sm:grid sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-3">
      <dt className="text-caption font-semibold text-studio-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-small text-studio-ink sm:mt-0">{children}</dd>
    </div>
  );
}

function EntryDetails({ entry }: { entry: AuditEntry }) {
  const changes = changeRows(entry.changes);
  const metadata = entry.metadata ?? {};
  const method = typeof metadata.method === "string" ? metadata.method : "";
  const status = typeof metadata.status === "number" || typeof metadata.status === "string" ? String(metadata.status) : "";
  const path = auditPath(entry);
  const hasMetadata = Object.keys(metadata).length > 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <OutcomeBadge outcome={entry.outcome} />
        <span className="text-caption text-studio-muted">{formatDateTime(entry.created_at)}</span>
      </div>

      <dl>
        <Detail label="Who">
          {entry.actor_email || "System or a signed-out visitor"}
          {entry.actor_role ? <span className="block text-caption text-studio-muted">{entry.actor_role}</span> : null}
        </Detail>
        <Detail label="What">
          {auditActionLabel(entry.action)}
          <span className="block font-mono text-[0.6875rem] text-studio-subtle">{entry.action}</span>
        </Detail>
        <Detail label="Area">{entry.module ? auditModuleLabel(entry.module) : "—"}</Detail>
        <Detail label="Affected">
          {entry.target_repr || "—"}
          {entry.target_type ? (
            <span className="block text-caption text-studio-muted">
              {humanizeKey(entry.target_type)}
              {entry.target_id ? ` #${entry.target_id}` : ""}
            </span>
          ) : null}
        </Detail>
        <Detail label="When">{formatDateTime(entry.created_at)}</Detail>
        <Detail label="IP address">{entry.ip || "—"}</Detail>
        <Detail label="Device">
          {describeUserAgent(entry.user_agent)}
          {entry.user_agent ? <span className="block text-[0.6875rem] text-studio-subtle">{entry.user_agent}</span> : null}
        </Detail>
        {path || method ? (
          <Detail label="Request">
            <span className="font-mono text-caption">
              {[method, path].filter(Boolean).join(" ")}
              {status ? ` → ${status}` : ""}
            </span>
          </Detail>
        ) : null}
      </dl>

      <section>
        <h3 className="text-small font-semibold text-studio-ink">What changed</h3>
        {changes.length === 0 ? (
          <p className="mt-1 text-small text-studio-muted">No field changes were recorded for this entry.</p>
        ) : (
          <div className="mt-2 overflow-x-auto rounded-lg border border-studio-line bg-white">
            <table className="w-full min-w-[22rem] border-collapse text-left text-caption">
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
      </section>

      {hasMetadata ? (
        <details className="group rounded-lg border border-studio-line">
          <summary className="cursor-pointer px-3 py-2 text-caption font-semibold text-studio-muted hover:text-studio-ink">
            Technical details
          </summary>
          <pre className="max-h-72 overflow-auto border-t border-studio-line bg-studio-soft p-3 text-[0.75rem] leading-relaxed text-studio-ink-soft">
            {JSON.stringify(metadata, null, 2)}
          </pre>
        </details>
      ) : null}
      <p className="text-caption text-studio-subtle">Entry #{entry.id}. Sensitive values are hidden before they reach this page.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ Audit log */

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
  const [preset, setPreset] = useState<DatePreset>(() => presetFor({ since: initial.since ?? "", until: initial.until ?? "" }));
  const [filtersOpen, setFiltersOpen] = useState(() =>
    Boolean(initial.actor || initial.module || initial.action || initial.outcome),
  );
  const [selected, setSelected] = useState<AuditEntry | null>(null);
  const q = useDebouncedValue(filters.q.trim(), 350);
  const actor = useDebouncedValue(filters.actor.trim(), 350);
  const effective: AuditFilters = { ...filters, q, actor };
  const log = useAuditLog(viewer.id, effective);

  function update(patch: Partial<AuditFilters>) {
    // Any filter change starts again from the first page.
    setFilters((current) => ({ ...current, ...patch, page: "page" in patch ? (patch.page ?? 1) : 1 }));
  }

  function choosePreset(value: DatePreset) {
    setPreset(value);
    if (value !== "custom") update(presetRange(value));
  }

  function clearAll() {
    setPreset("");
    update({ ...EMPTY_AUDIT_FILTERS });
  }

  const hasDates = Boolean(filters.since || filters.until);
  const filterCount = [filters.actor, filters.module, filters.action, filters.outcome].filter(Boolean).length;
  const active = Boolean(filters.q || filterCount || hasDates);

  const actionOptions = [
    { value: "", label: "Any action" },
    ...(filters.action && !KNOWN_ACTIONS.includes(filters.action) ? [filters.action] : [])
      .concat(KNOWN_ACTIONS)
      .map((action) => ({ value: action, label: actionFilterLabel(action) })),
  ];
  const moduleOptions = [
    { value: "", label: "Any area" },
    ...MODULE_KEYS.map((key) => ({ value: key, label: MODULE_LABELS[key] })),
    ...(filters.module && !MODULE_KEYS.includes(filters.module as (typeof MODULE_KEYS)[number])
      ? [{ value: filters.module, label: humanizeKey(filters.module) }]
      : []),
  ];

  const chips: Array<{ key: string; label: string; clear: () => void }> = [];
  if (filters.actor) {
    chips.push({
      key: "actor",
      label: `Person: ${/^\d+$/.test(filters.actor) ? `#${filters.actor}` : filters.actor}`,
      clear: () => update({ actor: "" }),
    });
  }
  if (filters.outcome) chips.push({ key: "outcome", label: `Result: ${OUTCOME_TEXT[filters.outcome]}`, clear: () => update({ outcome: "" }) });
  if (filters.module) chips.push({ key: "module", label: `Area: ${auditModuleLabel(filters.module)}`, clear: () => update({ module: "" }) });
  if (filters.action) chips.push({ key: "action", label: `Action: ${actionFilterLabel(filters.action)}`, clear: () => update({ action: "" }) });
  if (hasDates && preset === "custom") {
    chips.push({
      key: "dates",
      label: `Dates: ${filters.since || "start"} to ${filters.until || "today"}`,
      clear: () => {
        setPreset("");
        update({ since: "", until: "" });
      },
    });
  }

  const data = log.data;
  const now = new Date();

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Security"
        title="Audit log"
        description="A permanent record of every sign-in and change in the Studio, newest first. No one can edit or delete entries. Click an entry to see its details."
        meta={data ? <StatusBadge dot={false}>{formatNumber(data.count)} entries</StatusBadge> : undefined}
      />
      {tabs}

      <Card padded={false} className="overflow-hidden">
        <div className="space-y-3 border-b border-studio-line p-3 sm:px-4">
          <div className="flex flex-wrap items-center gap-2">
            <SearchField
              value={filters.q}
              onChange={(value) => update({ q: value })}
              placeholder="Search by person, action or item"
              label="Search the audit log"
              className="min-w-[14rem] flex-1 sm:max-w-md"
            />
            <StudioToolbarSelect
              label="When"
              value={preset}
              options={DATE_PRESETS}
              onChange={(value) => choosePreset(value as DatePreset)}
            />
            <StudioButton
              variant="secondary"
              size="sm"
              aria-expanded={filtersOpen}
              aria-controls="audit-filters"
              onClick={() => setFiltersOpen((value) => !value)}
              className={cn(filtersOpen && "border-studio-input bg-studio-hover")}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden />
              Filters
              {filterCount ? (
                <span className="grid h-5 min-w-5 place-items-center rounded-full bg-studio-ink px-1.5 text-[0.6875rem] font-semibold tabular-nums text-white">
                  {filterCount}
                  <span className="sr-only"> active</span>
                </span>
              ) : null}
            </StudioButton>
            {active ? (
              <button
                type="button"
                onClick={clearAll}
                className="inline-flex h-9 items-center rounded-lg px-2.5 text-caption font-medium text-studio-muted hover:bg-studio-hover hover:text-studio-ink focus-visible:outline-2 focus-visible:outline-studio-accent-dark"
              >
                Clear filters
              </button>
            ) : null}
          </div>

          {preset === "custom" ? (
            <div className="flex flex-wrap items-end gap-3">
              <Field label="From" htmlFor="audit-since">
                <Input
                  id="audit-since"
                  size="sm"
                  type="date"
                  value={filters.since}
                  max={filters.until || undefined}
                  onChange={(event) => update({ since: event.target.value })}
                  className="w-44"
                />
              </Field>
              <Field label="To" htmlFor="audit-until">
                <Input
                  id="audit-until"
                  size="sm"
                  type="date"
                  value={filters.until}
                  min={filters.since || undefined}
                  onChange={(event) => update({ until: event.target.value })}
                  className="w-44"
                />
              </Field>
            </div>
          ) : null}

          {filtersOpen ? (
            <div id="audit-filters" className="grid gap-3 rounded-[10px] border border-studio-line bg-studio-soft p-3 sm:grid-cols-2 xl:grid-cols-4">
              <Field label="Person" htmlFor="audit-actor" hint="Their email address or ID">
                <Input
                  id="audit-actor"
                  size="sm"
                  type="search"
                  value={filters.actor}
                  onChange={(event) => update({ actor: event.target.value })}
                  placeholder="name@example.com"
                  autoComplete="off"
                />
              </Field>
              <Field label="Result" htmlFor="audit-outcome">
                <StudioSelect
                  id="audit-outcome"
                  value={filters.outcome}
                  onChange={(event) => update({ outcome: event.target.value as AuditFilters["outcome"] })}
                >
                  {(Object.keys(OUTCOME_TEXT) as Array<"" | AuditOutcome>).map((value) => (
                    <option key={value || "any"} value={value}>
                      {OUTCOME_TEXT[value]}
                    </option>
                  ))}
                </StudioSelect>
              </Field>
              <Field label="Area of the Studio" htmlFor="audit-module">
                <StudioSelect id="audit-module" value={filters.module} onChange={(event) => update({ module: event.target.value })}>
                  {moduleOptions.map((option) => (
                    <option key={option.value || "any"} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </StudioSelect>
              </Field>
              <Field label="Action" htmlFor="audit-action">
                <StudioSelect id="audit-action" value={filters.action} onChange={(event) => update({ action: event.target.value })}>
                  {actionOptions.map((option) => (
                    <option key={option.value || "any"} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </StudioSelect>
              </Field>
            </div>
          ) : null}

          {chips.length ? (
            <div className="flex flex-wrap items-center gap-1.5" aria-label="Active filters">
              {chips.map((chip) => (
                <Chip key={chip.key} onRemove={chip.clear} removeLabel={`Remove filter ${chip.label}`}>
                  {chip.label}
                </Chip>
              ))}
            </div>
          ) : null}
        </div>

        {log.isError ? (
          <div className="p-4">
            <QueryErrorBanner title="Couldn't load the audit log" error={log.error} onRetry={() => void log.refetch()} />
          </div>
        ) : log.isPending || !data ? (
          <div role="status" aria-label="Loading audit log">
            <AuditRowsBody />
          </div>
        ) : data.results.length === 0 ? (
          <EmptyPanel
            icon={active ? <Search className="h-5 w-5" /> : <FileClock className="h-5 w-5" />}
            title={active ? "No entries match" : "No entries yet"}
            action={
              active ? (
                <StudioButton variant="secondary" size="sm" onClick={clearAll}>
                  Clear filters
                </StudioButton>
              ) : undefined
            }
          >
            {active ? "Try a wider date range, or remove a filter." : "Sign-ins and changes by your team will appear here."}
          </EmptyPanel>
        ) : (
          <div className={cn(log.isPlaceholderData && "opacity-60 transition-opacity")}>
            <ul className="divide-y divide-studio-line-soft" aria-label="Audit entries">
              {data.results.map((entry) => (
                <li key={entry.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(entry)}
                    aria-haspopup="dialog"
                    className={cn(
                      "grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-studio-hover/80",
                      "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-studio-accent-dark",
                      selected?.id === entry.id && "bg-studio-hover/60",
                    )}
                  >
                    <MemberAvatar label={actorText(entry)} size="sm" />
                    <span className="min-w-0">
                      <span className="block text-small text-studio-ink">
                        <span className="font-semibold">{actorText(entry)}</span>{" "}
                        <span className="text-studio-ink-soft">{lowerFirst(describeAuditEntry(entry))}</span>
                      </span>
                      <span className="mt-0.5 block truncate text-caption text-studio-muted">
                        {[entry.actor_role, entry.module ? auditModuleLabel(entry.module) : "", entry.ip ?? ""].filter(Boolean).join(" · ") ||
                          auditActionLabel(entry.action)}
                      </span>
                    </span>
                    <span className="flex flex-col items-end gap-1">
                      <OutcomeBadge outcome={entry.outcome} />
                      <time dateTime={entry.created_at} title={formatDateTime(entry.created_at)} className="whitespace-nowrap text-caption text-studio-subtle">
                        {timeAgo(entry.created_at, now)}
                      </time>
                    </span>
                  </button>
                </li>
              ))}
            </ul>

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

      <SideSheet
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected ? `${actorText(selected)} ${lowerFirst(describeAuditEntry(selected))}` : "Entry details"}
        footer={
          selected ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {selected.actor_id && String(selected.actor_id) !== filters.actor ? (
                <StudioButton
                  variant="secondary"
                  size="sm"
                  className="mr-auto"
                  onClick={() => {
                    update({ actor: String(selected.actor_id) });
                    setSelected(null);
                  }}
                >
                  Show only this person&apos;s activity
                </StudioButton>
              ) : null}
              <StudioButton variant="primary" size="sm" onClick={() => setSelected(null)}>
                Close
              </StudioButton>
            </div>
          ) : undefined
        }
      >
        {selected ? <EntryDetails entry={selected} /> : null}
      </SideSheet>
    </div>
  );
}
