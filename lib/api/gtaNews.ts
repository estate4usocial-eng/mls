/**
 * Free GTA / Ontario real-estate headlines for the homepage Daily News strip.
 *
 * Sources (server-side only): Bing News RSS (publisher URL + article thumbnails),
 * Storeys, and Google News. Card photos come from the article itself — RSS media,
 * Bing thumbnails, or the publisher Open Graph image — never stock placeholders.
 */

import type { HomeNewsArticle } from "@/lib/api/homeForms";

const GOOGLE_FEEDS = [
  "https://news.google.com/rss/search?q=%22Greater%20Toronto%22%20(%22real%20estate%22%20OR%20housing%20OR%20condo%20OR%20%22home%20sales%22%20OR%20%22home%20prices%22)%20when%3A14d&hl=en-CA&gl=CA&ceid=CA:en",
  "https://news.google.com/rss/search?q=(Toronto%20OR%20GTA%20OR%20Ontario)%20(%22real%20estate%22%20OR%20housing%20OR%20TRREB%20OR%20CMHC%20OR%20%22home%20prices%22%20OR%20%22mortgage%20rate%22)%20when%3A14d&hl=en-CA&gl=CA&ceid=CA:en",
] as const;

const STOREYS = "https://storeys.com/feed/";
/** Bing News RSS — keep queries simple; `OR` / quoted operators often return empty channels. */
const BING_FEEDS = [
  "https://www.bing.com/news/search?q=Toronto+real+estate&format=rss&mkt=en-CA",
  "https://www.bing.com/news/search?q=GTA+housing+market&format=rss&mkt=en-CA",
  "https://www.bing.com/news/search?q=TRREB+home+sales&format=rss&mkt=en-CA",
] as const;

const REAL_ESTATE_TOPIC =
  /\b(real\s*estate|housing(\s+market)?|home\s*sales?|home\s*prices?|house\s*prices?|condo(minium)?s?|townhouse|detached|semi[\s-]?detached|mls®?|trreb|cmhc|mortgage(\s+rates?)?|listing(s)?|resale|pre[\s-]?construction|assignment(s)?|landlord|tenant|rental\s+(market|housing|tower|stock|units?)|purpose[\s-]?built\s+rental|property\s+(market|values?|taxes?)|zoning|affordable\s+housing|housing\s+(now|starts|supply)|downsizer|buyer(s)?|seller(s)?|power[\s-]?of[\s-]?sale)\b/i;

const GTA_GEO =
  /\b(toronto|gta|greater\s+toronto|mississauga|vaughan|markham|oakville|brampton|hamilton|burlington|milton|richmond\s+hill|newmarket|ajax|pickering|whitby|oshawa|ontario|trreb)\b/i;

const OFF_TOPIC =
  /\b(sports?|hockey|nba|mlb|nfl|soccer|crime|murder|shooting|election|politics|celebrity|movie|music|recipe|weather\s+alert|lottery)\b/i;

/** Browser-like UA — publisher pages and Bing RSS often empty-bot custom agents. */
const BOT_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

/** Public all-news page on this site. */
export const GTA_NEWS_MORE_HREF = "/news";

export function newsArticlePath(id: string): string {
  return `/news/${encodeURIComponent(id)}`;
}

function decodeXml(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .trim();
}

function tagText(block: string, tag: string): string {
  const inner = rawTagInner(block, tag);
  if (!inner) return "";
  return inner.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

/** Decoded tag body with HTML kept (for article summaries with paragraphs). */
function rawTagInner(block: string, tag: string): string {
  const match =
    block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i")) ||
    block.match(new RegExp(`<${tag}[^>]*/>`, "i"));
  if (!match?.[1]) return "";
  return decodeXml(match[1]).trim();
}

function sourceName(block: string, fallback: string): string {
  const named =
    tagText(block, "News:Source") ||
    tagText(block, "source") ||
    tagText(block, "dc:creator");
  if (named) return named;
  const title = tagText(block, "title");
  const dash = title.lastIndexOf(" - ");
  if (dash > 0 && dash < title.length - 3) return title.slice(dash + 3).trim();
  return fallback;
}

function cleanTitle(title: string, source: string): string {
  if (source && title.endsWith(` - ${source}`)) {
    return title.slice(0, -(source.length + 3)).trim();
  }
  return title;
}

function isUsableImageUrl(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) return false;
  if (/\.svg(\?|$)/i.test(url)) return false;
  if (/pixel|spacer|1x1|tracking|favicon|logo[-_]?small|rsslogo/i.test(url)) return false;
  if (/gstatic\.com\/gnews\/logo/i.test(url)) return false;
  return true;
}

function preferHttps(url: string): string {
  return url.replace(/^http:\/\//i, "https://");
}

/** Pull a featured image from RSS media / Bing News:Image / description HTML. */
function extractImage(block: string): string {
  const decoded = decodeXml(block);
  const candidates = [
    tagText(block, "News:Image"),
    decoded.match(/<media:(?:content|thumbnail)\b[^>]*\burl=["']([^"']+)["']/i)?.[1],
    decoded.match(/<media:(?:content|thumbnail)\b[^>]*\burl=([^\s>]+)/i)?.[1],
    decoded.match(/<enclosure\b[^>]*\btype=["']image\/[^"']*["'][^>]*\burl=["']([^"']+)["']/i)?.[1],
    decoded.match(/<enclosure\b[^>]*\burl=["']([^"']+)["'][^>]*\btype=["']image\//i)?.[1],
    decoded.match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1],
    decoded.match(/<img\b[^>]*\bdata-src=["']([^"']+)["']/i)?.[1],
  ];
  for (const raw of candidates) {
    if (!raw) continue;
    const url = preferHttps(decodeXml(raw).replace(/^["']|["']$/g, "").trim());
    if (isUsableImageUrl(url)) return url;
  }
  return "";
}

/** Bing wraps the publisher URL inside an apiclick redirect. */
function resolveArticleUrl(rawLink: string): string {
  const link = decodeXml(rawLink).trim();
  if (!/^https?:\/\//i.test(link)) return "";
  try {
    const parsed = new URL(link);
    if (parsed.hostname.includes("bing.com") && parsed.pathname.includes("/news/apiclick")) {
      const target = parsed.searchParams.get("url");
      if (target && /^https?:\/\//i.test(target)) return target;
    }
  } catch {
    /* keep original */
  }
  return link;
}

function parseItems(xml: string, fallbackSource: string): HomeNewsArticle[] {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [];
  const articles: HomeNewsArticle[] = [];
  for (const block of blocks) {
    const rawTitle = tagText(block, "title");
    const url = resolveArticleUrl(tagText(block, "link") || tagText(block, "guid"));
    if (!rawTitle || !url) continue;
    const source = sourceName(block, fallbackSource);
    const title = cleanTitle(rawTitle, source);
    const published = tagText(block, "pubDate") || tagText(block, "published") || null;
    // Prefer full HTML body (WordPress content:encoded) so article pages can keep paragraphs.
    const summary =
      rawTagInner(block, "content:encoded") ||
      rawTagInner(block, "description") ||
      tagText(block, "description");
    const publishedAt = published ? new Date(published) : null;
    const image = extractImage(block);
    const hash = Math.abs(hashString(url)) || articles.length + 1;
    articles.push({
      id: `r-${hash.toString(36)}`,
      title,
      url,
      summary,
      image_url: image,
      tag: "GTA",
      source,
      published_at: publishedAt && !Number.isNaN(publishedAt.getTime()) ? publishedAt.toISOString() : null,
      origin: "rss",
    });
  }
  return articles;
}

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return hash;
}

async function fetchFeed(
  url: string,
  fallbackSource: string,
  timeoutMs = 8_000,
): Promise<HomeNewsArticle[]> {
  try {
    const response = await fetch(url, {
      headers: {
        Accept: "application/rss+xml, application/xml, text/xml, */*",
        "User-Agent": BOT_UA,
      },
      next: { revalidate: 900 },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return [];
    const xml = await response.text();
    if (!xml.includes("<item")) return [];
    return parseItems(xml, fallbackSource);
  } catch {
    return [];
  }
}

function plainText(value: string): string {
  return value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function isRealEstateNews(article: HomeNewsArticle): boolean {
  const title = plainText(article.title);
  const summary = plainText(article.summary).slice(0, 400);
  const hay = `${title} ${summary} ${article.source}`;
  if (OFF_TOPIC.test(title) && !REAL_ESTATE_TOPIC.test(title)) return false;
  if (REAL_ESTATE_TOPIC.test(title)) return true;
  if (REAL_ESTATE_TOPIC.test(hay) && GTA_GEO.test(hay)) return true;
  return false;
}

function scoreArticle(article: HomeNewsArticle): number {
  const title = plainText(article.title);
  const hay = `${title} ${plainText(article.summary).slice(0, 400)} ${article.source}`;
  let score = 0;
  if (REAL_ESTATE_TOPIC.test(title)) score += 8;
  else if (REAL_ESTATE_TOPIC.test(hay)) score += 4;
  if (GTA_GEO.test(title)) score += 5;
  else if (GTA_GEO.test(hay)) score += 2;
  if (/\b(trreb|mls®?|home\s*sales?|home\s*prices?|housing\s+market|real\s*estate)\b/i.test(title)) {
    score += 3;
  }
  if (article.image_url) score += 2;
  if (article.published_at) {
    const ageHours = (Date.now() - new Date(article.published_at).getTime()) / 3_600_000;
    if (ageHours < 24) score += 3;
    else if (ageHours < 72) score += 2;
    else if (ageHours < 168) score += 1;
  }
  return score;
}

function absoluteUrl(raw: string, base: string): string {
  try {
    return new URL(raw, base).href;
  } catch {
    return "";
  }
}

function metaContent(html: string, key: string): string {
  const patterns = [
    new RegExp(
      `<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']+)["']`,
      "i",
    ),
    new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${key}["']`,
      "i",
    ),
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern)?.[1]?.trim();
    if (match) return match;
  }
  return "";
}

function isGoogleNewsUrl(url: string): boolean {
  try {
    return new URL(url).hostname.includes("news.google.");
  } catch {
    return false;
  }
}

/**
 * Read the publisher page for og:image / twitter:image.
 * Skips Google News interstitial URLs (they never expose the article photo).
 */
async function fetchPublisherImage(articleUrl: string): Promise<string> {
  if (isGoogleNewsUrl(articleUrl)) return "";
  try {
    const response = await fetch(articleUrl, {
      headers: {
        Accept: "text/html,application/xhtml+xml",
        "User-Agent": BOT_UA,
      },
      redirect: "follow",
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(4_500),
    });
    if (!response.ok) return "";
    const finalUrl = response.url || articleUrl;
    const html = (await response.text()).slice(0, 100_000);
    const raw =
      metaContent(html, "og:image") ||
      metaContent(html, "og:image:secure_url") ||
      metaContent(html, "twitter:image") ||
      metaContent(html, "twitter:image:src");
    if (!raw) return "";
    const url = preferHttps(absoluteUrl(decodeXml(raw), finalUrl));
    return isUsableImageUrl(url) ? url : "";
  } catch {
    return "";
  }
}

async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index]!);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => run()));
  return results;
}

/** Fill missing images from each article's own Open Graph photo. */
async function withPublisherImages(articles: HomeNewsArticle[]): Promise<HomeNewsArticle[]> {
  return mapPool(articles, 6, async (article) => {
    if (article.image_url) return article;
    const image_url = await fetchPublisherImage(article.url);
    return image_url ? { ...article, image_url } : article;
  });
}

/** Latest GTA / Ontario real-estate headlines from free RSS (no API key). */
export async function getGtaRealEstateNews(limit = 4): Promise<HomeNewsArticle[]> {
  const batches = await Promise.all([
    ...BING_FEEDS.map((feed) => fetchFeed(feed, "Bing News")),
    fetchFeed(STOREYS, "Storeys"),
    ...GOOGLE_FEEDS.map((feed) => fetchFeed(feed, "Google News")),
  ]);

  const seen = new Set<string>();
  const merged: HomeNewsArticle[] = [];
  for (const batch of batches) {
    for (const article of batch) {
      if (!isRealEstateNews(article)) continue;
      const key = article.url.split("&")[0].toLowerCase();
      const titleKey = article.title.toLowerCase();
      if (seen.has(key) || seen.has(titleKey)) continue;
      seen.add(key);
      seen.add(titleKey);
      merged.push(article);
    }
  }

  const ranked = merged
    .map((article) => ({ article, score: scoreArticle(article) }))
    .filter(({ score }) => score >= 8)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const aTime = a.article.published_at ? new Date(a.article.published_at).getTime() : 0;
      const bTime = b.article.published_at ? new Date(b.article.published_at).getTime() : 0;
      return bTime - aTime;
    });

  // Enrich a wide pool, then keep only stories that have a real article photo.
  const poolSize = Math.min(Math.max(limit * 6, 24), 48);
  const enriched = await withPublisherImages(ranked.slice(0, poolSize).map((row) => row.article));
  const scoreById = new Map(ranked.map((row) => [row.article.id, row.score]));

  const withPhotos = enriched
    .filter((article) => Boolean(article.image_url))
    .sort((a, b) => (scoreById.get(b.id) ?? 0) - (scoreById.get(a.id) ?? 0));

  return withPhotos.slice(0, Math.max(1, Math.min(limit, 48)));
}
