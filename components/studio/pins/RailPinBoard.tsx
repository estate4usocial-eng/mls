"use client";

import { ArrowDown, ArrowUp, ExternalLink, ImageOff, Pin, PinOff, Search } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { RailTabs } from "@/components/studio/pins/RailTabs";
import { useModuleGates, ViewOnlyBanner } from "@/components/studio/StudioAccessProvider";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { StudioButton, StudioLinkButton } from "@/components/studio/StudioButton";
import { Banner, Card, CardHeader, PageHeader, StatusBadge } from "@/components/studio/ui";
import { fetchJson } from "@/lib/queries/fetcher";
import { HOMEPAGE_RAIL_SIZE, railConfig, type PinRailId, type RailPinBody, type RailPinRow } from "@/lib/studio/rails";
import { cn } from "@/lib/utils/cn";

function sortPins(pins: RailPinRow[]) {
  return [...pins].sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity));
}

/**
 * Generic pin board for a computed homepage rail. Pinned cards lead the rail
 * in position order; empty slots are filled by the rail's own logic.
 */
export function RailPinBoard({ rail, initial, loadError }: { rail: PinRailId; initial: RailPinBody; loadError?: string | null }) {
  const config = railConfig(rail);
  const feedback = useStudioFeedback();
  // Pinning, unpinning and reordering save with listings.edit; without it the board is view-only.
  const canEdit = useModuleGates("listings").edit;
  const [pins, setPins] = useState(() => sortPins(initial.pins));
  const [results, setResults] = useState(initial.results);
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [searching, setSearching] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(loadError ?? null);
  const busy = busyKey !== null;
  const endpoint = `/api/studio/rail-pins/${rail}`;

  async function load(q: string) {
    const body = await fetchJson<RailPinBody>(`${endpoint}?q=${encodeURIComponent(q)}`, {
      fallback: "Could not load that rail.",
    });
    setPins(sortPins(body.pins));
    setResults(body.results);
  }

  async function search(event: FormEvent) {
    event.preventDefault();
    const q = query.trim();
    setSearching(true);
    setError(null);
    try {
      await load(q);
      setSubmitted(q);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Search failed.");
    } finally {
      setSearching(false);
    }
  }

  const patch = (key: string, pinned: boolean, order: number | null) =>
    fetchJson(endpoint, { method: "PATCH", body: { key, pinned, order }, fallback: "Could not update the rail." });

  /** Run a change, then renumber every pin 1..n so positions stay contiguous. */
  async function apply(key: string, change: () => Promise<unknown>, next: RailPinRow[] | null, message: string) {
    setBusyKey(key);
    setError(null);
    try {
      await change();
      if (next) await Promise.all(next.map((pin, index) => (pin.order === index + 1 ? null : patch(pin.key, true, index + 1))));
      await load(submitted);
      feedback.toast(message);
    } catch (caught) {
      const text = caught instanceof Error ? caught.message : "Could not update the rail.";
      setError(text);
      feedback.toast(text, { error: true });
      await load(submitted).catch(() => undefined);
    } finally {
      setBusyKey(null);
    }
  }

  function pin(row: RailPinRow) {
    void apply(row.key, () => patch(row.key, true, pins.length + 1), null, `Pinned to ${config.label}.`);
  }

  async function unpin(row: RailPinRow) {
    const ok = await feedback.confirm({
      title: `Unpin this ${config.noun}?`,
      message: `“${row.title}” will leave the pinned slots. The rail fills the gap automatically.`,
      destructive: true,
      confirmLabel: "Unpin",
    });
    if (!ok) return;
    const remaining = pins.filter((p) => p.key !== row.key);
    void apply(row.key, () => patch(row.key, false, null), remaining, "Unpinned.");
  }

  function move(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= pins.length) return;
    const next = [...pins];
    [next[index], next[target]] = [next[target], next[index]];
    void apply(next[target].key, async () => undefined, next, "Order updated.");
  }

  const railSize = HOMEPAGE_RAIL_SIZE;
  const slots = Array.from({ length: railSize }, (_, i) => pins[i] ?? null);
  const overflow = pins.slice(railSize);
  const pinnedKeys = new Set(pins.map((p) => p.key));

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Homepage pins"
        title={config.label}
        description={`Pinned ${config.noun}s always show first, in position order — ahead of the automatic ranking. Empty slots are filled with ${config.fallback}.`}
        meta={<StatusBadge tone={pins.length ? "accent" : "neutral"}>{pins.length} pinned</StatusBadge>}
        actions={
          <StudioLinkButton href={config.publicHref} target="_blank" rel="noopener" variant="secondary" size="md">
            View on site
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </StudioLinkButton>
        }
      >
        <RailTabs active={rail} />
      </PageHeader>

      {error ? <Banner tone="critical">{error}</Banner> : null}
      {canEdit ? null : <ViewOnlyBanner>You can see what is pinned, but your role can&apos;t change it.</ViewOnlyBanner>}

      <Card>
        <CardHeader
          title="Homepage rail"
          description={`The homepage shows ${railSize} cards. Position 1 appears first.`}
        />
        <ol className="mt-5 grid grid-cols-1 gap-3 min-[700px]:grid-cols-3">
          {slots.map((row, index) => (
            <li key={row?.key ?? `empty-${index}`} className="min-w-0">
              {row ? (
                <PinCard row={row} position={index + 1} busy={busyKey === row.key}>
                  {canEdit ? (
                  <>
                  <IconBtn label={`Move ${row.title} earlier`} disabled={busy || index === 0} onClick={() => move(index, -1)}>
                    <ArrowUp className="h-3.5 w-3.5 min-[700px]:-rotate-90" />
                  </IconBtn>
                  <IconBtn
                    label={`Move ${row.title} later`}
                    disabled={busy || index === pins.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown className="h-3.5 w-3.5 min-[700px]:-rotate-90" />
                  </IconBtn>
                  <StudioButton variant="danger-outline" size="xs" disabled={busy} onClick={() => void unpin(row)} className="ml-auto">
                    <PinOff className="h-3.5 w-3.5" aria-hidden />
                    Unpin
                  </StudioButton>
                  </>
                  ) : null}
                </PinCard>
              ) : (
                <div className="flex h-full min-h-[11rem] flex-col items-center justify-center rounded-[10px] border-[1.5px] border-dashed border-[#d3d0c9] bg-studio-soft px-4 py-6 text-center">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-white text-caption font-semibold tabular-nums text-studio-muted">
                    {index + 1}
                  </span>
                  <p className="mt-2 text-small font-semibold text-studio-ink-soft">Automatic</p>
                  <p className="mt-0.5 text-caption text-studio-muted">Filled with {config.fallback}.</p>
                </div>
              )}
            </li>
          ))}
        </ol>

        {overflow.length ? (
          <div className="mt-5 border-t border-studio-line pt-4">
            <p className="text-caption font-semibold uppercase tracking-[0.1em] text-studio-muted">
              Also pinned · shown first on the “View all” page
            </p>
            <ul className="mt-2 divide-y divide-studio-line-soft">
              {overflow.map((row, i) => {
                const index = i + railSize;
                return (
                  <li key={row.key} className={cn("flex items-center gap-3 py-2.5", busyKey === row.key && "opacity-60")}>
                    <span className="w-6 shrink-0 text-center text-caption font-semibold tabular-nums text-studio-muted">{index + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-small font-semibold text-studio-ink">{row.title}</span>
                      <span className="block truncate text-caption text-studio-muted">{row.subtitle}</span>
                    </span>
                    {canEdit ? (
                    <>
                    <IconBtn label={`Move ${row.title} up`} disabled={busy} onClick={() => move(index, -1)}>
                      <ArrowUp className="h-3.5 w-3.5" />
                    </IconBtn>
                    <IconBtn label={`Move ${row.title} down`} disabled={busy || index === pins.length - 1} onClick={() => move(index, 1)}>
                      <ArrowDown className="h-3.5 w-3.5" />
                    </IconBtn>
                    <StudioButton variant="ghost" size="xs" disabled={busy} onClick={() => void unpin(row)}>
                      Unpin
                    </StudioButton>
                    </>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </Card>

      {canEdit ? (
      <Card>
        <CardHeader
          title={`Add a ${config.noun}`}
          description={submitted ? `Results for “${submitted}”.` : `Latest ${config.noun}s from this rail's feed. Search to find a specific one.`}
        />
        <form onSubmit={search} className="mt-4 flex flex-col gap-2 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-studio-subtle" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={config.searchPlaceholder}
              aria-label={`Search ${config.noun}s`}
              className="h-10 w-full rounded-lg border border-studio-input bg-white pl-9 pr-3 text-small text-studio-ink placeholder:text-studio-subtle"
            />
          </div>
          <div className="flex gap-2">
            <StudioButton type="submit" size="md" loading={searching} disabled={busy}>
              Search
            </StudioButton>
            {submitted ? (
              <StudioButton
                variant="ghost"
                size="md"
                disabled={searching}
                onClick={() => {
                  setQuery("");
                  setSubmitted("");
                  void load("").catch(() => undefined);
                }}
              >
                Clear
              </StudioButton>
            ) : null}
          </div>
        </form>

        {results.length === 0 ? (
          <p className="mt-4 rounded-[10px] border border-dashed border-[#d3d0c9] bg-studio-soft px-4 py-6 text-center text-small text-studio-muted">
            {submitted ? `Nothing matched “${submitted}”. Try a shorter address or number.` : `No ${config.noun}s in this feed yet.`}
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-studio-line-soft overflow-hidden rounded-[10px] border border-studio-line">
            {results.map((row) => {
              const isPinned = row.pinned || pinnedKeys.has(row.key);
              return (
                <li key={row.key} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
                  <Thumb src={row.image} className="hidden h-12 w-16 sm:block" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-small font-semibold text-studio-ink">{row.title}</span>
                    <span className="block text-caption text-studio-muted sm:truncate">{row.subtitle}</span>
                  </span>
                  <StudioButton
                    variant={isPinned ? "secondary" : "primary"}
                    size="sm"
                    disabled={busy || isPinned}
                    loading={busyKey === row.key}
                    onClick={() => pin(row)}
                    className="shrink-0 self-start sm:self-auto"
                  >
                    <Pin className="h-3.5 w-3.5" aria-hidden />
                    {isPinned ? "Pinned" : "Pin to rail"}
                  </StudioButton>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      ) : null}
    </div>
  );
}

function PinCard({ row, position, busy, children }: { row: RailPinRow; position: number; busy: boolean; children: ReactNode }) {
  return (
    <article className={cn("flex h-full flex-col overflow-hidden rounded-[10px] border border-studio-line bg-white", busy && "opacity-60")}>
      <div className="relative">
        <Thumb src={row.image} className="aspect-[16/10] w-full rounded-none" />
        <span className="absolute left-2 top-2 flex items-center gap-1 rounded-md bg-studio-accent px-1.5 py-0.5 text-[0.6875rem] font-bold text-[#1b1b1b]">
          <Pin className="h-3 w-3" aria-hidden />
          {position}
        </span>
      </div>
      <div className="flex flex-1 flex-col p-3">
        <h3 className="line-clamp-2 text-small font-semibold text-studio-ink">{row.title}</h3>
        <p className="mt-1 line-clamp-3 text-caption text-studio-muted">{row.subtitle}</p>
        <div className="mt-auto flex items-center gap-1 pt-3">{children}</div>
      </div>
    </article>
  );
}

function Thumb({ src, className }: { src: string | null; className?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" loading="lazy" className={cn("shrink-0 rounded-lg bg-studio-soft object-cover", className)} />
  ) : (
    <span className={cn("grid shrink-0 place-items-center rounded-lg bg-studio-soft text-studio-subtle", className)} aria-hidden>
      <ImageOff className="h-5 w-5" />
    </span>
  );
}

function IconBtn({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-studio-line text-studio-muted transition-colors hover:bg-studio-hover hover:text-studio-ink disabled:pointer-events-none disabled:opacity-35"
    >
      {children}
    </button>
  );
}
