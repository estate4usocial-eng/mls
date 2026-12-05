"use client";

import { useEffect, useRef, useState } from "react";
import { StudioEmpty } from "@/components/studio/chrome";
import { DocumentEditor } from "@/components/studio/site/DocumentEditor";
import { TextControl } from "@/components/studio/site/fields";
import { KeywordsListingFilters } from "@/components/studio/site/KeywordsListingFilters";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { StudioSelect } from "@/components/studio/StudioSelect";
import { ConfirmDialog, FormDialog } from "@/components/ui/Dialogs";
import { StudioButton } from "@/components/studio/StudioButton";
import { ChipToggle } from "@/components/ui/Field";
import {
  CURATED_GROUPS,
  CURATED_LISTING_KEYS_MAX,
  curatedPath,
  normalizeListingKeys,
  type CuratedDocument,
  type CuratedGroup,
  type CuratedPage,
} from "@/lib/seo/curatedPages";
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
      lede="Each row is a homepage keyword chip and a /homes/… page. Add a search in a dialog, then expand the row for filters or MLS® pins."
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
  const pages = Array.isArray(document.pages) ? document.pages : [];
  /** Stable list keys — never derive from slug or the row remounts on first keystroke. */
  const rowIds = useRef<string[]>([]);
  /** Indexes where the admin typed the slug manually; stop auto-syncing from the label. */
  const slugLocked = useRef<Set<number>>(new Set());
  /** Raw MLS textarea text while typing — do not rewrite from normalize on each key. */
  const [pinDrafts, setPinDrafts] = useState<Record<string, string>>({});
  const [openIndex, setOpenIndex] = useState<number | null>(pages.length ? 0 : null);
  const [pendingRemove, setPendingRemove] = useState<number | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createLabel, setCreateLabel] = useState("");
  const [createSlug, setCreateSlug] = useState("");
  const [createGroup, setCreateGroup] = useState<CuratedGroup>("Deals");
  const [createError, setCreateError] = useState<string | null>(null);
  const [createDirty, setCreateDirty] = useState(false);
  const [discardCreate, setDiscardCreate] = useState(false);
  const openedFromQuery = useRef(false);

  useEffect(() => {
    if (openCreateOnMount && !openedFromQuery.current) {
      openedFromQuery.current = true;
      setCreateOpen(true);
    }
  }, [openCreateOnMount]);

  function ensureRowIds(count: number) {
    while (rowIds.current.length < count) {
      rowIds.current.push(`kw-${rowIds.current.length}-${Math.random().toString(36).slice(2, 9)}`);
    }
  }
  ensureRowIds(pages.length);

  function setPages(next: CuratedPage[]) {
    onChange({ ...document, pages: next });
  }

  function openCreate() {
    setCreateLabel("");
    setCreateSlug("");
    setCreateGroup("Deals");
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
    const page: CuratedPage = {
      ...emptyPage(),
      label,
      slug,
      h1: label,
      group: createGroup,
      enabled: true,
    };
    const next = [...pages, page];
    rowIds.current.push(`kw-new-${Math.random().toString(36).slice(2, 9)}`);
    slugLocked.current.add(next.length - 1);
    setPages(next);
    setOpenIndex(next.length - 1);
    setCreateOpen(false);
    setCreateDirty(false);
    setCreateError(null);
    feedback.toast("Search added to the draft. Expand the row to set filters, then save and publish.");
  }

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
    rowIds.current = rowIds.current.filter((_, i) => i !== index);
    const locked = new Set<number>();
    slugLocked.current.forEach((lockedIndex) => {
      if (lockedIndex < index) locked.add(lockedIndex);
      else if (lockedIndex > index) locked.add(lockedIndex - 1);
    });
    slugLocked.current = locked;
    setPages(next);
    setPendingRemove(null);
    setOpenIndex((current) => {
      if (current === null) return null;
      if (current === index) return next.length ? Math.min(index, next.length - 1) : null;
      if (current > index) return current - 1;
      return current;
    });
    feedback.toast("Keyword removed from the draft. Publish to apply on the site.");
  }

  function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= pages.length) return;
    const next = [...pages];
    const [row] = next.splice(index, 1);
    next.splice(target, 0, row);
    const ids = [...rowIds.current];
    const [id] = ids.splice(index, 1);
    ids.splice(target, 0, id);
    rowIds.current = ids;
    if (slugLocked.current.has(index) || slugLocked.current.has(target)) {
      const locked = new Set<number>();
      slugLocked.current.forEach((lockedIndex) => {
        if (lockedIndex === index) locked.add(target);
        else if (lockedIndex === target) locked.add(index);
        else locked.add(lockedIndex);
      });
      slugLocked.current = locked;
    }
    setPages(next);
    setOpenIndex(target);
  }

  const visibleIndexes = pages.map((_, index) => index);

  return (
    <div className="space-y-4">
      {errors.pages ? <p className="text-small text-red-700">{errors.pages}</p> : null}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <p className="mr-auto text-caption text-ink-muted">
          {pages.length} search{pages.length === 1 ? "" : "es"}. Disabled rows stay in the draft.
        </p>
        <StudioButton type="button" variant="primary" size="sm" onClick={openCreate}>
          + Add search
        </StudioButton>
      </div>

      {pages.length === 0 ? (
        <StudioEmpty title="No searches yet">Use + Add search above to create the first one.</StudioEmpty>
      ) : (
        <ul className="divide-y divide-line border border-line bg-surface">
          {visibleIndexes.map((index) => {
            const page = pages[index];
            if (!page) return null;
            const open = openIndex === index;
            const rowId = rowIds.current[index] ?? `page-${index}`;
            const listingKeysText =
              pinDrafts[rowId] ?? (page.listingKeys ?? []).join("\n");
            const pinCount = normalizeListingKeys(listingKeysText).length;
            // Empty array still means "pin mode" while the admin is typing MLS numbers.
            const pinMode = page.listingKeys !== undefined;
            return (
              <li
                key={rowId}
                className={cn(page.enabled === false && "opacity-70")}
              >
                <div className="flex flex-wrap items-center gap-2 px-3.5 py-2.5">
                    <button
                      type="button"
                      className="min-w-0 flex-1 rounded-md px-1 py-1 text-left hover:bg-studio-hover"
                      onClick={() => setOpenIndex(open ? null : index)}
                    >
                      <span className="studio-cell-title">{page.label || "Untitled search"}</span>
                      <span className="studio-cell-meta">
                        {page.group}
                        {page.slug ? ` · /homes/${page.slug}` : ""}
                        {pinCount > 0 ? ` · ${pinCount} MLS® pin${pinCount === 1 ? "" : "s"}` : " · filter search"}
                        {page.enabled === false ? " · hidden" : ""}
                      </span>
                    </button>
                    <div className="flex shrink-0 items-center gap-1">
                      <StudioButton type="button" variant="ghost" size="sm" disabled={index === 0} onClick={() => move(index, -1)}>
                        Up
                      </StudioButton>
                      <StudioButton
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={index === pages.length - 1}
                        onClick={() => move(index, 1)}
                      >
                        Down
                      </StudioButton>
                      <StudioButton
                        type="button"
                        variant={open ? "secondary" : "ghost"}
                        size="sm"
                        onClick={() => setOpenIndex(open ? null : index)}
                      >
                        {open ? "Close" : "Edit"}
                      </StudioButton>
                      <StudioButton type="button" variant="ghost" size="sm" onClick={() => removePage(index)}>
                        Remove
                      </StudioButton>
                    </div>
                  </div>

                {open ? (
                  <div className={cn("grid gap-4 border-t border-line bg-surface-alt/40 p-4 sm:grid-cols-2")}>
                    <TextControl
                      label="Chip label"
                      value={page.label}
                      max={60}
                      error={errors[`pages.${index}.label`]}
                      onChange={(label) => {
                        const next: Partial<CuratedPage> = { label };
                        // Keep slug in sync while typing the label, until the admin edits slug.
                        if (!slugLocked.current.has(index)) next.slug = slugify(label);
                        if (!page.h1 || page.h1 === page.label) next.h1 = label;
                        patch(index, next);
                      }}
                    />
                    <TextControl
                      label="URL slug"
                      value={page.slug}
                      max={80}
                      hint="Lowercase letters, numbers, hyphens. Becomes /homes/…"
                      error={errors[`pages.${index}.slug`]}
                      onChange={(slug) => {
                        const cleaned = slugify(slug);
                        if (cleaned) slugLocked.current.add(index);
                        else slugLocked.current.delete(index);
                        patch(index, { slug: cleaned });
                      }}
                    />
                    <TextControl
                      label="Page title (H1)"
                      value={page.h1}
                      max={100}
                      error={errors[`pages.${index}.h1`]}
                      onChange={(h1) => patch(index, { h1 })}
                    />
                    <label className="block text-caption text-ink-muted">
                      Group
                      <StudioSelect
                        className="mt-1"
                        value={page.group}
                        onChange={(event) => patch(index, { group: event.target.value as CuratedGroup })}
                      >
                        {CURATED_GROUPS.map((group) => (
                          <option key={group} value={group}>
                            {group}
                          </option>
                        ))}
                      </StudioSelect>
                      {errors[`pages.${index}.group`] ? (
                        <span className="mt-1 block text-red-700">{errors[`pages.${index}.group`]}</span>
                      ) : null}
                    </label>
                    <div className="sm:col-span-2">
                      <TextControl
                        label="Description"
                        value={page.description}
                        max={240}
                        multiline
                        error={errors[`pages.${index}.description`]}
                        onChange={(description) => patch(index, { description })}
                      />
                    </div>

                    <div className="sm:col-span-2 space-y-3 border-t border-line pt-4">
                      <div>
                        <p className="text-small font-medium text-ink">How results are chosen</p>
                        <p className="mt-1 text-caption text-ink-muted">
                          Pick one mode. Pinned MLS® always wins over filters on the public page.
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <ChipToggle
                          active={pinMode}
                          onClick={() => {
                            if (pinMode) return;
                            setPinDrafts((current) => ({ ...current, [rowId]: "" }));
                            patch(index, { listingKeys: [] });
                          }}
                        >
                          Pin specific listings
                        </ChipToggle>
                        <ChipToggle
                          active={!pinMode}
                          onClick={() => {
                            setPinDrafts((current) => {
                              const next = { ...current };
                              delete next[rowId];
                              return next;
                            });
                            patch(index, { listingKeys: undefined });
                          }}
                        >
                          Filter search (like /listings)
                        </ChipToggle>
                      </div>
                    </div>

                    {pinMode ? (
                      <div className="sm:col-span-2 rounded-control border border-navy/20 bg-navy-tint/40 p-4">
                        <TextControl
                          label="MLS® numbers to show"
                          value={listingKeysText}
                          max={800}
                          multiline
                          hint={`One per line or comma-separated, up to ${CURATED_LISTING_KEYS_MAX}. Example: W1234567. The page shows only these homes.`}
                          error={errors[`pages.${index}.listingKeys`]}
                          onChange={(value) => {
                            setPinDrafts((current) => ({ ...current, [rowId]: value }));
                            // Update parsed pins for save/validation without rewriting the textarea.
                            patch(index, { listingKeys: normalizeListingKeys(value) });
                          }}
                          onBlur={() => {
                            const keys = normalizeListingKeys(pinDrafts[rowId] ?? listingKeysText);
                            setPinDrafts((current) => ({ ...current, [rowId]: keys.join("\n") }));
                            patch(index, { listingKeys: keys });
                          }}
                        />
                        {pinCount > 0 ? (
                          <p className="mt-2 text-caption text-navy">
                            {pinCount} listing{pinCount === 1 ? "" : "s"} pinned — these homes appear on the public
                            page (filters are not used).
                          </p>
                        ) : (
                          <p className="mt-2 text-caption text-ink-muted">
                            Add at least one MLS® number, or switch to Filter search.
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="sm:col-span-2">
                        <KeywordsListingFilters
                          query={page.query}
                          errors={errors}
                          errorPrefix={`pages.${index}.query`}
                          onChange={(patch) => patchQuery(index, patch)}
                        />
                      </div>
                    )}

                    <label className="flex items-center gap-2 text-small text-ink sm:col-span-2">
                      <input
                        type="checkbox"
                        checked={page.enabled !== false}
                        onChange={(event) => patch(index, { enabled: event.target.checked })}
                      />
                      Show on the public site
                    </label>
                    {page.slug ? (
                      <p className="text-caption text-ink-muted sm:col-span-2">
                        Public URL after publish:{" "}
                        <a className="text-navy underline" href={curatedPath(page)} target="_blank" rel="noreferrer">
                          {curatedPath(page)}
                        </a>
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <FormDialog
        open={createOpen}
        onClose={requestCloseCreate}
        title="New keyword search"
        description="Name the chip and URL. After you add it, expand the row to set filters or MLS® pins, then save draft and publish."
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
              if (!createSlug || createSlug === slugify(createLabel)) {
                setCreateSlug(slugify(label));
              }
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
          <span className="mt-1 block text-caption text-ink-muted">
            Public URL: /homes/{createSlug || "…"}
          </span>
        </label>
        <label className="block text-small font-medium text-ink">
          Group
          <StudioSelect
            value={createGroup}
            onChange={(event) => {
              setCreateGroup(event.target.value as CuratedGroup);
              setCreateDirty(true);
            }}
            className="mt-1.5"
          >
            {CURATED_GROUPS.map((group) => (
              <option key={group} value={group}>
                {group}
              </option>
            ))}
          </StudioSelect>
        </label>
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
            {pages[pendingRemove].slug
              ? ` (/homes/${pages[pendingRemove].slug}) will leave the draft.`
              : " will leave the draft."}{" "}
            Publish afterward so the public chip and page go away.
          </p>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}

