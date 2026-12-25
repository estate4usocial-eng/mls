import { NextResponse } from "next/server";
import { guard, isGuardFailure } from "@/app/api/studio/_guard";
import { API_BASE_URL } from "@/lib/api/client";

/**
 * The same-origin catch-all proxy behind `/api/studio/access/*`: forwards to
 * one backend prefix with the signed-in user's own bearer token.
 *
 * Authentication: `guard()` requires a signed-in Studio session (a user with
 * at least one Studio permission who is not suspended), refreshing an expired
 * access token on the way. It deliberately does NOT use the old staff-only
 * guard: the backend decides every fine-grained rule (module permissions,
 * Owner-only actions) itself.
 *
 * Status codes and JSON bodies pass back unchanged, so the browser sees the
 * backend's `{"detail": "...", "code": "..."}` errors as-is, including the
 * Phase 2 `mfa_required` and `reauth_required` refusals the client acts on.
 * The step-up `X-Reauth-Token` header is forwarded for sensitive actions.
 *
 * CSV downloads (`export.csv`) are streamed, not buffered, with the backend's
 * `Content-Disposition` passed on, so a large export never sits in memory here.
 */

/**
 * Request headers worth forwarding. The audit log reads the client IP and UA;
 * `x-reauth-token` carries the step-up confirmation for sensitive actions.
 */
const FORWARD_HEADERS = ["accept", "content-type", "x-forwarded-for", "user-agent", "accept-language", "x-reauth-token"];

/** A path segment we will put in a backend URL: no traversal, no empty parts. */
const SEGMENT = /^[A-Za-z0-9_-]{1,80}$/;

/** File-like endpoints allowed as the last segment (dots are refused everywhere else). */
const FILE_SEGMENTS: ReadonlySet<string> = new Set(["export.csv"]);

/** Time to wait for the backend's response headers. A stream may take longer once it starts. */
const TIMEOUT_MS = 20_000;

/**
 * Upstream response headers a download needs. Not Content-Length: fetch may
 * have decompressed the body, so the upstream length can be wrong here.
 */
const DOWNLOAD_HEADERS = ["content-disposition"];

export type ProxyContext = { params: Promise<{ path?: string[] }> };

function bodyless(status: number) {
  return status === 204 || status === 205 || status === 304;
}

/** True when every segment is safe; a file segment (export.csv) only as the last one. */
export function validProxyPath(path: readonly string[]): boolean {
  return path.every((segment, index) =>
    SEGMENT.test(segment) || (index === path.length - 1 && FILE_SEGMENTS.has(segment)),
  );
}

/** A response worth streaming rather than buffering: CSV, or anything sent as an attachment. */
function isDownload(response: Response): boolean {
  const type = (response.headers.get("content-type") ?? "").toLowerCase();
  const disposition = (response.headers.get("content-disposition") ?? "").toLowerCase();
  return type.startsWith("text/csv") || disposition.startsWith("attachment");
}

/** Forwards `request` to `<backend><prefix>/<path>/`. */
export async function proxyStudioRequest(
  request: Request,
  context: ProxyContext,
  { prefix }: { prefix: string },
): Promise<Response> {
  const session = await guard();
  if (isGuardFailure(session)) return session;

  const { path = [] } = await context.params;
  if (path.length === 0 || !validProxyPath(path)) {
    return NextResponse.json({ detail: "Not found." }, { status: 404 });
  }

  const search = new URL(request.url).search;
  const joined = path.join("/");
  const isFile = path.length > 0 && FILE_SEGMENTS.has(path[path.length - 1]);
  // DRF routes end in a slash; always send one so the backend never redirects.
  const slashed = `${API_BASE_URL}${prefix}/${joined}/${search}`;

  const headers = new Headers();
  for (const name of FORWARD_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  if (!headers.has("accept")) headers.set("Accept", isFile ? "text/csv, application/json" : "application/json");
  headers.set("Authorization", `Bearer ${session.token}`);

  const method = request.method.toUpperCase();
  let body: ArrayBuffer | undefined;
  if (method !== "GET" && method !== "HEAD") {
    const buffer = await request.arrayBuffer();
    if (buffer.byteLength > 0) body = buffer;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const send = (url: string) =>
    fetch(url, { method, headers, body, cache: "no-store", redirect: "manual", signal: controller.signal });

  try {
    let response = await send(slashed);
    // A file endpoint may be routed without the trailing slash (`export.csv`):
    // a 404 or a slash redirect means try the bare name once.
    if (isFile && (response.status === 404 || (response.status >= 300 && response.status < 400))) {
      await response.body?.cancel().catch(() => undefined);
      response = await send(`${API_BASE_URL}${prefix}/${joined}${search}`);
    }

    const outHeaders = new Headers({ "Cache-Control": "private, no-store" });
    outHeaders.set("Content-Type", response.headers.get("content-type") || "application/json");

    if (bodyless(response.status)) {
      return new NextResponse(null, { status: response.status, headers: outHeaders });
    }

    if (response.ok && response.body && isDownload(response)) {
      // Headers are in; the stream itself may run longer than the timeout.
      clearTimeout(timer);
      for (const name of DOWNLOAD_HEADERS) {
        const value = response.headers.get(name);
        if (value) outHeaders.set(name, value);
      }
      if (!outHeaders.has("content-disposition")) {
        outHeaders.set("Content-Disposition", `attachment; filename="${joined.replace(/[^A-Za-z0-9._-]+/g, "-") || "export.csv"}"`);
      }
      return new Response(response.body, { status: response.status, headers: outHeaders });
    }

    // Buffered so a stale upstream Content-Length never reaches the browser.
    const payload = await response.arrayBuffer();
    return new NextResponse(payload, { status: response.status, headers: outHeaders });
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    return NextResponse.json(
      {
        detail: aborted
          ? "The server took too long to respond. Please try again."
          : "Can't reach the server. Check your connection and try again.",
      },
      { status: aborted ? 504 : 502 },
    );
  } finally {
    clearTimeout(timer);
  }
}
