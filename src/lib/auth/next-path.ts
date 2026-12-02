/**
 * Sanitize a post-login redirect target.
 *
 * Only a same-site absolute path is allowed. Protocol-relative URLs
 * (`//evil.com`) and backslash variants (`/\evil.com`, which browsers normalise
 * to `//evil.com`) are rejected, as are control characters that some parsers
 * strip. Anything else falls back to the dashboard.
 */
export function safeNextPath(raw: unknown, fallback = "/dashboard"): string {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 2048) return fallback;
  if (!raw.startsWith("/")) return fallback;
  if (raw.startsWith("//") || raw.startsWith("/\\")) return fallback;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(raw)) return fallback;
  return raw;
}
