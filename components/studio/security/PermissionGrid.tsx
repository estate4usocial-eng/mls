"use client";

import { Check, Lock, Minus, Plus, X } from "lucide-react";
import type { Matrix, MatrixRow, OverrideState } from "@/lib/studio/accessMatrix";
import { cn } from "@/lib/utils/cn";

/**
 * Module × action grid shared by the Roles screen (a role's permissions) and
 * the member overrides dialog (granted / revoked on top of a role). It renders
 * whatever the live catalogue holds; cells the module does not support are
 * blank. All state lives in the caller, which passes how each cell looks.
 */

export type CellLook = "on" | "off" | OverrideState;

const CELL_STYLE: Record<CellLook, string> = {
  on: "border-studio-ink bg-studio-ink text-white",
  role: "border-studio-ink bg-studio-ink text-white",
  off: "border-studio-input bg-white text-transparent hover:border-studio-ink-soft",
  none: "border-studio-input bg-white text-transparent hover:border-studio-ink-soft",
  granted: "border-studio-success bg-studio-success-soft text-studio-success",
  revoked: "border-studio-danger-line bg-studio-danger-soft text-studio-danger",
};

const CELL_TEXT: Record<CellLook, string> = {
  on: "allowed",
  role: "allowed by role",
  off: "not allowed",
  none: "not allowed",
  granted: "granted to this person",
  revoked: "revoked for this person",
};

function CellIcon({ look }: { look: CellLook }) {
  if (look === "granted") return <Plus className="h-3.5 w-3.5" aria-hidden />;
  if (look === "revoked") return <X className="h-3.5 w-3.5" aria-hidden />;
  return <Check className="h-3.5 w-3.5" aria-hidden />;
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
  /** Whole-row switch; omit to hide the row control. */
  onRow?: (row: MatrixRow, on: boolean) => void;
  readOnly?: boolean;
  /** Shown in the corner cell when the grid is locked (e.g. the Owner role). */
  lockedNote?: string;
  caption: string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[52rem] border-collapse text-left text-small">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th
              scope="col"
              className="sticky left-0 z-10 w-[17rem] border-b border-studio-line bg-studio-soft px-3 py-2.5 text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-studio-muted sm:px-4"
            >
              {lockedNote ? (
                <span className="inline-flex items-center gap-1.5 normal-case tracking-normal">
                  <Lock className="h-3.5 w-3.5" aria-hidden />
                  {lockedNote}
                </span>
              ) : (
                "Module"
              )}
            </th>
            {matrix.columns.map((column) => (
              <th
                key={column.action}
                scope="col"
                title={column.description || undefined}
                className="border-b border-studio-line bg-studio-soft px-1.5 py-2.5 text-center text-[0.6875rem] font-bold uppercase tracking-[0.06em] text-studio-muted"
              >
                <span className="block leading-tight">{column.label}</span>
                {column.sensitive ? (
                  <span className="mt-0.5 block text-[0.625rem] font-semibold normal-case tracking-normal text-studio-warning">
                    Sensitive
                  </span>
                ) : null}
              </th>
            ))}
            {onRow ? (
              <th
                scope="col"
                className="border-b border-studio-line bg-studio-soft px-2 py-2.5 text-center text-[0.6875rem] font-bold uppercase tracking-[0.06em] text-studio-muted"
              >
                Row
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {matrix.rows.map((row) => {
            const supported = row.cells.filter((cell) => cell.supported);
            const allOn = supported.length > 0 && supported.every((cell) => lookOf(cell.code) === "on");
            return (
              <tr key={row.module} className="transition-colors hover:bg-studio-hover/60">
                <th
                  scope="row"
                  className="sticky left-0 z-10 border-b border-studio-line-soft bg-white px-3 py-2.5 align-middle font-normal sm:px-4"
                >
                  <span className="block font-semibold text-studio-ink">{row.label}</span>
                  {row.description ? (
                    <span className="mt-0.5 block max-w-[15rem] text-caption leading-snug text-studio-muted">{row.description}</span>
                  ) : null}
                </th>
                {row.cells.map((cell) => {
                  if (!cell.supported) {
                    return (
                      <td key={cell.code} className="border-b border-studio-line-soft px-1.5 py-2.5 text-center align-middle">
                        <Minus className="mx-auto h-3.5 w-3.5 text-studio-line" aria-label="Not available for this module" />
                      </td>
                    );
                  }
                  const look = lookOf(cell.code);
                  const label = `${row.label}: ${cell.action.replace(/_/g, " ")}, ${CELL_TEXT[look]}`;
                  return (
                    <td key={cell.code} className="border-b border-studio-line-soft px-1.5 py-2.5 text-center align-middle">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={look === "on" || look === "role" || look === "granted"}
                        aria-label={label}
                        title={label}
                        disabled={readOnly || !onToggle}
                        onClick={() => onToggle?.(cell.code, row)}
                        className={cn(
                          "mx-auto grid h-7 w-7 place-items-center rounded-[7px] border transition-colors",
                          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-studio-accent-dark",
                          "disabled:cursor-default",
                          CELL_STYLE[look],
                          (readOnly || !onToggle) && (look === "off" || look === "none") && "border-studio-line",
                        )}
                      >
                        <CellIcon look={look} />
                      </button>
                    </td>
                  );
                })}
                {onRow ? (
                  <td className="border-b border-studio-line-soft px-2 py-2.5 text-center align-middle">
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => onRow(row, !allOn)}
                      className="rounded-md px-2 py-1 text-caption font-semibold text-studio-muted hover:bg-studio-hover hover:text-studio-ink disabled:pointer-events-none disabled:opacity-50"
                      aria-label={`${allOn ? "Clear" : "Allow"} every action for ${row.label}`}
                    >
                      {allOn ? "Clear" : "All"}
                    </button>
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Small legend for the overrides grid. */
export function OverrideLegend() {
  const items: Array<{ look: CellLook; text: string }> = [
    { look: "role", text: "From the role" },
    { look: "granted", text: "Granted to this person" },
    { look: "revoked", text: "Revoked for this person" },
    { look: "none", text: "Not allowed" },
  ];
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-2 text-caption text-studio-muted">
      {items.map((item) => (
        <li key={item.look} className="inline-flex items-center gap-1.5">
          <span className={cn("grid h-5 w-5 place-items-center rounded-[5px] border", CELL_STYLE[item.look])} aria-hidden>
            <CellIcon look={item.look} />
          </span>
          {item.text}
        </li>
      ))}
    </ul>
  );
}
