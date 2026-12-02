import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * API key generation and hashing.
 *
 * Keys are shown exactly once, at creation. Only an HMAC-SHA256 digest is stored,
 * so a database leak cannot be replayed against the API. The prefix is stored for
 * display ("tsk_live_ab12…"), never enough to reconstruct the key.
 */

export const KEY_PREFIX = "tsk_live_";
const PREFIX_DISPLAY_LENGTH = KEY_PREFIX.length + 4;

export interface GeneratedKey {
  plain: string;
  hash: string;
  prefix: string;
  lastFour: string;
}

export function generateApiKey(pepper: string): GeneratedKey {
  const secret = randomBytes(24).toString("base64url"); // 32 chars
  const plain = `${KEY_PREFIX}${secret}`;
  return {
    plain,
    hash: hashApiKey(plain, pepper),
    prefix: plain.slice(0, PREFIX_DISPLAY_LENGTH),
    lastFour: plain.slice(-4),
  };
}

export function hashApiKey(plain: string, pepper: string): string {
  return createHmac("sha256", pepper).update(plain.trim()).digest("hex");
}

/** Constant-time comparison for session signatures and similar tokens. */
export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function looksLikeApiKey(value: string): boolean {
  return /^tsk_live_[A-Za-z0-9_-]{16,}$/.test(value.trim());
}

export function displayKey(key: { key_prefix: string; last_four: string }): string {
  return `${key.key_prefix}••••${key.last_four}`;
}

/** Extract a bearer token from an Authorization header or x-api-key. */
export function extractApiKey(headers: Headers): string | null {
  const auth = headers.get("authorization");
  if (auth) {
    const match = /^Bearer\s+(.+)$/i.exec(auth.trim());
    if (match) return match[1].trim();
  }
  const direct = headers.get("x-api-key");
  return direct ? direct.trim() : null;
}

/**
 * Cache keys: a stable hash of the tool + canonical input. Object key order must
 * not change the hash, otherwise the cache barely hits.
 */
export function hashInput(value: unknown): string {
  return createHash("sha256").update(stableStringify(value)).digest("hex");
}

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
}

