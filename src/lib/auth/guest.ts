import { createHmac, randomBytes } from "node:crypto";
import { safeEqual } from "../keys";

/**
 * Guest accounts: a free account with no email yet, so a new person can connect an app before giving one.
 *
 * A guest is an ordinary user row with a made-up address on a domain that receives no mail. Adding an email
 * (`claimGuest` in the store) turns the same row into a normal account, so nothing it holds has to move.
 */
export const GUEST_DOMAIN = "guest.tactmcp.com";
/** The same test as `isGuest`, for SQL. */
export const GUEST_LIKE = `guest-%@${GUEST_DOMAIN}`;
/** How many guests one address may make in a day, and the whole site. */
export const GUESTS_PER_ADDRESS = 5;
export const GUESTS_PER_DAY = 300;

export const guestEmail = () => `guest-${randomBytes(12).toString("hex")}@${GUEST_DOMAIN}`;
export const isGuest = (email: string) => email.startsWith("guest-") && email.endsWith(`@${GUEST_DOMAIN}`);
/** Addresses nobody can sign up with. */
export const isGuestDomain = (email: string) => email.trim().toLowerCase().endsWith(`@${GUEST_DOMAIN}`);

export const KEEP_DAYS = 7;

interface KeepPayload {
  uid: string;
  exp: number;
  v: 1;
}

// Signed for this purpose only, so a keep link can never stand in for a session or a reset link.
const sign = (data: string, secret: string) => createHmac("sha256", secret).update(`tact-keep-guest:${data}`).digest("base64url");

/** A link that lets a guest add an email from another browser. It is dead once the account has one. */
export function createKeepToken(userId: string, secret: string, now: number = Date.now()): string {
  const payload: KeepPayload = { uid: userId, exp: now + KEEP_DAYS * 86_400_000, v: 1 };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${body}.${sign(body, secret)}`;
}

/** The guest's id, or null when the token was altered or has expired. */
export function readKeepToken(token: unknown, secret: string, now: number = Date.now()): string | null {
  if (typeof token !== "string" || token.length > 600) return null;
  const [body, signature, rest] = token.split(".");
  if (!body || !signature || rest !== undefined || !safeEqual(signature, sign(body, secret))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as KeepPayload;
    return payload.v === 1 && typeof payload.uid === "string" && typeof payload.exp === "number" && payload.exp > now ? payload.uid : null;
  } catch {
    return null;
  }
}

/** `keep=1` only picks the page's words. The token sits after the #, so the token is never sent to a server, a log or an analytics tool with the page address. */
export const keepLink = (base: string, userId: string, secret: string, now?: number) => `${base}/login?keep=1#keep=${createKeepToken(userId, secret, now)}`;

/** Checkout links in a tool's answer, sent through the email step first. Opened elsewhere, the plain link would sell a plan to a new, empty account. */
export const upgradeThroughKeep = (text: string, keepUrl: string) =>
  text.replace(/https?:\/\/[^\s"\\]+\/pricing\?buy=(pro|builder)/g, (_, plan: string) => keepUrl.replace("?keep=1", `?keep=1&next=${encodeURIComponent(`/pricing?buy=${plan}`)}`));
