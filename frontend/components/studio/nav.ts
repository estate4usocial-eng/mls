import {
  Activity,
  BadgeDollarSign,
  BadgePercent,
  Building2,
  ChartLine,
  ClipboardCheck,
  Handshake,
  Images,
  KeyRound,
  LibraryBig,
  LayoutDashboard,
  LayoutTemplate,
  Megaphone,
  Newspaper,
  PanelBottom,
  PanelTop,
  PenLine,
  Repeat,
  Search,
  MessageSquareQuote,
  Share2,
  Star,
  TrendingDown,
  TrendingUp,
  UserSearch,
  Tags,
  Users,
  type LucideIcon,
} from "lucide-react";

export type StudioNavLink = { href: string; label: string; icon: LucideIcon; staff?: boolean; exact?: boolean };
export type StudioNavGroup = { id: string; label: string; staff: boolean; links: StudioNavLink[] };

/** Sidebar structure. `staff` hides a group or link from non-staff writers. */
export const STUDIO_NAV: StudioNavGroup[] = [
  {
    id: "home",
    label: "Console",
    staff: false,
    links: [{ href: "/studio", label: "Overview", icon: LayoutDashboard, staff: false, exact: true }],
  },
  {
    id: "listings",
    label: "Listings",
    staff: true,
    links: [
      { href: "/studio/precon", label: "Pre-construction", icon: Building2 },
      { href: "/studio/sponsored", label: "Sponsored listings", icon: Megaphone },
      { href: "/studio/assignments", label: "Review queue", icon: ClipboardCheck },
      { href: "/studio/keywords", label: "Keyword searches", icon: Search },
    ],
  },
  {
    id: "pins",
    label: "Homepage pins",
    staff: true,
    links: [
      { href: "/studio/featured", label: "Featured homes", icon: Star },
      { href: "/studio/pins/new-assignments", label: "New assignments", icon: Repeat },
      { href: "/studio/high-return", label: "High return", icon: TrendingUp },
      { href: "/studio/pins/sold-below", label: "Sold below purchase", icon: TrendingDown },
      { href: "/studio/pins/profitable", label: "Profitable investments", icon: BadgeDollarSign },
      { href: "/studio/pins/sponsored", label: "Sponsored listings", icon: Megaphone },
    ],
  },
  {
    id: "editorial",
    label: "Editorial",
    staff: false,
    links: [
      { href: "/studio/posts", label: "Blog posts", icon: PenLine, staff: false },
      { href: "/studio/posts/categories", label: "Blog categories", icon: Tags, staff: false },
      { href: "/studio/news", label: "News", icon: Newspaper, staff: true },
      { href: "/studio/research", label: "Research cards", icon: ChartLine, staff: true },
      { href: "/studio/resources", label: "Resources", icon: LibraryBig, staff: true },
      { href: "/studio/incentives", label: "Buyer incentives", icon: BadgePercent, staff: true },
      { href: "/studio/partners", label: "Partners", icon: Handshake, staff: true },
      { href: "/studio/communities", label: "City photos", icon: Images, staff: true },
    ],
  },
  {
    id: "site",
    label: "Public site",
    staff: true,
    links: [
      { href: "/studio/site", label: "Homepage", icon: LayoutTemplate, exact: true },
      { href: "/studio/site/header", label: "Header and menu", icon: PanelTop },
      { href: "/studio/site/footer", label: "Footer", icon: PanelBottom },
      { href: "/studio/site/contact", label: "Socials and contact", icon: Share2 },
      { href: "/studio/site/testimonials", label: "Testimonials", icon: MessageSquareQuote },
      { href: "/studio/site/seo", label: "Search and sharing", icon: Search },
    ],
  },
  {
    id: "workspace",
    label: "Workspace",
    staff: true,
    links: [
      { href: "/studio/activity", label: "Activity", icon: Activity },
      { href: "/studio/users", label: "Users", icon: UserSearch },
      { href: "/studio/team", label: "Team", icon: Users },
      { href: "/studio/connections", label: "Connections", icon: KeyRound },
    ],
  },
];

export const STUDIO_CREATE_LINKS: Array<{ href: string; label: string; staff?: boolean }> = [
  { href: "/studio/precon/new", label: "New pre-con project", staff: true },
  { href: "/studio/listings/new", label: "New listing", staff: true },
  { href: "/studio/posts/new", label: "New blog post" },
  { href: "/studio/incentives/new", label: "New incentive", staff: true },
  { href: "/studio/partners/new", label: "New partner", staff: true },
  { href: "/studio/keywords/new", label: "New keyword search", staff: true },
  { href: "/studio/team/new", label: "Invite teammate", staff: true },
];

/** Groups and links the current user may see. */
export function visibleNav(isStaff: boolean): StudioNavGroup[] {
  return STUDIO_NAV.filter((group) => !group.staff || isStaff)
    .map((group) => ({ ...group, links: group.links.filter((link) => isStaff || !link.staff) }))
    .filter((group) => group.links.length > 0);
}

export function navMatches(path: string, link: Pick<StudioNavLink, "href" | "exact">) {
  if (link.exact) return path === link.href;
  return path === link.href || path.startsWith(`${link.href}/`);
}

/** The most specific nav link for a path (longest matching href). */
export function currentNavLink(path: string, groups: StudioNavGroup[]) {
  return groups
    .flatMap((group) => group.links.map((link) => ({ ...link, group: group.label })))
    .filter((link) => navMatches(path, link))
    .sort((a, b) => b.href.length - a.href.length)[0];
}
