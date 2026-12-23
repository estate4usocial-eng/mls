import { Globe, Link2, Mail, MessageCircle, Phone, type LucideIcon } from "lucide-react";
import { LibraryIcon } from "@/components/ui/LibraryIcon";
import type { ResolvedSocialIcon } from "@/lib/content/socialIcons";
import { cn } from "@/lib/utils/cn";

const GENERIC: Record<string, LucideIcon> = {
  website: Globe,
  email: Mail,
  phone: Phone,
  chat: MessageCircle,
  link: Link2,
};

/**
 * One social glyph in the current text color. An uploaded image is turned into
 * a flat silhouette so it matches the other icons: white on the dark footer
 * (`tone="light"`), black on light Studio surfaces. A transparent PNG works
 * best; a photo with a solid background shows as a filled square.
 */
export function SocialIcon({
  icon,
  size = 13,
  tone = "light",
  className,
}: {
  icon: ResolvedSocialIcon;
  size?: number;
  tone?: "light" | "dark";
  className?: string;
}) {
  if (icon.kind === "image") {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={icon.url}
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        loading="lazy"
        className={cn(
          "shrink-0 object-contain",
          tone === "light" ? "[filter:brightness(0)_invert(1)]" : "[filter:brightness(0)]",
          className,
        )}
        style={{ width: size, height: size }}
      />
    );
  }
  if (icon.kind === "brand") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={cn("shrink-0", className)}>
        <path d={icon.path} />
      </svg>
    );
  }
  if (icon.kind === "library") {
    return <LibraryIcon icon={icon.icon} size={size} strokeWidth={2.2} className={className} />;
  }
  const Icon = GENERIC[icon.key] ?? Link2;
  return <Icon width={size} height={size} strokeWidth={2.2} aria-hidden="true" className={cn("shrink-0", className)} />;
}
