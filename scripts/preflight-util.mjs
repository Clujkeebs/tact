/**
 * Shared helpers for the launch preflight modules.
 *
 * Plain ESM so `node scripts/preflight.mjs` runs without a build step.
 */

export const DEFAULT_TIMEOUT_MS = 10_000;
export const DEV_SESSION_SECRET = "dev-only-insecure-session-secret-change-me";

export function text(value) {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

export function pass(id, label, detail) {
  return { status: "pass", id, label, detail };
}

export function warn(id, label, detail) {
  return { status: "warn", id, label, detail };
}

export function fail(id, label, detail) {
  return { status: "fail", id, label, detail };
}

export function isLocalHost(hostname) {
  return (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname === "127.0.0.1" ||
    hostname === "0.0.0.0" ||
    hostname === "::1" ||
    hostname === "[::1]"
  );
}

export function describeOrigin(raw) {
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

export function truncate(value, limit = 160) {
  const oneLine = String(value).replace(/\s+/g, " ").trim();
  return oneLine.length > limit ? `${oneLine.slice(0, limit - 1)}…` : oneLine;
}

export function canonicalHref(html) {
  const tags = html.match(/<link\b[^>]*>/gi) ?? [];
  for (const tag of tags) {
    if (!/\brel=["']canonical["']/i.test(tag)) continue;
    const href = tag.match(/\bhref=["']([^"']+)["']/i);
    if (href) return href[1].replace(/&amp;/g, "&");
  }
  return null;
}

export function securityHeaderGaps(headers) {
  const gaps = [];
  const expected = [
    ["x-content-type-options", "nosniff"],
    ["referrer-policy", "strict-origin"],
    ["x-frame-options", "deny"],
    ["strict-transport-security", "max-age"],
    ["permissions-policy", "camera=()"],
  ];
  for (const [name, needle] of expected) {
    const value = headers.get(name);
    if (!value || !value.toLowerCase().includes(needle)) gaps.push(name);
  }
  const csp = headers.get("content-security-policy") ?? "";
  if (!csp.toLowerCase().includes("frame-ancestors")) gaps.push("content-security-policy");
  return gaps;
}

export async function requestWithTimeout(fetchImpl, url, init, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}
