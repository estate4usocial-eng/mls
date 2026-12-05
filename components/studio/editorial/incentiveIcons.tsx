import { HardHat, House, Leaf, PiggyBank, TrendingUp, Umbrella } from "lucide-react";

/** Studio preview glyph for an incentive `icon` value (see INCENTIVE_ICONS). */
export function IncentiveGlyph({ value, className }: { value: unknown; className?: string }) {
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
