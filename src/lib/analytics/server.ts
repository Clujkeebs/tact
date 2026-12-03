import type { Store } from "../store/types";
import type { AnalyticsEventName, UserRecord } from "../types";
import type { ConsentValue } from "./index";

/**
 * Server-side event recording. Analytics is never allowed to fail a login, a
 * tool call or a checkout: every helper swallows and logs its own errors.
 */

export async function recordEvent(
  store: Store,
  input: {
    name: AnalyticsEventName;
    userId: string | null;
    once?: boolean;
    properties?: Record<string, string | number | boolean>;
  },
): Promise<boolean> {
  try {
    const dedupeKey = input.once ? `${input.name}:${input.userId ?? "anonymous"}` : null;
    return await store.recordAnalyticsEvent({
      name: input.name,
      userId: input.userId,
      dedupeKey,
      properties: input.properties,
    });
  } catch (error) {
    console.warn(`[taste] analytics event ${input.name} failed`, error);
    return false;
  }
}

/**
 * A new account is the signup event. We only record it when the visitor has
 * already allowed analytics, and we carry that consent onto the account so
 * later server-side events (a key used by an agent, with no cookie) are legal.
 */
export async function recordSignup(
  store: Store,
  input: { user: UserRecord; created: boolean; consent: ConsentValue | null },
): Promise<boolean> {
  if (!input.created) return false;
  if (input.consent !== "granted") return false;
  try {
    if (!input.user.analytics_consent) {
      await store.setAnalyticsConsent(input.user.id, true);
    }
  } catch (error) {
    console.warn("[taste] analytics consent write failed", error);
    return false;
  }
  return recordEvent(store, {
    name: "signup",
    userId: input.user.id,
    once: true,
    properties: {},
  });
}

/**
 * Persist a consent choice for a signed-in account. Unlike event recording,
 * this must surface a failure: the route returns a non-200 and the banner
 * keeps the choice open rather than claiming a revoked consent was saved.
 */
export async function persistConsent(
  store: Store,
  userId: string,
  granted: boolean,
): Promise<void> {
  await store.setAnalyticsConsent(userId, granted);
}
