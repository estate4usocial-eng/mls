import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * Server-side fetch behind /api/documents/view, the read-only document
 * viewer's source.
 *
 * Only PDFs and images are passed on, decided by the file's first bytes rather
 * than its headers, so it can't be used to fetch pages or other content.
 * Addresses on private networks are refused (checked again after each
 * redirect), only default ports are allowed, and files are capped at MAX_BYTES.
 */

export const MAX_DOCUMENT_BYTES = 40 * 1024 * 1024;
const MAX_REDIRECTS = 4;
const TIMEOUT_MS = 25_000;

export type DocumentFetchResult =
  | { ok: true; bytes: Uint8Array; type: string }
  | { ok: false; status: number; error: string };

type Lookup = (host: string) => Promise<Array<{ address: string }>>;

export interface FetchDocumentOptions {
  /** Origins trusted even on a private address (our own API in development). */
  trustedOrigins?: Iterable<string>;
  lookup?: Lookup;
  fetch?: typeof fetch;
  maxBytes?: number;
}

const defaultLookup: Lookup = (host) => dnsLookup(host, { all: true });

export function isPrivateAddress(address: string): boolean {
  if (isIP(address) === 4) {
    const [a, b] = address.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224
    );
  }
  const lower = address.toLowerCase();
  if (lower.startsWith("::ffff:")) return isPrivateAddress(lower.slice(7));
  return (
    lower === "::" ||
    lower === "::1" ||
    lower.startsWith("fc") ||
    lower.startsWith("fd") ||
    lower.startsWith("fe80") ||
    lower.startsWith("ff")
  );
}

/** PDF or image, from the first bytes; null for anything else. */
export function sniffDocumentType(bytes: Uint8Array): string | null {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  if (ascii(0, 1024).includes("%PDF-")) return "application/pdf";
  if (bytes[0] === 0x89 && ascii(1, 4) === "PNG") return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (ascii(0, 4) === "GIF8") return "image/gif";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

async function isAllowed(url: URL, trusted: Set<string>, lookup: Lookup): Promise<boolean> {
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  if (url.username || url.password) return false;
  if (trusted.has(url.origin)) return true;
  if (url.port && url.port !== "80" && url.port !== "443") return false;
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal") || host.endsWith(".local")) {
    return false;
  }
  try {
    const addresses = isIP(host) ? [{ address: host }] : await lookup(host);
    return addresses.length > 0 && addresses.every(({ address }) => !isPrivateAddress(address));
  } catch {
    return false;
  }
}

async function readCapped(body: ReadableStream<Uint8Array>, maxBytes: number): Promise<Uint8Array | null> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export async function fetchViewableDocument(src: string, options: FetchDocumentOptions = {}): Promise<DocumentFetchResult> {
  const trusted = new Set(options.trustedOrigins ?? []);
  const lookup = options.lookup ?? defaultLookup;
  const doFetch = options.fetch ?? fetch;
  const maxBytes = options.maxBytes ?? MAX_DOCUMENT_BYTES;

  let url: URL;
  try {
    url = new URL(src);
  } catch {
    return { ok: false, status: 400, error: "Invalid document address." };
  }

  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let upstream: Response | null = null;
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      if (!(await isAllowed(url, trusted, lookup))) {
        return { ok: false, status: 403, error: "This document can't be shown." };
      }
      const response = await doFetch(url, { redirect: "manual", signal, cache: "no-store" });
      const location = response.headers.get("location");
      if (response.status >= 300 && response.status < 400 && location) {
        url = new URL(location, url);
        continue;
      }
      upstream = response;
      break;
    }
  } catch {
    return { ok: false, status: 502, error: "The document could not be loaded." };
  }
  if (!upstream) return { ok: false, status: 502, error: "The document could not be loaded." };
  if (!upstream.ok || !upstream.body) {
    // An expired link (the API's signed document URLs last minutes) reads as 410.
    const gone = upstream.status === 403 || upstream.status === 404 || upstream.status === 410;
    return { ok: false, status: gone ? 410 : 502, error: "The document could not be loaded." };
  }

  const bytes = await readCapped(upstream.body, maxBytes).catch(() => undefined);
  if (bytes === undefined) return { ok: false, status: 502, error: "The document could not be loaded." };
  if (bytes === null) return { ok: false, status: 413, error: "The document is too large to show." };
  const type = sniffDocumentType(bytes);
  if (!type) return { ok: false, status: 415, error: "This file type can't be shown." };
  return { ok: true, bytes, type };
}
