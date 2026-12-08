"use client";

import { useMemo, useState } from "react";
import { ImageOff, Pencil, RotateCcw, Search, Trash2, X } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { StudioButton } from "@/components/studio/StudioButton";
import { Banner, PageHeader, StatusBadge, type StudioTone } from "@/components/studio/ui";
import { UploadZone } from "@/components/studio/ui/UploadZone";
import { Spinner } from "@/components/ui/Button";
import { ConfirmDialog, FormDialog } from "@/components/ui/Dialogs";
import { Input } from "@/components/ui/Field";
import { useUserKeys } from "@/components/providers/AuthProvider";
import { getAllCityStats } from "@/lib/api/market";
import { COMMUNITY_CITIES } from "@/lib/constants/cities";
import { communities as sampleCommunities } from "@/lib/home/sampleData";
import { fetchJson, HttpError } from "@/lib/queries/fetcher";
import { useEditorialList, type EditorialBody } from "@/lib/queries/siteStudio";
import { cn } from "@/lib/utils/cn";

type StatusFilter = "all" | "saved" | "default" | "dirty";

const STATUS_FILTERS: Array<[StatusFilter, string]> = [
  ["all", "All"],
  ["saved", "Saved"],
  ["default", "Default"],
  ["dirty", "Unsaved"],
];

function rowStatus(row: { dirty: boolean; exists: boolean }): { label: string; tone: StudioTone } {
  if (row.dirty) return { label: "Unsaved", tone: "warning" };
  if (row.exists) return { label: "Saved", tone: "success" };
  return { label: "Default", tone: "neutral" };
}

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

/**
 * One row per community: the featured cities, then every city the catalogue
 * has active listings in (busiest first), then any saved photo for a city
 * no longer in either list.
 */
function mergeRows(apiRows: Array<Record<string, unknown>>, catalogCities: readonly string[]): PhotoRow[] {
  const byKey = new Map<string, Record<string, unknown>>();
  for (const row of apiRows) {
    const key = String(row.city_key ?? "")
      .trim()
      .toLowerCase();
    if (key) byKey.set(key, row);
  }

  const cities: string[] = [];
  const known = new Set<string>();
  for (const city of [...COMMUNITY_CITIES, ...catalogCities]) {
    const key = city.trim().toLowerCase();
    if (!key || known.has(key)) continue;
    known.add(key);
    cities.push(city.trim());
  }
  const rows: PhotoRow[] = cities.map((city) => {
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
  // Every city with active listings, so a photo can be set for any of them.
  const catalog = useQuery({
    queryKey: ["studio", "all-city-stats"],
    queryFn: () => getAllCityStats(),
    staleTime: 5 * 60_000,
  });
  const catalogCities = useMemo(() => (catalog.data ?? []).map((row) => row.city), [catalog.data]);
  const [items, setItems] = useState(() => mergeRows(initialRows, catalogCities));
  const [seenAt, setSeenAt] = useState(list.dataUpdatedAt);
  const [seenCatalogAt, setSeenCatalogAt] = useState(catalog.dataUpdatedAt);
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [discardClose, setDiscardClose] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");

  if (list.dataUpdatedAt !== seenAt || catalog.dataUpdatedAt !== seenCatalogAt) {
    setSeenAt(list.dataUpdatedAt);
    setSeenCatalogAt(catalog.dataUpdatedAt);
    setItems((current) => {
      const dirty = new Map(current.filter((row) => row.dirty).map((row) => [row.cityKey, row]));
      return mergeRows(serverRows, catalogCities).map((row) => dirty.get(row.cityKey) ?? row);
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

  const counts = useMemo(
    () => ({
      all: items.length,
      saved: items.filter((row) => row.exists).length,
      default: items.filter((row) => !row.exists).length,
      dirty: items.filter((row) => row.dirty).length,
    }),
    [items],
  );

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
    return mergeRows(data.results ?? [], catalogCities);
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

  const filtered = status !== "all" || search.trim() !== "";

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Editorial"
        title="Community photos"
        description="Photos for the community tiles on the homepage and /communities. Edit a city without leaving the grid."
        meta={
          <StatusBadge tone={counts.saved ? "accent" : "neutral"}>
            {counts.saved} of {counts.all} curated
          </StatusBadge>
        }
      >
        <div className="flex flex-col gap-2 md:flex-row md:items-center">
          <div
            role="group"
            aria-label="Photo status"
            className="inline-flex h-10 max-w-full items-center gap-0.5 self-start overflow-x-auto rounded-lg border border-studio-input bg-white p-0.5"
          >
            {STATUS_FILTERS.map(([value, label]) => {
              const active = status === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatus(value)}
                  className={cn(
                    "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-3 text-caption font-semibold transition-colors",
                    active ? "bg-studio-ink text-white" : "text-studio-ink-soft hover:bg-studio-hover",
                  )}
                >
                  {label}
                  <span
                    className={cn(
                      "rounded-full px-1.5 text-[0.6875rem] tabular-nums",
                      active ? "bg-white/20 text-white" : "bg-studio-chip text-studio-muted",
                    )}
                  >
                    {counts[value]}
                  </span>
                </button>
              );
            })}
          </div>
          <div role="search" className="relative flex min-w-0 items-center md:ml-auto md:w-72">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-studio-subtle" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search communities…"
              aria-label="Search communities"
              autoComplete="off"
              className="h-10 w-full rounded-lg border border-studio-input bg-white pl-9 pr-9 text-small text-studio-ink outline-none placeholder:text-studio-subtle focus:border-studio-ink-soft [&::-webkit-search-cancel-button]:hidden"
            />
            {search ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
                className="absolute right-2 grid h-6 w-6 place-items-center rounded-md text-studio-muted hover:bg-studio-hover hover:text-studio-ink"
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            ) : null}
          </div>
        </div>
      </PageHeader>

      {error && !openRow ? <Banner tone="critical">{error}</Banner> : null}

      {visible.length === 0 ? (
        <div className="rounded-studio-card border border-dashed border-studio-input bg-studio-soft px-4 py-12 text-center">
          <ImageOff className="mx-auto h-6 w-6 text-studio-subtle" aria-hidden />
          <p className="mt-2 text-small font-semibold text-studio-ink">
            {items.length === 0 ? "No communities yet" : "No matches"}
          </p>
          <p className="mt-0.5 text-caption text-studio-muted">
            {items.length === 0
              ? "Communities appear here once cities are configured."
              : "Clear the filters or try another search."}
          </p>
          {filtered ? (
            <StudioButton
              variant="secondary"
              size="sm"
              className="mt-3"
              onClick={() => {
                setSearch("");
                setStatus("all");
              }}
            >
              Clear filters
            </StudioButton>
          ) : null}
        </div>
      ) : (
        <>
          <p className="text-caption text-studio-muted" aria-live="polite">
            {visible.length.toLocaleString("en-CA")} {visible.length === 1 ? "community" : "communities"}
            {filtered ? ` of ${items.length.toLocaleString("en-CA")}` : null}
          </p>
          <ul className="grid grid-cols-1 gap-4 min-[560px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {visible.map((row) => {
              const src = row.imageUrl || row.fallbackUrl;
              const badge = rowStatus(row);
              const rowBusy = busyKey === row.cityKey;
              return (
                <li key={row.cityKey} className="min-w-0">
                  <article
                    className={cn(
                      "flex h-full flex-col overflow-hidden rounded-studio-card border border-studio-line bg-white shadow-studio transition-opacity",
                      rowBusy && "opacity-60",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenKey(row.cityKey)}
                      aria-label={`Edit photo for ${row.cityLabel}`}
                      className="group relative block aspect-[16/10] w-full overflow-hidden bg-studio-soft"
                    >
                      {src ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={src}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <span className="grid h-full w-full place-items-center text-studio-subtle">
                          <span className="flex flex-col items-center gap-1 text-caption">
                            <ImageOff className="h-5 w-5" aria-hidden />
                            No photo
                          </span>
                        </span>
                      )}
                      <span className="absolute left-2.5 top-2.5">
                        <StatusBadge tone={badge.tone} className="shadow-[0_1px_2px_rgb(0_0_0/0.12)]">
                          {badge.label}
                        </StatusBadge>
                      </span>
                    </button>
                    <div className="flex flex-1 flex-col p-3.5">
                      <h2 className="truncate text-small font-semibold text-studio-ink">{row.cityLabel}</h2>
                      <p className="mt-0.5 truncate text-caption text-studio-muted">
                        {row.credit ? `Photo: ${row.credit}` : row.exists ? "No credit" : "Using the default image"}
                      </p>
                      <div className="mt-auto flex items-center gap-2 pt-3">
                        <StudioButton
                          variant="secondary"
                          size="xs"
                          disabled={rowBusy}
                          onClick={() => setOpenKey(row.cityKey)}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden />
                          Replace
                        </StudioButton>
                        {row.exists ? (
                          <StudioButton
                            variant="danger-outline"
                            size="xs"
                            className="ml-auto"
                            loading={rowBusy}
                            onClick={() => void remove(row)}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden />
                            Remove
                          </StudioButton>
                        ) : row.dirty ? (
                          <StudioButton
                            variant="ghost"
                            size="xs"
                            className="ml-auto"
                            disabled={rowBusy}
                            onClick={() => void remove(row)}
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                            Reset
                          </StudioButton>
                        ) : null}
                      </div>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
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
            <div className="relative overflow-hidden rounded-[10px] border border-studio-line bg-studio-soft">
              {openRow.imageUrl || openRow.fallbackUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={openRow.imageUrl || openRow.fallbackUrl}
                  alt=""
                  className="aspect-[16/10] w-full object-cover"
                />
              ) : (
                <div className="grid aspect-[16/10] place-items-center text-caption text-studio-subtle">
                  <span className="flex flex-col items-center gap-1">
                    <ImageOff className="h-5 w-5" aria-hidden />
                    No photo
                  </span>
                </div>
              )}
              {uploadingKey === openRow.cityKey ? (
                <div
                  role="status"
                  className="absolute inset-0 grid place-items-center bg-white/70 text-small font-semibold text-studio-ink backdrop-blur-[1px]"
                >
                  <span className="flex items-center gap-2">
                    <Spinner className="h-4 w-4" />
                    Uploading…
                  </span>
                </div>
              ) : null}
              <span className="absolute left-2.5 top-2.5">
                <StatusBadge tone={rowStatus(openRow).tone}>{rowStatus(openRow).label}</StatusBadge>
              </span>
            </div>
            <UploadZone
              compact
              multiple={false}
              accept="image/jpeg,image/png,image/webp"
              title="Drop a new photo here"
              description="JPEG, PNG, or WebP · at least 800×450 · up to 8 MB"
              buttonLabel="Choose photo"
              busy={uploadingKey === openRow.cityKey}
              onFiles={(files) => {
                const file = files[0];
                if (file && busyKey !== openRow.cityKey) void upload(openRow, file);
              }}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block min-w-0 space-y-1.5">
                <span className="block text-caption font-semibold text-studio-ink-soft">Photo link</span>
                <Input
                  className="h-9 font-normal"
                  value={openRow.imageUrl}
                  placeholder="https://…"
                  aria-label={`Photo link for ${openRow.cityLabel}`}
                  onChange={(event) => patch(openRow.cityKey, { imageUrl: event.target.value })}
                />
              </label>
              <label className="block min-w-0 space-y-1.5">
                <span className="block text-caption font-semibold text-studio-ink-soft">Photo credit</span>
                <Input
                  className="h-9 font-normal"
                  value={openRow.credit}
                  placeholder="Optional"
                  aria-label={`Photo credit for ${openRow.cityLabel}`}
                  onChange={(event) => patch(openRow.cityKey, { credit: event.target.value })}
                />
              </label>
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
          setItems(mergeRows(serverRows, catalogCities));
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
    </div>
  );
}
