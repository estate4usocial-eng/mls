import {
  IconBuy,
  IconCondo,
  IconDetached,
  IconLuxury,
  IconOpenHouse,
  IconPrecon,
  IconRent,
  IconRental,
  IconSemi,
  IconSell,
  IconTownhome,
} from "@/components/home/icons";
import { AdvantageGlyph } from "@/components/home/sections/contentIcons";
import type { BuiltInIcon } from "@/components/studio/ui/IconPicker";

const size = 20;

/** Homepage section → the icons that section draws itself (keys it understands). */
export const SECTION_BUILT_IN_ICONS: Record<string, BuiltInIcon[]> = {
  quickActions: [
    { value: "buy", label: "Buy", preview: <IconBuy size={size} /> },
    { value: "rent", label: "Rent", preview: <IconRent size={size} /> },
    { value: "precon", label: "Preconstruction", preview: <IconPrecon size={size} /> },
    { value: "sell", label: "Sell", preview: <IconSell size={size} /> },
  ],
  propertyTypes: [
    { value: "detached", label: "Detached", preview: <IconDetached size={size} /> },
    { value: "semiDetached", label: "Semi-detached", preview: <IconSemi size={size} /> },
    { value: "townhome", label: "Townhome", preview: <IconTownhome size={size} /> },
    { value: "condo", label: "Condo", preview: <IconCondo size={size} /> },
    { value: "luxury", label: "Luxury", preview: <IconLuxury size={size} /> },
    { value: "openHouse", label: "Open house", preview: <IconOpenHouse size={size} /> },
    { value: "rental", label: "Rental", preview: <IconRental size={size} /> },
  ],
  whyHomeAtlas: [
    { value: "mls", label: "MLS access", preview: <AdvantageGlyph icon="mls" className="h-5 w-5" /> },
    { value: "precon", label: "Preconstruction", preview: <AdvantageGlyph icon="precon" className="h-5 w-5" /> },
    { value: "local", label: "Local knowledge", preview: <AdvantageGlyph icon="local" className="h-5 w-5" /> },
    { value: "guidance", label: "Guidance", preview: <AdvantageGlyph icon="guidance" className="h-5 w-5" /> },
  ],
};

/** Built-ins for a TreeForm field path like "sections.quickActions.items.0.icon". */
export function builtInIconsFor(path: string): BuiltInIcon[] {
  const section = /^sections\.([^.]+)\./.exec(path)?.[1];
  return (section && SECTION_BUILT_IN_ICONS[section]) || [];
}
