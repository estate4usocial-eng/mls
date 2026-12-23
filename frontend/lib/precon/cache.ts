/** Next.js Data Cache tags for public precon fetches. */
export const PRECON_TAG = "precon";

export function preconTag(id: number | string): string {
  return `precon-${id}`;
}
