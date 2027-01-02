/**
 * The site address the visitor used. In the Docker image `request.url` holds
 * the address the server listens on (https://0.0.0.0:8080), which no browser
 * can open, so the Host header decides.
 */
export function visitorOrigin(request: Request): string {
  const fallback = new URL(request.url);
  const host = request.headers.get("host");
  if (!host) return fallback.origin;
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0].trim();
  const protocol = forwarded === "http" || forwarded === "https" ? `${forwarded}:` : fallback.protocol;
  try {
    return new URL(`${protocol}//${host}`).origin;
  } catch {
    return fallback.origin;
  }
}
