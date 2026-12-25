import { proxyStudioRequest, type ProxyContext } from "@/app/api/studio/_proxy";

/**
 * Same-origin proxy for the backend's RBAC API: `/api/studio/access/<path>` →
 * `<backend>/api/access/<path>/`, for the Security section (roles, staff,
 * suspensions, audit log, overview, MFA, re-auth).
 *
 * `proxyStudioRequest` (app/api/studio/_proxy.ts) requires a signed-in Studio
 * session and forwards the user's own bearer token; the backend decides every
 * fine-grained rule. Status codes and JSON bodies pass back unchanged (the
 * client acts on `mfa_required` and `reauth_required`), `X-Reauth-Token` is
 * forwarded, and CSV downloads (`audit/export.csv`) stream through with their
 * `Content-Disposition`.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const handle = (request: Request, context: ProxyContext) => proxyStudioRequest(request, context, { prefix: "/api/access" });

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const DELETE = handle;
