import {
  BellRing,
  Bookmark,
  Building2,
  DollarSign,
  Eye,
  FileSignature,
  Heart,
  LayoutTemplate,
  Mail,
  MessageSquare,
  Phone,
  Search,
  Sparkles,
  UserPlus,
  Wand2,
  type LucideIcon,
} from "lucide-react";

export type ActivityKindStyle = { label: string; Icon: LucideIcon; tone: string };

/** Icon, label and colour per event kind; shared by Activity and the user page. */
export const ACTIVITY_KINDS: Record<string, ActivityKindStyle> = {
  listing_view: { label: "Listing view", Icon: Eye, tone: "bg-[#eef3f8] text-[#2f5578]" },
  precon_view: { label: "Pre-con view", Icon: Building2, tone: "bg-[#eef3f8] text-[#2f5578]" },
  precon_floor_plans: { label: "Floor plans", Icon: LayoutTemplate, tone: "bg-studio-accent-soft text-studio-accent-dark" },
  precon_pricing: { label: "Pricing", Icon: DollarSign, tone: "bg-studio-accent-soft text-studio-accent-dark" },
  precon_contact: { label: "Contact", Icon: Phone, tone: "bg-studio-success-soft text-studio-success" },
  search: { label: "Search", Icon: Search, tone: "bg-studio-chip text-studio-ink-soft" },
  ai_search: { label: "Smart search", Icon: Wand2, tone: "bg-[#f3eefb] text-[#5b3f8c]" },
  ai_assist: { label: "Assistant", Icon: Sparkles, tone: "bg-[#f3eefb] text-[#5b3f8c]" },
  inquiry: { label: "Inquiry", Icon: MessageSquare, tone: "bg-studio-success-soft text-studio-success" },
  favorite: { label: "Saved home", Icon: Heart, tone: "bg-[#fbeeee] text-[#9b3b3b]" },
  saved_search: { label: "Saved search", Icon: Bookmark, tone: "bg-studio-accent-soft text-studio-accent-dark" },
  alert: { label: "Neighbour alert", Icon: BellRing, tone: "bg-studio-accent-soft text-studio-accent-dark" },
  newsletter: { label: "Newsletter", Icon: Mail, tone: "bg-studio-chip text-studio-ink-soft" },
  submission: { label: "Listing submitted", Icon: FileSignature, tone: "bg-studio-success-soft text-studio-success" },
  signup: { label: "Signed up", Icon: UserPlus, tone: "bg-studio-ink text-white" },
};

export const FALLBACK_KIND: ActivityKindStyle = { label: "Event", Icon: Eye, tone: "bg-studio-chip text-studio-ink-soft" };

export function kindStyle(kind: string): ActivityKindStyle {
  return ACTIVITY_KINDS[kind] ?? { ...FALLBACK_KIND, label: kind.replace(/_/g, " ") };
}

/** Activity page filter chips → the event kinds each one shows. Plain data, so server pages can import it. */
export const ACTIVITY_FILTERS = [
  { id: "", label: "All events", kinds: null },
  { id: "views", label: "Views", kinds: ["listing_view", "precon_view"] },
  { id: "precon", label: "Pre-con clicks", kinds: ["precon_floor_plans", "precon_pricing", "precon_contact"] },
  { id: "searches", label: "Searches", kinds: ["search", "ai_assist"] },
  { id: "leads", label: "Leads", kinds: ["inquiry", "precon_contact"] },
] as const;
