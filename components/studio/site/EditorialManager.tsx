"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  BadgePercent,
  Eye,
  EyeOff,
  ExternalLink,
  Handshake,
  Layers,
  Newspaper,
  Pencil,
  PenLine,
  Plus,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { FilterTabs, ListEmpty, ListSearch, Thumb } from "@/components/studio/editorial/ListParts";
import { IncentiveGlyph } from "@/components/studio/editorial/incentiveIcons";
import { EditorialFields } from "@/components/studio/site/EditorialFields";
import {
  buildSaveBody,
  EDITORIAL_RESOURCES,
  editorialHeading,
  FIELD_LABELS,
  requiredCreateFields,
  type EditorialResource,
} from "@/components/studio/site/editorialConfig";
import { useModuleGates } from "@/components/studio/StudioAccessProvider";
import { StudioButton } from "@/components/studio/StudioButton";
import { ConfirmDialog, FormDialog } from "@/components/ui/Dialogs";
import { EditorialListSkeleton } from "@/components/studio/StudioSkeletons";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { Banner } from "@/components/studio/ui/Banner";
import { StatusBadge } from "@/components/studio/ui/Badge";
import { PageHeader } from "@/components/studio/ui/PageHeader";
import { StatCard, StatGrid } from "@/components/studio/ui/StatCard";
import { useUserKeys } from "@/components/providers/AuthProvider";
import { fetchJson, HttpError } from "@/lib/queries/fetcher";
import { useEditorialList, type EditorialBody } from "@/lib/queries/siteStudio";
import { cn } from "@/lib/utils/cn";

type Visibility = "all" | "visible" | "hidden";

const RESOURCE_ICON: Record<string, LucideIcon> = {
  incentives: BadgePercent,
  partners: Handshake,
  news: Newspaper,
};

function isHidden(resource: string, row: Record<string, unknown>) {
  if (resource === "news") {
    const tag = typeof row.tag === "string" ? row.tag.trim().toLowerCase() : "";
    return Boolean(row.is_hidden) || tag === "blocked";
  }
  return row.is_active === false;
}

function newsMatchKeys(row: Record<string, unknown>): string[] {
  const title = typeof row.title === "string" ? row.title.trim().toLowerCase() : "";
  const url = typeof row.url === "string" ? row.url.split("&")[0].toLowerCase() : "";
  return [title, url].filter(Boolean);
}

/** Stable default — inline `= []` would be a new array every render and loop setState. */
const EMPTY_LIVE_ROWS: Array<Record<string, unknown>> = [];

/** The public link a row points at, if any. */
function externalUrl(row: Record<string, unknown>): string | null {
  const raw = row.website_url ?? row.source_url ?? row.url;
  const value = raw == null ? "" : String(raw).trim();
  return /^https?:\/\//i.test(value) ? value : null;
}

type EditorialRow = {
  /** Stable id used in PATCH/DELETE URLs — never changes while editing. */
  saveId: string;
  data: Record<string, unknown>;
};

function toRows(list: Array<Record<string, unknown>>, idKey: string): EditorialRow[] {
  return list.map((data) => ({ saveId: String(data[idKey] ?? ""), data: { ...data } }));
}

function errorMessage(caught: unknown, fallback: string): string {
  if (caught instanceof HttpError) {
    const fields = Object.entries(caught.fieldErrors);
    if (fields.length > 0) {
      return fields.map(([key, message]) => `${FIELD_LABELS[key] || key}: ${message}`).join(" ");
    }
    return caught.message || fallback;
  }
  return caught instanceof Error ? caught.message : fallback;
}

function isLiveRow(row: Record<string, unknown>) {
  return row.origin === "rss" || row.origin === "live";
}

function summaryLine(resource: string, row: Record<string, unknown>) {
  if (resource === "partners") {
    const bits = [row.category, row.is_active === false ? "Hidden" : null].filter(Boolean);
    return bits.map(String).join(" · ") || "Partner";
  }
  if (resource === "news") {
    const bits = [row.source, row.is_hidden ? "Hidden" : null].filter(Boolean);
    return bits.map(String).join(" · ") || "Headline";
  }
  const bits = [row.label, row.amount_text, row.is_active === false ? "Hidden" : null].filter(Boolean);
  return bits.map(String).join(" · ") || "Program";
}

export function EditorialManager({
  resource,
  title,
  lede,
  rows,
  liveRows,
  idKey,
  fields,
  allowCreate: allowCreateProp = false,
  openCreateOnMount = false,
  justCreated = false,
}: {
  resource: EditorialResource | string;
  title: string;
  lede: string;
  rows: Array<Record<string, unknown>>;
  /** Live feed rows (news) shown alongside curated Studio rows — editable / removable. */
  liveRows?: Array<Record<string, unknown>>;
  idKey: string;
  fields: string[];
  allowCreate?: boolean;
  /** Open the create dialog once when landing from /new redirect. */
  openCreateOnMount?: boolean;
  /** True when redirected here after a successful create. */
  justCreated?: boolean;
}) {
  const incomingLiveRows = liveRows ?? EMPTY_LIVE_ROWS;
  const keys = useUserKeys();
  const feedback = useStudioFeedback();
  const queryClient = useQueryClient();
  // Add needs <module>.add, Edit <module>.edit, and removing an incentive or
  // partner <module>.delete (news "remove" hides a headline: an edit). A
  // control the viewer can't use is not shown.
  const isPromotion = resource === "incentives" || resource === "partners";
  const gates = useModuleGates(resource === "news" ? "news" : "promotions");
  const allowCreate = allowCreateProp && gates.add;
  const canEdit = gates.edit;
  const canRemove = isPromotion ? gates.delete : gates.edit;
  const list = useEditorialList(resource, rows);
  const serverRows = list.data?.results ?? rows;
  const config =
    resource === "incentives" || resource === "partners" || resource === "news"
      ? EDITORIAL_RESOURCES[resource]
      : null;
  const [items, setItems] = useState(() => toRows(rows, idKey));
  const [liveFeedRows, setLiveFeedRows] = useState(incomingLiveRows);
  const [seenLiveRows, setSeenLiveRows] = useState(incomingLiveRows);
  const [seenAt, setSeenAt] = useState(list.dataUpdatedAt);
  const [dirtyIds, setDirtyIds] = useState<Set<string>>(() => new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(() => openCreateOnMount && allowCreate && config !== null);
  // Open the create dialog when `?create=1` arrives (on mount, or on a later
  // client navigation). Adjusting state during render instead of in an effect.
  const [seenCreateFlag, setSeenCreateFlag] = useState(openCreateOnMount);
  const [createValues, setCreateValues] = useState<Record<string, unknown>>(() =>
    config ? { ...config.createDefaults } : {},
  );
  const [createDirty, setCreateDirty] = useState(false);
  const [discardClose, setDiscardClose] = useState<"edit" | "create" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("all");

  if (incomingLiveRows !== seenLiveRows) {
    setSeenLiveRows(incomingLiveRows);
    setLiveFeedRows(incomingLiveRows);
  }

  if (openCreateOnMount !== seenCreateFlag) {
    setSeenCreateFlag(openCreateOnMount);
    if (openCreateOnMount && allowCreate && config) {
      setCreating(true);
      setCreateValues({ ...config.createDefaults });
      setCreateDirty(false);
      setDialogError(null);
    }
  }

  if (list.dataUpdatedAt !== seenAt) {
    setSeenAt(list.dataUpdatedAt);
    setItems((current) => {
      const server = toRows(serverRows, idKey);
      if (dirtyIds.size === 0) return server;
      const dirty = new Map(current.filter((item) => dirtyIds.has(item.saveId)).map((item) => [item.saveId, item]));
      return server.map((item) => dirty.get(item.saveId) ?? item);
    });
  }

  function openCreate() {
    if (!config) return;
    setCreating(true);
    setCreateValues({ ...config.createDefaults });
    setCreateDirty(false);
    setDialogError(null);
    setError(null);
  }

  function requestCloseEdit() {
    if (editDirty) {
      setDiscardClose("edit");
      return;
    }
    setOpenId(null);
    setDialogError(null);
  }

  function requestCloseCreate() {
    if (createDirty) {
      setDiscardClose("create");
      return;
    }
    setCreating(false);
    setDialogError(null);
  }

  function patchItem(saveId: string, field: string, value: unknown) {
    setDirtyIds((current) => new Set(current).add(saveId));
    if (saveId.startsWith("live:")) {
      const liveId = saveId.slice("live:".length);
      setLiveFeedRows((current) =>
        current.map((row) => {
          const rowId = String(row[idKey] ?? row.id ?? row.url ?? row.title);
          return rowId === liveId ? { ...row, [field]: value } : row;
        }),
      );
      return;
    }
    setItems((current) =>
      current.map((item) =>
        item.saveId === saveId ? { ...item, data: { ...item.data, [field]: value } } : item,
      ),
    );
  }

  function dropLiveRow(row: Record<string, unknown>) {
    const keys = new Set(newsMatchKeys(row));
    setLiveFeedRows((current) =>
      current.filter((item) => !newsMatchKeys(item).some((key) => keys.has(key))),
    );
  }

  async function loadLatest(): Promise<EditorialRow[]> {
    if (!keys) {
      const data = await fetchJson<EditorialBody>(`/api/studio/editorial/${resource}`, {
        cache: "no-store",
        fallback: "Could not load this list.",
      });
      return toRows(data.results ?? [], idKey);
    }
    // staleTime 0: right after a save the cached list is the pre-save one, and
    // the app-wide 3-minute staleTime would hand it back and undo the edit on
    // screen until a manual reload.
    const data = await queryClient.fetchQuery({
      queryKey: keys.editorial(resource),
      staleTime: 0,
      queryFn: ({ signal }) =>
        fetchJson<EditorialBody>(`/api/studio/editorial/${resource}`, {
          signal,
          cache: "no-store",
          fallback: "Could not load this list.",
        }),
    });
    return toRows(data.results ?? [], idKey);
  }

  /** The homepage's own cached copy (["home", "incentives"] / ["home", "partners"]). */
  function refreshPublicCopies() {
    void queryClient.invalidateQueries({ queryKey: ["home", resource] });
    if (resource === "news") {
      void queryClient.invalidateQueries({ queryKey: ["home", "news"] });
    }
  }

  async function save(item: EditorialRow & { live?: boolean }) {
    if (!item.saveId) {
      setDialogError("This row has no id yet. Refresh the page and try again.");
      return;
    }
    setBusy(true);
    setDialogError(null);
    setError(null);
    try {
      if (item.live || isLiveRow(item.data)) {
        // Promote live RSS into a Studio-featured row so edits persist.
        await fetchJson(`/api/studio/editorial/${resource}`, {
          method: "POST",
          body: {
            ...buildSaveBody(item.data, fields),
            is_hidden: Boolean(item.data.is_hidden),
          },
          fallback: "Could not save that.",
        });
        dropLiveRow(item.data);
      } else {
        await fetchJson(`/api/studio/editorial/${resource}/${encodeURIComponent(item.saveId)}`, {
          method: "PATCH",
          body: buildSaveBody(item.data, fields),
          fallback: "Could not save that.",
        });
      }
      const latest = await loadLatest();
      setDirtyIds((current) => {
        const next = new Set(current);
        next.delete(item.saveId);
        return next;
      });
      setItems(latest);
      refreshPublicCopies();
      feedback.toast(item.live || isLiveRow(item.data) ? "Saved — now a featured headline." : "Saved changes.");
      setOpenId(null);
    } catch (caught) {
      const message = errorMessage(caught, "Could not save that.");
      setDialogError(message);
      feedback.toast(message, { error: true });
    } finally {
      setBusy(false);
    }
  }

  async function create() {
    if (!config) return;
    for (const field of requiredCreateFields(resource as EditorialResource)) {
      if (!String(createValues[field] ?? "").trim()) {
        setDialogError(`${FIELD_LABELS[field] || field} is required.`);
        return;
      }
    }
    setBusy(true);
    setDialogError(null);
    try {
      await fetchJson(`/api/studio/editorial/${resource}`, {
        method: "POST",
        body: buildSaveBody(createValues, fields),
        fallback: "Could not create that.",
      });
      const latest = await loadLatest();
      setItems(latest);
      setCreating(false);
      setCreateDirty(false);
      refreshPublicCopies();
      feedback.toast("Created.");
    } catch (caught) {
      const message = errorMessage(caught, "Could not create that.");
      setDialogError(message);
      feedback.toast(message, { error: true });
    } finally {
      setBusy(false);
    }
  }

  async function remove(item: EditorialRow & { live?: boolean }) {
    if (!item.saveId) {
      setError("This row has no id yet. Refresh the page and try again.");
      return;
    }
    setBusy(true);
    setError(null);
    setDialogError(null);
    try {
      if (item.live || isLiveRow(item.data)) {
        // Tombstone row: public feed skips tag=Blocked / empty image, and
        // matching live RSS URLs stay suppressed after refresh.
        await fetchJson(`/api/studio/editorial/${resource}`, {
          method: "POST",
          body: {
            ...buildSaveBody(item.data, fields),
            title: String(item.data.title ?? "Blocked headline"),
            url: String(item.data.url ?? ""),
            source: String(item.data.source ?? "HomeAtlas"),
            image_url: "",
            is_hidden: false,
            tag: "Blocked",
          },
          fallback: "Could not remove that.",
        });
        dropLiveRow(item.data);
      } else {
        await fetch(`/api/studio/editorial/${resource}/${encodeURIComponent(item.saveId)}`, { method: "DELETE" });
      }
      const latest = await loadLatest();
      setDirtyIds((current) => {
        const next = new Set(current);
        next.delete(item.saveId);
        return next;
      });
      setItems(latest);
      if (openId === item.saveId) setOpenId(null);
      refreshPublicCopies();
      feedback.toast("Item removed.");
    } catch (caught) {
      const message = errorMessage(caught, "Could not delete that.");
      setError(message);
      feedback.toast(message, { error: true });
    } finally {
      setBusy(false);
    }
  }

  async function uploadImage(target: "edit" | "create", field: string, file: File, saveId?: string) {
    setUploadingId(target === "edit" ? saveId || "edit" : "create");
    setDialogError(null);
    if (file.size > 8 * 1024 * 1024) {
      setDialogError("Images must be 8 MB or smaller.");
      setUploadingId(null);
      return;
    }
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) {
      setDialogError("Upload a JPEG, PNG, or WebP image.");
      setUploadingId(null);
      return;
    }
    if (bitmap.width < 800 || bitmap.height < 450) {
      setDialogError("Use an image at least 800×450 pixels so it stays sharp on the site.");
      bitmap.close();
      setUploadingId(null);
      return;
    }
    bitmap.close();
    const body = new FormData();
    body.append("file", file);
    body.append("role", "section");
    try {
      const data = await fetchJson<{ url: string }>("/api/studio/site/media", {
        method: "POST",
        body,
        fallback: "Could not upload that image.",
      });
      if (target === "edit" && saveId) patchItem(saveId, field, data.url);
      else {
        setCreateDirty(true);
        setCreateValues((current) => ({ ...current, [field]: data.url }));
      }
    } catch (caught) {
      setDialogError(errorMessage(caught, "Could not upload that image."));
    } finally {
      setUploadingId(null);
    }
  }

  const catalog = useMemo(() => {
    const curatedKeys = new Set(items.flatMap((item) => newsMatchKeys(item.data)));
    const curated = items.map((item) => ({ ...item, live: false as const }));
    const live = liveFeedRows
      .filter((data) => !newsMatchKeys(data).some((key) => curatedKeys.has(key)))
      .map((data) => {
        const row: Record<string, unknown> = { ...data };
        if (row.origin == null || row.origin === "") row.origin = "rss";
        return {
          saveId: `live:${String(row[idKey] ?? row.id ?? row.url ?? row.title)}`,
          data: row,
          live: true as const,
        };
      });
    return [...curated, ...live];
  }, [items, liveFeedRows, idKey]);

  const openItem = catalog.find((item) => item.saveId === openId) ?? null;
  const openHeading = openItem ? editorialHeading(openItem.data) : "";
  const editDirty = openId ? dirtyIds.has(openId) : false;

  const visibleItems = useMemo(() => {
    const term = search.trim().toLowerCase();
    return catalog.filter((item) => {
      const row = item.data;
      const hidden = isHidden(resource, row);
      if (visibility === "visible" && hidden) return false;
      if (visibility === "hidden" && !hidden) return false;
      if (!term) return true;
      const haystack = [
        editorialHeading(row),
        summaryLine(resource, row),
        String(row.category ?? ""),
        String(row.label ?? ""),
        String(row.source ?? ""),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(term);
    });
  }, [catalog, resource, search, visibility]);

  const counts = useMemo(() => {
    const hidden = catalog.filter((item) => isHidden(resource, item.data)).length;
    return { all: catalog.length, visible: catalog.length - hidden, hidden };
  }, [catalog, resource]);

  /** Partner / incentive saveIds pinned to the homepage (Order 1–3). */
  const homepagePinnedIds = useMemo(() => {
    if (resource !== "partners" && resource !== "incentives") return new Set<string>();
    return new Set(
      [...catalog]
        .filter((item) => !isHidden(resource, item.data))
        .filter((item) => {
          const order = Number(item.data.display_order) || 0;
          return order >= 1 && order <= 3;
        })
        .sort((a, b) => {
          const ao = Number(a.data.display_order) || 0;
          const bo = Number(b.data.display_order) || 0;
          return ao - bo || editorialHeading(a.data).localeCompare(editorialHeading(b.data));
        })
        .slice(0, 3)
        .map((item) => item.saveId),
    );
  }, [catalog, resource]);

  if (list.isPending && !list.data) return <EditorialListSkeleton />;

  const ResourceIcon = RESOURCE_ICON[resource] ?? Layers;
  const noun = title.toLowerCase();
  const filtered = visibility !== "all" || Boolean(search.trim());

  function confirmRemove(item: EditorialRow, heading: string) {
    void feedback
      .confirm({
        title: "Remove this item?",
        message: `Remove “${heading}”? It will leave the public page.`,
        destructive: true,
        confirmLabel: "Remove",
      })
      .then((accepted) => {
        if (accepted) void remove(item);
      });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Editorial"
        title={title}
        description={lede}
        actions={
          allowCreate ? (
            <StudioButton type="button" variant="primary" size="md" onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden />
              Add new
            </StudioButton>
          ) : undefined
        }
      />

      {justCreated ? <Banner tone="success">Created. Open a card below if you want to refine it.</Banner> : null}
      {error ? <Banner tone="critical">{error}</Banner> : null}

      <StatGrid>
        <StatCard label={`All ${noun}`} value={counts.all} icon={ResourceIcon} hint="In the order shown on the site" />
        <StatCard
          label="Shown"
          value={counts.visible}
          icon={Eye}
          tone="accent"
          hint={counts.all ? `${Math.round((counts.visible / counts.all) * 100)}% visible to visitors` : "Visible to visitors"}
        />
        <StatCard label="Hidden" value={counts.hidden} icon={EyeOff} tone="warning" hint="Kept here, not on the site" />
        <StatCard
          label="Unsaved edits"
          value={dirtyIds.size}
          icon={PenLine}
          hint={dirtyIds.size ? "Open the card and save" : "Everything is saved"}
        />
      </StatGrid>

      <section className="rounded-studio-card border border-studio-line bg-white shadow-studio">
        <div className="border-b border-studio-line px-2 sm:px-3">
          <FilterTabs<Visibility>
            label="Filter by visibility"
            value={visibility}
            onChange={setVisibility}
            items={[
              { value: "all", label: "All", count: counts.all },
              { value: "visible", label: "Shown", count: counts.visible },
              { value: "hidden", label: "Hidden", count: counts.hidden },
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 p-3 sm:px-4">
          <ListSearch
            value={search}
            onChange={setSearch}
            placeholder={
              resource === "partners"
                ? "Search name or category"
                : resource === "news"
                  ? "Search title or source"
                  : "Search title, tag or amount"
            }
            label={`Search ${title}`}
            className="min-w-[14rem] flex-1 sm:max-w-md"
          />
          {filtered ? (
            <StudioButton
              variant="ghost"
              size="sm"
              className="ml-auto"
              onClick={() => {
                setVisibility("all");
                setSearch("");
              }}
            >
              Clear filters
            </StudioButton>
          ) : null}
        </div>

        {catalog.length === 0 ? (
          <ListEmpty
            icon={ResourceIcon}
            title={`No ${noun} yet`}
            className="border-t border-studio-line-soft"
            actions={
              allowCreate ? (
                <StudioButton onClick={openCreate}>
                  <Plus className="h-3.5 w-3.5" aria-hidden />
                  Add the first one
                </StudioButton>
              ) : undefined
            }
          >
            {allowCreate
              ? resource === "news"
                ? "Add a headline to show it on the homepage and /news."
                : resource === "partners"
                  ? "Add a partner for /partners. Give it a low Order (1–3) to pin it on the homepage."
                  : resource === "incentives"
                    ? "Add a program for /incentives. Give it a low Order (1–3) to pin it on the homepage."
                    : "Add one and it appears on the homepage once it is shown."
              : "Nothing to show right now."}
          </ListEmpty>
        ) : visibleItems.length === 0 ? (
          <ListEmpty
            icon={ResourceIcon}
            title={`No matching ${noun}`}
            className="border-t border-studio-line-soft"
            actions={
              <StudioButton
                variant="secondary"
                onClick={() => {
                  setVisibility("all");
                  setSearch("");
                }}
              >
                Clear filters
              </StudioButton>
            }
          >
            Try another search or clear the filters.
          </ListEmpty>
        ) : (
          <ul className="grid grid-cols-1 gap-3 border-t border-studio-line-soft p-3 min-[600px]:grid-cols-2 sm:gap-4 sm:p-4 xl:grid-cols-3 2xl:grid-cols-4">
            {visibleItems.map((item) => (
              <EditorialCard
                key={item.saveId || editorialHeading(item.data)}
                resource={resource}
                item={item}
                live={item.live}
                homepagePinned={homepagePinnedIds.has(item.saveId)}
                dirty={dirtyIds.has(item.saveId)}
                busy={busy}
                onEdit={
                  canEdit
                    ? () => {
                        setDialogError(null);
                        setOpenId(item.saveId);
                      }
                    : undefined
                }
                onRemove={canRemove ? () => confirmRemove(item, editorialHeading(item.data)) : undefined}
              />
            ))}
          </ul>
        )}

        {catalog.length > 0 && visibleItems.length > 0 ? (
          <div className="flex flex-wrap items-center gap-3 border-t border-studio-line-soft px-4 py-3">
            <p className="text-caption text-studio-muted">
              Showing <span className="font-semibold tabular-nums text-studio-ink">{visibleItems.length}</span> of{" "}
              <span className="font-semibold tabular-nums text-studio-ink">{catalog.length}</span>{" "}
              {catalog.length === 1 ? "item" : "items"}
              {catalog.some((item) => item.live) ? (
                <>
                  {" "}
                  · <span className="tabular-nums">{items.length}</span> featured ·{" "}
                  <span className="tabular-nums">{catalog.filter((item) => item.live).length}</span> live
                </>
              ) : null}
            </p>
            {"display_order" in (items[0]?.data ?? {}) ? (
              <p className="ml-auto text-caption text-studio-subtle">
                {resource === "partners"
                  ? "Lowest Order values (up to 3) pin on the homepage; all shown partners appear on /partners."
                  : resource === "incentives"
                    ? "Lowest Order values (up to 3) pin on the homepage; all shown programs appear on /incentives."
                    : `Change “${FIELD_LABELS.display_order}” on a card to reorder.`}
              </p>
            ) : null}
          </div>
        ) : null}
      </section>

      <FormDialog
        open={Boolean(openItem)}
        onClose={requestCloseEdit}
        title={openHeading || "Edit item"}
        description="Changes apply after you save."
        primaryLabel="Save"
        busy={busy}
        primaryDisabled={busy || uploadingId === openItem?.saveId}
        onPrimary={() => {
          if (openItem) void save(openItem);
        }}
        secondaryLabel={canRemove ? "Remove" : undefined}
        secondaryTone="danger"
        secondaryDisabled={busy}
        onSecondary={
          openItem && canRemove
            ? () => confirmRemove(openItem, openHeading)
            : undefined
        }
        error={dialogError}
        size="lg"
      >
        {openItem ? (
          <EditorialFields
            resource={resource}
            fields={fields}
            values={openItem.data}
            disabled={busy}
            uploading={uploadingId === openItem.saveId}
            onChange={(field, value) => patchItem(openItem.saveId, field, value)}
            onUpload={(field, file) => void uploadImage("edit", field, file, openItem.saveId)}
            homepagePin={
              resource === "partners" || resource === "incentives"
                ? {
                    pinned: homepagePinnedIds.has(openItem.saveId),
                    pinnedCount: homepagePinnedIds.size,
                    max: 3,
                    onToggle: (pinned) => {
                      setDialogError(null);
                      if (pinned) {
                        if (
                          !homepagePinnedIds.has(openItem.saveId) &&
                          homepagePinnedIds.size >= 3
                        ) {
                          setDialogError(
                            "Only 3 cards can be on the homepage. Unpin another card first.",
                          );
                          return;
                        }
                        const used = new Set(
                          [...catalog]
                            .filter(
                              (item) =>
                                item.saveId !== openItem.saveId &&
                                homepagePinnedIds.has(item.saveId),
                            )
                            .map((item) => Number(item.data.display_order) || 0),
                        );
                        const next = [1, 2, 3].find((slot) => !used.has(slot)) ?? 1;
                        patchItem(openItem.saveId, "display_order", next);
                      } else {
                        patchItem(openItem.saveId, "display_order", 10);
                      }
                    },
                  }
                : undefined
            }
          />
        ) : null}
      </FormDialog>

      {allowCreate && config ? (
        <FormDialog
          open={creating}
          onClose={requestCloseCreate}
          title={config.createTitle}
          description={config.createLede}
          primaryLabel="Create"
          busy={busy}
          primaryDisabled={busy || uploadingId === "create"}
          onPrimary={() => void create()}
          error={dialogError}
          size="lg"
        >
          <EditorialFields
            resource={resource}
            fields={fields}
            values={createValues}
            disabled={busy}
            uploading={uploadingId === "create"}
            onChange={(field, value) => {
              setCreateDirty(true);
              setCreateValues((current) => ({ ...current, [field]: value }));
            }}
            onUpload={(field, file) => void uploadImage("create", field, file)}
            homepagePin={
              resource === "partners" || resource === "incentives"
                ? {
                    pinned: (() => {
                      const order = Number(createValues.display_order) || 0;
                      return order >= 1 && order <= 3;
                    })(),
                    pinnedCount: homepagePinnedIds.size,
                    max: 3,
                    onToggle: (pinned) => {
                      setDialogError(null);
                      setCreateDirty(true);
                      if (pinned) {
                        if (homepagePinnedIds.size >= 3) {
                          setDialogError(
                            "Only 3 cards can be on the homepage. Unpin another card first.",
                          );
                          return;
                        }
                        const used = new Set(
                          [...catalog]
                            .filter((item) => homepagePinnedIds.has(item.saveId))
                            .map((item) => Number(item.data.display_order) || 0),
                        );
                        const next = [1, 2, 3].find((slot) => !used.has(slot)) ?? 1;
                        setCreateValues((current) => ({ ...current, display_order: next }));
                      } else {
                        setCreateValues((current) => ({ ...current, display_order: 10 }));
                      }
                    },
                  }
                : undefined
            }
          />
        </FormDialog>
      ) : null}

      <ConfirmDialog
        open={discardClose !== null}
        onClose={() => setDiscardClose(null)}
        onConfirm={() => {
          if (discardClose === "edit") {
            setOpenId(null);
            if (openId) {
              setDirtyIds((current) => {
                const next = new Set(current);
                next.delete(openId);
                return next;
              });
              if (openId.startsWith("live:")) {
                setLiveFeedRows(seenLiveRows);
              } else {
                // Reload that row from last server snapshot when discarding.
                setItems(toRows(serverRows, idKey));
              }
            }
          } else if (discardClose === "create") {
            setCreating(false);
            setCreateDirty(false);
          }
          setDialogError(null);
          setDiscardClose(null);
        }}
        title="Discard changes?"
        confirmLabel="Discard"
        tone="danger"
      >
        <p>Your unsaved edits will be lost.</p>
      </ConfirmDialog>
    </div>
  );
}

function EditorialCard({
  resource,
  item,
  live = false,
  homepagePinned = false,
  dirty,
  busy,
  onEdit,
  onRemove,
}: {
  resource: string;
  item: EditorialRow;
  live?: boolean;
  homepagePinned?: boolean;
  dirty: boolean;
  busy: boolean;
  onEdit?: () => void;
  onRemove?: () => void;
}) {
  const row = item.data;
  const heading = editorialHeading(row);
  const hidden = isHidden(resource, row);
  const link = externalUrl(row);
  const sitePath =
    live && row.id != null && String(row.id)
      ? `/news/${encodeURIComponent(String(row.id))}`
      : null;
  const image = row.image_url ?? row.logo_url;
  const imageUrl = image == null || image === "" ? null : String(image);
  const description = row.description == null ? "" : String(row.description).trim();
  const order = row.display_order;
  const tag = resource === "partners" ? row.category : resource === "news" ? row.source : row.label;
  const amount = resource === "incentives" && row.amount_text ? String(row.amount_text) : null;
  const FallbackIcon = RESOURCE_ICON[resource] ?? Layers;
  const titleHref = sitePath || link;

  return (
    <li
      className={cn(
        "group relative flex min-w-0 flex-col rounded-[12px] border bg-white transition-[border-color,box-shadow] duration-150 hover:border-studio-input hover:shadow-studio",
        dirty ? "border-studio-warning" : "border-studio-line",
      )}
    >
      <div className="flex items-start gap-3 p-3.5">
        {imageUrl || resource === "partners" ? (
          <Thumb
            src={imageUrl}
            icon={FallbackIcon}
            fit={resource === "partners" ? "contain" : "cover"}
            className={cn("h-14 border border-studio-line-soft", resource === "partners" ? "w-14" : "w-20")}
          />
        ) : (
          <span
            className={cn(
              "grid h-14 w-14 shrink-0 place-items-center rounded-lg",
              hidden ? "bg-studio-soft text-studio-subtle" : "bg-studio-accent-soft text-studio-accent-dark",
            )}
            aria-hidden
          >
            {resource === "incentives" ? <IncentiveGlyph value={row.icon} className="h-5 w-5" /> : <FallbackIcon className="h-5 w-5" />}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            {onEdit ? (
              <button
                type="button"
                onClick={onEdit}
                className={cn(
                  "min-w-0 flex-1 text-left text-small font-semibold leading-snug after:absolute after:inset-0 after:rounded-[12px] hover:underline",
                  hidden ? "text-studio-muted" : "text-studio-ink",
                )}
              >
                <span className="line-clamp-2">{heading}</span>
              </button>
            ) : titleHref ? (
              <a
                href={titleHref}
                target={sitePath ? undefined : "_blank"}
                rel={sitePath ? undefined : "noopener noreferrer"}
                className="relative z-[1] min-w-0 flex-1 text-left text-small font-semibold leading-snug text-studio-ink hover:underline"
              >
                <span className="line-clamp-2">{heading}</span>
              </a>
            ) : (
              <span className="min-w-0 flex-1 text-small font-semibold leading-snug text-studio-ink">
                <span className="line-clamp-2">{heading}</span>
              </span>
            )}
            {order !== undefined && order !== null && order !== "" ? (
              <span
                title="Order on the page"
                className="shrink-0 rounded-md bg-studio-chip px-1.5 py-0.5 text-[0.6875rem] font-semibold tabular-nums text-studio-ink-soft"
              >
                #{String(order)}
              </span>
            ) : null}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {tag ? (
              <span className="max-w-full truncate rounded-full bg-studio-chip px-2 py-0.5 text-[0.6875rem] font-medium text-studio-ink-soft">
                {String(tag)}
              </span>
            ) : null}
            {amount ? <span className="truncate text-caption font-semibold text-studio-ink">{amount}</span> : null}
          </div>
        </div>
      </div>

      {description ? (
        <p className="line-clamp-2 px-3.5 text-caption text-studio-muted">{description}</p>
      ) : (
        <p className="px-3.5 text-caption italic text-studio-subtle">{summaryLine(resource, row)}</p>
      )}

      <div className="mt-auto flex items-center gap-1.5 px-3.5 pb-3 pt-3">
        {live ? (
          <StatusBadge tone="accent" dot={false}>
            Live
          </StatusBadge>
        ) : (
          <StatusBadge tone={hidden ? "warning" : "success"}>{hidden ? "Hidden" : "Shown"}</StatusBadge>
        )}
        {homepagePinned && !hidden ? (
          <StatusBadge tone="accent" dot={false}>
            Homepage
          </StatusBadge>
        ) : null}
        {dirty ? (
          <StatusBadge tone="warning" dot={false}>
            Unsaved
          </StatusBadge>
        ) : null}
        <div className="relative z-[1] ml-auto flex items-center gap-0.5">
          {sitePath ? (
            <a
              href={sitePath}
              aria-label={`View ${heading} on the site`}
              title="View on site"
              className="grid h-8 w-8 place-items-center rounded-lg text-studio-muted hover:bg-studio-hover hover:text-studio-ink"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden />
            </a>
          ) : null}
          {link ? (
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open the link for ${heading}`}
              title={link}
              className="grid h-8 w-8 place-items-center rounded-lg text-studio-muted hover:bg-studio-hover hover:text-studio-ink"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
          ) : null}
          {onEdit ? (
            <button
              type="button"
              onClick={onEdit}
              aria-label={`Edit ${heading}`}
              title="Edit"
              className="grid h-8 w-8 place-items-center rounded-lg text-studio-muted hover:bg-studio-hover hover:text-studio-ink"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : null}
          {onRemove ? (
            <button
              type="button"
              onClick={onRemove}
              disabled={busy}
              aria-label={`Remove ${heading}`}
              title="Remove"
              className="grid h-8 w-8 place-items-center rounded-lg text-studio-muted hover:bg-studio-danger-soft hover:text-studio-danger disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : null}
        </div>
      </div>
    </li>
  );
}
