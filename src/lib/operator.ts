import type { Store } from "./store/types";
import type { SubscriptionStatus } from "./types";

export const statuses = ["active", "trialing", "past_due", "canceled", "incomplete", "incomplete_expired", "unpaid", "paused"] as const satisfies readonly SubscriptionStatus[];
export const pageSize = 25;
export type AccountQuery = { offset: number; status?: SubscriptionStatus };
export type AccountRow = {
  email: string;
  created_at: string;
  subscription: { plan: string; status: string; updated_at: string } | null;
  // undefined = no safe projection on this adapter, null = no retained receipt
  evidence?: string | null;
};

export function accountQuery(page?: string, filter?: string): AccountQuery {
  const n = Number(page);
  return { offset: Number.isSafeInteger(n * pageSize) && Number.isInteger(n) && n > 0 ? (n - 1) * pageSize : 0,
    status: statuses.find(s => s === filter) };
}

export async function signupSnapshot(store: Pick<Store, "countRegistrations">, now = new Date()) {
  const until = now.toISOString();
  const windows = await Promise.all([7, 30].map(async days => {
    const since = new Date(now.getTime() - days * 86400000).toISOString();
    const n = await store.countRegistrations(since, until).catch(() => null);
    return { days, count: n !== null && Number.isSafeInteger(n) && n >= 0 ? n : null };
  }));
  return { until, windows };
}
