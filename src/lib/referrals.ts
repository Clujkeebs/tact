/**
 * Referrals: give 50 calls, get 50 calls.
 *
 * Every account has a short code derived from its id with the server pepper,
 * so codes need no table and cannot be guessed from an id. A visitor who opens
 * /r/<code> gets a first-party cookie naming the code; when that visitor
 * creates an account, the referrer is recorded once. Nothing is paid out at
 * sign-up: the bonus starts when the new account makes its first billable call,
 * so throwaway sign-ups earn nothing. From then on both accounts get
 * REFERRAL_BONUS extra calls every month, up to MAX_REWARDED referrals.
 */
import { createHmac } from "node:crypto";
import { cookies } from "next/headers";
import { withAccountLock } from "./agent/lock";
import { appUrl, keyPepper } from "./env";
import type { Store } from "./store/types";

export const REFERRAL_COOKIE = "tact_ref";
export const REFERRAL_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;
/** Extra calls a month, per side, per referral that became active. */
export const REFERRAL_BONUS = 50;
export const MAX_REWARDED = 20;

/** The code a guest arrived with, held until they add an email. */
export const guestReferralKey = (userId: string) => `ref:guest:${userId}`;

const KEEP = 60 * 60 * 24 * 365 * 10;
const codeKey = (code: string) => `ref:code:${code}`;
const byKey = (userId: string) => `ref:by:${userId}`;
/** Everyone who joined with an account's link, so deleting that account can take its id out of their records. */
const joinedKey = (userId: string) => `ref:joined:${userId}`;
const activeKey = (userId: string) => `ref:active:${userId}`;
const CODE = /^[a-z2-7]{10}$/;

const BASE32 = "abcdefghijklmnopqrstuvwxyz234567";
function base32(bytes: Buffer, length: number): string {
  let out = "";
  for (let i = 0; out.length < length; i++) out += BASE32[bytes[i % bytes.length] % 32];
  return out;
}

export function referralCodeFor(userId: string): string {
  return base32(createHmac("sha256", keyPepper()).update(`referral:${userId}`).digest(), 10);
}

export function isReferralCode(value: string | null | undefined): value is string {
  return typeof value === "string" && CODE.test(value);
}

/** The code for an account, registered so a link can be resolved back to it. */
export async function ensureReferralCode(store: Store, userId: string): Promise<string> {
  const code = referralCodeFor(userId);
  const known = await store.cacheGet(codeKey(code));
  if (!known) await store.cacheSet({ key: codeKey(code), tool: "referral", output: { user_id: userId }, ttlSeconds: KEEP });
  return code;
}

export function readReferralCookie(cookieHeader: string | null | undefined): string | null {
  const match = (cookieHeader ?? "").match(new RegExp(`(?:^|;\\s*)${REFERRAL_COOKIE}=([^;]+)`));
  const value = match ? decodeURIComponent(match[1]) : null;
  return isReferralCode(value) ? value : null;
}

/** Whether an account was already used in this browser while the invite offer was open. */
export const referralUsed = (cookieHeader: string | null | undefined): boolean =>
  new RegExp(`(?:^|;\\s*)${REFERRAL_COOKIE}=used(?:;|$)`).test(cookieHeader ?? "");

export const referralCookieOptions = () => ({ maxAge: REFERRAL_COOKIE_MAX_AGE, httpOnly: true, sameSite: "lax" as const, secure: appUrl().startsWith("https://"), path: "/" });

/** Put a mark where the code would be. It says that an account was used here, not which. */
export async function markReferralUsed(): Promise<void> {
  (await cookies()).set(REFERRAL_COOKIE, "used", referralCookieOptions());
}

/** The account behind a code, or null. */
export async function referralOwner(store: Store, code: string): Promise<string | null> {
  return isReferralCode(code) ? (((await store.cacheGet(codeKey(code)))?.output as { user_id?: string } | null | undefined)?.user_id ?? null) : null;
}

/** Record who referred a brand-new account. Self-referral and unknown codes are ignored. */
export async function recordReferral(store: Store, newUserId: string, code: string | null): Promise<string | null> {
  if (!isReferralCode(code)) return null;
  const owner = await referralOwner(store, code);
  if (!owner || owner === newUserId) return null;
  if ((await store.cacheGet(byKey(newUserId)))?.output) return null;
  await store.cacheSet({ key: byKey(newUserId), tool: "referral", output: { referrer: owner, active: false }, ttlSeconds: KEEP });
  await withAccountLock(`referral:${owner}`, async () => {
    const ids = await listAt(store, joinedKey(owner));
    if (!ids.includes(newUserId)) await store.cacheSet({ key: joinedKey(owner), tool: "referral", output: { ids: [...ids, newUserId] }, ttlSeconds: KEEP });
  });
  return owner;
}

interface ByRecord {
  /** Null once that account is deleted. The bonus of the one it referred stays. */
  referrer: string | null;
  active: boolean;
}

async function listAt(store: Store, key: string): Promise<string[]> {
  return ((await store.cacheGet(key))?.output as { ids?: string[] } | null | undefined)?.ids ?? [];
}

/**
 * Called with the account's billable usage this period. The first time a
 * referred account has used a call, the referral becomes active for both sides.
 */
export async function activateIfDue(store: Store, userId: string, used: number): Promise<void> {
  if (used < 1 || used > 3) return;
  const record = (await store.cacheGet(byKey(userId)))?.output as ByRecord | undefined;
  if (!record || record.active) return;
  // A deleted account has no code any more. Nothing is written under its id again, and its id goes from here.
  const referrer = record.referrer && (await referralOwner(store, referralCodeFor(record.referrer))) ? record.referrer : null;
  await store.cacheSet({ key: byKey(userId), tool: "referral", output: { referrer, active: true }, ttlSeconds: KEEP });
  if (!referrer) return;
  // Two friends can become active at the same moment: queued, so neither is lost from the list.
  await withAccountLock(`referral:${referrer}`, async () => {
    const list = await listAt(store, activeKey(referrer));
    if (!list.includes(userId)) {
      await store.cacheSet({ key: activeKey(referrer), tool: "referral", output: { ids: [...list, userId] }, ttlSeconds: KEEP });
    }
  });
}

export interface ReferralStanding {
  code: string;
  active_referrals: number;
  referred: boolean;
  bonus_calls: number;
}

/** Extra monthly calls this account has earned, and why. */
export async function referralStanding(store: Store, userId: string): Promise<ReferralStanding> {
  const code = referralCodeFor(userId);
  const ids = ((await store.cacheGet(activeKey(userId)))?.output as { ids?: string[] } | undefined)?.ids ?? [];
  const record = (await store.cacheGet(byKey(userId)))?.output as ByRecord | undefined;
  const referred = Boolean(record?.active);
  const rewarded = Math.min(ids.length, MAX_REWARDED);
  return { code, active_referrals: ids.length, referred, bonus_calls: (rewarded + (referred ? 1 : 0)) * REFERRAL_BONUS };
}

/** Account deletion: drop who referred this account, its place in the referrer's count, and its own code. */
export async function clearReferrals(store: Store, userId: string): Promise<void> {
  await store.cacheDelete(guestReferralKey(userId));
  const record = (await store.cacheGet(byKey(userId)))?.output as ByRecord | undefined;
  const referrer = record?.referrer;
  if (referrer) {
    await withAccountLock(`referral:${referrer}`, async () => {
      for (const key of [activeKey(referrer), joinedKey(referrer)]) {
        const ids = await listAt(store, key);
        if (ids.includes(userId)) await store.cacheSet({ key, tool: "referral", output: { ids: ids.filter((id) => id !== userId) }, ttlSeconds: KEEP });
      }
    });
  }
  for (const id of new Set([...(await listAt(store, joinedKey(userId))), ...(await listAt(store, activeKey(userId)))])) {
    const theirs = (await store.cacheGet(byKey(id)))?.output as ByRecord | undefined;
    if (theirs?.referrer === userId) await store.cacheSet({ key: byKey(id), tool: "referral", output: { ...theirs, referrer: null }, ttlSeconds: KEEP });
  }
  for (const key of [byKey(userId), activeKey(userId), joinedKey(userId), codeKey(referralCodeFor(userId))]) {
    await store.cacheDelete(key);
  }
}
