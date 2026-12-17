"use client";

import { useDeferredValue, useMemo, useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { FormDialog } from "@/components/ui/Dialogs";
import { LIBRARY_ICON_NAMES, LibraryIcon } from "@/components/ui/LibraryIcon";
import { libraryIconLabel, libraryIconName, toLibraryIcon } from "@/lib/icons/library";
import { cn } from "@/lib/utils/cn";

/** One of the section's own icons, offered above the library. */
export type BuiltInIcon = { value: string; label: string; preview: ReactNode };

const PAGE = 120;

/**
 * Icon field for Studio: shows the current icon and opens a searchable
 * library of every lucide icon (about 1,800), plus the section's built-in
 * icons. Stores a built-in key or "lucide:<name>".
 */
export function IconPicker({
  label = "Icon",
  value,
  onChange,
  builtIns = [],
  allowEmpty = false,
  emptyLabel = "Auto",
  hint,
  error,
}: {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  builtIns?: BuiltInIcon[];
  /** Offer an "Auto"/none choice that stores "". */
  allowEmpty?: boolean;
  emptyLabel?: string;
  hint?: string;
  error?: string;
}) {
  const [open, setOpen] = useState(false);
  const [staged, setStaged] = useState(value);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const deferred = useDeferredValue(query);

  const matches = useMemo(() => {
    const words = deferred.trim().toLowerCase().split(/[\s-]+/).filter(Boolean);
    if (!words.length) return LIBRARY_ICON_NAMES;
    return LIBRARY_ICON_NAMES.filter((name) => words.every((word) => name.includes(word)));
  }, [deferred]);

  const builtInMatches = useMemo(() => {
    const q = deferred.trim().toLowerCase();
    return q ? builtIns.filter((icon) => icon.label.toLowerCase().includes(q)) : builtIns;
  }, [builtIns, deferred]);

  const current = describe(value, builtIns, emptyLabel);

  function openPicker() {
    setStaged(value);
    setQuery("");
    setLimit(PAGE);
    setOpen(true);
  }

  // Icon tiles are a fixed 44px square; text choices (Auto) size to their label.
  const tile = (selected: boolean) =>
    cn(
      "grid place-items-center rounded-[10px] border text-studio-ink transition-colors hover:bg-studio-hover",
      selected ? "border-studio-ink ring-2 ring-studio-ink ring-offset-1" : "border-studio-line bg-white",
    );

  return (
    <div className="block text-small font-medium text-studio-ink">
      <span>{label}</span>
      <button
        type="button"
        onClick={openPicker}
        className={cn(
          "mt-1.5 flex w-full items-center gap-3 rounded-[10px] border bg-white px-3 py-2 text-left text-small font-normal hover:bg-studio-hover",
          error ? "border-studio-danger" : "border-studio-input",
        )}
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] bg-studio-soft text-studio-ink">
          {current.preview}
        </span>
        <span className="min-w-0 flex-1 truncate">{current.label}</span>
        <span className="shrink-0 text-caption font-semibold text-studio-muted">Change</span>
      </button>
      {error || hint ? (
        <p className={cn("mt-1 text-caption font-normal", error ? "text-studio-danger" : "text-studio-muted")}>
          {error || hint}
        </p>
      ) : null}

      <FormDialog
        open={open}
        onClose={() => setOpen(false)}
        onPrimary={() => {
          onChange(staged);
          setOpen(false);
        }}
        primaryLabel="Use this icon"
        title="Choose an icon"
        description={`${LIBRARY_ICON_NAMES.length.toLocaleString("en-CA")} icons. Search by name, e.g. home, school, key, chart.`}
        size="lg"
      >
        <div className="space-y-4">
          <label className="relative block">
            <span className="sr-only">Search icons</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-studio-muted" aria-hidden />
            <input
              type="search"
              value={query}
              autoFocus
              onChange={(event) => {
                setQuery(event.target.value);
                setLimit(PAGE);
              }}
              placeholder="Search icons"
              className="h-10 w-full rounded-[10px] border border-studio-input bg-white pl-9 pr-3 text-small outline-none focus:border-studio-ink"
            />
          </label>

          {(allowEmpty || builtInMatches.length > 0) && (
            <section>
              <h3 className="mb-2 text-caption font-semibold uppercase tracking-wide text-studio-muted">
                This section&apos;s icons
              </h3>
              <div role="radiogroup" aria-label="Built-in icons" className="flex flex-wrap gap-2">
                {allowEmpty && (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={staged === ""}
                    onClick={() => setStaged("")}
                    className={cn(tile(staged === ""), "h-11 whitespace-nowrap px-3 text-caption font-semibold")}
                  >
                    {emptyLabel}
                  </button>
                )}
                {builtInMatches.map((icon) => (
                  <button
                    key={icon.value}
                    type="button"
                    role="radio"
                    aria-checked={staged === icon.value}
                    aria-label={icon.label}
                    title={icon.label}
                    onClick={() => setStaged(icon.value)}
                    className={cn(tile(staged === icon.value), "h-11 w-11")}
                  >
                    {icon.preview}
                  </button>
                ))}
              </div>
            </section>
          )}

          <section>
            <h3 className="mb-2 text-caption font-semibold uppercase tracking-wide text-studio-muted">
              Icon library{deferred.trim() ? ` · ${matches.length.toLocaleString("en-CA")} found` : ""}
            </h3>
            {matches.length === 0 ? (
              <p className="rounded-[10px] bg-studio-soft px-3 py-6 text-center text-small text-studio-muted">
                No icons match “{deferred.trim()}”. Try a shorter word.
              </p>
            ) : (
              <div
                role="radiogroup"
                aria-label="Icon library"
                className="grid max-h-[46vh] grid-cols-[repeat(auto-fill,2.75rem)] justify-start gap-2 overflow-y-auto p-1"
              >
                {matches.slice(0, limit).map((name) => {
                  const stored = toLibraryIcon(name);
                  return (
                    <button
                      key={name}
                      type="button"
                      role="radio"
                      aria-checked={staged === stored}
                      aria-label={libraryIconLabel(name)}
                      title={libraryIconLabel(name)}
                      onClick={() => setStaged(stored)}
                      className={cn(tile(staged === stored), "h-11 w-11")}
                    >
                      <LibraryIcon icon={name} size={20} strokeWidth={1.75} />
                    </button>
                  );
                })}
              </div>
            )}
            {matches.length > limit && (
              <button
                type="button"
                onClick={() => setLimit((value) => value + PAGE * 2)}
                className="mt-3 text-small font-semibold text-studio-ink underline underline-offset-4"
              >
                Show more ({(matches.length - limit).toLocaleString("en-CA")} left)
              </button>
            )}
          </section>

          <p className="flex items-center gap-2 border-t border-studio-line-soft pt-3 text-small text-studio-muted">
            Selected:
            <span className="inline-flex items-center gap-2 font-medium text-studio-ink">
              {describe(staged, builtIns, emptyLabel).preview}
              {describe(staged, builtIns, emptyLabel).label}
            </span>
          </p>
        </div>
      </FormDialog>
    </div>
  );
}

function describe(value: string, builtIns: BuiltInIcon[], emptyLabel: string): { label: string; preview: ReactNode } {
  if (!value) return { label: emptyLabel, preview: null };
  const builtIn = builtIns.find((icon) => icon.value === value);
  if (builtIn) return { label: builtIn.label, preview: builtIn.preview };
  const name = libraryIconName(value);
  if (name) return { label: libraryIconLabel(name), preview: <LibraryIcon icon={name} size={18} /> };
  return { label: value, preview: null };
}
