/**
 * Tell search engines what changed, on every production boot.
 *
 * IndexNow (Bing, Yandex, Seznam, Naver; Google reads the sitemap) takes a list
 * of URLs on the site's own host. Each boot compares every sitemap entry's
 * lastmod and content with what was last submitted and sends only the new or
 * changed ones, so a deploy that adds a post announces that post and nothing
 * else, and a page edited twice in one day is announced twice.
 */
import { createHash } from "node:crypto";
import type { Store } from "@/lib/store";

/** Public by design: IndexNow verifies the host by fetching /<key>.txt. */
export const INDEXNOW_KEY = "7f3c9a1e5b2d4c8f9e0a6b1d3c5e7f90";
const SENT_KEY = "seo:indexnow:sent:v1";
const KEEP_SECONDS = 60 * 60 * 24 * 365;
const ENDPOINT = "https://api.indexnow.org/indexnow";

export interface SitemapEntry {
  url: string;
  lastModified?: string | Date;
  /** What the page says. A change here counts even when the day is the same. */
  content?: unknown;
}

const day = (entry: SitemapEntry) => (entry.lastModified ? new Date(entry.lastModified).toISOString().slice(0, 10) : "");
const stamp = (entry: SitemapEntry) =>
  entry.content === undefined ? day(entry) : `${day(entry)}~${createHash("sha256").update(JSON.stringify(entry.content)).digest("hex").slice(0, 12)}`;

/**
 * A stamp from before content was kept holds only the day. Of those, a page dated today may have changed
 * since it was sent, so it goes again. The rest are taken as sent, or the whole site would be announced at once.
 */
function unchanged(entry: SitemapEntry, before: string | undefined, today: string): boolean {
  if (before === undefined) return false;
  return before.includes("~") ? before === stamp(entry) : before === day(entry) && (entry.content === undefined || before !== today);
}

/** URLs on `host` whose lastmod differs from the last submission. */
export function changedUrls(entries: SitemapEntry[], sent: Record<string, string>, host: string, now = new Date()): string[] {
  const today = now.toISOString().slice(0, 10);
  return entries
    .filter((entry) => {
      try {
        return new URL(entry.url).host === host;
      } catch {
        return false;
      }
    })
    .filter((entry) => !unchanged(entry, sent[entry.url], today))
    .map((entry) => entry.url);
}

export async function submitChanged(
  store: Store,
  entries: SitemapEntry[],
  origin: string,
  send: typeof fetch = fetch,
  now = new Date(),
): Promise<{ submitted: number; status?: number }> {
  const host = new URL(origin).host;
  if (host.startsWith("localhost") || host.startsWith("127.")) return { submitted: 0 };
  const sent = ((await store.cacheGet(SENT_KEY))?.output ?? {}) as Record<string, string>;
  const urls = changedUrls(entries, sent, host, now).slice(0, 10_000);
  const save = (output: Record<string, string>) => store.cacheSet({ key: SENT_KEY, tool: "seo", output, ttlSeconds: KEEP_SECONDS });
  const next = { ...sent };
  // Pages left as they are get their content noted, so the next edit to them is seen.
  for (const entry of entries) if (next[entry.url] === day(entry) && !urls.includes(entry.url)) next[entry.url] = stamp(entry);
  if (urls.length === 0) {
    if (entries.some((entry) => next[entry.url] !== sent[entry.url])) await save(next);
    return { submitted: 0 };
  }

  const response = await send(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host, key: INDEXNOW_KEY, keyLocation: `${origin}/${INDEXNOW_KEY}.txt`, urlList: urls }),
  });
  // 200 and 202 both mean accepted; anything else is retried on the next boot.
  if (response.status !== 200 && response.status !== 202) return { submitted: 0, status: response.status };

  for (const entry of entries) if (urls.includes(entry.url)) next[entry.url] = stamp(entry);
  await save(next);
  return { submitted: urls.length, status: response.status };
}
