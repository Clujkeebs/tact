import { defineCloudflareConfig } from "@opennextjs/cloudflare";

/**
 * Freebuff Sites (Cloudflare Workers) build. Freebuff merges this with its own
 * managed cache settings.
 *
 * Webpack, not Turbopack: Next 16.5's Turbopack writes client-reference
 * manifests as JavaScript, which OpenNext 1.20 inlines incorrectly and every
 * page then fails at runtime. Vercel builds keep using `next build`.
 */
const config = { ...defineCloudflareConfig(), buildCommand: "npx next build --webpack" };
export default config;
