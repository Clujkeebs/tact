/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ["cheerio", "@modelcontextprotocol/sdk"],
  async rewrites() {
    return [
      // Canonical MCP endpoint: POST /mcp (also served at /api/mcp).
      { source: "/mcp", destination: "/api/mcp" },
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
        // login page. frame-ancestors is the modern clickjacking control; the
        // X-Frame-Options fallback covers older browsers.
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
          },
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
    ];
  },
};

export default nextConfig;
