import { apiFetch } from "@/lib/api/client";

/** Staff user tracking (mls-backend `studio/users/…`). Server-side, Studio token. */

export interface StudioUserAccount {
  id: number;
  email: string;
  name: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  phoneVerified: boolean;
  emailVerified: boolean;
  isStaff: boolean;
  avatarUrl: string | null;
  providers: string[];
  dateJoined: string | null;
  lastLogin: string | null;
  crmLinked: boolean;
  /** Set when the user deleted their account; it is erased 30 days later. */
  deletionScheduledAt: string | null;
  /** Set while archived from Studio: can't sign in, listings hidden, no alerts. */
  archivedAt: string | null;
}

export interface StudioUserRow extends StudioUserAccount {
  lastActiveAt: string | null;
  views30d: number;
  searches30d: number;
  favoritesTotal: number;
  savedSearchesTotal: number;
  inquiriesTotal: number;
}

export interface StudioUserDirectory {
  count: number;
  page: number;
  pageCount: number;
  results: StudioUserRow[];
  /** `total` counts active (not archived) accounts. */
  summary: { total: number; archived: number; new7d: number; active7d: number; active30d: number; withLeads: number };
}

/** The list's account filter: active (default, archived hidden) or archived. */
export type UserStatus = "active" | "archived";

export type UserSort = "recent" | "login" | "joined" | "views";
export type UserSegment = "" | "active7" | "new7" | "leads" | "dormant";

export interface Ranked {
  label: string;
  count: number;
}

export interface UserListingRow {
  listingKey: string | null;
  address: string;
  detail: string;
  city: string | null;
  price: number | null;
  href: string | null;
  views?: number;
  lastViewedAt?: string | null;
  savedAt?: string | null;
}

export interface StudioUserProfile {
  account: StudioUserAccount;
  stats: {
    windowDays: number;
    listingViews: number;
    uniqueListings: number;
    preconViews: number;
    preconClicks: number;
    searches: number;
    aiQuestions: number;
    inquiries: number;
    favorites: number;
    savedSearches: number;
    alerts: number;
    submissions: number;
    activeDays: number;
    sessions: number;
    firstSeenAt: string | null;
    lastSeenAt: string | null;
  };
  daily: { date: string; count: number }[];
  interests: {
    cities: Ranked[];
    propertyTypes: Ranked[];
    beds: Ranked[];
    price: { min: number; median: number; max: number; sample: number } | null;
    topQueries: Ranked[];
  };
  devices: { device: string; os: string; browser: string; events: number; lastSeenAt: string | null }[];
  ips: { ip: string; events: number; lastSeenAt: string | null }[];
  topListings: UserListingRow[];
  favorites: UserListingRow[];
  savedSearches: {
    id: number;
    name: string;
    summary: string;
    alertCadence: string;
    alertLabel: string;
    lastResultCount: number;
    lastAlertSentAt: string | null;
    createdAt: string | null;
  }[];
  alerts: { id: number; label: string; radiusKm: number; isActive: boolean; createdAt: string | null; lastNotifiedAt: string | null }[];
  inquiries: {
    id: number;
    createdAt: string | null;
    intentLabel: string;
    message: string;
    phone: string | null;
    subject: string;
    href: string | null;
  }[];
  submissions: { id: number; title: string; purposeLabel: string; status: string; statusLabel: string; submittedAt: string | null }[];
  newsletter: { subscribedAt: string | null; unsubscribedAt: string | null; source: string } | null;
}

export interface UserTimelineItem {
  at: string;
  kind: string;
  label: string;
  detail: string | null;
  href?: string | null;
  internal?: boolean;
  price?: number | null;
  city?: string | null;
  mls?: string | null;
  intent?: string | null;
  message?: string | null;
  device?: string | null;
}

export interface UserTimelinePage {
  results: UserTimelineItem[];
  nextBefore: string | null;
}

type Raw = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");
const strOrNull = (v: unknown) => (typeof v === "string" && v ? v : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const numOrNull = (v: unknown) => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};
const list = (v: unknown) => (Array.isArray(v) ? (v as Raw[]) : []);
const ranked = (v: unknown): Ranked[] => list(v).map((r) => ({ label: str(r.label), count: num(r.count) }));

function mapAccount(r: Raw): StudioUserAccount {
  return {
    id: num(r.id),
    email: str(r.email),
    name: str(r.name) || str(r.email),
    firstName: str(r.first_name),
    lastName: str(r.last_name),
    phone: strOrNull(r.phone),
    phoneVerified: r.phone_verified === true,
    emailVerified: r.email_verified === true,
    isStaff: r.is_staff === true,
    avatarUrl: strOrNull(r.avatar_url),
    providers: Array.isArray(r.providers) ? (r.providers as unknown[]).map(String) : [],
    dateJoined: strOrNull(r.date_joined),
    lastLogin: strOrNull(r.last_login),
    crmLinked: r.crm_linked === true,
    deletionScheduledAt: strOrNull(r.deletion_scheduled_at),
    archivedAt: strOrNull(r.archived_at),
  };
}

function mapListing(r: Raw): UserListingRow {
  return {
    listingKey: strOrNull(r.listing_key),
    address: str(r.address) || str(r.listing_key) || "Listing",
    detail: str(r.detail),
    city: strOrNull(r.city),
    price: numOrNull(r.price),
    href: strOrNull(r.href),
    views: typeof r.views === "number" ? r.views : undefined,
    lastViewedAt: strOrNull(r.last_viewed_at),
    savedAt: strOrNull(r.saved_at),
  };
}

export function mapTimelinePage(raw: Raw): UserTimelinePage {
  return {
    results: list(raw.results).map((r) => ({
      at: str(r.at),
      kind: str(r.kind),
      label: str(r.label),
      detail: strOrNull(r.detail),
      href: strOrNull(r.href),
      internal: r.internal === true,
      price: numOrNull(r.price),
      city: strOrNull(r.city),
      mls: strOrNull(r.mls),
      intent: strOrNull(r.intent),
      message: strOrNull(r.message),
      device: strOrNull(r.device),
    })),
    nextBefore: strOrNull(raw.next_before),
  };
}

export async function listStudioUsers(
  token: string,
  params: { q?: string; sort?: UserSort; segment?: UserSegment; status?: UserStatus; page?: number } = {},
): Promise<StudioUserDirectory> {
  const raw = await apiFetch<Raw>("/api/mls/studio/users/", {
    token,
    cache: "no-store",
    params: {
      status: params.status === "archived" ? "archived" : undefined,
      q: params.q || undefined,
      sort: params.sort && params.sort !== "recent" ? params.sort : undefined,
      segment: params.segment || undefined,
      page: params.page && params.page > 1 ? params.page : undefined,
    },
  });
  const summary = (raw.summary ?? {}) as Raw;
  const count = num(raw.count);
  return {
    count,
    page: params.page && params.page > 1 ? params.page : 1,
    pageCount: Math.max(1, Math.ceil(count / 25)),
    results: list(raw.results).map((r) => ({
      ...mapAccount(r),
      lastActiveAt: strOrNull(r.last_active_at),
      views30d: num(r.views_30d),
      searches30d: num(r.searches_30d),
      favoritesTotal: num(r.favorites_total),
      savedSearchesTotal: num(r.saved_searches_total),
      inquiriesTotal: num(r.inquiries_total),
    })),
    summary: {
      total: num(summary.total),
      archived: num(summary.archived),
      new7d: num(summary.new_7d),
      active7d: num(summary.active_7d),
      active30d: num(summary.active_30d),
      withLeads: num(summary.with_leads),
    },
  };
}

export async function getStudioUser(token: string, id: number, days = 90): Promise<StudioUserProfile> {
  const raw = await apiFetch<Raw>(`/api/mls/studio/users/${id}/`, { token, cache: "no-store", params: { days } });
  const s = (raw.stats ?? {}) as Raw;
  const i = (raw.interests ?? {}) as Raw;
  const price = i.price as Raw | null | undefined;
  const newsletter = raw.newsletter as Raw | null | undefined;
  return {
    account: mapAccount((raw.account ?? {}) as Raw),
    stats: {
      windowDays: num(s.window_days) || days,
      listingViews: num(s.listing_views),
      uniqueListings: num(s.unique_listings),
      preconViews: num(s.precon_views),
      preconClicks: num(s.precon_clicks),
      searches: num(s.searches),
      aiQuestions: num(s.ai_questions),
      inquiries: num(s.inquiries),
      favorites: num(s.favorites),
      savedSearches: num(s.saved_searches),
      alerts: num(s.alerts),
      submissions: num(s.submissions),
      activeDays: num(s.active_days),
      sessions: num(s.sessions),
      firstSeenAt: strOrNull(s.first_seen_at),
      lastSeenAt: strOrNull(s.last_seen_at),
    },
    daily: list(raw.daily).map((d) => ({ date: str(d.date), count: num(d.count) })),
    interests: {
      cities: ranked(i.cities),
      propertyTypes: ranked(i.property_types),
      beds: ranked(i.beds),
      price: price ? { min: num(price.min), median: num(price.median), max: num(price.max), sample: num(price.sample) } : null,
      topQueries: ranked(i.top_queries),
    },
    devices: list(raw.devices).map((d) => ({
      device: str(d.device),
      os: str(d.os),
      browser: str(d.browser),
      events: num(d.events),
      lastSeenAt: strOrNull(d.last_seen_at),
    })),
    ips: list(raw.ips).map((d) => ({ ip: str(d.ip), events: num(d.events), lastSeenAt: strOrNull(d.last_seen_at) })),
    topListings: list(raw.top_listings).map(mapListing),
    favorites: list(raw.favorites).map(mapListing),
    savedSearches: list(raw.saved_searches).map((r) => ({
      id: num(r.id),
      name: str(r.name),
      summary: str(r.summary),
      alertCadence: str(r.alert_cadence),
      alertLabel: str(r.alert_label),
      lastResultCount: num(r.last_result_count),
      lastAlertSentAt: strOrNull(r.last_alert_sent_at),
      createdAt: strOrNull(r.created_at),
    })),
    alerts: list(raw.alerts).map((r) => ({
      id: num(r.id),
      label: str(r.label),
      radiusKm: num(r.radius_km),
      isActive: r.is_active === true,
      createdAt: strOrNull(r.created_at),
      lastNotifiedAt: strOrNull(r.last_notified_at),
    })),
    inquiries: list(raw.inquiries).map((r) => ({
      id: num(r.id),
      createdAt: strOrNull(r.created_at),
      intentLabel: str(r.intent_label),
      message: str(r.message),
      phone: strOrNull(r.phone),
      subject: str(r.subject),
      href: strOrNull(r.href),
    })),
    submissions: list(raw.submissions).map((r) => ({
      id: num(r.id),
      title: str(r.title),
      purposeLabel: str(r.purpose_label),
      status: str(r.status),
      statusLabel: str(r.status_label),
      submittedAt: strOrNull(r.submitted_at),
    })),
    newsletter: newsletter
      ? {
          subscribedAt: strOrNull(newsletter.subscribed_at),
          unsubscribedAt: strOrNull(newsletter.unsubscribed_at),
          source: str(newsletter.source),
        }
      : null,
  };
}

export async function getStudioUserTimeline(
  token: string,
  id: number,
  params: { before?: string; kind?: string; limit?: number } = {},
): Promise<UserTimelinePage> {
  const raw = await apiFetch<Raw>(`/api/mls/studio/users/${id}/timeline/`, {
    token,
    cache: "no-store",
    params: { before: params.before || undefined, kind: params.kind || undefined, limit: params.limit ?? 50 },
  });
  return mapTimelinePage(raw);
}

export interface DeletionRecipient {
  id: number;
  name: string;
  email: string;
  role: string;
}

/** What archiving or deleting an account would do, and whether this viewer may. */
export interface DeletionPreview {
  archived: boolean;
  archivedAt: string | null;
  canArchive: boolean;
  archiveReason: string | null;
  canRestore: boolean;
  restoreReason: string | null;
  /** May erase it for good (customers.permanent_delete; active or archived). */
  canPermanentlyDelete: boolean;
  permanentDeleteReason: string | null;
  /** Same as canPermanentlyDelete (older field). */
  canDelete: boolean;
  /** Why not, in plain words, when canDelete is false. */
  reason: string | null;
  /** Staff, admin or author: the dialog asks for their email. */
  isTeam: boolean;
  role: string;
  name: string;
  email: string;
  /** Listings they submitted (moved to a team member, not erased). */
  listings: number;
  liveListings: number;
  /** Blog posts that stay up without an author. */
  blogPosts: number;
  recipients: DeletionRecipient[];
  defaultRecipient: number | null;
}

export function mapDeletionPreview(raw: Raw): DeletionPreview {
  const recipients = Array.isArray(raw.recipients) ? (raw.recipients as Raw[]) : [];
  const canPermanentlyDelete = (raw.can_permanently_delete ?? raw.can_delete) === true;
  const permanentDeleteReason = strOrNull(raw.permanent_delete_reason) ?? strOrNull(raw.reason);
  return {
    archived: raw.archived === true,
    archivedAt: strOrNull(raw.archived_at),
    canArchive: raw.can_archive === true,
    archiveReason: strOrNull(raw.archive_reason),
    canRestore: raw.can_restore === true,
    restoreReason: strOrNull(raw.restore_reason),
    canPermanentlyDelete,
    permanentDeleteReason,
    canDelete: canPermanentlyDelete,
    reason: permanentDeleteReason,
    isTeam: raw.is_team === true,
    role: typeof raw.role === "string" ? raw.role : "member",
    name: typeof raw.name === "string" ? raw.name : "",
    email: typeof raw.email === "string" ? raw.email : "",
    listings: Number(raw.listings) || 0,
    liveListings: Number(raw.live_listings) || 0,
    blogPosts: Number(raw.blog_posts) || 0,
    recipients: recipients
      .map((r) => ({
        id: Number(r.id),
        name: typeof r.name === "string" ? r.name : "",
        email: typeof r.email === "string" ? r.email : "",
        role: typeof r.role === "string" ? r.role : "",
      }))
      .filter((r) => Number.isFinite(r.id) && r.id > 0),
    defaultRecipient: typeof raw.default_recipient === "number" ? raw.default_recipient : null,
  };
}

export async function getDeletionPreview(token: string, id: number): Promise<DeletionPreview> {
  return mapDeletionPreview(await apiFetch<Raw>(`/api/mls/studio/users/${id}/delete-preview/`, { token, cache: "no-store" }));
}

/** Archive an account (reversible; needs customers.delete). */
export async function archiveStudioUser(token: string, id: number): Promise<{ archivedAt: string | null }> {
  const raw = await apiFetch<Raw | null>(`/api/mls/studio/users/${id}/archive/`, { method: "POST", token, body: {} });
  return { archivedAt: strOrNull(raw?.archived_at) };
}

/** Restore an archived account (needs customers.delete). */
export async function restoreStudioUser(token: string, id: number): Promise<void> {
  await apiFetch<Raw | null>(`/api/mls/studio/users/${id}/restore/`, { method: "POST", token, body: {} });
}

/**
 * Permanently erase an account now (no grace period), active or archived.
 * Their listings move to `transferTo` (a team member; defaults to the admin);
 * a team account also needs its email typed out. Needs
 * customers.permanent_delete and a fresh re-auth token (`reauthToken`, sent
 * as X-Reauth-Token); without it the backend answers 403 `reauth_required`.
 * Every deletion is recorded on the server.
 */
export async function deleteStudioUser(
  token: string,
  id: number,
  options: { transferTo?: number | null; confirmEmail?: string; reauthToken?: string | null } = {},
): Promise<{ listingsMoved: number; movedTo: string | null }> {
  const raw = await apiFetch<Raw | null>(`/api/mls/studio/users/${id}/`, {
    method: "DELETE",
    token,
    headers: options.reauthToken ? { "X-Reauth-Token": options.reauthToken } : undefined,
    body: {
      ...(options.transferTo ? { transfer_to: options.transferTo } : {}),
      ...(options.confirmEmail ? { confirm_email: options.confirmEmail } : {}),
    },
  });
  const movedTo = raw?.moved_to as Raw | null | undefined;
  return {
    listingsMoved: Number(raw?.listings_moved) || 0,
    movedTo: movedTo && typeof movedTo.name === "string" ? movedTo.name : null,
  };
}
