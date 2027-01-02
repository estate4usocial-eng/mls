import type { NextConfig } from "next";

/**
 * Browser protections, sent with every response. Framing is allowed from our
 * own site only, because Studio previews drafts in a frame.
 */
const SECURITY_HEADERS = [
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), usb=(), payment=(), geolocation=(self)" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      // These headers replace the ones a route sets itself, and the last match
      // wins: outside documents keep their stricter, sandboxed policy.
      {
        source: "/api/documents/view",
        headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; sandbox" }],
      },
    ];
  },
  // Cloud Run runs the app from a Docker image; standalone output copies only
  // the files the server needs into .next/standalone (see Dockerfile).
  output: "standalone",
  // Phone / LAN testing hits the machine by IP; without this, Next blocks
  // /_next/* for that host and the client map UI can fail to hydrate.
  allowedDevOrigins: ["192.168.31.66", "127.0.0.1", "localhost"],
  // The repo sits inside a parent folder that has its own package-lock.json;
  // pin the workspace root so Turbopack does not walk up and warn.
  turbopack: {
    root: __dirname,
  },
  images: {
    // Listing photos come from the MLS feed (ddfcdn) and Cloudinary uploads.
    // Pin explicit MLS hosts — Next 16 is stricter about hostname wildcards,
    // and a missed pattern made every gallery tile fall back to the placeholder.
    remotePatterns: [
      { protocol: "https", hostname: "res.cloudinary.com", pathname: "/**" },
      { protocol: "https", hostname: "ddfcdn.realtor.ca", pathname: "/**" },
      { protocol: "https", hostname: "*.realtor.ca", pathname: "/**" },
      { protocol: "https", hostname: "realtor.ca", pathname: "/**" },
      // TRREB / AMPRE delivery CDN (explicit host — Next is strict about wildcards).
      { protocol: "https", hostname: "trreb-image.ampre.ca", pathname: "/**" },
      { protocol: "https", hostname: "*.ampre.ca", pathname: "/**" },
      { protocol: "https", hostname: "ampre.ca", pathname: "/**" },
      { protocol: "https", hostname: "*.crea.ca", pathname: "/**" },
      { protocol: "https", hostname: "images.unsplash.com", pathname: "/**" },
      // Pre-con renderings imported from the brokerage WordPress site.
      { protocol: "https", hostname: "estate-4u.com", pathname: "/**" },
      { protocol: "https", hostname: "*.estate-4u.com", pathname: "/**" },
    ],
  },
  redirects() {
    return [
      // The mls-v2 frontend's listing URLs. The backend's daily newsletter
      // still builds them, and old emails and search results point at them;
      // without these they 404 on this site.
      { source: "/listing/rental/:key", destination: "/property/:key", permanent: true },
      { source: "/listing/:key", destination: "/property/:key", permanent: true },
      // Pre-con and assignment details moved under /property/ like every other
      // listing; the detail page then 308s to its canonical slug.
      { source: "/preconstruction/:id(\\d+.*)", destination: "/property/precon-:id", permanent: true },
      { source: "/assignments/:id(\\d+.*)", destination: "/property/assignment-:id", permanent: true },
      // The pre-con and assignment index pages were removed: Homes with the
      // matching Transaction type is the one place to browse them.
      { source: "/preconstruction", destination: "/pre-construction?transaction_type=precon", permanent: true },
      { source: "/preconstruction/map", destination: "/map-search?transaction_type=precon", permanent: true },
      // /assignments is the Assignments page itself (app/(site)/assignments).
      // Brokerage listings became Sponsored listings (Studio → Sponsored listings).
      { source: "/brokerage-listings", destination: "/sponsored-listings", permanent: true },
      // The team's own (non-MLS®) brokerage listings were retired.
      { source: "/estate-listing/:id", destination: "/sponsored-listings", permanent: true },
      // The About page was removed; old links land on the homepage.
      { source: "/about", destination: "/", permanent: true },
      // Blog posts moved under /studio/posts when /studio became the admin Overview.
      { source: "/studio/new", destination: "/studio/posts/new", permanent: false },
    ];
  },
};

export default nextConfig;
