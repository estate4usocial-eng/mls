"use client";

import { useId, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { StudioButton } from "@/components/studio/StudioButton";
import { StudioSelect } from "@/components/studio/StudioSelect";
import { FieldCell, FieldGrid, StatusBadge } from "@/components/studio/ui";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { PRECON_OWNERSHIP_OPTIONS } from "@/lib/api/studioAdmin";
import {
  BASEMENT_SUGGESTIONS,
  DEFAULT_HOME_TYPE_OPTIONS,
  LOCKER_SUGGESTIONS,
  MAX_HOME_TYPES,
  OTHER_HOME_TYPE,
  emptyHomeType,
  type HomeTypeRecord,
  type HomeTypeTextField,
} from "@/lib/precon/form";
import { cn } from "@/lib/utils/cn";

/*
 * The client's per-home-type form, split the way their form is:
 * the checklist sits in 01 (Project overview), one card per type in 03,
 * and each type's incentives (05) and key features (06) in their own sections.
 * Stored as `home_collections_json`.
 */

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** 01 · "Home types available": tick every type sold here, or add your own. */
export function HomeTypePicker({
  records,
  onChange,
  error,
}: {
  records: HomeTypeRecord[];
  onChange: (next: HomeTypeRecord[]) => void;
  error?: string;
}) {
  const id = useId();
  const [custom, setCustom] = useState("");
  const [customError, setCustomError] = useState<string | null>(null);
  const full = records.length >= MAX_HOME_TYPES;
  const options = [
    ...DEFAULT_HOME_TYPE_OPTIONS,
    OTHER_HOME_TYPE,
    // Names that aren't one of the standard options (imported or typed).
    ...records.map((r) => r.name.trim()).filter((name) => name && ![...DEFAULT_HOME_TYPE_OPTIONS, OTHER_HOME_TYPE].some((o) => sameName(o, name))),
  ];

  const toggle = (option: string) => {
    const index = records.findIndex((r) => sameName(r.name, option));
    if (index >= 0) onChange(records.filter((_, i) => i !== index));
    else if (!full) {
      const standard = DEFAULT_HOME_TYPE_OPTIONS.find((o) => sameName(o, option));
      onChange([...records, emptyHomeType(option, standard ?? "")]);
    }
  };

  function addCustom() {
    const value = custom.trim();
    if (!value) return;
    if (options.some((o) => sameName(o, value))) {
      setCustomError("This home type is already listed.");
      return;
    }
    onChange([...records, emptyHomeType(value, "")]);
    setCustom("");
    setCustomError(null);
  }

  const selected = records.map((r) => r.name.trim()).filter(Boolean);

  return (
    <div className="space-y-3">
      {error ? (
        <p className="rounded-lg border border-studio-danger-line bg-studio-danger-soft px-3 py-2 text-caption text-studio-danger" role="alert">
          {error}
        </p>
      ) : null}
      <div>
        <p className="text-small font-medium text-studio-ink">
          Home types available <span className="text-studio-danger">*</span>
        </p>
        <p className="mt-0.5 text-caption text-studio-muted">
          Select every home type offered. A separate detail card is created for each selected type.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const on = records.some((r) => sameName(r.name, option));
          return (
            <label
              key={option}
              className={cn(
                "inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-full border px-3 text-caption font-medium transition-colors",
                on ? "border-studio-ink bg-studio-ink text-white" : "border-studio-input bg-white text-studio-ink-soft hover:border-studio-ink",
                !on && full && "pointer-events-none opacity-40",
              )}
            >
              <input type="checkbox" checked={on} onChange={() => toggle(option)} className="h-3.5 w-3.5 accent-current" />
              {option}
            </label>
          );
        })}
      </div>
      <div className="flex max-w-xl flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1">
          <Field label="Add another home type" htmlFor={`${id}-custom`} error={customError ?? undefined}>
            <Input
              id={`${id}-custom`}
              value={custom}
              placeholder="e.g. Back-to-back Townhome"
              maxLength={120}
              onChange={(e) => {
                setCustom(e.target.value);
                setCustomError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustom();
                }
              }}
            />
          </Field>
        </div>
        <StudioButton variant="secondary" onClick={addCustom} disabled={full || !custom.trim()}>
          <Plus className="h-3.5 w-3.5" aria-hidden />
          Add home type
        </StudioButton>
      </div>
      <p className="text-caption text-studio-muted">
        Add any home type not listed above. It becomes selectable and gets its own pricing and deposit fields.
        {full ? ` Up to ${MAX_HOME_TYPES} home types.` : ""}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {selected.length ? (
          selected.map((name) => (
            <span key={name} className="rounded-full bg-studio-hover px-2.5 py-1 text-caption font-medium text-studio-ink">
              {name}
            </span>
          ))
        ) : (
          <span className="text-caption text-studio-muted">Selected home types will appear here.</span>
        )}
      </div>
    </div>
  );
}

/** 03 · "Home types, specifications & pricing": one card per selected type. */
export function HomeTypeCards({
  records,
  onChange,
}: {
  records: HomeTypeRecord[];
  onChange: (next: HomeTypeRecord[]) => void;
}) {
  const id = useId();
  const update = (index: number, patch: Partial<HomeTypeRecord>) =>
    onChange(records.map((record, i) => (i === index ? { ...record, ...patch } : record)));
  const move = (index: number, delta: -1 | 1) => {
    const next = [...records];
    const [row] = next.splice(index, 1);
    next.splice(index + delta, 0, row);
    onChange(next);
  };

  if (records.length === 0) {
    return (
      <p className="rounded-[10px] border border-dashed border-studio-input px-4 py-6 text-center text-caption text-studio-muted">
        Select home types in section 01 to build individual records here.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <datalist id={`${id}-basement`}>
        {BASEMENT_SUGGESTIONS.map((o) => (
          <option key={o} value={o} />
        ))}
      </datalist>
      <datalist id={`${id}-locker`}>
        {LOCKER_SUGGESTIONS.map((o) => (
          <option key={o} value={o} />
        ))}
      </datalist>
      {records.map((record, index) => (
        <HomeTypeCard
          key={index}
          id={`${id}-t${index}`}
          listId={id}
          index={index}
          count={records.length}
          record={record}
          duplicate={records.some((other, i) => i !== index && record.name.trim() !== "" && sameName(other.name, record.name))}
          onChange={(patch) => update(index, patch)}
          onRemove={() => onChange(records.filter((_, i) => i !== index))}
          onMove={(delta) => move(index, delta)}
        />
      ))}
    </div>
  );
}

function HomeTypeCard({
  id,
  listId,
  index,
  count,
  record,
  duplicate,
  onChange,
  onRemove,
  onMove,
}: {
  id: string;
  listId: string;
  index: number;
  count: number;
  record: HomeTypeRecord;
  duplicate: boolean;
  onChange: (patch: Partial<HomeTypeRecord>) => void;
  onRemove: () => void;
  onMove: (delta: -1 | 1) => void;
}) {
  const n = index + 1;
  const name = record.name.trim();
  const text = (
    field: HomeTypeTextField,
    label: string,
    opts: { placeholder?: string; numeric?: boolean; max?: number; list?: string } = {},
  ) => (
    <Field label={label} htmlFor={`${id}-${field}`}>
      <Input
        id={`${id}-${field}`}
        value={record[field]}
        inputMode={opts.numeric ? "decimal" : undefined}
        placeholder={opts.placeholder}
        maxLength={opts.max ?? 80}
        list={opts.list}
        onChange={(e) => onChange({ [field]: e.target.value } as Partial<HomeTypeRecord>)}
      />
    </Field>
  );
  /** The client's Min / Max pair. */
  const range = (low: HomeTypeTextField, high: HomeTypeTextField, label: string) => (
    <Field label={label} htmlFor={`${id}-${low}`}>
      <div className="grid grid-cols-2 gap-2">
        <Input
          id={`${id}-${low}`}
          aria-label={`${label} minimum`}
          value={record[low]}
          inputMode="decimal"
          placeholder="Min"
          maxLength={12}
          onChange={(e) => onChange({ [low]: e.target.value } as Partial<HomeTypeRecord>)}
        />
        <Input
          aria-label={`${label} maximum`}
          value={record[high]}
          inputMode="decimal"
          placeholder="Max"
          maxLength={12}
          onChange={(e) => onChange({ [high]: e.target.value } as Partial<HomeTypeRecord>)}
        />
      </div>
    </Field>
  );
  const select = (field: HomeTypeTextField, label: string, options: readonly string[], empty = "Choose an option") => (
    <Field label={label} htmlFor={`${id}-${field}`}>
      <StudioSelect id={`${id}-${field}`} value={record[field]} onChange={(e) => onChange({ [field]: e.target.value } as Partial<HomeTypeRecord>)}>
        <option value="">{empty}</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
        {record[field] && !options.includes(record[field]) ? <option value={record[field]}>{record[field]}</option> : null}
      </StudioSelect>
    </Field>
  );

  return (
    <details open={count <= 3} className="group rounded-[12px] border border-studio-line bg-white">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-studio-hover text-caption font-semibold text-studio-ink">
          {n}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-small font-semibold text-studio-ink">
            {name ? `${name} — specifications` : `Home type ${n}`}
          </span>
          <span className="block truncate text-caption text-studio-muted">
            {[record.starting_price && `From $${record.starting_price}`, record.closing && `Closing ${record.closing}`, record.ownership]
              .filter(Boolean)
              .join(" · ") || "Click to fill in"}
          </span>
        </span>
        <StatusBadge tone="neutral" dot={false}>
          Home type {n}
        </StatusBadge>
        {!name || duplicate ? <StatusBadge tone="warning">{duplicate ? "Duplicate name" : "Needs a name"}</StatusBadge> : null}
      </summary>

      <div className="space-y-4 border-t border-studio-line-soft px-4 pb-4 pt-4">
        <FieldGrid>
          <FieldCell span="half">
            <Field
              label="Home type label / model group"
              htmlFor={`${id}-name`}
              required
              hint="As buyers see it, e.g. 36' Detached Homes"
              error={duplicate ? "Each home type needs its own name." : undefined}
            >
              <Input id={`${id}-name`} value={record.name} maxLength={120} onChange={(e) => onChange({ name: e.target.value })} />
            </Field>
          </FieldCell>
          {select("home_type", "Type (for search filters)", DEFAULT_HOME_TYPE_OPTIONS, "Not set")}
          {text("starting_price", "Starting price (CAD)", { numeric: true, placeholder: "e.g. 699900", max: 20 })}
          {text("price_notes", "Price range / notes", { placeholder: "e.g. From high $800s", max: 120 })}
          {range("bedrooms_min", "bedrooms_max", "Bedrooms")}
          {range("bathrooms_min", "bathrooms_max", "Bathrooms")}
          {range("area_min", "area_max", "Living area (sq. ft.)")}
          {text("lot_size", "Lot size / frontage", { placeholder: "e.g. 30', 38', 45'" })}
          {text("garage", "Garage", { placeholder: "e.g. 2-car attached" })}
          {text("parking", "Parking", { placeholder: "e.g. 2 spaces" })}
          {text("stories", "Storeys / floors", { placeholder: "e.g. 2 storey", max: 40 })}
          {text("basement", "Basement", { placeholder: "Type or choose an option", list: `${listId}-basement` })}
          {select("ownership", "Ownership", PRECON_OWNERSHIP_OPTIONS)}
          {text("locker", "Locker", { placeholder: "Type or choose an option", list: `${listId}-locker` })}
          {text("maintenance_fee", "Maintenance fee", { placeholder: "e.g. To be confirmed" })}
          {text("signing_amount", "Signing amount (CAD)", { numeric: true, placeholder: "e.g. 5000", max: 20 })}
          {text("closing", "Closing / occupancy", { placeholder: "e.g. Spring 2028" })}
          <FieldCell span="full">
            <Field label="Home type notes" htmlFor={`${id}-notes`}>
              <Input
                id={`${id}-notes`}
                value={record.notes}
                maxLength={600}
                placeholder="Additional details / availability"
                onChange={(e) => onChange({ notes: e.target.value })}
              />
            </Field>
          </FieldCell>
        </FieldGrid>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-studio-line-soft pt-3">
          <StudioButton variant="ghost" size="sm" disabled={index === 0} onClick={() => onMove(-1)} aria-label={`Move home type ${n} up`}>
            <ArrowUp className="h-3.5 w-3.5" aria-hidden />
            Up
          </StudioButton>
          <StudioButton variant="ghost" size="sm" disabled={index === count - 1} onClick={() => onMove(1)} aria-label={`Move home type ${n} down`}>
            <ArrowDown className="h-3.5 w-3.5" aria-hidden />
            Down
          </StudioButton>
          <StudioButton variant="danger-outline" size="sm" onClick={onRemove} aria-label={`Remove home type ${n}`}>
            <Trash2 className="h-3.5 w-3.5" aria-hidden />
            Remove
          </StudioButton>
        </div>
      </div>
    </details>
  );
}

/** 05 / 06 · one textarea per home type ("One per line"). */
export function PerTypeLists({
  records,
  field,
  onChange,
  noun,
  placeholder,
}: {
  records: HomeTypeRecord[];
  field: "incentives" | "key_features";
  onChange: (next: HomeTypeRecord[]) => void;
  noun: string;
  placeholder: string;
}) {
  const id = useId();
  if (records.length === 0) {
    return <p className="text-caption text-studio-muted">Select a home type in section 01 to add its {noun}.</p>;
  }
  return (
    <div className="space-y-4">
      {records.map((record, index) => (
        <Field
          key={index}
          label={`${record.name.trim() || `Home type ${index + 1}`} — ${noun}`}
          htmlFor={`${id}-${index}`}
          hint={field === "incentives" ? "One offer per line; include conditions and eligibility." : "One feature per line"}
        >
          <Textarea
            id={`${id}-${index}`}
            value={record[field].join("\n")}
            placeholder={placeholder}
            onChange={(e) =>
              onChange(records.map((r, i) => (i === index ? { ...r, [field]: e.target.value.split("\n") } : r)))
            }
            className="min-h-24"
          />
        </Field>
      ))}
    </div>
  );
}
