"use client";

import { useId, useRef, useState } from "react";
import { ArrowDown, ArrowUp, FileText, Plus, Trash2, UploadCloud } from "lucide-react";
import { StudioButton } from "@/components/studio/StudioButton";
import { StudioSelect } from "@/components/studio/StudioSelect";
import { FieldCell, FieldGrid, StatusBadge } from "@/components/studio/ui";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { PRECON_BASEMENT_OPTIONS, PRECON_OWNERSHIP_OPTIONS } from "@/lib/api/studioAdmin";
import {
  DEFAULT_HOME_TYPE_OPTIONS,
  MAX_HOME_TYPES,
  emptyHomeType,
  floorPlanTitle,
  type HomeTypeRecord,
  type HomeTypeTextField,
} from "@/lib/precon/form";
import { uploadPreconAssetWithProgress, MAX_UPLOAD_BYTES } from "@/lib/studio/uploadAsset";
import { formatBytes } from "@/lib/studio/imageTools";
import { cn } from "@/lib/utils/cn";

export interface UploadedPlan {
  url: string;
  mimeType: string;
}

/**
 * Section 03 of the client's form: one card per home type, each with its own
 * price, size, closing, ownership, lot, garage, incentives, key features and
 * floor plan. Stored as `home_collections_json`.
 */
export function HomeTypesEditor({
  records,
  onChange,
  error,
  planUrlOf,
  onPlanUploaded,
  onPlanRemoved,
}: {
  records: HomeTypeRecord[];
  onChange: (next: HomeTypeRecord[]) => void;
  error?: string;
  /** The floor plan attachment's URL for a title, if the project has it. */
  planUrlOf: (title: string) => string | null;
  onPlanUploaded: (title: string, file: UploadedPlan) => void;
  onPlanRemoved: (title: string) => void;
}) {
  const id = useId();
  const [custom, setCustom] = useState("");
  const [customError, setCustomError] = useState<string | null>(null);
  const full = records.length >= MAX_HOME_TYPES;
  const names = new Set(records.map((r) => r.name.trim().toLowerCase()));

  const update = (index: number, patch: Partial<HomeTypeRecord>) =>
    onChange(records.map((record, i) => (i === index ? { ...record, ...patch } : record)));
  const add = (name: string, homeType: string) => onChange([...records, emptyHomeType(name, homeType)]);
  const remove = (index: number) => {
    const plan = records[index]?.floor_plan;
    if (plan) onPlanRemoved(plan);
    onChange(records.filter((_, i) => i !== index));
  };
  const move = (index: number, delta: -1 | 1) => {
    const next = [...records];
    const [row] = next.splice(index, 1);
    next.splice(index + delta, 0, row);
    onChange(next);
  };

  function addCustom() {
    const value = custom.trim();
    if (!value) return;
    if (names.has(value.toLowerCase())) {
      setCustomError("That home type is already listed.");
      return;
    }
    add(value, "");
    setCustom("");
    setCustomError(null);
  }

  return (
    <div className="space-y-4">
      {error ? (
        <p className="rounded-lg border border-studio-danger-line bg-studio-danger-soft px-3 py-2 text-caption text-studio-danger" role="alert">
          {error}
        </p>
      ) : null}

      <div>
        <p className="text-small font-medium text-studio-ink">Home types in this project</p>
        <p className="mt-0.5 text-caption text-studio-muted">
          Pick each type sold here. Each gets its own card for pricing, size, closing and floor plan.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {DEFAULT_HOME_TYPE_OPTIONS.map((option) => {
            const index = records.findIndex((r) => r.name.trim().toLowerCase() === option.toLowerCase());
            const on = index >= 0;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={on}
                disabled={!on && full}
                onClick={() => (on ? remove(index) : add(option, option))}
                className={cn(
                  "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-caption font-medium transition-colors disabled:opacity-40",
                  on
                    ? "border-studio-ink bg-studio-ink text-white"
                    : "border-studio-input bg-white text-studio-ink-soft hover:border-studio-ink",
                )}
              >
                {on ? null : <Plus className="h-3 w-3" aria-hidden />}
                {option}
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex max-w-xl flex-wrap items-start gap-2">
          <div className="min-w-0 flex-1">
            <label htmlFor={`${id}-custom`} className="sr-only">
              Custom home type name
            </label>
            <Input
              id={`${id}-custom`}
              value={custom}
              placeholder="Or add one by name, e.g. 36' Detached Homes"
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
            {customError ? <p className="mt-1 text-caption text-studio-danger">{customError}</p> : null}
          </div>
          <StudioButton variant="secondary" onClick={addCustom} disabled={full || !custom.trim()}>
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Add type
          </StudioButton>
        </div>
        {full ? <p className="mt-1 text-caption text-studio-muted">Up to {MAX_HOME_TYPES} home types.</p> : null}
      </div>

      {records.length === 0 ? (
        <p className="rounded-[10px] border border-dashed border-studio-input px-4 py-6 text-center text-caption text-studio-muted">
          No home types yet. The project-level fields above are used until you add one.
        </p>
      ) : null}

      {records.map((record, index) => (
        <HomeTypeCard
          key={index}
          id={`${id}-t${index}`}
          index={index}
          count={records.length}
          record={record}
          duplicate={records.some((other, i) => i !== index && other.name.trim().toLowerCase() === record.name.trim().toLowerCase() && record.name.trim() !== "")}
          onChange={(patch) => update(index, patch)}
          onRemove={() => remove(index)}
          onMove={(delta) => move(index, delta)}
          planUrl={record.floor_plan ? planUrlOf(record.floor_plan) : null}
          onPlanUploaded={(file) => {
            const title = floorPlanTitle(record.name);
            if (record.floor_plan && record.floor_plan !== title) onPlanRemoved(record.floor_plan);
            onPlanUploaded(title, file);
            update(index, { floor_plan: title });
          }}
          onPlanRemoved={() => {
            if (record.floor_plan) onPlanRemoved(record.floor_plan);
            update(index, { floor_plan: "" });
          }}
        />
      ))}
    </div>
  );
}

const lines = (items: string[]) => items.join("\n");
const fromLines = (value: string) => value.split("\n");

function HomeTypeCard({
  id,
  index,
  count,
  record,
  duplicate,
  onChange,
  onRemove,
  onMove,
  planUrl,
  onPlanUploaded,
  onPlanRemoved,
}: {
  id: string;
  index: number;
  count: number;
  record: HomeTypeRecord;
  duplicate: boolean;
  onChange: (patch: Partial<HomeTypeRecord>) => void;
  onRemove: () => void;
  onMove: (delta: -1 | 1) => void;
  planUrl: string | null;
  onPlanUploaded: (file: UploadedPlan) => void;
  onPlanRemoved: () => void;
}) {
  const n = index + 1;
  const name = record.name.trim();
  const text = (field: HomeTypeTextField, label: string, opts: { hint?: string; placeholder?: string; numeric?: boolean; max?: number } = {}) => (
    <Field label={label} htmlFor={`${id}-${field}`} hint={opts.hint}>
      <Input
        id={`${id}-${field}`}
        value={record[field]}
        inputMode={opts.numeric ? "decimal" : undefined}
        placeholder={opts.placeholder}
        maxLength={opts.max ?? 80}
        onChange={(e) => onChange({ [field]: e.target.value } as Partial<HomeTypeRecord>)}
      />
    </Field>
  );
  const select = (field: HomeTypeTextField, label: string, options: readonly string[]) => (
    <Field label={label} htmlFor={`${id}-${field}`}>
      <StudioSelect id={`${id}-${field}`} value={record[field]} onChange={(e) => onChange({ [field]: e.target.value } as Partial<HomeTypeRecord>)}>
        <option value="">Not set</option>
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
          <span className="block truncate text-small font-semibold text-studio-ink">{name || `Home type ${n}`}</span>
          <span className="block truncate text-caption text-studio-muted">
            {[record.starting_price && `From $${record.starting_price}`, record.closing && `Closing ${record.closing}`, record.ownership]
              .filter(Boolean)
              .join(" · ") || "Click to fill in"}
          </span>
        </span>
        {record.floor_plan ? <StatusBadge tone="info" dot={false}>Floor plan</StatusBadge> : null}
        {!name || duplicate ? <StatusBadge tone="warning">{duplicate ? "Duplicate name" : "Needs a name"}</StatusBadge> : null}
      </summary>

      <div className="space-y-4 border-t border-studio-line-soft px-4 pb-4 pt-4">
        <FieldGrid>
          <FieldCell span="half">
            <Field
              label="Name"
              htmlFor={`${id}-name`}
              required
              hint="As buyers see it, e.g. 36' Detached Homes"
              error={duplicate ? "Each home type needs its own name." : undefined}
            >
              <Input id={`${id}-name`} value={record.name} maxLength={120} onChange={(e) => onChange({ name: e.target.value })} />
            </Field>
          </FieldCell>
          {select("home_type", "Type", DEFAULT_HOME_TYPE_OPTIONS)}
          {select("ownership", "Ownership", PRECON_OWNERSHIP_OPTIONS)}
          {text("starting_price", "Starting price ($)", { numeric: true, placeholder: "1,299,990", max: 20 })}
          {text("price_notes", "Price notes", { placeholder: "e.g. Priced from, HST included", max: 120 })}
          {text("signing_amount", "Signing amount ($)", { numeric: true, placeholder: "10,000", max: 20 })}
          {text("closing", "Closing / occupancy", { placeholder: "e.g. Spring 2028" })}
          {text("bedrooms_min", "Bedrooms (min)", { numeric: true, max: 12 })}
          {text("bedrooms_max", "Bedrooms (max)", { numeric: true, max: 12 })}
          {text("bathrooms_min", "Bathrooms (min)", { numeric: true, max: 12 })}
          {text("bathrooms_max", "Bathrooms (max)", { numeric: true, max: 12 })}
          {text("area_min", "Size from (sq ft)", { numeric: true, max: 12 })}
          {text("area_max", "Size to (sq ft)", { numeric: true, max: 12 })}
          {text("lot_size", "Lot size", { placeholder: "e.g. 36' x 105'" })}
          {text("garage", "Garage", { placeholder: "e.g. 2-car" })}
          {text("parking", "Parking spots", { placeholder: "e.g. 4" })}
          {text("stories", "Stories", { placeholder: "e.g. 2", max: 40 })}
          {select("basement", "Basement", PRECON_BASEMENT_OPTIONS)}
          {text("locker", "Locker", { placeholder: "e.g. Included" })}
          {text("maintenance_fee", "Maintenance fee", { placeholder: "e.g. $0.55/sq ft" })}
        </FieldGrid>

        <FieldGrid columns={2}>
          <Field label="Incentives" htmlFor={`${id}-incentives`} hint="One per line">
            <Textarea
              id={`${id}-incentives`}
              value={lines(record.incentives)}
              onChange={(e) => onChange({ incentives: fromLines(e.target.value) })}
              className="min-h-24"
            />
          </Field>
          <Field label="Key features" htmlFor={`${id}-features`} hint="One per line">
            <Textarea
              id={`${id}-features`}
              value={lines(record.key_features)}
              onChange={(e) => onChange({ key_features: fromLines(e.target.value) })}
              className="min-h-24"
            />
          </Field>
        </FieldGrid>

        <Field label="Notes" htmlFor={`${id}-notes`} hint="Anything else buyers should know about this type">
          <Textarea
            id={`${id}-notes`}
            value={record.notes}
            maxLength={600}
            onChange={(e) => onChange({ notes: e.target.value })}
            className="min-h-16"
          />
        </Field>

        <FloorPlanControl
          label={`${name || `Home type ${n}`} floor plan`}
          url={planUrl}
          missing={Boolean(record.floor_plan) && !planUrl}
          onUploaded={onPlanUploaded}
          onRemove={onPlanRemoved}
        />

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

const PLAN_TYPES = /^(application\/pdf|image\/(jpeg|png|webp|gif))$/;

function FloorPlanControl({
  label,
  url,
  missing,
  onUploaded,
  onRemove,
}: {
  label: string;
  url: string | null;
  missing: boolean;
  onUploaded: (file: UploadedPlan) => void;
  onRemove: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (file.type && !PLAN_TYPES.test(file.type)) {
      setError("Upload a PDF or an image.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError(`Too large (${formatBytes(file.size)}). Files must be 25 MB or smaller.`);
      return;
    }
    setProgress(0);
    try {
      const asset = await uploadPreconAssetWithProgress(file, { onProgress: setProgress });
      onUploaded({ url: asset.url, mimeType: asset.mimeType });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not upload that file.");
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-[10px] border border-studio-line bg-studio-hover/40 p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-small font-medium text-studio-ink">
          <FileText className="h-3.5 w-3.5 text-studio-muted" aria-hidden />
          {label}
        </p>
        <p className="text-caption text-studio-muted">
          {url
            ? "Gated: visitors unlock it after verifying their phone."
            : missing
              ? "The file for this floor plan was removed from Photos and files. Upload it again."
              : "Optional. PDF or image, gated like the other documents."}
        </p>
        {error ? <p className="mt-1 text-caption text-studio-danger" role="alert">{error}</p> : null}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <input
          ref={input}
          type="file"
          accept="application/pdf,image/*"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            void upload(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {progress !== null ? (
          <span className="text-caption tabular-nums text-studio-muted">Uploading {Math.round(progress * 100)}%</span>
        ) : (
          <StudioButton size="xs" variant="secondary" onClick={() => input.current?.click()}>
            <UploadCloud className="h-3.5 w-3.5" aria-hidden />
            {url ? "Replace" : "Upload"}
          </StudioButton>
        )}
        {url ? (
          <>
            <a href={url} target="_blank" rel="noreferrer" className="text-caption font-medium text-studio-ink underline-offset-2 hover:underline">
              Open
            </a>
            <button type="button" onClick={onRemove} className="text-caption text-studio-muted hover:text-studio-danger">
              Remove
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}
