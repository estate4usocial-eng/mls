import {
  Activity,
  BadgeDollarSign,
  BadgePercent,
  Building2,
  ChartLine,
  ClipboardCheck,
  FileClock,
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
  ShieldCheck,
  SlidersHorizontal,
  Star,
  TrendingDown,
  TrendingUp,
  UserSearch,
  Tags,
  Users,
  type LucideIcon,
} from "lucide-react";
import { canAny, toCodeList, type PermissionCode, type PermissionSubject } from "@/lib/auth/permissions";

/**
 * Any-of permission gate: the entry shows when the user holds at least one of
 * these codes (owners hold all). Omit it for entries every Studio member sees.
 */
export type NavPermission = PermissionCode | PermissionCode[];

export type StudioNavLink = {
  href: string;
  label: string;
  icon: LucideIcon;
  permission?: NavPermission;
  exact?: boolean;
};
export type StudioNavGroup = { id: string; label: string; links: StudioNavLink[] };

/** Sidebar structure. Each link names the permission that opens its screen. */
export const STUDIO_NAV: StudioNavGroup[] = [
  {
    id: "home",
    label: "Console",
    links: [{ href: "/studio", label: "Overview", icon: LayoutDashboard, exact: true }],
  },
  {
    id: "listings",
    label: "Listings",
    links: [
      { href: "/studio/precon", label: "Pre-construction", icon: Building2, permission: "precon.view" },
      { href: "/studio/sponsored", label: "Sponsored listings", icon: Megaphone, permission: "promotions.view" },
      { href: "/studio/assignments", label: "Review queue", icon: ClipboardCheck, permission: "submissions.view" },
      { href: "/studio/keywords", label: "Keyword searches", icon: Search, permission: "site_content.view" },
    ],
  },
  {
    id: "pins",
    label: "Homepage pins",
    links: [
      { href: "/studio/featured", label: "Featured homes", icon: Star, permission: "listings.view" },
      { href: "/studio/pins/new-assignments", label: "New assignments", icon: Repeat, permission: "listings.view" },
      { href: "/studio/high-return", label: "High return", icon: TrendingUp, permission: "listings.view" },
      { href: "/studio/pins/sold-below", label: "Sold below purchase", icon: TrendingDown, permission: "listings.view" },
      { href: "/studio/pins/profitable", label: "Profitable investments", icon: BadgeDollarSign, permission: "listings.view" },
      { href: "/studio/pins/sponsored", label: "Sponsored listings", icon: Megaphone, permission: "listings.view" },
    ],
  },
  {
    id: "editorial",
    label: "Editorial",
    links: [
      { href: "/studio/posts", label: "Blog posts", icon: PenLine, permission: "blog.view" },
      { href: "/studio/posts/categories", label: "Blog categories", icon: Tags, permission: "blog.view" },
      { href: "/studio/news", label: "News", icon: Newspaper, permission: "news.view" },
      { href: "/studio/research", label: "Research cards", icon: ChartLine, permission: "resources.view" },
      { href: "/studio/resources", label: "Resources", icon: LibraryBig, permission: "resources.view" },
      { href: "/studio/incentives", label: "Buyer incentives", icon: BadgePercent, permission: "promotions.view" },
      { href: "/studio/partners", label: "Partners", icon: Handshake, permission: "promotions.view" },
      { href: "/studio/communities", label: "City photos", icon: Images, permission: "media.view" },
    ],
  },
  {
    id: "site",
    label: "Public site",
    links: [
      { href: "/studio/site", label: "Homepage", icon: LayoutTemplate, exact: true, permission: "site_content.view" },
      { href: "/studio/site/header", label: "Header and menu", icon: PanelTop, permission: "site_content.view" },
      { href: "/studio/site/footer", label: "Footer", icon: PanelBottom, permission: "site_content.view" },
      { href: "/studio/site/contact", label: "Socials and contact", icon: Share2, permission: "site_content.view" },
      { href: "/studio/site/testimonials", label: "Testimonials", icon: MessageSquareQuote, permission: "site_content.view" },
      { href: "/studio/site/seo", label: "Search and sharing", icon: Search, permission: "site_content.view" },
    ],
  },
  {
    id: "workspace",
    label: "Workspace",
    links: [
      { href: "/studio/activity", label: "Activity", icon: Activity, permission: "dashboard.view" },
      { href: "/studio/users", label: "Users", icon: UserSearch, permission: "customers.view" },
      { href: "/studio/connections", label: "Connections", icon: KeyRound, permission: "integrations.view" },
    ],
  },
  {
    id: "security",
    label: "Security",
    links: [
      // Every Studio member: "My security" (two-step verification, backup
      // codes, own sign-ins) lives here; the overview needs team.view or audit.view.
      { href: "/studio/security", label: "Security overview", icon: ShieldCheck, exact: true },
      { href: "/studio/security/team", label: "Team", icon: Users, permission: "team.view" },
      { href: "/studio/security/roles", label: "Roles and permissions", icon: SlidersHorizontal, permission: "team.view" },
      { href: "/studio/security/audit", label: "Audit log", icon: FileClock, permission: "audit.view" },
    ],
  },
];

export type StudioCreateLink = { href: string; label: string; permission?: NavPermission };

export const STUDIO_CREATE_LINKS: StudioCreateLink[] = [
  { href: "/studio/precon/new", label: "New pre-con project", permission: "precon.add" },
  { href: "/studio/listings/new", label: "New listing", permission: "submissions.add" },
  { href: "/studio/posts/new", label: "New blog post", permission: "blog.add" },
  { href: "/studio/incentives/new", label: "New incentive", permission: "promotions.add" },
  { href: "/studio/partners/new", label: "New partner", permission: "promotions.add" },
  { href: "/studio/keywords/new", label: "New keyword search", permission: "site_content.edit" },
  { href: "/studio/security/team?add=1", label: "Add team member", permission: "team.add" },
];

/** True when `user` passes an entry's any-of gate (no gate: everyone). */
export function allowedBy(user: PermissionSubject, permission: NavPermission | undefined): boolean {
  const codes = toCodeList(permission);
  return codes.length === 0 || canAny(user, codes);
}

/** Groups and links the current user may see; empty groups are dropped. */
export function visibleNav(user: PermissionSubject): StudioNavGroup[] {
  return STUDIO_NAV.map((group) => ({ ...group, links: group.links.filter((link) => allowedBy(user, link.permission)) })).filter(
    (group) => group.links.length > 0,
  );
}

/** "Create" menu entries the current user may use. */
export function visibleCreateLinks(user: PermissionSubject): StudioCreateLink[] {
  return STUDIO_CREATE_LINKS.filter((link) => allowedBy(user, link.permission));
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
