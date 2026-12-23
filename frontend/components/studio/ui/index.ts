/**
 * Studio (admin console) component kit. Import from "@/components/studio/ui".
 * Visual language: warm paper canvas, white 14px cards, ink primary actions,
 * gold accent. See the studio tokens in app/globals.css (`--color-studio-*`).
 */
export { Card, CardHeader, CardSection, Eyebrow, InsetBlock } from "./Card";
export { PageHeader } from "./PageHeader";
export { StatusBadge, Chip, NumberBadge, type StudioTone } from "./Badge";
export { StatCard, StatGrid } from "./StatCard";
export { FieldGrid, FieldCell, CheckCard } from "./FieldGrid";
export { Banner, type BannerTone } from "./Banner";
export { SectionNav, FormProgress, useActiveSection, type SectionNavItem } from "./SectionNav";
export { EditorLayout } from "./EditorLayout";
export {
  StudioButton as Button,
  StudioLinkButton as LinkButton,
  type StudioButtonVariant as ButtonVariant,
  type StudioButtonSize as ButtonSize,
} from "../StudioButton";
