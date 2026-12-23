"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { PreconStatusPill } from "@/components/studio/StudioPills";
import type { StudioPreconSummary } from "@/lib/api/studioAdmin";
import { fetchJson } from "@/lib/queries/fetcher";
import { cn } from "@/lib/utils/cn";

/**
 * "Load existing property" (reference): search projects by title and jump to
 * one, or start a blank project. Asks first when there are unsaved changes.
 */
export function ProjectLoader({
  currentId,
  confirmLeave,
}: {
  currentId: number | null;
  /** Resolves true when it's OK to navigate away. */
  confirmLeave: () => Promise<boolean>;
}) {
  const router = useRouter();
  const id = useId();
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<StudioPreconSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setFailed(false);
      try {
        const data = await fetchJson<{ items: StudioPreconSummary[] }>(
          `/api/studio/precon?q=${encodeURIComponent(query.trim())}`,
          { signal: controller.signal },
        );
        setItems(data.items);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  async function go(href: string) {
    if (await confirmLeave()) router.push(href);
  }

  return (
    <div className="grid grid-cols-1 gap-3 min-[600px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="relative min-w-0">
        <label htmlFor={`${id}-q`} className="mb-1.5 block text-small font-medium text-ink">
          Search by title
        </label>
        <Search className="pointer-events-none absolute bottom-3 left-3 h-4 w-4 text-studio-subtle" aria-hidden />
        <input
          id={`${id}-q`}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Project name, address, or developer"
          className="h-10 w-full rounded-lg border border-studio-input bg-white pl-9 pr-3 text-small text-studio-ink placeholder:text-studio-subtle"
        />
      </div>
      <div className="min-w-0">
        <label htmlFor={`${id}-pick`} className="mb-1.5 block text-small font-medium text-ink">
          Property
        </label>
        <select
          id={`${id}-pick`}
          value={currentId ?? ""}
          onChange={(event) => {
            const value = event.target.value;
            void go(value ? `/studio/precon/${value}` : "/studio/precon/new");
          }}
          className={cn(
            "h-10 w-full cursor-pointer rounded-lg border border-studio-input bg-white px-3 text-small text-studio-ink",
            loading && "opacity-70",
          )}
        >
          <option value="">— New blank project —</option>
          {currentId != null && !items.some((item) => item.id === currentId) ? (
            <option value={currentId}>Current project (#{currentId})</option>
          ) : null}
          {items.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title || `Untitled #${item.id}`}
              {item.status !== "publish" ? ` · ${item.status}` : ""}
            </option>
          ))}
        </select>
      </div>
      <p className="col-span-full text-caption text-studio-muted" aria-live="polite">
        {loading
          ? "Loading projects…"
          : failed
            ? "Couldn't load projects. Try again."
            : items.length
              ? `${items.length} match${items.length === 1 ? "" : "es"}${query.trim() ? ` for “${query.trim()}”` : " — showing the latest"}.`
              : "No projects match that search."}
      </p>
      {items.length > 0 && query.trim() ? (
        <ul className="col-span-full divide-y divide-studio-line-soft overflow-hidden rounded-[10px] border border-studio-line">
          {items.slice(0, 5).map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => void go(`/studio/precon/${item.id}`)}
                className={cn(
                  "flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-studio-accent-soft",
                  item.id === currentId && "bg-studio-accent-soft",
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-small font-semibold text-studio-ink">{item.title || "Untitled"}</span>
                  <span className="block truncate text-caption text-studio-muted">
                    {[item.developer, item.address].filter(Boolean).join(" · ") || `#${item.id}`}
                  </span>
                </span>
                <PreconStatusPill status={item.status} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
