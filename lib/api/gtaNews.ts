/**
 * News URL helpers. Headlines themselves come from Studio-curated rows only
 * (`getNews` in homeForms) — no third-party RSS / live feeds.
 */

/** Public all-news page on this site. */
export const GTA_NEWS_MORE_HREF = "/news";

export function newsArticlePath(id: string): string {
  return `/news/${encodeURIComponent(id)}`;
}
