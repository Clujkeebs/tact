// The one address the app is configured with, for example https://www.tactmcp.com.
const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || "").trim().replace(/\/$/, "");

/**
 * Pages on the bare domain move to the www address: a session cookie set on one
 * host is not sent to the other, so a visitor who signed in on tactmcp.com would
 * land on www signed out. /mcp, /api and /.well-known stay on whichever host the
 * client used, because MCP and OAuth clients check that the discovery metadata
 * names the URL they connected to (src/lib/hosts.ts).
 */
function bareDomainRedirects() {
  let url;
  try {
    url = new URL(APP_URL);
  } catch {
    return [];
  }
  if (!url.hostname.startsWith("www.")) return [];
  const bare = url.hostname.slice(4);
  if (!bare.includes(".")) return [];
  return [
    {
      source: "/:path((?!mcp(?:/|$)|api(?:/|$)|\\.well-known(?:/|$)).*)",
      has: [{ type: "host", value: bare.replace(/\./g, "\\.") }],
      destination: `${url.origin}/:path`,
      permanent: true,
    },
  ];
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Inline the stylesheet (108 KB, 20 KB compressed): most visitors are first-time
  // visitors from links and ads, and this removes the render-blocking request.
  // It doubles the HTML, and is still right. Measured 2026-12-22 on a throttled
  // phone (150 ms, 1.6 Mbit/s): first paint 0.68 s inlined, 1.30 s linked.
  experimental: { inlineCss: true },
  serverExternalPackages: ["cheerio", "@modelcontextprotocol/sdk"],
  // `pg` loads its Workers socket (pg-cloudflare) through a `workerd` export
  // condition the tracer cannot see; without this the Freebuff Sites bundle
  // ships only its empty Node stub.
  outputFileTracingIncludes: {
    "/**": ["./node_modules/pg-cloudflare/**/*"],
  },
  async rewrites() {
    return [
      // Canonical MCP endpoint: POST /mcp (also served at /api/mcp).
      { source: "/mcp", destination: "/api/mcp" },
      // What this server is and where it answers, for MCP directories: the same file the official registry has.
      { source: "/.well-known/mcp.json", destination: "/api/mcp/about" },
      // The server card and the catalog that points to it. The two .well-known spellings are older drafts that crawlers still ask for.
      { source: "/mcp/server-card", destination: "/api/mcp/card" },
      { source: "/.well-known/mcp/server-card.json", destination: "/api/mcp/card" },
      { source: "/.well-known/mcp/server-card", destination: "/api/mcp/card" },
      { source: "/.well-known/ai-catalog.json", destination: "/api/mcp/catalog" },
      // OAuth discovery for MCP clients (RFC 9728 and RFC 8414).
      { source: "/.well-known/oauth-protected-resource", destination: "/api/oauth/metadata/resource" },
      { source: "/.well-known/oauth-protected-resource/:path*", destination: "/api/oauth/metadata/resource/:path*" },
      { source: "/.well-known/oauth-authorization-server", destination: "/api/oauth/metadata/server" },
      { source: "/.well-known/oauth-authorization-server/:path*", destination: "/api/oauth/metadata/server/:path*" },
    ];
  },
  async redirects() {
    return [
      ...bareDomainRedirects(),
      // The social card is a static file now (npm run og); keep shared links working.
      { source: "/opengraph-image", destination: "/opengraph-image.png", permanent: true },
      // The page was renamed: Tact coaches a logo, it does not make one.
      { source: "/logo-maker", destination: "/logo-coach", permanent: true },
      // Sign-up and sign-in are one page.
      { source: "/signup", destination: "/login", permanent: true },
      { source: "/register", destination: "/login", permanent: true },
      // Older iPhones and iPads ask for the home screen icon at this address, whatever the page says.
      { source: "/apple-touch-icon.png", destination: "/apple-icon.png", permanent: true },
      { source: "/apple-touch-icon-precomposed.png", destination: "/apple-icon.png", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        // Self-hosted, stable filenames: cache them for a year.
        source: "/fonts/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        // Apply to every response, including the authenticated dashboard and
        // login page.
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
      // Only documents with an explicit speech input can request their own
      // microphone: the home page (the Speak button in the hero) and these
      // three pages. Camera, geolocation and third-party frames stay blocked.
      ...["/", "/:page(go|redesign|prompts)"].map((source) => ({
        source,
        headers: [{ key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" }],
      })),
      {
        // Clickjacking: nothing may frame the site, except the template
        // previews below. frame-ancestors is the modern control; the
        // X-Frame-Options fallback covers older browsers.
        source: "/:path((?!templates/[^/]+/html$).*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
          },
        ],
      },
      {
        // Template previews are framed by the library on the same origin and
        // run no script at all.
        source: "/templates/:slug/html",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'self'; script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
