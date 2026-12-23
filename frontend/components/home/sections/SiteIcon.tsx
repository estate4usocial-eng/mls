import type { ComponentType } from "react";
import { LibraryIcon } from "@/components/ui/LibraryIcon";
import { isLibraryIcon } from "@/lib/icons/library";
import { cn } from "@/lib/utils/cn";

/**
 * A homepage card icon: the library icon Studio picked ("lucide:…"), else the
 * section's own drawing. Library icons match the built-ins: 24px, gold.
 */
export function SiteIcon({
  icon,
  Fallback,
  className,
  size = 24,
}: {
  icon: string | null | undefined;
  Fallback: ComponentType<{ className?: string }>;
  className?: string;
  size?: number;
}) {
  if (icon && isLibraryIcon(icon)) {
    return <LibraryIcon icon={icon} size={size} strokeWidth={1.75} className={cn("text-gold", className)} />;
  }
  return <Fallback className={className} />;
}
