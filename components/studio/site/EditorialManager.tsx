"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  StudioAlert,
  StudioEmpty,
  StudioFilterChip,
  StudioPage,
  StudioSegment,
  segmentItem,
  studioSearch,
  studioTable,
  studioTableWrap,
  studioTd,
  studioTh,
  studioTr,
} from "@/components/studio/chrome";
import { EditorialFields } from "@/components/studio/site/EditorialFields";
import {
  buildSaveBody,
  editorialHeading,
  FIELD_LABELS,
  type EditorialResource,
} from "@/components/studio/site/editorialConfig";
import { LinkButton } from "@/components/ui/Button";
import { EditorialListSkeleton } from "@/components/studio/StudioSkeletons";
import { StudioQuickEditDrawer } from "@/components/studio/StudioQuickEditDrawer";
import { useStudioFeedback } from "@/components/studio/StudioPolarisProvider";
import { StudioMetaTag, StudioRowMenu } from "@/components/studio/StudioRowMenu";
import { useUserKeys } from "@/components/providers/AuthProvider";
import { fetchJson, HttpError } from "@/lib/queries/fetcher";
import { useEditorialList, type EditorialBody } from "@/lib/queries/siteStudio";
import { cn } from "@/lib/utils/cn";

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
  idKey,
  fields,
  createHref,
  justCreated = false,
}: {
  resource: EditorialResource | string;
  title: string;
  lede: string;
  rows: Array<Record<string, unknown>>;
  idKey: string;
  fields: string[];
  createHref?: string;
  /** True when redirected here after a successful create. */
  justCreated?: boolean;
}) {
  const keys = useUserKeys();
  const feedback = useStudioFeedback();
  const queryClient = useQueryClient();
  const list = useEditorialList(resource, rows);
  const serverRows = list.data?.results ?? rows;
  const [items, setItems] = useState(() => toRows(rows, idKey));
  const [seenAt, setSeenAt] = useState(list.dataUpdatedAt);
  const [dirtyIds, setDirtyIds] = useState<Set<string>>(() => new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [visibility, setVisibility] = useState<"all" | "visible" | "hidden">("all");

  if (list.dataUpdatedAt !== seenAt) {
    setSeenAt(list.dataUpdatedAt);
    setItems((current) => {
      const server = toRows(serverRows, idKey);
      if (dirtyIds.size === 0) return server;
      const dirty = new Map(current.filter((item) => dirtyIds.has(item.saveId)).map((item) => [item.saveId, item]));
      return server.map((item) => dirty.get(item.saveId) ?? item);
    });
  }

  const createAction = useMemo(() => {
    if (!createHref) return null;
    return (
      <LinkButton href={createHref} variant="primary" size="sm">
        + Add new
      </LinkButton>
    );
  }, [createHref]);

  const openItem = items.find((item) => item.saveId === openId) ?? null;
  const openHeading = openItem ? editorialHeading(openItem.data) : "";

  function patchItem(saveId: string, field: string, value: unknown) {
    setDirtyIds((current) => new Set(current).add(saveId));
    setItems((current) =>
      current.map((item) =>
        item.saveId === saveId ? { ...item, data: { ...item.data, [field]: value } } : item,
      ),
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
    const data = await queryClient.fetchQuery({
      queryKey: keys.editorial(resource),
      queryFn: ({ signal }) =>
        fetchJson<EditorialBody>(`/api/studio/editorial/${resource}`, {
          signal,
          cache: "no-store",
          fallback: "Could not load this list.",
        }),
    });
    return toRows(data.results ?? [], idKey);
  }

  async function save(item: EditorialRow) {
    if (!item.saveId) {
      setError("This row has no id yet. Refresh the page and try again.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await fetchJson(`/api/studio/editorial/${resource}/${encodeURIComponent(item.saveId)}`, {
        method: "PATCH",
        body: buildSaveBody(item.data, fields),
        fallback: "Could not save that.",
      });
      const latest = await loadLatest();
      setDirtyIds((current) => {
        const next = new Set(current);
        next.delete(item.saveId);
        return next;
      });
      setItems(latest);
      feedback.toast("Saved changes.");
      setOpenId(null);
    } catch (caught) {
      const message = errorMessage(caught, "Could not save that.");
      setError(message);
      feedback.toast(message, { error: true });
    } finally {
      setBusy(false);
    }
  }

  async function remove(item: EditorialRow) {
    if (!item.saveId) {
      setError("This row has no id yet. Refresh the page and try again.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await fetch(`/api/studio/editorial/${resource}/${encodeURIComponent(item.saveId)}`, { method: "DELETE" });
      const latest = await loadLatest();
      setDirtyIds((current) => {
        const next = new Set(current);
        next.delete(item.saveId);
        return next;
      });
      setItems(latest);
      if (openId === item.saveId) setOpenId(null);
      feedback.toast("Item removed.");
    } catch (caught) {
      const message = errorMessage(caught, "Could not delete that.");
      setError(message);
      feedback.toast(message, { error: true });
    } finally {
      setBusy(false);
    }
  }

  async function uploadImage(item: EditorialRow, field: string, file: File) {
    setUploadingId(item.saveId);
    setError(null);
    if (file.size > 8 * 1024 * 1024) {
      setError("Images must be 8 MB or smaller.");
      setUploadingId(null);
      return;
    }
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) {
      setError("Upload a JPEG, PNG, or WebP image.");
      setUploadingId(null);
      return;
    }
    if (bitmap.width < 800 || bitmap.height < 450) {
      setError("Use an image at least 800×450 pixels so it stays sharp on the site.");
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
      patchItem(item.saveId, field, data.url);
    } catch (caught) {
      setError(errorMessage(caught, "Could not upload that image."));
    } finally {
      setUploadingId(null);
    }
  }

  const visibleItems = useMemo(() => {
    const term = search.trim().toLowerCase();
    return items.filter((item) => {
      const row = item.data;
      const hidden =
        resource === "news" ? Boolean(row.is_hidden) : row.is_active === false;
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
  }, [items, resource, search, visibility]);

  if (list.isPending && !list.data) return <EditorialListSkeleton />;

  return (
    <StudioPage
      title={title}
      description={lede}
      toolbar={createAction}
      filters={
        items.length > 0 ? (
          <>
            <StudioSegment label="Visibility">
              {(
                [
                  ["all", "All"],
                  ["visible", "Shown"],
                  ["hidden", "Hidden"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={segmentItem(visibility === value)}
                  aria-pressed={visibility === value}
                  onClick={() => setVisibility(value)}
                >
                  {label}
                </button>
              ))}
            </StudioSegment>
            {visibility !== "all" ? (
              <StudioFilterChip
                label="Visibility"
                value={visibility === "visible" ? "Shown" : "Hidden"}
                onClear={() => setVisibility("all")}
              />
            ) : null}
            {search.trim() ? (
              <StudioFilterChip label="Search" value={search.trim()} onClear={() => setSearch("")} />
            ) : null}
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search items…"
              aria-label={`Search ${title}`}
              className={cn(studioSearch, "ml-auto")}
            />
          </>
        ) : undefined
      }
    >
      {justCreated ? (
        <StudioAlert>Created. Open a row below if you want to refine it.</StudioAlert>
      ) : null}
      {error ? <StudioAlert>{error}</StudioAlert> : null}
      {items.length === 0 ? (
        <StudioEmpty
          title="Nothing here yet"
          action={
            createHref ? (
              <LinkButton href={createHref} size="sm">
                Add new
              </LinkButton>
            ) : undefined
          }
        >
          Create the first item on its own page, then come back here to edit anytime.
        </StudioEmpty>
      ) : visibleItems.length === 0 ? (
        <StudioEmpty title="No items match">Try another visibility filter or clear the search.</StudioEmpty>
      ) : (
        <>
          <p className="text-caption text-[#6d7175]">
            {visibleItems.length.toLocaleString("en-CA")}{" "}
            {visibleItems.length === 1 ? "item" : "items"}
          </p>
          <div className={studioTableWrap}>
            <table className={cn(studioTable, "min-w-[36rem]")}>
              <thead>
                <tr>
                  <th scope="col" className={studioTh}>
                    Item
                  </th>
                  <th scope="col" className={studioTh}>
                    Details
                  </th>
                  <th scope="col" className={studioTh}>
                    Visibility
                  </th>
                  <th scope="col" className={studioTh}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibleItems.map((item) => {
                  const row = item.data;
                  const heading = editorialHeading(row);
                  const dirty = dirtyIds.has(item.saveId);
                  const hidden =
                    resource === "news" ? Boolean(row.is_hidden) : row.is_active === false;
                  return (
                    <tr key={item.saveId || heading} className={studioTr}>
                      <td className={studioTd}>
                        <button type="button" className="min-w-0 text-left" onClick={() => setOpenId(item.saveId)}>
                          <span className="studio-cell-title hover:text-[#008060]">{heading}</span>
                          {dirty ? <span className="studio-cell-meta">Unsaved changes</span> : null}
                        </button>
                      </td>
                      <td className={cn(studioTd, "text-[#6d7175]")}>{summaryLine(resource, row)}</td>
                      <td className={studioTd}>
                        <StudioMetaTag className={hidden ? "border-[#fed3d1] text-[#d72c0d]" : undefined}>
                          {hidden ? "Hidden" : "Shown"}
                        </StudioMetaTag>
                      </td>
                      <td className={studioTd}>
                        <StudioRowMenu
                          label={`Actions for ${heading}`}
                          actions={[
                            {
                              type: "button",
                              label: "Quick edit",
                              onClick: () => setOpenId(item.saveId),
                            },
                            ...(resource !== "news"
                              ? [
                                  {
                                    type: "button" as const,
                                    label: "Remove",
                                    tone: "danger" as const,
                                    onClick: () => {
                                      void feedback
                                        .confirm({
                                          title: "Remove this item?",
                                          message: `Remove “${heading}”? It will leave the public page.`,
                                          destructive: true,
                                        })
                                        .then((accepted) => {
                                          if (accepted) void remove(item);
                                        });
                                    },
                                  },
                                ]
                              : []),
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      {createHref && items.length > 0 ? (
        <p className="text-center text-caption text-[#6d7175]">
          Need another one?{" "}
          <Link href={createHref} className="font-medium text-[#008060] hover:underline">
            Add new on a separate page
          </Link>
        </p>
      ) : null}

      <StudioQuickEditDrawer
        open={Boolean(openItem)}
        onClose={() => setOpenId(null)}
        title={openHeading || "Edit item"}
        description="Changes apply after you save."
        primaryLabel="Save"
        primaryLoading={busy}
        primaryDisabled={busy || uploadingId === openItem?.saveId}
        onPrimary={() => {
          if (openItem) void save(openItem);
        }}
        secondaryLabel={resource !== "news" ? "Remove" : undefined}
        secondaryTone="danger"
        secondaryDisabled={busy}
        onSecondary={
          openItem && resource !== "news"
            ? () => {
                void feedback
                  .confirm({
                    title: "Remove this item?",
                    message: `Remove “${openHeading}”? It will leave the public page.`,
                    destructive: true,
                  })
                  .then((accepted) => {
                    if (accepted) void remove(openItem);
                  });
              }
            : undefined
        }
      >
        {openItem ? (
          <EditorialFields
            resource={resource}
            fields={fields}
            values={openItem.data}
            disabled={busy}
            uploading={uploadingId === openItem.saveId}
            onChange={(field, value) => patchItem(openItem.saveId, field, value)}
            onUpload={(field, file) => void uploadImage(openItem, field, file)}
          />
        ) : null}
      </StudioQuickEditDrawer>
    </StudioPage>
  );
}
