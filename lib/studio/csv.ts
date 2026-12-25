/**
 * CSV downloads in the Studio (exports need `<m>.export` plus step-up
 * re-auth). The file is fetched, not linked, so the re-auth retry and error
 * messages work; these helpers name the saved file.
 */

/** Characters no file system accepts in a name, plus control characters. */
const UNSAFE = /[\u0000-\u001f\u007f<>:"/\\|?*]+/g;

/** A safe file name: no path parts or reserved characters, at most 120 characters, `.csv` kept. */
export function safeFilename(name: string, fallback: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const cleaned = base.replace(UNSAFE, "-").replace(/\s+/g, " ").replace(/^[\s.-]+|[\s.]+$/g, "").slice(0, 120);
  return cleaned || fallback;
}

/**
 * The file name from a `Content-Disposition` header: RFC 5987
 * `filename*=UTF-8''…` wins over `filename="…"` and bare `filename=…`.
 * Falls back to `fallback` when the header names no usable file.
 */
export function filenameFromDisposition(header: string | null | undefined, fallback: string): string {
  const value = header ?? "";
  const extended = /filename\*\s*=\s*([^']*)'[^']*'([^;]+)/i.exec(value);
  if (extended) {
    try {
      const decoded = decodeURIComponent(extended[2].trim().replace(/^"|"$/g, ""));
      const name = safeFilename(decoded, "");
      if (name) return name;
    } catch {
      // A malformed escape: try the plain form below.
    }
  }
  const quoted = /filename\s*=\s*"((?:[^"\\]|\\.)*)"/i.exec(value);
  if (quoted) {
    const name = safeFilename(quoted[1].replace(/\\(.)/g, "$1"), "");
    if (name) return name;
  }
  const bare = /filename\s*=\s*([^;\s]+)/i.exec(value);
  if (bare) {
    const name = safeFilename(bare[1], "");
    if (name) return name;
  }
  return fallback;
}

/** `homeatlas-enquiries-2026-12-24.csv`: the name used when the server sends none. Local date. */
export function csvFallbackName(subject: string, now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const slug = subject
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `homeatlas-${slug || "export"}-${day}.csv`;
}
