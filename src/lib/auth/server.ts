import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sessionSecret } from "../env";
import { isGuest } from "./guest";
import { getStore } from "../store";
import type { UserRecord } from "../types";
import {
  GUEST_SESSION_SECONDS,
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  createSessionValue,
  verifySessionValue,
} from "./session";

/** Server-only session helpers (they touch next/headers). */

export async function setSessionCookie(userId: string, guest = false): Promise<void> {
  const jar = await cookies();
  const maxAge = guest ? GUEST_SESSION_SECONDS : SESSION_MAX_AGE_SECONDS;
  jar.set(SESSION_COOKIE, createSessionValue(userId, sessionSecret(), undefined, maxAge, guest), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });
}

export async function clearSessionCookie(): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

/** Returns the signed-in user, or null. Never throws on a bad cookie. */
export async function getSessionUser(): Promise<UserRecord | null> {
  try {
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    const payload = verifySessionValue(token, sessionSecret());
    if (!payload) return null;
    const user = await getStore().getUserById(payload.uid);
    // A deleted account keeps a tombstone row; its sessions are over.
    if (!user || user.deleted_at) return null;
    if (payload.g && !isGuest(user.email)) return null;
    return user;
  } catch {
    // A missing, expired or forged cookie is an expected signed-out request.
    return null;
  }
}

export async function requireUser(returnTo = "/dashboard"): Promise<UserRecord> {
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(returnTo)}`);
  return user;
}
