import { appUrl } from "./env";

/**
 * The site's other name: www.example.com and example.com are the same site.
 * Null when there is no such pair (localhost, an IP address, a name without a dot).
 */
export function siblingHost(host: string): string | null {
  const name = host.toLowerCase();
  if (/^[\d.]+(:\d+)?$/.test(name) || name.startsWith("[")) return null;
  if (name.startsWith("www.")) {
    const bare = name.slice(4);
    return bare.includes(".") ? bare : null;
  }
  return name.includes(".") ? `www.${name}` : null;
}

function requestHost(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwarded || request.headers.get("host")?.trim();
  return host ? host.toLowerCase() : null;
}

/**
 * The origin a client reached, when it is one of this app's own names; otherwise
 * the configured app URL.
 *
 * The app is configured with one address (www), but /mcp also answers on the bare
 * domain, and an MCP client checks that the protected-resource metadata names the
 * URL it connected to (RFC 9728, section 3.3). Only the configured host and its
 * www/bare sibling are accepted, so a forged Host header cannot point the metadata
 * anywhere else.
 */
export function requestOrigin(request: Request): string {
  const configured = new URL(appUrl());
  const host = requestHost(request);
  if (!host) return configured.origin;
  const own = configured.host.toLowerCase();
  if (host === own || host === siblingHost(own)) return `${configured.protocol}//${host}`;
  return configured.origin;
}
