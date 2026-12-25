/**
 * Pure logic behind the module × action permission matrix: building the grid
 * from the live catalogue, toggling cells, rows and columns, diffing a role's
 * permissions before saving, and the per-member granted/revoked overrides.
 *
 * Permission lists are always returned sorted and de-duplicated, matching what
 * the backend's `validate_permissions` stores, so "unchanged" compares equal.
 */

import type { AccessCatalogue } from "@/lib/studio/access";

export interface MatrixCell {
  code: string;
  action: string;
  /** False when the module does not support this action: render an empty cell. */
  supported: boolean;
}

export interface MatrixRow {
  module: string;
  label: string;
  description: string;
  cells: MatrixCell[];
}

export interface MatrixColumn {
  action: string;
  label: string;
  description: string;
  sensitive: boolean;
}

export interface Matrix {
  columns: MatrixColumn[];
  rows: MatrixRow[];
  /** Every supported code in catalogue order. */
  codes: string[];
}

export function permissionCode(module: string, action: string): string {
  return `${module}.${action}`;
}

/** Grid for the catalogue: one column per action (catalogue order), one row per module. */
export function buildMatrix(catalogue: AccessCatalogue): Matrix {
  const columns: MatrixColumn[] = catalogue.actions.map((action) => ({
    action: action.key,
    label: action.label,
    description: action.description,
    sensitive: Boolean(action.sensitive),
  }));
  const codes: string[] = [];
  const rows: MatrixRow[] = catalogue.modules.map((module) => {
    const supported = new Set(module.actions);
    return {
      module: module.key,
      label: module.label,
      description: module.description,
      cells: columns.map((column) => {
        const code = permissionCode(module.key, column.action);
        const ok = supported.has(column.action);
        if (ok) codes.push(code);
        return { code, action: column.action, supported: ok };
      }),
    };
  });
  return { columns, rows, codes };
}

/** Sorted, de-duplicated copy. */
export function normalizePermissions(codes: Iterable<string>): string[] {
  return [...new Set(codes)].sort();
}

/** Keeps only codes the catalogue knows; the backend would 400 on the rest. */
export function onlyKnown(codes: Iterable<string>, matrix: Pick<Matrix, "codes">): string[] {
  const known = new Set(matrix.codes);
  return normalizePermissions([...codes].filter((code) => known.has(code)));
}

/** Adds or removes one code. `on` defaults to flipping it. */
export function togglePermission(current: readonly string[], code: string, on?: boolean): string[] {
  const set = new Set(current);
  const next = on ?? !set.has(code);
  if (next) set.add(code);
  else set.delete(code);
  return normalizePermissions(set);
}

function setMany(current: readonly string[], codes: readonly string[], on: boolean): string[] {
  const set = new Set(current);
  for (const code of codes) {
    if (on) set.add(code);
    else set.delete(code);
  }
  return normalizePermissions(set);
}

function rowCodes(row: MatrixRow): string[] {
  return row.cells.filter((cell) => cell.supported).map((cell) => cell.code);
}

function columnCodes(matrix: Matrix, action: string): string[] {
  return matrix.rows.flatMap((row) =>
    row.cells.filter((cell) => cell.supported && cell.action === action).map((cell) => cell.code),
  );
}

export type Coverage = "all" | "some" | "none";

function coverage(current: readonly string[], codes: readonly string[]): Coverage {
  if (codes.length === 0) return "none";
  const set = new Set(current);
  const held = codes.filter((code) => set.has(code)).length;
  return held === 0 ? "none" : held === codes.length ? "all" : "some";
}

/** How much of a module row the list covers (for the row's "all" checkbox). */
export function rowCoverage(current: readonly string[], row: MatrixRow): Coverage {
  return coverage(current, rowCodes(row));
}

export function columnCoverage(current: readonly string[], matrix: Matrix, action: string): Coverage {
  return coverage(current, columnCodes(matrix, action));
}

/** Turns a whole module row on or off (only the actions it supports). */
export function setRow(current: readonly string[], row: MatrixRow, on: boolean): string[] {
  return setMany(current, rowCodes(row), on);
}

/** Turns one action on or off for every module that supports it. */
export function setColumn(current: readonly string[], matrix: Matrix, action: string, on: boolean): string[] {
  return setMany(current, columnCodes(matrix, action), on);
}

/**
 * Turning on any action in a row without `view` would grant a screen the
 * person cannot open, so `view` comes along. Turning `view` off clears the row.
 * Applied by the matrix UI after a single-cell toggle.
 */
export function withViewRule(current: readonly string[], row: MatrixRow, toggled: string): string[] {
  const viewCode = permissionCode(row.module, "view");
  const hasView = row.cells.some((cell) => cell.supported && cell.code === viewCode);
  if (!hasView) return normalizePermissions(current);
  const set = new Set(current);
  if (toggled === viewCode && !set.has(viewCode)) return setRow(current, row, false);
  if (toggled !== viewCode && set.has(toggled)) set.add(viewCode);
  return normalizePermissions(set);
}

export interface PermissionDiff {
  added: string[];
  removed: string[];
}

export function diffPermissions(before: readonly string[], after: readonly string[]): PermissionDiff {
  const was = new Set(before);
  const now = new Set(after);
  return {
    added: normalizePermissions([...now].filter((code) => !was.has(code))),
    removed: normalizePermissions([...was].filter((code) => !now.has(code))),
  };
}

export function samePermissions(a: readonly string[], b: readonly string[]): boolean {
  const diff = diffPermissions(a, b);
  return diff.added.length === 0 && diff.removed.length === 0;
}

/* ------------------------------------------------------------------ Overrides */

/**
 * A member's cell, relative to their role:
 * - `role`: the role grants it and nothing overrides it
 * - `revoked`: the role grants it, but this member has it taken away
 * - `granted`: the role doesn't grant it, but this member has it added
 * - `none`: neither
 */
export type OverrideState = "role" | "revoked" | "granted" | "none";

export interface Overrides {
  granted: string[];
  revoked: string[];
}

export function overrideState(
  rolePermissions: readonly string[],
  overrides: Overrides,
  code: string,
): OverrideState {
  const inRole = rolePermissions.includes(code);
  if (inRole) return overrides.revoked.includes(code) ? "revoked" : "role";
  return overrides.granted.includes(code) ? "granted" : "none";
}

/** Effective permissions: (role ∪ granted) − revoked, as the backend computes them. */
export function effectivePermissions(rolePermissions: readonly string[], overrides: Overrides): string[] {
  const revoked = new Set(overrides.revoked);
  return normalizePermissions([...rolePermissions, ...overrides.granted].filter((code) => !revoked.has(code)));
}

/**
 * Flips one member cell. A code the role grants toggles between inherited and
 * revoked; any other code toggles between off and granted. The opposite list
 * never keeps the code, so the two lists stay disjoint.
 */
export function toggleOverride(rolePermissions: readonly string[], overrides: Overrides, code: string): Overrides {
  const inRole = rolePermissions.includes(code);
  const granted = new Set(overrides.granted);
  const revoked = new Set(overrides.revoked);
  if (inRole) {
    granted.delete(code);
    if (revoked.has(code)) revoked.delete(code);
    else revoked.add(code);
  } else {
    revoked.delete(code);
    if (granted.has(code)) granted.delete(code);
    else granted.add(code);
  }
  return { granted: normalizePermissions(granted), revoked: normalizePermissions(revoked) };
}

/**
 * Drops overrides that change nothing against `rolePermissions` (granting what
 * the role already has, revoking what it doesn't), e.g. after a role change.
 */
export function pruneOverrides(rolePermissions: readonly string[], overrides: Overrides): Overrides {
  const role = new Set(rolePermissions);
  return {
    granted: normalizePermissions(overrides.granted.filter((code) => !role.has(code))),
    revoked: normalizePermissions(overrides.revoked.filter((code) => role.has(code))),
  };
}

export function sameOverrides(a: Overrides, b: Overrides): boolean {
  return samePermissions(a.granted, b.granted) && samePermissions(a.revoked, b.revoked);
}
