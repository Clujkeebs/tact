import { adminEmails, isAdmin } from "./leads";
import { OWNER_EMAIL_SHA256 } from "./support";
import type { Store } from "./store/types";

// Same exclusion policy as the existing outside-user report. No substring guesses.
export const internalDomain = "@(tactmcp[.]com|(.+[.])?(example[.](com|org|net)|test|invalid|localhost))$";
const reserved = new RegExp(internalDomain);
function staff() {
  return (process.env.INTERNAL_EMAILS ?? "").split(",").map(value => value.trim().toLowerCase()).filter(Boolean);
}
export function isInternal(email: string) {
  const address = email.trim().toLowerCase();
  return isAdmin(address) || reserved.test(address) || staff().includes(address);
}

export type ActivationCounts = {
  days: number;
  registered: number;
  outside: number;
  /** Outside accounts that have not added an email yet. */
  guests: number;
  started: number;
  result: number;
  silent: number;
  active: number;
};

export type CountRequest = { actor: string; until: string; tools: string[] };
export function exclusions() {
  return { addresses: [...adminEmails(), ...staff()], owner: OWNER_EMAIL_SHA256 };
}

export async function activationCounts(store: Pick<Store, "activationCounts">, request: CountRequest) {
  if (!isAdmin(request.actor) || !store.activationCounts) return null;
  try {
    const rows = await store.activationCounts(request);
    if (rows.length !== 3 || !rows.every(({days, registered, outside, guests, started, result, silent, active}, index) =>
      days === [0, 30, 7][index] &&
      [registered, outside, guests, started, result, silent, active].every(n => Number.isSafeInteger(n) && n >= 0) &&
      outside <= registered && guests <= outside && active <= outside && Math.max(started, result) + silent <= outside
    )) return null;
    return rows;
  } catch {
    return null;
  }
}
