/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    serverComponentsExternalPackages: ["cheerio", "@modelcontextprotocol/sdk"],
  },
  async rewrites() {
    return [
      // Canonical MCP endpoint: POST /mcp (also served at /api/mcp).
      { source: "/mcp", destination: "/api/mcp" },
    ];
  },
  async headers() {
    return [
      {
        source: "/api/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
};

export default nextConfig;
