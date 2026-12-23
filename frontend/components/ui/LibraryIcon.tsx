"use client";

import { DynamicIcon, iconNames, type IconName } from "lucide-react/dynamic";
import { libraryIconName } from "@/lib/icons/library";
import { cn } from "@/lib/utils/cn";

const KNOWN = new Set<string>(iconNames);

/**
 * One icon from the lucide library, loaded on demand so the site bundle never
 * carries the whole set. `icon` is a stored value ("lucide:house") or a bare
 * name. The box is reserved while the glyph loads, so nothing shifts.
 */
export function LibraryIcon({
  icon,
  size = 28,
  strokeWidth = 1.75,
  className,
}: {
  icon: string;
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  const name = libraryIconName(icon) ?? icon;
  const placeholder = () => (
    <span aria-hidden="true" className={cn("inline-block shrink-0", className)} style={{ width: size, height: size }} />
  );
  if (!KNOWN.has(name)) return placeholder();
  return (
    <DynamicIcon
      name={name as IconName}
      size={size}
      strokeWidth={strokeWidth}
      aria-hidden="true"
      focusable="false"
      className={cn("shrink-0", className)}
      fallback={placeholder}
    />
  );
}

export function isKnownLibraryIcon(icon: string): boolean {
  return KNOWN.has(libraryIconName(icon) ?? icon);
}

/** Every icon name in the library, for the Studio picker. */
export const LIBRARY_ICON_NAMES: readonly string[] = iconNames;
