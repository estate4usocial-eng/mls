/**
 * The address the read-only viewer loads a document from.
 *
 * Paths on this site (e.g. /api/resources/<slug>/file) are used as they are;
 * any other address goes through /api/documents/view, which fetches it on the
 * server and passes on only PDFs and images.
 */
export function documentViewUrl(url: string): string {
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  return `/api/documents/view?src=${encodeURIComponent(url)}`;
}

/** True for a link to a PDF file (by its path, ignoring ?query and #hash). */
export function isPdfHref(href: string): boolean {
  try {
    return /\.pdf$/i.test(new URL(href, "https://x.invalid").pathname);
  } catch {
    return false;
  }
}
