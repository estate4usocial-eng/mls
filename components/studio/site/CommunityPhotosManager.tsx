"use client";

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
import { useStudioFeedback } from "@/components/studio/StudioPolarisProvider";
import { StudioMetaTag, StudioRowMenu } from "@/components/studio/StudioRowMenu";
import { ConfirmDialog, FormDialog } from "@/components/ui/Dialogs";
import { Input } from "@/components/ui/Field";
import { useUserKeys } from "@/components/providers/AuthProvider";
import { COMMUNITY_CITIES } from "@/lib/constants/cities";
import { communities as sampleCommunities } from "@/lib/home/sampleData";
import { fetchJson, HttpError } from "@/lib/queries/fetcher";
import { useEditorialList, type EditorialBody } from "@/lib/queries/siteStudio";
import { cn } from "@/lib/utils/cn";

type PhotoRow = {
  cityKey: string;
  cityLabel: string;
  imageUrl: string;
  fallbackUrl: string;
  credit: string;
  exists: boolean;
  dirty: boolean;
};

const SAMPLE_BY_KEY = new Map(
  sampleCommunities.map((c) => [c.name.toLowerCase(), c.image] as const),
);

function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim());
}

function mergeRows(apiRows: Array<Record<string, unknown>>): PhotoRow[] {
  const byKey = new Map<string, Record<string, unknown>>();
  for (const row of apiRows) {
    const key = String(row.city_key ?? "")
      .trim()
      .toLowerCase();
    if (key) byKey.set(key, row);
  }

  const known = new Set(COMMUNITY_CITIES.map((city) => city.toLowerCase()));
  const rows: PhotoRow[] = COMMUNITY_CITIES.map((city) => {
    const cityKey = city.toLowerCase();
    const existing = byKey.get(cityKey);
    const sample = SAMPLE_BY_KEY.get(cityKey) || "";
    const saved = existing ? String(existing.image_url || "") : "";
    return {
      cityKey,
      cityLabel: existing ? String(existing.city_label || city) : city,
      imageUrl: saved || (isHttpUrl(sample) ? sample : ""),
      fallbackUrl: sample,
      credit: existing ? String(existing.credit || "") : "",
      exists: Boolean(existing),
      dirty: false,
    };
  });

  for (const [cityKey, existing] of byKey) {
    if (known.has(cityKey)) continue;
    rows.push({
      cityKey,
      cityLabel: String(existing.city_label || cityKey),
      imageUrl: String(existing.image_url || ""),
      fallbackUrl: "",
      credit: String(existing.credit || ""),
      exists: true,
      dirty: false,
    });
  }

  return rows;
}

function errorMessage(caught: unknown, fallback: string): string {
  if (caught instanceof HttpError) {
    const fields = Object.entries(caught.fieldErrors);
    if (fields.length > 0) {
      return fields.map(([key, message]) => `${key}: ${message}`).join(" ");
    }
    return caught.message || fallback;
  }
  return caught instanceof Error ? caught.message : fallback;
}

export function CommunityPhotosManager({
  rows: initialRows,
}: {
  rows: Array<Record<string, unknown>>;
}) {
  const keys = useUserKeys();
  const feedback = useStudioFeedback();
  const queryClient = useQueryClient();
  const list = useEditorialList("community-images", initialRows);
  const serverRows = list.data?.results ?? initialRows;
  const [items, setItems] = useState(() => mergeRows(initialRows));
  const [seenAt, setSeenAt] = useState(list.dataUpdatedAt);
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [discardClose, setDiscardClose] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | "saved" | "default" | "dirty">("all");

  if (list.dataUpdatedAt !== seenAt) {
    setSeenAt(list.dataUpdatedAt);
    setItems((current) => {
      const dirty = new Map(current.filter((row) => row.dirty).map((row) => [row.cityKey, row]));
      return mergeRows(serverRows).map((row) => dirty.get(row.cityKey) ?? row);
    });
  }

  const openRow = items.find((row) => row.cityKey === openKey) ?? null;

  function requestClose() {
    if (openRow?.dirty) {
      setDiscardClose(true);
      return;
    }
    setOpenKey(null);
    setError(null);
  }

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return items.filter((row) => {
      if (status === "saved" && !row.exists) return false;
      if (status === "default" && row.exists) return false;
      if (status === "dirty" && !row.dirty) return false;
      if (!term) return true;
      return (
        row.cityLabel.toLowerCase().includes(term) ||
        row.cityKey.includes(term) ||
        row.credit.toLowerCase().includes(term)
      );
    });
  }, [items, search, status]);

  function patch(cityKey: string, next: Partial<Pick<PhotoRow, "imageUrl" | "credit" | "cityLabel">>) {
    setItems((current) =>
      current.map((row) => (row.cityKey === cityKey ? { ...row, ...next, dirty: true } : row)),
    );
  }

  async function loadLatest(): Promise<PhotoRow[]> {
    const fetchList = () =>
      fetchJson<EditorialBody>("/api/studio/editorial/community-images", {
        cache: "no-store",
        fallback: "Could not load community photos.",
      });
    const data = keys
      ? await queryClient.fetchQuery({
          queryKey: keys.editorial("community-images"),
          queryFn: ({ signal }) =>
            fetchJson<EditorialBody>("/api/studio/editorial/community-images", {
              signal,
              cache: "no-store",
              fallback: "Could not load community photos.",
            }),
        })
      : await fetchList();
    return mergeRows(data.results ?? []);
  }

  async function save(row: PhotoRow) {
    const imageUrl = row.imageUrl.trim();
    if (!isHttpUrl(imageUrl)) {
      const message = `Paste an https image link or upload a photo for ${row.cityLabel} before saving.`;
      setError(message);
      feedback.toast(message, { error: true });
      return;
    }
    setBusyKey(row.cityKey);
    setError(null);
    const body = {
      city_key: row.cityKey,
      city_label: row.cityLabel,
      image_url: imageUrl,
      credit: row.credit.trim(),
    };
    try {
      await fetchJson(`/api/studio/editorial/community-images/${encodeURIComponent(row.cityKey)}`, {
        method: "PATCH",
        body,
        fallback: "Could not save that photo.",
      });
      const latest = await loadLatest();
      setItems(latest);
      setOpenKey(null);
      feedback.toast(`Saved photo for ${row.cityLabel}.`);
    } catch (caught) {
      const message = errorMessage(caught, "Could not save that photo.");
      setError(message);
      feedback.toast(message, { error: true });
    } finally {
      setBusyKey(null);
    }
  }

  async function remove(row: PhotoRow) {
    if (!row.exists) {
      setItems((current) =>
        current.map((item) =>
          item.cityKey === row.cityKey
            ? { ...item, imageUrl: isHttpUrl(item.fallbackUrl) ? item.fallbackUrl : "", credit: "", dirty: false }
            : item,
        ),
      );
      setOpenKey(null);
      return;
    }
    const accepted = await feedback.confirm({
      title: "Remove curated photo?",
      message: `Remove the curated photo for “${row.cityLabel}”? The site will fall back to the default image.`,
      destructive: true,
    });
    if (!accepted) return;
    setBusyKey(row.cityKey);
    setError(null);
    try {
      await fetch(`/api/studio/editorial/community-images/${encodeURIComponent(row.cityKey)}`, {
        method: "DELETE",
      });
      const latest = await loadLatest();
      setItems(latest);
      setOpenKey(null);
      feedback.toast(`Removed curated photo for ${row.cityLabel}.`);
    } catch (caught) {
      const message = errorMessage(caught, "Could not remove that photo.");
      setError(message);
      feedback.toast(message, { error: true });
    } finally {
      setBusyKey(null);
    }
  }

  async function upload(row: PhotoRow, file: File) {
    setUploadingKey(row.cityKey);
    setError(null);
    if (file.size > 8 * 1024 * 1024) {
      setError("Images must be 8 MB or smaller.");
      setUploadingKey(null);
      return;
    }
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) {
      setError("Upload a JPEG, PNG, or WebP image.");
      setUploadingKey(null);
      return;
    }
    if (bitmap.width < 800 || bitmap.height < 450) {
      setError("Use an image at least 800×450 pixels so it stays sharp on the site.");
      bitmap.close();
      setUploadingKey(null);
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
      patch(row.cityKey, { imageUrl: data.url });
      feedback.toast("Photo uploaded. Save to apply.");
    } catch (caught) {
      setError(errorMessage(caught, "Could not upload that image."));
    } finally {
      setUploadingKey(null);
    }
  }

  return (
    <StudioPage
      title="Community photos"
      description="Photos for community tiles on the homepage and /communities. Quick-edit a city without leaving the list."
      filters={
        <>
          <StudioSegment label="Photo status">
            {(
              [
                ["all", "All"],
                ["saved", "Saved"],
                ["default", "Default"],
                ["dirty", "Unsaved"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={segmentItem(status === value)}
                aria-pressed={status === value}
                onClick={() => setStatus(value)}
              >
                {label}
              </button>
            ))}
          </StudioSegment>
          {status !== "all" ? (
            <StudioFilterChip
              label="Status"
              value={status === "saved" ? "Saved" : status === "default" ? "Default" : "Unsaved"}
              onClear={() => setStatus("all")}
            />
          ) : null}
          {search.trim() ? (
            <StudioFilterChip label="Search" value={search.trim()} onClear={() => setSearch("")} />
          ) : null}
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search communities…"
            aria-label="Search communities"
            className={cn(studioSearch, "ml-auto")}
          />
        </>
      }
    >
      {error ? <StudioAlert>{error}</StudioAlert> : null}
      {visible.length === 0 ? (
        <StudioEmpty title="No communities match">Try another status filter or clear the search.</StudioEmpty>
      ) : (
        <>
          <p className="text-caption text-[#6d7175]">
            {visible.length.toLocaleString("en-CA")}{" "}
            {visible.length === 1 ? "community" : "communities"}
          </p>
          <div className={studioTableWrap}>
            <table className={cn(studioTable, "min-w-[40rem]")}>
              <thead>
                <tr>
                  <th scope="col" className={studioTh}>
                    Community
                  </th>
                  <th scope="col" className={studioTh}>
                    Photo
                  </th>
                  <th scope="col" className={studioTh}>
                    Status
                  </th>
                  <th scope="col" className={studioTh}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr key={row.cityKey} className={studioTr}>
                    <td className={studioTd}>
                      <button type="button" className="min-w-0 text-left" onClick={() => setOpenKey(row.cityKey)}>
                        <span className="studio-cell-title hover:text-[#008060]">{row.cityLabel}</span>
                        <span className="studio-cell-meta">{row.cityKey}</span>
                      </button>
                    </td>
                    <td className={studioTd}>
                      <div className="h-12 w-18 overflow-hidden rounded-md bg-[#f6f6f7]">
                        {row.imageUrl || row.fallbackUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={row.imageUrl || row.fallbackUrl}
                            alt=""
                            className="h-12 w-[4.5rem] object-cover"
                          />
                        ) : (
                          <div className="grid h-12 w-[4.5rem] place-items-center text-caption text-[#8c9196]">—</div>
                        )}
                      </div>
                    </td>
                    <td className={studioTd}>
                      <StudioMetaTag>
                        {row.dirty ? "Unsaved" : row.exists ? "Saved" : "Default"}
                      </StudioMetaTag>
                    </td>
                    <td className={studioTd}>
                      <StudioRowMenu
                        label={`Actions for ${row.cityLabel}`}
                        actions={[
                          {
                            type: "button",
                            label: "Quick edit",
                            onClick: () => setOpenKey(row.cityKey),
                          },
                          {
                            type: "button",
                            label: row.exists ? "Remove" : "Reset",
                            tone: "danger",
                            onClick: () => void remove(row),
                          },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <FormDialog
        open={Boolean(openRow)}
        onClose={requestClose}
        title={openRow ? `Edit ${openRow.cityLabel}` : "Edit photo"}
        description="Upload or paste a photo URL, then save."
        primaryLabel="Save"
        busy={busyKey === openRow?.cityKey}
        primaryDisabled={busyKey === openRow?.cityKey || uploadingKey === openRow?.cityKey}
        onPrimary={() => {
          if (openRow) void save(openRow);
        }}
        secondaryLabel={openRow?.exists ? "Remove" : "Reset"}
        secondaryTone="danger"
        secondaryDisabled={busyKey === openRow?.cityKey}
        onSecondary={() => {
          if (openRow) void remove(openRow);
        }}
        error={error}
        size="md"
      >
        {openRow ? (
          <>
            <div className="overflow-hidden rounded-lg bg-[#f6f6f7]">
              {openRow.imageUrl || openRow.fallbackUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={openRow.imageUrl || openRow.fallbackUrl}
                  alt=""
                  className="aspect-[16/10] w-full object-cover"
                />
              ) : (
                <div className="grid aspect-[16/10] place-items-center text-caption text-[#8c9196]">No photo</div>
              )}
            </div>
            <Input
              className="h-9 font-normal"
              value={openRow.imageUrl}
              placeholder="Photo URL"
              aria-label={`Photo link for ${openRow.cityLabel}`}
              onChange={(event) => patch(openRow.cityKey, { imageUrl: event.target.value })}
            />
            <Input
              className="h-9 font-normal"
              value={openRow.credit}
              placeholder="Photo credit"
              aria-label={`Photo credit for ${openRow.cityLabel}`}
              onChange={(event) => patch(openRow.cityKey, { credit: event.target.value })}
            />
            <div>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="block text-caption text-[#6d7175]"
                disabled={busyKey === openRow.cityKey || uploadingKey === openRow.cityKey}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void upload(openRow, file);
                }}
              />
              {uploadingKey === openRow.cityKey ? (
                <p className="mt-1 text-caption text-[#6d7175]">Uploading…</p>
              ) : null}
            </div>
          </>
        ) : null}
      </FormDialog>

      <ConfirmDialog
        open={discardClose}
        onClose={() => setDiscardClose(false)}
        onConfirm={() => {
          if (openKey) {
            setItems((current) =>
              current.map((row) =>
                row.cityKey === openKey
                  ? {
                      ...row,
                      dirty: false,
                      imageUrl: row.exists
                        ? row.imageUrl
                        : isHttpUrl(row.fallbackUrl)
                          ? row.fallbackUrl
                          : "",
                    }
                  : row,
              ),
            );
          }
          // Reload from server merge to drop dirty edits cleanly.
          setItems(mergeRows(serverRows));
          setOpenKey(null);
          setDiscardClose(false);
          setError(null);
        }}
        title="Discard changes?"
        confirmLabel="Discard"
        tone="danger"
      >
        <p>Unsaved photo or credit edits for this community will be lost.</p>
      </ConfirmDialog>
    </StudioPage>
  );
}
