import { createHash, createHmac } from "node:crypto";
import { safeEqual } from "../keys";

/**
 * Password reset links an operator makes for someone who wrote from their sign-up address.
 *
 * Format: base64url(JSON payload).base64url(HMAC-SHA256), like a session, but signed for this purpose only, so neither
 * can stand in for the other. The payload holds a fingerprint of the password the link replaces: once a new password
 * is saved the link is dead, and so is every other link made for the old one. Nothing is stored.
 */
export const RESET_HOURS = 24;

interface ResetPayload {
  uid: string;
  exp: number;
  was: string;
  v: 1;
}

const sign = (data: string, secret: string) => createHmac("sha256", secret).update(`tact-password-reset:${data}`).digest("base64url");
const fingerprint = (digest: string | null) => createHash("sha256").update(`tact-password:${digest ?? ""}`).digest("base64url");

export function createResetToken(userId: string, digest: string | null, secret: string, now: number = Date.now()): string {
  const payload: ResetPayload = { uid: userId, exp: now + RESET_HOURS * 3_600_000, was: fingerprint(digest), v: 1 };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${body}.${sign(body, secret)}`;
}

/** The account a link is for, or null when it was altered or has expired. Check `resetStillFits` before using it. */
export function readResetToken(token: string, secret: string, now: number = Date.now()): ResetPayload | null {
  const [body, signature, rest] = token.split(".");
  if (!body || !signature || rest !== undefined || !safeEqual(signature, sign(body, secret))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as ResetPayload;
    return payload.v === 1 && typeof payload.uid === "string" && typeof payload.was === "string" && typeof payload.exp === "number" && payload.exp > now ? payload : null;
  } catch {
    return null;
  }
}

export const resetStillFits = (payload: ResetPayload, digest: string | null) => safeEqual(payload.was, fingerprint(digest));
