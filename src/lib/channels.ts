/**
 * Signups by channel, per month, for the admin page: which campaign, referral
 * or direct visit each new account came from. Counts only: no account id, no
 * email, nothing that identifies a person, so it needs no consent beyond what
 * the campaign cookie already has.
 */
import type { Store } from "./store/types";
import type { Acquisition } from "./types";

const KEEP = 60 * 60 * 24 * 800;
const monthOf = (now: Date) => now.toISOString().slice(0, 7);
const indexKey = (month: string) => `chan:index:${month}`;
const countKey = (month: string, channel: string) => `chan:count:${month}:${channel}`;

/** "x / paid / launch-week", "referral", or "direct". */
export function channelOf(acquisition: Acquisition | null, referred: boolean): string {
  if (referred) return "referral";
  if (!acquisition?.source) return "direct";
  return [acquisition.source, acquisition.medium, acquisition.campaign]
    .filter(Boolean)
    .map((part) => String(part).toLowerCase().replace(/[^a-z0-9._-]+/g, "-").slice(0, 40))
    .join(" / ");
}

async function bump(store: Store, key: string): Promise<void> {
  const current = ((await store.cacheGet(key))?.output as { n?: number } | undefined)?.n ?? 0;
  await store.cacheSet({ key, tool: "channels", output: { n: current + 1 }, ttlSeconds: KEEP });
}

export async function recordChannelSignup(store: Store, channel: string, now: Date = new Date()): Promise<void> {
  const month = monthOf(now);
  const index = ((await store.cacheGet(indexKey(month)))?.output as { channels?: string[] } | undefined)?.channels ?? [];
  if (!index.includes(channel) && index.length < 200) {
    await store.cacheSet({ key: indexKey(month), tool: "channels", output: { channels: [...index, channel] }, ttlSeconds: KEEP });
  }
  await bump(store, countKey(month, channel));
}

/** This month and the one before, each channel with its signups, most first. */
export async function channelReport(store: Store, now: Date = new Date()): Promise<{ month: string; rows: { channel: string; signups: number }[] }[]> {
  const previous = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const out = [];
  for (const month of [monthOf(now), monthOf(previous)]) {
    const channels = ((await store.cacheGet(indexKey(month)))?.output as { channels?: string[] } | undefined)?.channels ?? [];
    const rows = [];
    for (const channel of channels) {
      const n = ((await store.cacheGet(countKey(month, channel)))?.output as { n?: number } | undefined)?.n;
      if (typeof n !== "number" || !Number.isSafeInteger(n) || n < 0) throw new Error("Incomplete channel count");
      rows.push({ channel, signups: n });
    }
    out.push({ month, rows: rows.sort((a, b) => b.signups - a.signups) });
  }
  return out;
}
