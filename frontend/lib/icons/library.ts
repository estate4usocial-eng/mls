/**
 * Icon library values. Studio stores an icon as either a built-in key the
 * section already knows ("buy", "savings", "facebook" …) or a library icon,
 * "lucide:<kebab-name>" (e.g. "lucide:house-plus"), chosen from the full
 * lucide set (https://lucide.dev/icons). The backend accepts the same shape.
 */

export const LIBRARY_ICON_PREFIX = "lucide:";

const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** "lucide:house-plus" → "house-plus"; anything else → null. */
export function libraryIconName(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith(LIBRARY_ICON_PREFIX)) return null;
  const name = value.slice(LIBRARY_ICON_PREFIX.length);
  return name.length <= 60 && NAME.test(name) ? name : null;
}

export function isLibraryIcon(value: unknown): boolean {
  return libraryIconName(value) !== null;
}

export function toLibraryIcon(name: string): string {
  return `${LIBRARY_ICON_PREFIX}${name}`;
}

/** "house-plus" → "House plus", for labels and screen readers. */
export function libraryIconLabel(name: string): string {
  const words = name.replace(/-/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}
