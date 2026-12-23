"use client";

import { ExternalLink, RefreshCw, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { StudioButton } from "@/components/studio/StudioButton";
import { StatusBadge } from "@/components/studio/ui";
import type { PreconSourceSummary } from "@/lib/api/preconSource";
import { fetchJson } from "@/lib/queries/fetcher";
import { formatPrice } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";

/**
 * "From the website": the client's projects on their WordPress site. Picking
 * one opens it in the editor, unsaved, for review. A project imported before
 * opens its existing page here so saving updates it instead of duplicating.
 */
export function WebsiteImport({
  currentId,
  confirmLeave,
}: {
  currentId: number | null;
  confirmLeave: () => Promise<boolean>;
}) {
  const router = useRouter();
  const id = useId();
  const [items, setItems] = useState<PreconSourceSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  const request = useCallback(
    (refresh: boolean, signal?: AbortSignal) =>
      fetchJson<{ items: PreconSourceSummary[] }>(`/api/studio/precon/source${refresh ? "?refresh=1" : ""}`, {
        signal,
        fallback: "Could not read projects from the website.",
      }),
    [],
  );

  const settle = useCallback((promise: Promise<{ items: PreconSourceSummary[] }>, signal?: AbortSignal) => {
    promise
      .then((data) => {
        setItems(data.items);
        setError(null);
      })
      .catch((caught) => {
        if (!signal?.aborted) setError(caught instanceof Error ? caught.message : "Could not read projects from the website.");
      })
      .finally(() => {
        if (!signal?.aborted) setLoading(false);
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    settle(request(false, controller.signal), controller.signal);
    return () => controller.abort();
  }, [request, settle]);

  function reload() {
    setLoading(true);
    setError(null);
    settle(request(true));
  }

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = items ?? [];
    return q
      ? list.filter((item) => [item.title, item.builder, item.community, item.address].some((v) => v.toLowerCase().includes(q)))
      : list;
  }, [items, query]);

  async function pick(item: PreconSourceSummary) {
    if (!(await confirmLeave())) return;
    router.push(`/studio/precon/${item.importedId ?? "new"}?import=${item.wpId}`);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="relative min-w-0 flex-1">
          <label htmlFor={`${id}-q`} className="mb-1.5 block text-small font-medium text-ink">
            Search the website&apos;s projects
          </label>
          <Search className="pointer-events-none absolute bottom-3 left-3 h-4 w-4 text-studio-subtle" aria-hidden />
          <input
            id={`${id}-q`}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Project, builder, or community"
            className="h-10 w-full rounded-lg border border-studio-input bg-white pl-9 pr-3 text-small text-studio-ink placeholder:text-studio-subtle"
          />
        </div>
        <StudioButton variant="secondary" onClick={reload} loading={loading} aria-label="Reload projects from the website">
          <RefreshCw className="h-3.5 w-3.5" aria-hidden />
          Reload
        </StudioButton>
      </div>

      <p className="text-caption text-studio-muted" aria-live="polite">
        {error
          ? error
          : items === null
            ? "Loading projects from the website…"
            : `${shown.length} of ${items.length} projects${query.trim() ? ` match “${query.trim()}”` : ""}. Opening one fills the form; nothing is saved until you save.`}
      </p>

      {shown.length > 0 ? (
        <ul className="max-h-[26rem] divide-y divide-studio-line-soft overflow-y-auto rounded-[10px] border border-studio-line">
          {shown.map((item) => (
            <li key={item.wpId} className={cn("flex items-center gap-3 px-3 py-2.5", item.importedId === currentId && currentId !== null && "bg-studio-accent-soft")}>
              {item.imageUrl ? (
                // Thumbnail from the client's site; not run through next/image (remote host not configured).
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.imageUrl} alt="" width={56} height={40} loading="lazy" className="h-10 w-14 shrink-0 rounded-md object-cover" />
              ) : (
                <span className="h-10 w-14 shrink-0 rounded-md bg-studio-hover" aria-hidden />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-small font-semibold text-studio-ink">{item.title}</span>
                <span className="block truncate text-caption text-studio-muted">
                  {[
                    item.builder,
                    item.community,
                    item.price ? `From ${formatPrice(item.price)}` : null,
                    `${item.homeTypeCount} home type${item.homeTypeCount === 1 ? "" : "s"}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              {item.importedId ? <StatusBadge tone="success">Imported</StatusBadge> : null}
              {item.link ? (
                <a
                  href={item.link}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`View ${item.title} on the website`}
                  className="hidden h-9 w-9 shrink-0 place-items-center rounded-lg text-studio-muted hover:bg-studio-hover hover:text-studio-ink sm:grid"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </a>
              ) : null}
              <StudioButton size="sm" variant={item.importedId ? "secondary" : "primary"} onClick={() => void pick(item)}>
                {item.importedId ? "Update from website" : "Import"}
              </StudioButton>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
