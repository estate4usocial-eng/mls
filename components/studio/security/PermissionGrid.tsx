"use client";

import { AlertTriangle, Check, Lock, Minus, Plus, X } from "lucide-react";
import type { Matrix, MatrixRow, OverrideState } from "@/lib/studio/accessMatrix";
import { cn } from "@/lib/utils/cn";
import { actionName } from "./shared";

/**
 * Permissions grouped by module, shared by the Roles screen (a role's
 * permissions) and the member overrides dialog (added / removed on top of a
 * role). It renders whatever the live catalogue holds; actions a module does
 * not support are left out. All state lives in the caller, which passes how
 * each permission looks.
 */

export type CellLook = "on" | "off" | OverrideState;

const CHIP_STYLE: Record<CellLook, string> = {
  on: "border-studio-ink bg-studio-soft text-studio-ink",
  role: "border-studio-ink bg-studio-soft text-studio-ink",
  off: "border-studio-line bg-white text-studio-ink-soft",
  none: "border-studio-line bg-white text-studio-ink-soft",
  granted: "border-studio-success bg-studio-success-soft text-studio-success",
  revoked: "border-studio-danger-line bg-studio-danger-soft text-studio-danger",
};

const BOX_STYLE: Record<CellLook, string> = {
  on: "border-studio-ink bg-studio-ink text-white",
  role: "border-studio-ink bg-studio-ink text-white",
  off: "border-studio-input bg-white text-transparent",
  none: "border-studio-input bg-white text-transparent",
  granted: "border-studio-success bg-studio-success text-white",
  revoked: "border-studio-danger bg-studio-danger text-white",
};

const STATE_TEXT: Record<CellLook, string> = {
  on: "allowed",
  role: "allowed by their role",
  off: "not allowed",
  none: "not allowed",
  granted: "added for this person",
  revoked: "removed for this person",
};

function BoxIcon({ look }: { look: CellLook }) {
  if (look === "granted") return <Plus className="h-3 w-3" strokeWidth={3} aria-hidden />;
  if (look === "revoked") return <X className="h-3 w-3" strokeWidth={3} aria-hidden />;
  return <Check className="h-3 w-3" strokeWidth={3} aria-hidden />;
}

function isAllowed(look: CellLook) {
  return look === "on" || look === "role" || look === "granted";
}

export function PermissionGrid({
  matrix,
  lookOf,
  onToggle,
  onRow,
  readOnly = false,
  lockedNote,
  caption,
}: {
  matrix: Matrix;
  lookOf: (code: string) => CellLook;
  onToggle?: (code: string, row: MatrixRow) => void;
  /** "Select all for this module"; omit to hide it. */
  onRow?: (row: MatrixRow, on: boolean) => void;
  readOnly?: boolean;
  /** Shown above the groups when everything is locked (e.g. the Owner role). */
  lockedNote?: string;
  caption: string;
}) {
  const columns = new Map(matrix.columns.map((column) => [column.action, column]));
  const interactive = !readOnly && Boolean(onToggle);

  return (
    <div role="group" aria-label={caption} className="space-y-3">
      {lockedNote ? (
        <p className="inline-flex items-center gap-1.5 text-caption font-semibold text-studio-muted">
          <Lock className="h-3.5 w-3.5" aria-hidden />
          {lockedNote}
        </p>
      ) : null}
      <div className="grid gap-3 lg:grid-cols-2">
        {matrix.rows.map((row) => {
          const supported = row.cells.filter((cell) => cell.supported);
          if (supported.length === 0) return null;
          const allowedCount = supported.filter((cell) => isAllowed(lookOf(cell.code))).length;
          const allOn = allowedCount === supported.length;
          const someOn = allowedCount > 0 && !allOn;
          const headingId = `perm-${caption.replace(/\W+/g, "-")}-${row.module}`;
          return (
            <section
              key={row.module}
              aria-labelledby={headingId}
              className="min-w-0 rounded-[10px] border border-studio-line bg-white p-3.5 sm:p-4"
            >
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <h4 id={headingId} className="text-small font-semibold text-studio-ink">
                    {row.label}
                  </h4>
                  {row.description ? <p className="mt-0.5 text-caption leading-snug text-studio-muted">{row.description}</p> : null}
                </div>
                {onRow ? (
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={allOn ? true : someOn ? "mixed" : false}
                    disabled={readOnly}
                    onClick={() => onRow(row, !allOn)}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-caption font-medium text-studio-ink-soft",
                      "hover:bg-studio-hover hover:text-studio-ink disabled:pointer-events-none disabled:opacity-50",
                      "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-studio-accent-dark",
                    )}
                  >
                    <span
                      className={cn(
                        "grid h-4 w-4 place-items-center rounded-[4px] border",
                        allOn || someOn ? "border-studio-ink bg-studio-ink text-white" : "border-studio-input bg-white",
                      )}
                      aria-hidden
                    >
                      {allOn ? <Check className="h-3 w-3" strokeWidth={3} /> : someOn ? <Minus className="h-3 w-3" strokeWidth={3} /> : null}
                    </span>
                    Select all
                    <span className="sr-only"> for {row.label}</span>
                  </button>
                ) : (
                  <span className="shrink-0 text-caption tabular-nums text-studio-subtle">
                    {allowedCount} of {supported.length}
                  </span>
                )}
              </div>

              <ul className="mt-3 flex flex-wrap gap-1.5">
                {supported.map((cell) => {
                  const column = columns.get(cell.action);
                  const label = actionName(cell.action, column?.label);
                  const look = lookOf(cell.code);
                  const sensitive = Boolean(column?.sensitive);
                  const describe = `${row.label}: ${label}, ${STATE_TEXT[look]}${sensitive ? " (sensitive)" : ""}`;
                  return (
                    <li key={cell.code}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isAllowed(look)}
                        aria-label={describe}
                        title={`${column?.description ? `${column.description} · ` : ""}Permission: ${cell.code}`}
                        disabled={!interactive}
                        onClick={() => onToggle?.(cell.code, row)}
                        className={cn(
                          "inline-flex h-8 items-center gap-2 rounded-lg border pl-2 pr-2.5 text-caption font-medium transition-colors",
                          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-studio-accent-dark",
                          "disabled:cursor-default",
                          CHIP_STYLE[look],
                          interactive && (look === "off" || look === "none") && "hover:border-studio-ink-soft hover:text-studio-ink",
                          interactive && isAllowed(look) && "hover:brightness-[0.98]",
                        )}
                      >
                        <span className={cn("grid h-4 w-4 shrink-0 place-items-center rounded-[4px] border", BOX_STYLE[look])} aria-hidden>
                          <BoxIcon look={look} />
                        </span>
                        <span className={cn(look === "revoked" && "line-through decoration-1")}>{label}</span>
                        {sensitive ? <AlertTriangle className="h-3 w-3 shrink-0 text-studio-warning" aria-hidden /> : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function LegendItem({ look, children }: { look: CellLook; children: string }) {
  return (
    <li className="inline-flex items-center gap-1.5">
      <span className={cn("grid h-4 w-4 place-items-center rounded-[4px] border", BOX_STYLE[look])} aria-hidden>
        <BoxIcon look={look} />
      </span>
      {children}
    </li>
  );
}

/** Legend for a role's permissions. */
export function PermissionLegend({ editable = false }: { editable?: boolean }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-2 text-caption text-studio-muted" aria-label="Legend">
      <LegendItem look="on">Allowed</LegendItem>
      <LegendItem look="off">Not allowed</LegendItem>
      <li className="inline-flex items-center gap-1.5">
        <AlertTriangle className="h-3.5 w-3.5 text-studio-warning" aria-hidden />
        Sensitive: asks for a fresh two-step code
      </li>
      {editable ? <li>Turning on any action also turns on View. Turning off View clears the module.</li> : null}
    </ul>
  );
}

/** Legend for the individual permissions dialog. */
export function OverrideLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-2 text-caption text-studio-muted" aria-label="Legend">
      <LegendItem look="role">From their role</LegendItem>
      <LegendItem look="granted">Added for this person</LegendItem>
      <LegendItem look="revoked">Removed for this person</LegendItem>
      <LegendItem look="none">Not allowed</LegendItem>
      <li className="inline-flex items-center gap-1.5">
        <AlertTriangle className="h-3.5 w-3.5 text-studio-warning" aria-hidden />
        Sensitive
      </li>
    </ul>
  );
}
