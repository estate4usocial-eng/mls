import { HardHat, House, Leaf, PiggyBank, TrendingUp, Umbrella } from "lucide-react";
import { LibraryIcon } from "@/components/ui/LibraryIcon";
import { isLibraryIcon } from "@/lib/icons/library";

/** Studio preview glyph for an incentive `icon` value (see INCENTIVE_ICONS). */
export function IncentiveGlyph({ value, className }: { value: unknown; className?: string }) {
  if (isLibraryIcon(value)) return <LibraryIcon icon={String(value)} size={16} strokeWidth={2} className={className} />;
  switch (String(value ?? "home")) {
    case "savings":
      return <PiggyBank className={className} aria-hidden />;
    case "green":
      return <Leaf className={className} aria-hidden />;
    case "construction":
      return <HardHat className={className} aria-hidden />;
    case "equity":
      return <TrendingUp className={className} aria-hidden />;
    case "retirement":
      return <Umbrella className={className} aria-hidden />;
    default:
      return <House className={className} aria-hidden />;
  }
}
