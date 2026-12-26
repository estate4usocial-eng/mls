"use client";

import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  EyeOff,
  Filter,
  GripVertical,
  Hash,
  Link2,
  Pin,
  Layers,
  Plus,
  Search,
  Tags,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { DocumentEditor } from "@/components/studio/site/DocumentEditor";
import { TextControl } from "@/components/studio/site/fields";
import { KeywordsListingFilters } from "@/components/studio/site/KeywordsListingFilters";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { StudioSelect } from "@/components/studio/StudioSelect";
import { StudioButton } from "@/components/studio/StudioButton";
import { useModuleGates } from "@/components/studio/StudioAccessProvider";
import { StatusBadge } from "@/components/studio/ui/Badge";
import { ConfirmDialog, FormDialog } from "@/components/ui/Dialogs";
import { Switch } from "@/components/ui/Switch";
import {
  CURATED_GROUPS,
  CURATED_LISTING_KEYS_MAX,
  curatedPath,
  curatedResultMode,
  normalizeListingKeys,
  type CuratedDocument,
  type CuratedGroup,
  type CuratedPage,
  type CuratedResultMode,
} from "@/lib/seo/curatedPages";
import { useQuery } from "@tanstack/react-query";
import { compareProperties } from "@/lib/api/properties";
import type { ListingQuery } from "@/lib/types/domain";
import { validateCurated, type FieldErrors } from "@/lib/site/validate";
import { cn } from "@/lib/utils/cn";

function emptyPage(): CuratedPage {
  return {
    slug: "",
    label: "",
    h1: "",
    description: "",
    group: "Deals",
    query: { status: "Active", transaction: "sale" },
    listingKeys: undefined,
    enabled: true,
  };
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function KeywordsEditor({ openCreateOnMount = false }: { openCreateOnMount?: boolean }) {
  return (
    <DocumentEditor
      siteKey="curated"
      title="Keyword searches"
      lede="Each search is a homepage keyword chip and its own /homes/… page. Pick one on the left to edit it; drag to change the order chips appear in."
      validate={validateCurated}
      previewOf={(draft) => ({ kind: "curated", document: draft })}
    >
      {(draft, update, errors) => (
        <KeywordsForm
          document={draft as CuratedDocument}
          errors={errors}
          onChange={(next) => update(next)}
          openCreateOnMount={openCreateOnMount}
        />
      )}
    </DocumentEditor>
  );
}

function KeywordsForm({
  document,
  errors,
  onChange,
  openCreateOnMount = false,
}: {
  document: CuratedDocument;
  errors: FieldErrors;
  onChange: (next: CuratedDocument) => void;
  openCreateOnMount?: boolean;
}) {
  const feedback = useStudioFeedback();
  // Adding, duplicating and removing keyword searches need site_content.edit.
  const canEdit = useModuleGates("site_content").edit;
  const pages = Array.isArray(document.pages) ? document.pages : [];
  /**
   * Stable list keys — never derive from slug or the row remounts on first
   * keystroke. Kept in state beside the pages and resynced if the document
   * changes length underneath us (discard draft, restore a revision).
   */
  const [rows, setRows] = useState(() => ({ ids: pages.map((_, i) => `kw-${i}`), seq: pages.length }));
  let ids = rows.ids;
  if (ids.length !== pages.length) {
    const grow = Math.max(0, pages.length - ids.length);
    ids = ids.length > pages.length ? ids.slice(0, pages.length) : [...ids, ...Array.from({ length: grow }, (_, k) => `kw-${rows.seq + k}`)];
    setRows({ ids, seq: rows.seq + grow });
  }
  /** Next unused id, and the counter value after taking it. */
  const freshId = () => `kw-${rows.seq}`;
  /** Rows (by stable id) whose slug the admin typed by hand; stop syncing it from the label. */
  const slugLocked = useRef<Set<string>>(new Set());
  /** Raw MLS textarea text while typing — do not rewrite from normalize on each key. */
  const [pinDrafts, setPinDrafts] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<number | null>(pages.length ? 0 : null);
  const [pendingRemove, setPendingRemove] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState<CuratedGroup | "">("");
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);
  const [announce, setAnnounce] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [createLabel, setCreateLabel] = useState("");
  const [createSlug, setCreateSlug] = useState("");
  const [createGroup, setCreateGroup] = useState<CuratedGroup>("Deals");
  const [createError, setCreateError] = useState<string | null>(null);
  const [createDirty, setCreateDirty] = useState(false);
  const [discardCreate, setDiscardCreate] = useState(false);
  const openedFromQuery = useRef(false);

  useEffect(() => {
    if (openCreateOnMount && canEdit && !openedFromQuery.current) {
      openedFromQuery.current = true;
      setCreateOpen(true);
    }
  }, [openCreateOnMount, canEdit]);

  function setPages(next: CuratedPage[]) {
    onChange({ ...document, pages: next });
  }

  /* ------------------------------- Create -------------------------------- */

  function openCreate() {
    setCreateLabel("");
    setCreateSlug("");
    setCreateGroup(groupFilter || "Deals");
    setCreateError(null);
    setCreateDirty(false);
    setCreateOpen(true);
  }

  function requestCloseCreate() {
    if (createDirty && (createLabel.trim() || createSlug.trim())) {
      setDiscardCreate(true);
      return;
    }
    setCreateOpen(false);
    setCreateError(null);
  }

  function submitCreate() {
    const label = createLabel.trim();
    if (!label) {
      setCreateError("Add a label visitors will see on the chip.");
      return;
    }
    const slug = (createSlug.trim() || slugify(label)).slice(0, 80);
    if (!slug) {
      setCreateError("Add a URL slug.");
      return;
    }
    if (pages.some((page) => page.slug === slug)) {
      setCreateError("That slug is already used. Choose another.");
      return;
    }
    const page: CuratedPage = { ...emptyPage(), label, slug, h1: label, group: createGroup, enabled: true };
    const id = freshId();
    setRows({ ids: [...ids, id], seq: rows.seq + 1 });
    slugLocked.current.add(id);
    setPages([...pages, page]);
    setSelected(pages.length);
    setQuery("");
    setCreateOpen(false);
    setCreateDirty(false);
    setCreateError(null);
    feedback.toast("Search added to the draft. Set its results, then save and publish.");
  }

  /* ------------------------------- Editing ------------------------------- */

  function patch(index: number, pagePatch: Partial<CuratedPage>) {
    setPages(pages.map((page, i) => (i === index ? { ...page, ...pagePatch } : page)));
  }

  function patchQuery(index: number, queryPatch: Partial<ListingQuery>) {
    const page = pages[index];
    if (!page) return;
    const next: Partial<ListingQuery> = { ...page.query, ...queryPatch };
    for (const [key, value] of Object.entries(queryPatch)) {
      if (value === undefined) delete next[key as keyof ListingQuery];
    }
    patch(index, { query: next });
  }

  function removePage(index: number) {
    const page = pages[index];
    if (page && (page.slug || page.label || page.enabled)) {
      setPendingRemove(index);
      return;
    }
    applyRemove(index);
  }

  function applyRemove(index: number) {
    const next = pages.filter((_, i) => i !== index);
    slugLocked.current.delete(ids[index]);
    setRows({ ids: ids.filter((_, i) => i !== index), seq: rows.seq });
    setPages(next);
    setPendingRemove(null);
    setSelected((current) => {
      if (current === null) return null;
      if (current === index) return next.length ? Math.min(index, next.length - 1) : null;
      return current > index ? current - 1 : current;
    });
    feedback.toast("Keyword removed from the draft. Publish to apply on the site.");
  }

  function duplicate(index: number) {
    const page = pages[index];
    if (!page) return;
    let slug = `${page.slug || slugify(page.label) || "search"}-copy`.slice(0, 80);
    for (let n = 2; pages.some((p) => p.slug === slug); n += 1) slug = `${page.slug}-copy-${n}`.slice(0, 80);
    const copy: CuratedPage = {
      ...page,
      label: `${page.label} (copy)`.slice(0, 60),
      slug,
      query: { ...page.query },
      listingKeys: page.listingKeys ? [...page.listingKeys] : undefined,
    };
    const next = [...pages];
    next.splice(index + 1, 0, copy);
    const id = freshId();
    const nextIds = [...ids];
    nextIds.splice(index + 1, 0, id);
    setRows({ ids: nextIds, seq: rows.seq + 1 });
    slugLocked.current.add(id);
    setPages(next);
    setSelected(index + 1);
    feedback.toast("Duplicated. Rename it and adjust the results.");
  }

  /** Move a row from one position to another (drag or keyboard). */
  function moveTo(from: number, to: number) {
    if (from === to || to < 0 || to >= pages.length) return;
    const order = pages.map((_, i) => i);
    const [moved] = order.splice(from, 1);
    order.splice(to, 0, moved);
    setRows({ ids: order.map((i) => ids[i]), seq: rows.seq });
    setPages(order.map((i) => pages[i]));
    setSelected((current) => (current === null ? null : order.indexOf(current)));
    setAnnounce(`Moved to position ${to + 1} of ${pages.length}.`);
  }

  /* --------------------------- List / reorder ---------------------------- */

  const q = query.trim().toLowerCase();
  const filtering = Boolean(q || groupFilter);
  const visible = pages
    .map((page, index) => ({ page, index }))
    .filter(({ page }) => !groupFilter || page.group === groupFilter)
    .filter(({ page }) => !q || `${page.label} ${page.slug} ${page.h1}`.toLowerCase().includes(q));

  const errorCount = (index: number) => Object.keys(errors).filter((key) => key.startsWith(`pages.${index}.`)).length;
  const pinsOf = (index: number) => {
    return normalizeListingKeys(pinDrafts[ids[index]] ?? (pages[index]?.listingKeys ?? []).join("\n"));
  };
  const stats = {
    live: pages.filter((p) => p.enabled !== false).length,
    hidden: pages.filter((p) => p.enabled === false).length,
    pinned: pages.filter((p) => curatedResultMode(p) !== "filter").length,
  };

  function onHandleDown(event: PointerEvent<HTMLElement>, index: number) {
    if (event.button !== 0 || filtering || pages.length < 2) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ from: index, over: index });
  }

  function onHandleMove(event: PointerEvent<HTMLElement>) {
    if (!drag) return;
    const el = window.document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-kw-index]");
    const over = el ? Number(el.dataset.kwIndex) : null;
    if (over !== null && over !== drag.over) setDrag({ ...drag, over });
  }

  function onHandleUp() {
    if (drag && drag.over !== drag.from) moveTo(drag.from, drag.over);
    setDrag(null);
  }

  function onHandleKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (filtering) return;
    const to =
      event.key === "ArrowUp" ? index - 1 : event.key === "ArrowDown" ? index + 1 : event.key === "Home" ? 0 : event.key === "End" ? pages.length - 1 : null;
    if (to === null) return;
    event.preventDefault();
    const target = Math.max(0, Math.min(pages.length - 1, to));
    moveTo(index, target);
    window.requestAnimationFrame(() => window.document.querySelector<HTMLButtonElement>(`[data-kw-handle="${target}"]`)?.focus());
  }

  const current = selected !== null ? pages[selected] : undefined;

  return (
    <div className="space-y-4">
      {errors.pages ? (
        <p role="alert" className="flex items-center gap-2 text-small text-studio-danger">
          <AlertCircle className="h-4 w-4" aria-hidden />
          {errors.pages}
        </p>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)] xl:grid-cols-[400px_minmax(0,1fr)]">
        {/* ---------------------------------------------------------------- */}
        {/* List                                                              */}
        {/* ---------------------------------------------------------------- */}
        <section
          aria-label="Keyword searches"
          className="flex min-w-0 flex-col rounded-studio-card border border-studio-line bg-white shadow-studio lg:sticky lg:top-[calc(var(--studio-header-h,0px)+16px)] lg:max-h-[calc(100dvh-var(--studio-header-h,0px)-6.5rem)]"
        >
          <div className="space-y-3 border-b border-studio-line p-3">
            <div className="flex items-center gap-2">
              <div className="grid flex-1 grid-cols-3 gap-1.5 text-center">
                <MiniStat label="Live" value={stats.live} />
                <MiniStat label="Hidden" value={stats.hidden} />
                <MiniStat label="Pinned" value={stats.pinned} />
              </div>
              {canEdit ? (
                <StudioButton size="md" onClick={openCreate} className="shrink-0">
                  <Plus className="h-4 w-4" aria-hidden />
                  Add
                </StudioButton>
              ) : null}
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-studio-subtle" aria-hidden />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${pages.length} searches…`}
                aria-label="Search keyword searches"
                className="h-9 w-full rounded-lg border border-studio-input bg-white pl-9 pr-8 text-small text-studio-ink placeholder:text-studio-subtle [&::-webkit-search-cancel-button]:hidden"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="absolute right-1.5 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-md text-studio-muted hover:bg-studio-hover"
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              ) : null}
            </div>
            <div className="-mx-1 flex gap-1 overflow-x-auto px-1" role="group" aria-label="Filter by group">
              {(["", ...CURATED_GROUPS] as const).map((group) => {
                const active = groupFilter === group;
                const n = group ? pages.filter((p) => p.group === group).length : pages.length;
                return (
                  <button
                    key={group || "all"}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setGroupFilter(group)}
                    className={cn(
                      "inline-flex h-7 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[0.6875rem] font-semibold transition-colors",
                      active ? "border-studio-ink bg-studio-ink text-white" : "border-studio-line bg-white text-studio-ink-soft hover:bg-studio-hover",
                    )}
                  >
                    {group || "All"}
                    <span className={cn("tabular-nums", active ? "text-white/70" : "text-studio-subtle")}>{n}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <p className="sr-only" aria-live="assertive">
            {announce}
          </p>

          {pages.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-studio-soft text-studio-subtle" aria-hidden>
                <Tags className="h-5 w-5" />
              </span>
              <p className="mt-3 text-small font-semibold text-studio-ink">No keyword searches yet</p>
              <p className="mt-1 text-caption text-studio-muted">They appear as chips on the homepage, each with its own page.</p>
              {canEdit ? (
                <StudioButton onClick={openCreate} className="mt-4">
                  <Plus className="h-3.5 w-3.5" aria-hidden />
                  Add the first search
                </StudioButton>
              ) : null}
            </div>
          ) : visible.length === 0 ? (
            <p className="px-5 py-10 text-center text-small text-studio-muted">No searches match. Try another word or group.</p>
          ) : (
            <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
              {visible.map(({ page, index }) => {
                const active = selected === index;
                const issues = errorCount(index);
                const pinCount = pinsOf(index).length;
                const rowMode = curatedResultMode(page);
                const target = drag && drag.over === index && drag.from !== index;
                return (
                  <li
                    key={ids[index]}
                    data-kw-index={index}
                    className={cn(
                      "group relative flex items-center gap-1 rounded-[10px] border transition-[background-color,border-color,opacity]",
                      active ? "border-studio-accent bg-studio-accent-soft" : "border-transparent hover:bg-studio-hover",
                      drag?.from === index && "opacity-40",
                      target && "border-studio-accent-dark shadow-[0_0_0_3px_#c9a96a40]",
                    )}
                  >
                    <button
                      type="button"
                      data-kw-handle={index}
                      disabled={filtering || pages.length < 2}
                      onPointerDown={(e) => onHandleDown(e, index)}
                      onPointerMove={onHandleMove}
                      onPointerUp={onHandleUp}
                      onPointerCancel={() => setDrag(null)}
                      onKeyDown={(e) => onHandleKey(e, index)}
                      aria-label={`Reorder ${page.label || "search"}, position ${index + 1} of ${pages.length}. Use arrow keys.`}
                      title={filtering ? "Clear the search and group filter to reorder" : "Drag to reorder (or use arrow keys)"}
                      className="grid h-10 w-6 shrink-0 touch-none cursor-grab place-items-center rounded-md text-studio-subtle hover:text-studio-ink disabled:cursor-default disabled:opacity-30 active:cursor-grabbing"
                    >
                      <GripVertical className="h-4 w-4" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelected(index)}
                      aria-current={active ? "true" : undefined}
                      className="min-w-0 flex-1 py-2 pr-2.5 text-left"
                    >
                      <span className="flex items-center gap-1.5">
                        <span className={cn("truncate text-small font-semibold", page.enabled === false ? "text-studio-muted" : "text-studio-ink")}>
                          {page.label || "Untitled search"}
                        </span>
                        {page.enabled === false ? <EyeOff className="h-3.5 w-3.5 shrink-0 text-studio-subtle" aria-label="Hidden" /> : null}
                        {issues ? (
                          <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-[0.6875rem] font-semibold text-studio-danger">
                            <AlertCircle className="h-3.5 w-3.5" aria-hidden />
                            {issues}
                            <span className="sr-only"> problem{issues === 1 ? "" : "s"}</span>
                          </span>
                        ) : null}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-[0.6875rem] text-studio-muted">
                        <span className="truncate">/homes/{page.slug || "…"}</span>
                        <span aria-hidden>·</span>
                        <span className="inline-flex shrink-0 items-center gap-0.5">
                          {rowMode === "filter" ? (
                            <Filter className="h-3 w-3" aria-hidden />
                          ) : rowMode === "both" ? (
                            <Layers className="h-3 w-3" aria-hidden />
                          ) : (
                            <Pin className="h-3 w-3" aria-hidden />
                          )}
                          {rowMode === "filter" ? "Filters" : rowMode === "both" ? `${pinCount} pinned + filters` : `${pinCount} pinned`}
                        </span>
                        {!groupFilter ? (
                          <span className="ml-auto shrink-0 rounded-full bg-white/80 px-1.5 py-px text-[0.625rem] font-semibold text-studio-ink-soft ring-1 ring-studio-line-soft">
                            {page.group}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* ---------------------------------------------------------------- */}
        {/* Detail                                                            */}
        {/* ---------------------------------------------------------------- */}
        {current && selected !== null ? (
          <KeywordDetail
            key={ids[selected]}
            page={current}
            index={selected}
            pages={pages}
            errors={errors}
            pinText={pinDrafts[ids[selected]] ?? (current.listingKeys ?? []).join("\n")}
            onPinText={(value) => setPinDrafts((d) => ({ ...d, [ids[selected]]: value }))}
            onClearPinText={() =>
              setPinDrafts((d) => {
                const next = { ...d };
                delete next[ids[selected]];
                return next;
              })
            }
            onLabel={(label) => {
              const next: Partial<CuratedPage> = { label };
              // Keep slug in sync while typing the label, until the admin edits slug.
              if (!slugLocked.current.has(ids[selected])) next.slug = slugify(label);
              if (!current.h1 || current.h1 === current.label) next.h1 = label;
              patch(selected, next);
            }}
            onSlug={(slug) => {
              const cleaned = slugify(slug);
              if (cleaned) slugLocked.current.add(ids[selected]);
              else slugLocked.current.delete(ids[selected]);
              patch(selected, { slug: cleaned });
            }}
            onPatch={(p) => patch(selected, p)}
            onQuery={(p) => patchQuery(selected, p)}
            onDuplicate={canEdit ? () => duplicate(selected) : undefined}
            onRemove={canEdit ? () => removePage(selected) : undefined}
            onSelectGroupChip={(index) => setSelected(index)}
          />
        ) : pages.length ? (
          <div className="grid min-h-[16rem] place-items-center rounded-studio-card border border-dashed border-studio-line bg-white/60 p-8 text-center text-small text-studio-muted">
            Pick a search on the left to edit it.
          </div>
        ) : null}
      </div>

      <FormDialog
        open={createOpen}
        onClose={requestCloseCreate}
        title="New keyword search"
        description="Name the chip and its URL. You'll choose which homes it shows next."
        primaryLabel="Add search"
        onPrimary={submitCreate}
        error={createError}
        size="md"
      >
        <label className="block text-small font-medium text-ink">
          Chip label
          <input
            value={createLabel}
            onChange={(event) => {
              const label = event.target.value;
              setCreateLabel(label);
              setCreateDirty(true);
              setCreateError(null);
              if (!createSlug || createSlug === slugify(createLabel)) setCreateSlug(slugify(label));
            }}
            maxLength={60}
            placeholder="e.g. Condos under $700k"
            className="mt-1.5 w-full rounded-control border border-line bg-surface px-3 py-2 font-normal text-small text-ink"
            data-autofocus
          />
        </label>
        <label className="block text-small font-medium text-ink">
          URL slug
          <input
            value={createSlug}
            onChange={(event) => {
              setCreateSlug(slugify(event.target.value));
              setCreateDirty(true);
              setCreateError(null);
            }}
            maxLength={80}
            placeholder="condos-under-700k"
            className="mt-1.5 w-full rounded-control border border-line bg-surface px-3 py-2 font-normal text-small text-ink"
          />
          <span className="mt-1 block text-caption text-ink-muted">Public URL: /homes/{createSlug || "…"}</span>
        </label>
        <div>
          <span className="block text-small font-medium text-ink">Group</span>
          <div className="mt-1.5 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Group">
            {CURATED_GROUPS.map((group) => (
              <button
                key={group}
                type="button"
                role="radio"
                aria-checked={createGroup === group}
                onClick={() => {
                  setCreateGroup(group);
                  setCreateDirty(true);
                }}
                className={cn(
                  "h-8 rounded-full border px-3 text-caption font-semibold transition-colors",
                  createGroup === group ? "border-studio-ink bg-studio-ink text-white" : "border-studio-line bg-white text-studio-ink-soft hover:bg-studio-hover",
                )}
              >
                {group}
              </button>
            ))}
          </div>
        </div>
      </FormDialog>

      <ConfirmDialog
        open={discardCreate}
        onClose={() => setDiscardCreate(false)}
        onConfirm={() => {
          setDiscardCreate(false);
          setCreateOpen(false);
          setCreateDirty(false);
          setCreateError(null);
        }}
        title="Discard new search?"
        confirmLabel="Discard"
        tone="danger"
      >
        <p>The label and slug you typed will not be added.</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={pendingRemove !== null}
        onClose={() => setPendingRemove(null)}
        onConfirm={() => {
          if (pendingRemove !== null) applyRemove(pendingRemove);
        }}
        title="Remove this keyword search?"
        confirmLabel="Remove"
        tone="danger"
      >
        {pendingRemove !== null && pages[pendingRemove] ? (
          <p>
            <strong className="text-ink">{pages[pendingRemove].label || pages[pendingRemove].slug || "This search"}</strong>
            {pages[pendingRemove].slug ? ` (/homes/${pages[pendingRemove].slug}) will leave the draft.` : " will leave the draft."} Publish
            afterward so the public chip and page go away.
          </p>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Detail panel                                                               */
/* -------------------------------------------------------------------------- */

function KeywordDetail({
  page,
  index,
  pages,
  errors,
  pinText,
  onPinText,
  onClearPinText,
  onLabel,
  onSlug,
  onPatch,
  onQuery,
  onDuplicate,
  onRemove,
  onSelectGroupChip,
}: {
  page: CuratedPage;
  index: number;
  pages: CuratedPage[];
  errors: FieldErrors;
  pinText: string;
  onPinText: (value: string) => void;
  onClearPinText: () => void;
  onLabel: (label: string) => void;
  onSlug: (slug: string) => void;
  onPatch: (patch: Partial<CuratedPage>) => void;
  onQuery: (patch: Partial<ListingQuery>) => void;
  /** Absent for viewers without site_content.edit: the button is not shown. */
  onDuplicate?: () => void;
  onRemove?: () => void;
  onSelectGroupChip: (index: number) => void;
}) {
  const [copied, setCopied] = useState(false);
  const mode = curatedResultMode(page);
  const pinMode = mode !== "filter";
  const pins = normalizeListingKeys(pinText);
  const pinStatus = usePinStatuses(pinMode ? pins : []);
  const soldPins = pins.filter((key) => pinStatus[key] === "sold" || pinStatus[key] === "leased");
  const soldPage = page.query.transaction === "sold";
  const enabled = page.enabled !== false;
  const path = page.slug ? curatedPath(page) : null;
  const err = (field: string) => errors[`pages.${index}.${field}`];
  const issues = Object.keys(errors).filter((key) => key.startsWith(`pages.${index}.`)).length;
  const groupChips = pages.map((p, i) => ({ p, i })).filter(({ p }) => p.group === page.group && p.enabled !== false);

  function chooseMode(next: CuratedResultMode) {
    if (next === mode) return;
    if (next === "filter") {
      onClearPinText();
      onPatch({ listingKeys: undefined, resultMode: "filter" });
      return;
    }
    if (page.listingKeys === undefined) onPinText("");
    onPatch({ listingKeys: page.listingKeys ?? [], resultMode: next });
  }

  function setPins(keys: string[]) {
    onPinText(keys.join("\n"));
    onPatch({ listingKeys: keys });
  }

  async function copyUrl() {
    if (!path) return;
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).toString());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked — the link is still visible */
    }
  }

  return (
    <div className="min-w-0 space-y-4">
      {/* Summary */}
      <section className="rounded-studio-card border border-studio-line bg-white p-4 shadow-studio sm:p-5">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-[1.25rem] font-semibold tracking-[-0.02em] text-studio-ink">{page.label || "Untitled search"}</h2>
              <StatusBadge tone={enabled ? "success" : "neutral"}>{enabled ? "Shown on site" : "Hidden"}</StatusBadge>
              <StatusBadge tone="accent" dot={false}>
                {page.group}
              </StatusBadge>
            </div>
            {path ? (
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption">
                <span className="inline-flex items-center gap-1 text-studio-muted">
                  <Link2 className="h-3.5 w-3.5" aria-hidden />
                  {path}
                </span>
                <button type="button" onClick={() => void copyUrl()} className="inline-flex items-center gap-1 font-semibold text-studio-muted hover:text-studio-ink">
                  {copied ? <Check className="h-3.5 w-3.5 text-studio-success" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
                  {copied ? "Copied" : "Copy link"}
                </button>
                <a href={path} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-studio-muted hover:text-studio-ink">
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  Open live page
                </a>
              </div>
            ) : null}
          </div>
          <div className="flex items-center gap-1.5">
            {onDuplicate ? (
              <StudioButton variant="secondary" size="sm" onClick={onDuplicate}>
                <Copy className="h-3.5 w-3.5" aria-hidden />
                Duplicate
              </StudioButton>
            ) : null}
            {onRemove ? (
              <StudioButton variant="danger-outline" size="sm" onClick={onRemove}>
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
                Remove
              </StudioButton>
            ) : null}
          </div>
        </div>

        <label className="mt-4 flex cursor-pointer items-center gap-3 rounded-[10px] border border-studio-line-soft bg-studio-soft px-3 py-2.5">
          <Switch checked={enabled} onCheckedChange={(next) => onPatch({ enabled: next })} aria-label="Show on the public site" />
          <span className="min-w-0">
            <span className="block text-small font-medium text-studio-ink">Show on the public site</span>
            <span className="block text-caption text-studio-muted">
              {enabled ? "The chip and its page go live when you publish." : "Kept in the draft but hidden from visitors."}
            </span>
          </span>
        </label>

        {issues ? (
          <p role="alert" className="mt-3 flex items-center gap-2 rounded-lg bg-studio-danger-soft px-3 py-2 text-caption text-studio-danger">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
            {issues} field{issues === 1 ? " needs" : "s need"} attention below before you can publish.
          </p>
        ) : null}
      </section>

      {/* Chip & page */}
      <DetailCard number={1} title="Chip and page" description="What visitors see on the homepage chip and at the top of the page.">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextControl label="Chip label" value={page.label} max={60} error={err("label")} onChange={onLabel} />
          <TextControl
            label="URL slug"
            value={page.slug}
            max={80}
            hint="Lowercase letters, numbers, hyphens. Becomes /homes/…"
            error={err("slug")}
            onChange={onSlug}
          />
          <TextControl label="Page title (H1)" value={page.h1} max={100} error={err("h1")} onChange={(h1) => onPatch({ h1 })} />
          <div>
            <span className="mb-1.5 block text-small font-medium text-ink">Group</span>
            <StudioSelect value={page.group} onChange={(event) => onPatch({ group: event.target.value as CuratedGroup })} aria-label="Group">
              {CURATED_GROUPS.map((group) => (
                <option key={group} value={group}>
                  {group}
                </option>
              ))}
            </StudioSelect>
            {err("group") ? <span className="mt-1 block text-caption text-studio-danger">{err("group")}</span> : null}
          </div>
          <div className="sm:col-span-2">
            <TextControl
              label="Description"
              value={page.description}
              max={240}
              multiline
              error={err("description")}
              onChange={(description) => onPatch({ description })}
            />
          </div>
        </div>

        {groupChips.length ? (
          <div className="mt-4 rounded-[10px] border border-studio-line-soft bg-studio-soft p-3">
            <p className="text-[0.6875rem] font-bold uppercase tracking-[0.1em] text-studio-muted">Homepage chips · {page.group}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {groupChips.map(({ p, i }) => (
                <button
                  key={`${p.slug}-${i}`}
                  type="button"
                  onClick={() => onSelectGroupChip(i)}
                  className={cn(
                    "h-8 rounded-full border px-3 text-caption font-medium transition-colors",
                    i === index ? "border-studio-ink bg-studio-ink text-white" : "border-studio-line bg-white text-studio-ink hover:border-studio-ink/40",
                  )}
                >
                  {p.label || "Untitled"}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </DetailCard>

      {/* Results */}
      <DetailCard
        number={2}
        title="Which homes it shows"
        description="Use filters, hand-picked MLS® numbers, or both. With both, pinned homes come first."
      >
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="How results are chosen">
          <ModeCard
            active={mode === "filter"}
            icon={<Filter className="h-4 w-4" aria-hidden />}
            title="Filter search"
            description="Live results that match filters, like /listings."
            onClick={() => chooseMode("filter")}
          />
          <ModeCard
            active={mode === "pins"}
            icon={<Pin className="h-4 w-4" aria-hidden />}
            title="Pinned only"
            description="Only the homes you list by MLS® number."
            onClick={() => chooseMode("pins")}
          />
          <ModeCard
            active={mode === "both"}
            icon={<Layers className="h-4 w-4" aria-hidden />}
            title="Pins + filters"
            description="Your pinned homes first, then live filter results."
            onClick={() => chooseMode("both")}
          />
        </div>

        <div className="mt-4 space-y-5">
          {pinMode ? (
            <div className="space-y-3">
              <TextControl
                label="MLS® numbers to show"
                value={pinText}
                max={800}
                multiline
                hint={`One per line or comma-separated, up to ${CURATED_LISTING_KEYS_MAX}. Example: W1234567.`}
                error={err("listingKeys")}
                onChange={(value) => {
                  onPinText(value);
                  // Update parsed pins for save/validation without rewriting the textarea.
                  onPatch({ listingKeys: normalizeListingKeys(value) });
                }}
                onBlur={() => setPins(normalizeListingKeys(pinText))}
              />
              {pins.length ? (
                <div>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-caption font-semibold text-studio-ink">
                      {pins.length} of {CURATED_LISTING_KEYS_MAX} pinned
                    </p>
                    {soldPins.length && !soldPage ? (
                      <button
                        type="button"
                        onClick={() => setPins(pins.filter((key) => !soldPins.includes(key)))}
                        className="text-caption font-semibold text-studio-danger hover:underline"
                      >
                        Remove {soldPins.length} sold
                      </button>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {pins.map((key) => {
                      const gone = !soldPage && (pinStatus[key] === "sold" || pinStatus[key] === "leased");
                      return (
                      <span
                        key={key}
                        title={gone ? "No longer for sale: hidden on the public page" : undefined}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full py-0.5 pl-2.5 pr-1 font-mono text-caption",
                          gone ? "bg-studio-danger/10 text-studio-danger" : "bg-studio-chip text-studio-ink",
                        )}
                      >
                        <Hash className="h-3 w-3 text-studio-subtle" aria-hidden />
                        <span className={gone ? "line-through" : undefined}>{key}</span>
                        {gone ? (
                          <span className="font-sans text-[0.625rem] font-bold uppercase tracking-[0.08em]">
                            {pinStatus[key] === "leased" ? "Leased" : "Sold"}
                          </span>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => setPins(pins.filter((k) => k !== key))}
                          aria-label={`Unpin ${key}`}
                          className="grid h-5 w-5 place-items-center rounded-full text-studio-muted hover:bg-white hover:text-studio-danger"
                        >
                          <X className="h-3 w-3" aria-hidden />
                        </button>
                      </span>
                      );
                    })}
                  </div>
                  {!soldPage ? (
                    <p className="mt-2 text-caption text-studio-muted">
                      Pinned homes that sell drop off the public page automatically.
                    </p>
                  ) : null}
                </div>
              ) : err("listingKeys") ? null : (
                // The field error already says this once validation has run.
                <p className="text-caption text-studio-warning">Add at least one MLS® number, or switch to Filter search.</p>
              )}
            </div>
          ) : null}
          {mode === "both" ? (
            <p className="border-t border-studio-line-soft pt-4 text-caption font-semibold uppercase tracking-[0.1em] text-studio-muted">
              Then fill with filter results
            </p>
          ) : null}
          {mode !== "pins" ? (
            <KeywordsListingFilters query={page.query} errors={errors} errorPrefix={`pages.${index}.query`} onChange={onQuery} />
          ) : null}
        </div>
      </DetailCard>
    </div>
  );
}

/**
 * Live status of pinned MLS® numbers, so Studio can flag the ones that have
 * sold (the public page already hides them). Waits for typing to settle.
 */
function usePinStatuses(keys: string[]): Record<string, string> {
  const joined = keys.join(",");
  const [settled, setSettled] = useState(joined);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(joined), 700);
    return () => window.clearTimeout(timer);
  }, [joined]);
  const { data } = useQuery({
    queryKey: ["studio", "pin-status", settled],
    enabled: settled.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const wanted = settled.split(",").filter(Boolean);
      const details = await compareProperties(wanted);
      const out: Record<string, string> = {};
      for (const item of details) {
        for (const key of [item.id, item.mls]) {
          if (key) out[key.toUpperCase()] = item.status;
        }
      }
      return out;
    },
  });
  return data ?? {};
}

function DetailCard({ number, title, description, children }: { number: number; title: string; description: string; children: ReactNode }) {
  return (
    <section className="rounded-studio-card border border-studio-line bg-white p-4 shadow-studio sm:p-5">
      <div className="mb-4 flex items-start gap-3">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-studio-chip text-caption font-semibold tabular-nums text-studio-ink-soft">
          {String(number).padStart(2, "0")}
        </span>
        <div className="min-w-0">
          <h3 className="text-[1rem] font-semibold text-studio-ink">{title}</h3>
          <p className="text-caption text-studio-muted">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function ModeCard({
  active,
  icon,
  title,
  description,
  onClick,
}: {
  active: boolean;
  icon: ReactNode;
  title: string;
  description: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={cn(
        "flex items-start gap-3 rounded-[10px] border p-3 text-left transition-[border-color,background-color,box-shadow]",
        active ? "border-studio-ink bg-studio-soft shadow-[0_0_0_1px_#171717]" : "border-studio-line bg-white hover:border-studio-input hover:bg-studio-hover",
      )}
    >
      <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg", active ? "bg-studio-ink text-white" : "bg-studio-chip text-studio-ink-soft")}>
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-small font-semibold text-studio-ink">{title}</span>
        <span className="block text-caption text-studio-muted">{description}</span>
      </span>
    </button>
  );
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-studio-soft px-2 py-1.5">
      <p className="text-[1rem] font-semibold leading-none tabular-nums text-studio-ink">{value}</p>
      <p className="mt-0.5 text-[0.625rem] font-semibold uppercase tracking-[0.08em] text-studio-muted">{label}</p>
    </div>
  );
}
