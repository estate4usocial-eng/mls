/**
 * Public display ids for HomeAtlas's own listings, stable from the numeric
 * entity id:
 * - pre-construction projects: id 1 → HA101, id 2 → HA102, …
 * - assignments:               id 1 → HAA101, id 2 → HAA102, …
 */
export function preconPublicId(id: number): string {
  return `HA${100 + id}`;
}

export function assignmentPublicId(id: number): string {
  return `HAA${100 + id}`;
}

/** "HA142" → pre-con 42, "HAA145" → assignment 45; anything else → null. */
export function parsePublicId(
  value: string,
): { kind: "precon" | "assignment"; id: number } | null {
  const match = /^(HAA?)(\d{3,})$/i.exec(value.trim());
  if (!match) return null;
  const id = Number(match[2]) - 100;
  if (!Number.isSafeInteger(id) || id < 1) return null;
  return { kind: match[1].toUpperCase() === "HAA" ? "assignment" : "precon", id };
}
