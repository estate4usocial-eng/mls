"use client";

import { ExternalLink, ImageOff, Pin, Plus, Search } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { StudioButton, StudioLinkButton } from "@/components/studio/StudioButton";
import { Banner, Card, CardHeader, CheckCard, Chip, PageHeader, StatusBadge } from "@/components/studio/ui";
import { Field, Input, Textarea } from "@/components/ui/Field";
import {
  mapSponsoredRows,
  type AgentSuggestion,
  type BrokerageSuggestion,
  type SponsoredSettings,
  type SponsoredSort,
  type SponsoredStudioBody,
  type SponsoredTransaction,
} from "@/lib/api/sponsored";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { fetchJson } from "@/lib/queries/fetcher";
import { cn } from "@/lib/utils/cn";
import { formatPrice } from "@/lib/utils/format";

const TRANSACTIONS: Array<{ value: SponsoredTransaction; label: string }> = [
  { value: "sale", label: "For sale" },
  { value: "rent", label: "For rent" },
  { value: "any", label: "Both" },
];

const SORTS: Array<{ value: SponsoredSort; label: string }> = [
  { value: "newest", label: "Newest first" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "price_asc", label: "Price: low to high" },
];

/** Text area value ↔ list: one per line, commas and spaces also separate. */
const toLines = (values: string[]) => values.join("\n");
const fromLines = (text: string) =>
  [...new Set(text.split(/[\s,;]+/).map((v) => v.trim().toUpperCase()).filter(Boolean))];

function sameSettings(a: SponsoredSettings, b: SponsoredSettings) {
  const pick = (s: SponsoredSettings) =>
    JSON.stringify([
      s.brokerages,
      s.agents.map((agent) => agent.key),
      s.mls_numbers,
      s.excluded_mls_numbers,
      s.cities,
      s.transaction,
      s.sort,
      s.include_brokerage_listings,
    ]);
  return pick(a) === pick(b);
}

/**
 * Studio → Sponsored listings. The team chooses MLS® listings by brokerage,
 * agent or MLS® number (any of them matches), narrows by sale/rent and city,
 * hides single listings, and pins listings to lead. The preview shows what
 * the public page and homepage rail will show.
 */
export function SponsoredManager({ initial, loadError }: { initial: SponsoredStudioBody | null; loadError: string | null }) {
  const feedback = useStudioFeedback();
  const empty: SponsoredSettings = {
    brokerages: [],
    agents: [],
    mls_numbers: [],
    excluded_mls_numbers: [],
    cities: [],
    transaction: "sale",
    sort: "newest",
    include_brokerage_listings: true,
  };
  const [saved, setSaved] = useState<SponsoredSettings>(initial?.settings ?? empty);
  const [draft, setDraft] = useState<SponsoredSettings>(initial?.settings ?? empty);
  const [mlsText, setMlsText] = useState(toLines(initial?.settings.mls_numbers ?? []));
  const [hiddenText, setHiddenText] = useState(toLines(initial?.settings.excluded_mls_numbers ?? []));
  const [preview, setPreview] = useState(initial?.preview ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(loadError);

  const current: SponsoredSettings = { ...draft, mls_numbers: fromLines(mlsText), excluded_mls_numbers: fromLines(hiddenText) };
  const dirty = !sameSettings(current, saved);
  const set = <K extends keyof SponsoredSettings>(key: K, value: SponsoredSettings[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const body = await fetchJson<SponsoredStudioBody>("/api/studio/sponsored", {
        method: "PUT",
        body: current,
        fallback: "Could not save sponsored listings.",
      });
      setSaved(body.settings);
      setDraft(body.settings);
      setMlsText(toLines(body.settings.mls_numbers));
      setHiddenText(toLines(body.settings.excluded_mls_numbers));
      setPreview(body.preview);
      feedback.toast("Sponsored listings saved.");
    } catch (caught) {
      const text = caught instanceof Error ? caught.message : "Could not save sponsored listings.";
      setError(text);
      feedback.toast(text, { error: true });
    } finally {
      setSaving(false);
    }
  }

  const previewCards = useMemo(() => mapSponsoredRows(preview?.results), [preview]);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Listings"
        title="Sponsored listings"
        description="Choose which MLS® listings appear as Sponsored on the homepage and the Sponsored listings page. A listing shows when it matches any brokerage, agent or MLS® number below. Pinned listings always come first."
        meta={
          <StatusBadge tone={preview?.count ? "accent" : "neutral"}>
            {preview ? `${preview.count.toLocaleString("en-CA")} showing` : "Not loaded"}
          </StatusBadge>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <StudioLinkButton href="/studio/pins/sponsored" variant="secondary" size="md">
              <Pin className="h-3.5 w-3.5" aria-hidden />
              Pin listings
            </StudioLinkButton>
            <StudioLinkButton href="/sponsored-listings" target="_blank" rel="noopener" variant="secondary" size="md">
              View on site
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </StudioLinkButton>
            <StudioButton onClick={() => void save()} disabled={!dirty || saving} loading={saving} size="md">
              {dirty ? "Save changes" : "Saved"}
            </StudioButton>
          </div>
        }
      />

      {error ? <Banner tone="critical">{error}</Banner> : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-5">
          <Card>
            <CardHeader
              number={1}
              title="Brokerages"
              description="Every active listing from these brokerages. Names come from the MLS® feed; counts are active listings."
            />
            <SelectedChips
              items={draft.brokerages.map((name) => ({ id: name, label: name }))}
              emptyText="No brokerages yet."
              onRemove={(id) => set("brokerages", draft.brokerages.filter((name) => name !== id))}
            />
            <BrokeragePicker
              selected={draft.brokerages}
              onAdd={(name) => set("brokerages", [...draft.brokerages, name])}
            />
          </Card>

          <Card>
            <CardHeader
              number={2}
              title="Agents"
              description="Every active listing from these agents. Search by name or agent ID, or pick a brokerage to see its agents."
            />
            <SelectedChips
              items={draft.agents.map((agent) => ({ id: agent.key, label: agent.name || `Agent ${agent.key}` }))}
              emptyText="No agents yet."
              onRemove={(id) => set("agents", draft.agents.filter((agent) => agent.key !== id))}
            />
            <AgentPicker
              selected={draft.agents.map((agent) => agent.key)}
              brokerages={draft.brokerages}
              onAdd={(agent) => set("agents", [...draft.agents, { key: agent.key, name: agent.name }])}
            />
          </Card>

          <Card>
            <CardHeader
              number={3}
              title="MLS® numbers"
              description="Add single listings, or hide ones the rules above would include. One per line; commas and spaces work too."
            />
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <Field label="Always include" htmlFor="sp-mls" hint={`${fromLines(mlsText).length} listed`}>
                <Textarea
                  id="sp-mls"
                  rows={5}
                  value={mlsText}
                  onChange={(event) => setMlsText(event.target.value)}
                  placeholder={"W1234567\nC7654321"}
                />
              </Field>
              <Field label="Never show" htmlFor="sp-hidden" hint={`${fromLines(hiddenText).length} hidden`}>
                <Textarea
                  id="sp-hidden"
                  rows={5}
                  value={hiddenText}
                  onChange={(event) => setHiddenText(event.target.value)}
                  placeholder="MLS® numbers to leave out"
                />
              </Field>
            </div>
          </Card>

          <Card>
            <CardHeader
              number={4}
              title="Narrow down and order"
              description="Applies to everything matched above. Pins are never filtered out."
            />
            <div className="mt-5 space-y-5">
              <ChoiceRow
                label="Listings"
                options={TRANSACTIONS}
                value={draft.transaction}
                onChange={(value) => set("transaction", value)}
              />
              <ChoiceRow label="Order" options={SORTS} value={draft.sort} onChange={(value) => set("sort", value)} />
              <CityInput cities={draft.cities} onChange={(cities) => set("cities", cities)} />
              <CheckCard
                label={
                  <span>
                    Also show our own brokerage listings
                    <span className="block text-caption font-normal text-studio-muted">
                      Listings added under Listings → Brokerage listings, shown after the pins.
                    </span>
                  </span>
                }
                checked={draft.include_brokerage_listings}
                onChange={(checked) => set("include_brokerage_listings", checked)}
              />
            </div>
          </Card>
        </div>

        <aside className="min-w-0 xl:sticky xl:top-6 xl:h-fit">
          <Card>
            <CardHeader
              title="Preview"
              description={
                dirty
                  ? "Save to update the preview."
                  : preview
                    ? `${preview.pinned_count} pinned · ${preview.matching_count.toLocaleString("en-CA")} matching the rules`
                    : undefined
              }
            />
            {previewCards.length === 0 ? (
              <p className="mt-4 text-small text-studio-muted">
                Nothing yet. Add a brokerage, agent or MLS® number, or pin a listing.
              </p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {previewCards.map((card) => (
                  <li key={card.id} className="flex items-center gap-3 rounded-[10px] border border-studio-line p-2.5">
                    <div className="grid h-12 w-16 shrink-0 place-items-center overflow-hidden rounded-md bg-studio-line-soft">
                      {card.image ? (
                        // eslint-disable-next-line @next/next/no-img-element -- small Studio thumbnail from the feed
                        <img src={card.image} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <ImageOff className="h-4 w-4 text-studio-muted" aria-hidden />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-small font-medium text-studio-ink">{card.address}</p>
                      <p className="truncate text-caption text-studio-muted">
                        {[card.price ? formatPrice(card.price) : null, card.listingBrokerage, card.mls ? `MLS® ${card.mls}` : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    {card.isPinned ? <StatusBadge tone="accent">Pinned</StatusBadge> : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}

function SelectedChips({
  items,
  emptyText,
  onRemove,
}: {
  items: Array<{ id: string; label: string }>;
  emptyText: string;
  onRemove: (id: string) => void;
}) {
  return (
    <div className="mt-4 flex min-h-8 flex-wrap gap-2">
      {items.length === 0 ? (
        <p className="text-small text-studio-muted">{emptyText}</p>
      ) : (
        items.map((item) => (
          <Chip key={item.id} onRemove={() => onRemove(item.id)} removeLabel={`Remove ${item.label}`}>
            {item.label}
          </Chip>
        ))
      )}
    </div>
  );
}

/** Debounced search against a Studio endpoint; `null` while loading. */
function useSuggestions<T>(url: string | null) {
  const debounced = useDebouncedValue(url, 250);
  const [state, setState] = useState<{ url: string | null; rows: T[]; error: string | null }>({
    url: null,
    rows: [],
    error: null,
  });
  useEffect(() => {
    if (!debounced) return;
    let cancelled = false;
    fetchJson<{ results: T[] }>(debounced, { fallback: "Search failed." })
      .then((body) => {
        if (!cancelled) setState({ url: debounced, rows: body.results, error: null });
      })
      .catch((caught: unknown) => {
        if (!cancelled) setState({ url: debounced, rows: [], error: caught instanceof Error ? caught.message : "Search failed." });
      });
    return () => {
      cancelled = true;
    };
  }, [debounced]);
  const loading = Boolean(url) && state.url !== url;
  return { rows: url ? state.rows : [], error: url ? state.error : null, loading };
}

function SuggestionList({
  loading,
  error,
  empty,
  children,
}: {
  loading: boolean;
  error: string | null;
  empty: boolean;
  children: ReactNode;
}) {
  if (error) return <p className="mt-3 text-small text-red-700">{error}</p>;
  if (loading && empty) return <p className="mt-3 text-small text-studio-muted">Searching…</p>;
  if (empty) return <p className="mt-3 text-small text-studio-muted">No matches.</p>;
  return (
    <ul className={cn("mt-3 max-h-72 divide-y divide-studio-line overflow-y-auto rounded-[10px] border border-studio-line", loading && "opacity-60")}>
      {children}
    </ul>
  );
}

function SuggestionRow({
  title,
  detail,
  added,
  onAdd,
}: {
  title: string;
  detail: string;
  added: boolean;
  onAdd: () => void;
}) {
  return (
    <li className="flex items-center gap-3 px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="truncate text-small font-medium text-studio-ink">{title}</p>
        <p className="truncate text-caption text-studio-muted">{detail}</p>
      </div>
      <StudioButton variant="secondary" size="sm" onClick={onAdd} disabled={added}>
        {added ? "Added" : (
          <>
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Add
          </>
        )}
      </StudioButton>
    </li>
  );
}

function SearchBox({ id, label, value, onChange, placeholder }: { id: string; label: string; value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative mt-4">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-studio-muted" aria-hidden />
      <Input id={id} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="pl-9" />
    </div>
  );
}

function BrokeragePicker({ selected, onAdd }: { selected: string[]; onAdd: (name: string) => void }) {
  const [query, setQuery] = useState("");
  const { rows, error, loading } = useSuggestions<BrokerageSuggestion>(
    `/api/studio/sponsored/brokerages?q=${encodeURIComponent(query.trim())}`,
  );
  const chosen = new Set(selected.map((name) => name.toLowerCase()));
  return (
    <>
      <SearchBox id="sp-brokerage" label="Search brokerages" value={query} onChange={setQuery} placeholder="Search brokerages, e.g. Royal LePage" />
      <SuggestionList loading={loading} error={error} empty={rows.length === 0}>
        {rows.map((row) => (
          <SuggestionRow
            key={row.name}
            title={row.name}
            detail={`${row.count.toLocaleString("en-CA")} active ${row.count === 1 ? "listing" : "listings"}`}
            added={chosen.has(row.name.toLowerCase())}
            onAdd={() => onAdd(row.name)}
          />
        ))}
      </SuggestionList>
    </>
  );
}

function AgentPicker({
  selected,
  brokerages,
  onAdd,
}: {
  selected: string[];
  brokerages: string[];
  onAdd: (agent: AgentSuggestion) => void;
}) {
  const [query, setQuery] = useState("");
  const [brokerage, setBrokerage] = useState("");
  const q = query.trim();
  const url =
    q.length >= 2 || brokerage
      ? `/api/studio/sponsored/agents?q=${encodeURIComponent(q)}&brokerage=${encodeURIComponent(brokerage)}`
      : null;
  const { rows, error, loading } = useSuggestions<AgentSuggestion>(url);
  const chosen = new Set(selected);
  return (
    <>
      <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
        <SearchBox id="sp-agent" label="Search agents" value={query} onChange={setQuery} placeholder="Agent name or agent ID" />
        <div className="mt-4">
          <label htmlFor="sp-agent-brokerage" className="sr-only">
            Agents from brokerage
          </label>
          <select
            id="sp-agent-brokerage"
            value={brokerage}
            onChange={(event) => setBrokerage(event.target.value)}
            className="h-11 w-full rounded-control border border-line bg-surface px-3 text-small text-ink"
          >
            <option value="">Any brokerage</option>
            {brokerages.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </div>
      {url ? (
        <SuggestionList loading={loading} error={error} empty={rows.length === 0}>
          {rows.map((row) => (
            <SuggestionRow
              key={row.key}
              title={row.name || `Agent ${row.key}`}
              detail={[
                row.brokerage,
                `${row.count.toLocaleString("en-CA")} active ${row.count === 1 ? "listing" : "listings"}`,
                `ID ${row.key}`,
              ]
                .filter(Boolean)
                .join(" · ")}
              added={chosen.has(row.key)}
              onAdd={() => onAdd(row)}
            />
          ))}
        </SuggestionList>
      ) : (
        <p className="mt-3 text-small text-studio-muted">
          Type at least 2 letters of a name, or choose one of your brokerages to list its agents.
        </p>
      )}
    </>
  );
}

function ChoiceRow<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="text-small font-medium text-studio-ink">{label}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={option.value === value}
            onClick={() => onChange(option.value)}
            className={cn(
              "h-9 rounded-full border px-3.5 text-caption font-semibold transition-colors",
              option.value === value
                ? "border-studio-ink bg-studio-ink text-white"
                : "border-studio-line bg-white text-studio-ink hover:border-studio-ink",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function CityInput({ cities, onChange }: { cities: string[]; onChange: (cities: string[]) => void }) {
  const [text, setText] = useState("");
  const add = () => {
    const city = text.trim().replace(/\s+/g, " ");
    if (city && !cities.some((c) => c.toLowerCase() === city.toLowerCase())) onChange([...cities, city]);
    setText("");
  };
  return (
    <div>
      <Field label="Only in these cities" htmlFor="sp-city" hint="Leave empty for every city.">
        <div className="flex gap-2">
          <Input
            id="sp-city"
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                add();
              }
            }}
            placeholder="e.g. Oakville"
          />
          <StudioButton variant="secondary" size="md" onClick={add} disabled={!text.trim()}>
            Add
          </StudioButton>
        </div>
      </Field>
      {cities.length ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {cities.map((city) => (
            <Chip key={city} onRemove={() => onChange(cities.filter((c) => c !== city))} removeLabel={`Remove ${city}`}>
              {city}
            </Chip>
          ))}
        </div>
      ) : null}
    </div>
  );
}
