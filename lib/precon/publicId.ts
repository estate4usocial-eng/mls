/**
 * Public display id for a pre-construction project.
 * Stable from the numeric entity id: id 1 → HA101, id 2 → HA102, …
 */
export function preconPublicId(id: number): string {
  return `HA${100 + id}`;
}
