/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Inline the (Tailwind, ~50 KB) stylesheet: most visitors are first-time
  // visitors from links and ads, and this removes the render-blocking request.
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
      // OAuth discovery for MCP clients (RFC 9728 and RFC 8414).
      { source: "/.well-known/oauth-protected-resource", destination: "/api/oauth/metadata/resource" },
      { source: "/.well-known/oauth-protected-resource/:path*", destination: "/api/oauth/metadata/resource/:path*" },
      { source: "/.well-known/oauth-authorization-server", destination: "/api/oauth/metadata/server" },
      { source: "/.well-known/oauth-authorization-server/:path*", destination: "/api/oauth/metadata/server/:path*" },
    ];
  },
  async redirects() {
    return [
      // The social card is a static file now (npm run og); keep shared links working.
      { source: "/opengraph-image", destination: "/opengraph-image.png", permanent: true },
      // The page was renamed: Tact coaches a logo, it does not make one.
      { source: "/logo-maker", destination: "/logo-coach", permanent: true },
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
