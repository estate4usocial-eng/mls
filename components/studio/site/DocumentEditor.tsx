"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { StudioAlert, studioStickyTop } from "@/components/studio/chrome";
import { StatusBadge } from "@/components/studio/ui/Badge";
import { PageHeader } from "@/components/studio/ui/PageHeader";
import { cn } from "@/lib/utils/cn";
import { StudioFormSection } from "@/components/studio/StudioFormSection";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { StudioButton } from "@/components/studio/StudioButton";
import { useStudioAccess, ViewOnlyBanner } from "@/components/studio/StudioAccessProvider";
import { SiteEditorSkeleton } from "@/components/studio/StudioSkeletons";
import { PreviewFrame } from "@/components/studio/site/PreviewFrame";
import { useUserKeys } from "@/components/providers/AuthProvider";
import { fetchJson, HttpError } from "@/lib/queries/fetcher";
import { qk } from "@/lib/queries/keys";
import { useSiteDocument, useSiteRevisions, type SiteRecordBody } from "@/lib/queries/siteStudio";
import { fillSiteDefaults } from "@/lib/site/fillDefaults";
import type { SiteKey } from "@/lib/site/types";
import type { FieldErrors } from "@/lib/site/validate";
import { describeDropped, droppedChanges } from "@/lib/site/droppedFields";
import { siteContentControls } from "@/lib/studio/actionGates";

/** The `update` handed to a view-only editor's fields: nothing changes. */
function ignoreChange() {}

export function DocumentEditor({
  siteKey,
  title,
  lede,
  validate,
  previewOf,
  children,
  skeleton = "panels",
}: {
  siteKey: SiteKey;
  title: string;
  lede: string;
  validate: (draft: unknown) => FieldErrors;
  previewOf: (draft: unknown, extra: Record<string, unknown>) => unknown;
  skeleton?: "homepage" | "panels";
  children: (
    draft: unknown,
    update: (next: unknown) => void,
    errors: FieldErrors,
    setPreviewExtra: (extra: Record<string, unknown>) => void,
    openPreview: () => void,
  ) => ReactNode;
}) {
  const keys = useUserKeys();
  const feedback = useStudioFeedback();
  const queryClient = useQueryClient();
  // Save / Discard / Restore need site_content.edit, Publish site_content.publish;
  // without edit the page is view-only.
  const controls = siteContentControls(useStudioAccess());
  const cacheKeys = keys ?? qk.me(-1);
  const documentQuery = useSiteDocument(siteKey);
  const revisionQuery = useSiteRevisions(siteKey);
  const record = documentQuery.data ?? null;
  const revisions = revisionQuery.data?.results ?? [];
  const [draft, setDraft] = useState<unknown>(null);
  const [recordAt, setRecordAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [previewExtra, setPreviewExtra] = useState<Record<string, unknown>>({});
  const [previewOpen, setPreviewOpen] = useState(false);
  const loaded = record !== null && draft !== null;
  const root = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const saveRef = useRef<() => void>(() => {});

  // Publish the sticky bar's height (list panels stick below it) and wire
  // Ctrl/⌘+S to "Save draft".
  useEffect(() => {
    const el = bar.current;
    const host = root.current;
    if (!el || !host) return;
    const sync = () => host.style.setProperty("--studio-header-h", `${el.offsetHeight}px`);
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    return () => observer.disconnect();
    // The bar only exists once the document has loaded (skeleton before).
  }, [loaded]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "s") {
        event.preventDefault();
        saveRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function flash(message: string) {
    setNotice(message);
    feedback.toast(message);
    window.setTimeout(() => setNotice((current) => (current === message ? null : current)), 4500);
  }

  if (record && record.updated_at !== recordAt) {
    setRecordAt(record.updated_at);
    // Older drafts may omit fields added later (e.g. hero tryPrompts). Fill
    // from defaults so the form always has something to edit.
    setDraft(fillSiteDefaults(siteKey, record.draft));
    setServerErrors({});
  }

  function remember(next: SiteRecordBody) {
    queryClient.setQueryData(cacheKeys.siteDocument(siteKey), next);
    if (keys) void queryClient.invalidateQueries({ queryKey: keys.siteRevisions(siteKey) });
  }

  const errors = draft ? { ...validate(draft), ...serverErrors } : {};
  const invalid = Object.keys(errors).length > 0;
  const unsaved = JSON.stringify(draft) !== JSON.stringify(record?.draft);

  async function send(path: string, body: unknown, fallback: string, okMessage?: string) {
    setBusy(true);
    setBusyLabel(okMessage?.startsWith("Published") ? "Publishing…" : "Working…");
    setError(null);
    setNotice(null);
    setServerErrors({});
    try {
      const next = await fetchJson<SiteRecordBody>(path, { method: "POST", body, fallback });
      remember(next);
      if (okMessage) flash(okMessage);
    } catch (caught) {
      if (caught instanceof HttpError && caught.status === 409) {
        const message = "Someone else saved a newer draft. Reload the page to see their changes.";
        setError(message);
        feedback.toast(message, { error: true });
      } else if (caught instanceof HttpError) {
        setServerErrors(caught.fieldErrors);
        setError(caught.message);
        feedback.toast(caught.message, { error: true });
      } else {
        const message = caught instanceof Error ? caught.message : fallback;
        setError(message);
        feedback.toast(message, { error: true });
      }
    } finally {
      setBusy(false);
      setBusyLabel(null);
    }
  }

  async function save(options: { quiet?: boolean } = {}): Promise<SiteRecordBody | null> {
    if (!record) return null;
    setBusy(true);
    setBusyLabel("Saving draft…");
    setError(null);
    if (!options.quiet) setNotice(null);
    setServerErrors({});
    try {
      const next = await fetchJson<SiteRecordBody>(`/api/studio/site/${siteKey}`, {
        method: "PUT",
        body: { draft, expected_updated_at: record.updated_at },
        fallback: "Could not save the draft.",
      });
      queryClient.setQueryData(cacheKeys.siteDocument(siteKey), next);
      // Compare with the form's starting point (stored draft + built-in
      // defaults) so only settings changed here are reported.
      const dropped = droppedChanges(draft, next.draft, fillSiteDefaults(siteKey, record.draft));
      if (dropped.length) {
        const list = dropped.slice(0, 4).map((path) => describeDropped(draft, path)).join(", ");
        const message = `The server did not keep: ${list}. The backend on the server is older than this Studio, so these settings cannot be saved until the latest backend is deployed.`;
        setError(message);
        feedback.toast(message, { error: true });
      } else if (!options.quiet) flash("Draft saved.");
      return next;
    } catch (caught) {
      if (caught instanceof HttpError) {
        setServerErrors(caught.fieldErrors);
        setError(caught.status === 409 ? "Someone else saved a newer draft. Reload the page to see their changes." : caught.message);
      } else {
        setError("Could not save the draft.");
      }
      return null;
    } finally {
      setBusy(false);
      setBusyLabel(null);
    }
  }

  async function publish() {
    if (!record) return;
    const accepted = await feedback.confirm({
      title: "Publish to the site?",
      message: "Visitors will see this version immediately. You can bring back an older revision later if needed.",
      confirmLabel: "Publish now",
    });
    if (!accepted) return;
    const current = unsaved ? await save({ quiet: true }) : record;
    if (!current) return;
    await send(
      `/api/studio/site/${siteKey}/publish`,
      { expected_updated_at: current.updated_at },
      "Could not publish.",
      "Published. Visitors now see this version.",
    );
  }

  async function discardDraft() {
    if (!record) return;
    const accepted = await feedback.confirm({
      title: "Discard draft?",
      message: "Unsaved and draft changes will be thrown away. Visitors keep seeing the last published version.",
      destructive: true,
      confirmLabel: "Discard draft",
    });
    if (!accepted) return;
    await send(
      `/api/studio/site/${siteKey}/discard`,
      { expected_updated_at: record.updated_at },
      "Could not discard the draft.",
      "Draft discarded.",
    );
  }

  async function restoreRevision(revisionId: number) {
    if (!record) return;
    const accepted = await feedback.confirm({
      title: "Use this version?",
      message: "This copies that revision into your draft. Visitors will not see it until you publish.",
      confirmLabel: "Use this version",
    });
    if (!accepted) return;
    await send(
      `/api/studio/site/${siteKey}/restore`,
      { revision_id: revisionId, expected_updated_at: record.updated_at },
      "Could not restore that version.",
    );
  }

  useEffect(() => {
    saveRef.current = () => {
      if (!busy && unsaved && controls.saveDraft) void save();
    };
  });

  if (documentQuery.isPending || (record && draft === null)) {
    return <SiteEditorSkeleton homepage={skeleton === "homepage"} />;
  }
  if (!record) {
    return (
      <p role="alert" className="rounded-surface border border-negative/30 bg-surface p-5 text-body">
        {documentQuery.error instanceof Error ? documentQuery.error.message : "Could not load this page."}
      </p>
    );
  }

  const status = unsaved
    ? "You have changes that are not saved yet."
    : record.dirty
      ? "Draft saved. Visitors still see the last published version."
      : "This matches what visitors see right now.";
  const badge = unsaved ? (
    <StatusBadge tone="warning">Unsaved changes</StatusBadge>
  ) : record.dirty ? (
    <StatusBadge tone="info">Draft — not published</StatusBadge>
  ) : (
    <StatusBadge tone="success">Published</StatusBadge>
  );

  return (
    <div ref={root} className="min-w-0 space-y-5">
      <div ref={bar} data-studio-sticky-header className={cn(studioStickyTop, "studio-no-print py-3")}>
        <PageHeader
          title={title}
          meta={badge}
          actions={
            <>
              {busyLabel ? (
                <span className="text-caption text-studio-muted" aria-live="polite">
                  {busyLabel}
                </span>
              ) : null}
              {controls.discard ? (
                <StudioButton type="button" variant="ghost" size="sm" disabled={busy || (!unsaved && !record.dirty)} onClick={() => void discardDraft()}>
                  Discard draft
                </StudioButton>
              ) : null}
              <StudioButton type="button" variant="secondary" size="sm" aria-haspopup="dialog" aria-expanded={previewOpen} disabled={busy} onClick={() => setPreviewOpen(true)}>
                Preview
              </StudioButton>
              {controls.saveDraft ? (
                <StudioButton type="button" variant="secondary" size="sm" disabled={busy || !unsaved} onClick={() => void save()} title="Save draft (Ctrl+S)">
                  {busyLabel === "Saving draft…" ? "Saving…" : "Save draft"}
                </StudioButton>
              ) : null}
              {controls.publish && controls.saveDraft ? (
                <StudioButton type="button" variant="primary" size="sm" disabled={busy || invalid} onClick={() => void publish()}>
                  {busyLabel === "Publishing…" ? "Publishing…" : "Publish to the site"}
                </StudioButton>
              ) : null}
            </>
          }
        />
      </div>
      <div className="-mt-1 space-y-1">
        <p className="max-w-3xl text-small text-studio-muted">{lede}</p>
        <p className={cn("flex items-center gap-2 text-caption", unsaved ? "font-medium text-studio-ink" : "text-studio-muted")}>
          <span className={cn("h-1.5 w-1.5 rounded-full", unsaved ? "bg-studio-warning" : record.dirty ? "bg-[#4a7aa6]" : "bg-studio-success")} aria-hidden />
          {status}
          {invalid ? <span className="text-studio-danger"> Fix the notes in red before you publish.</span> : null}
        </p>
      </div>
      {controls.readOnly ? <ViewOnlyBanner /> : null}
      <div aria-live="polite" className="space-y-3">
        {notice ? (
          <p className="rounded-control border border-positive/30 bg-positive-soft px-3.5 py-2.5 text-small text-positive">
            {notice}
          </p>
        ) : null}
        {error ? <StudioAlert>{error}</StudioAlert> : null}
      </div>
      <div className={busy ? "pointer-events-none min-w-0 opacity-60" : "min-w-0"}>
        {/* View-only: the section switchers and tabs still work, but changes go nowhere
            (a disabled fieldset would lock the navigation buttons too). */}
        {children(draft, controls.readOnly ? ignoreChange : setDraft, errors, setPreviewExtra, () => setPreviewOpen(true))}
      </div>
      <PreviewFrame payload={previewOf(draft, previewExtra)} open={previewOpen} onClose={() => setPreviewOpen(false)} />
      {revisions.length > 0 && controls.restore ? (
        <StudioFormSection
          title="Bring back an older version"
          description="This copies that version into your draft. Visitors do not see it until you publish."
          defaultOpen={false}
        >
          <ul className="divide-y divide-studio-line">
            {revisions.map((revision) => (
              <li key={revision.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-small">
                <span className="text-studio-ink">
                  {new Date(revision.created_at).toLocaleString()}
                  {revision.created_by ? <span className="text-studio-muted"> · {revision.created_by}</span> : null}
                </span>
                <StudioButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => void restoreRevision(revision.id)}
                >
                  Use this version
                </StudioButton>
              </li>
            ))}
          </ul>
        </StudioFormSection>
      ) : null}
    </div>
  );
}
