import { createHmac } from "node:crypto";
import { safeEqual } from "../keys";
import { SESSION_COOKIE } from "./constants";

export { SESSION_COOKIE };

/**
 * Signed session cookies.
 *
 * Format: base64url(JSON payload).base64url(HMAC-SHA256)
 * The payload is not secret, only tamper-evident — it carries the user id and an
 * expiry. No tokens, roles or PII are stored client-side.
 */

export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
/** A guest has no other way in, so the cookie lasts as long as browsers allow. */
export const GUEST_SESSION_SECONDS = 60 * 60 * 24 * 400;

export interface SessionPayload {
  uid: string;
  exp: number;
  v: 1;
  /** A guest's session. It ends when the account gets an email, so whoever made the guest cannot stay in it. */
  g?: 1;
}

function sign(data: string, secret: string): string {
  return createHmac("sha256", secret).update(data).digest("base64url");
}

export function createSessionValue(
  userId: string,
  secret: string,
  now: number = Date.now(),
  ttlSeconds: number = SESSION_MAX_AGE_SECONDS,
  guest = false,
): string {
  const payload: SessionPayload = { uid: userId, exp: now + ttlSeconds * 1000, v: 1, ...(guest ? { g: 1 as const } : {}) };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${body}.${sign(body, secret)}`;
}

export function verifySessionValue(
  value: string | undefined | null,
  secret: string,
  now: number = Date.now(),
): SessionPayload | null {
  if (!value) return null;
  const [body, signature] = value.split(".");
  if (!body || !signature) return null;
  if (!safeEqual(signature, sign(body, secret))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionPayload;
    if (payload.v !== 1 || typeof payload.uid !== "string" || typeof payload.exp !== "number") {
      return null;
    }
    if (payload.exp <= now) return null;
    return payload;
  } catch {
    // Malformed payloads are rejected as signed-out, never thrown at a route.
    return null;
  }
}
