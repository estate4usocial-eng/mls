/** Times are shown in the brokerage's local time, not the server's (UTC). */
export const STUDIO_TIME_ZONE = "America/Toronto";

const dateTime = new Intl.DateTimeFormat("en-CA", {
  timeZone: STUDIO_TIME_ZONE,
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});
const dateOnly = new Intl.DateTimeFormat("en-CA", {
  timeZone: STUDIO_TIME_ZONE,
  month: "short",
  day: "numeric",
  year: "numeric",
});

function parse(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateTime(value: string | null | undefined, empty = "—"): string {
  const date = parse(value);
  return date ? dateTime.format(date) : empty;
}

export function formatDay(value: string | null | undefined, empty = "—"): string {
  const date = parse(value);
  return date ? dateOnly.format(date) : empty;
}

/** "just now", "5 min ago", "3 h ago", "2 days ago", then the date. */
export function timeAgo(value: string | null | undefined, now: Date = new Date(), empty = "Never"): string {
  const date = parse(value);
  if (!date) return empty;
  const seconds = Math.max(0, Math.round((now.getTime() - date.getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  return dateOnly.format(date);
}

/** How recently someone was active, as a status tone for a dot or badge. */
export function recencyTone(value: string | null | undefined, now: Date = new Date()): "hot" | "warm" | "cold" | "none" {
  const date = parse(value);
  if (!date) return "none";
  const days = (now.getTime() - date.getTime()) / 86_400_000;
  if (days <= 1) return "hot";
  if (days <= 7) return "warm";
  return "cold";
}

export function initials(name: string): string {
  const parts = name.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase();
}
