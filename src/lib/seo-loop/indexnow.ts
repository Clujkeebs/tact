/**
 * Tell search engines what changed, on every production boot.
 *
 * IndexNow (Bing, Yandex, Seznam, Naver; Google reads the sitemap) takes a list
 * of URLs on the site's own host. Each boot compares every sitemap entry's
 * lastmod with what was last submitted and sends only the new or changed ones,
 * so a deploy that adds a post announces that post and nothing else.
 */
import type { Store } from "@/lib/store";

/** Public by design: IndexNow verifies the host by fetching /<key>.txt. */
export const INDEXNOW_KEY = "7f3c9a1e5b2d4c8f9e0a6b1d3c5e7f90";
const SENT_KEY = "seo:indexnow:sent:v1";
const KEEP_SECONDS = 60 * 60 * 24 * 365;
const ENDPOINT = "https://api.indexnow.org/indexnow";

export interface SitemapEntry {
  url: string;
  lastModified?: string | Date;
}

const stamp = (entry: SitemapEntry) => (entry.lastModified ? new Date(entry.lastModified).toISOString().slice(0, 10) : "");

/** URLs on `host` whose lastmod differs from the last submission. */
export function changedUrls(entries: SitemapEntry[], sent: Record<string, string>, host: string): string[] {
  return entries
    .filter((entry) => {
      try {
        return new URL(entry.url).host === host;
      } catch {
        return false;
      }
    })
    .filter((entry) => sent[entry.url] !== stamp(entry))
    .map((entry) => entry.url);
}

export async function submitChanged(
  store: Store,
  entries: SitemapEntry[],
  origin: string,
  send: typeof fetch = fetch,
): Promise<{ submitted: number; status?: number }> {
  const host = new URL(origin).host;
  if (host.startsWith("localhost") || host.startsWith("127.")) return { submitted: 0 };
  const sent = ((await store.cacheGet(SENT_KEY))?.output ?? {}) as Record<string, string>;
  const urls = changedUrls(entries, sent, host).slice(0, 10_000);
  if (urls.length === 0) return { submitted: 0 };

  const response = await send(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host, key: INDEXNOW_KEY, keyLocation: `${origin}/${INDEXNOW_KEY}.txt`, urlList: urls }),
  });
  // 200 and 202 both mean accepted; anything else is retried on the next boot.
  if (response.status !== 200 && response.status !== 202) return { submitted: 0, status: response.status };

  const next = { ...sent };
  for (const entry of entries) if (urls.includes(entry.url)) next[entry.url] = stamp(entry);
  await store.cacheSet({ key: SENT_KEY, tool: "seo", output: next, ttlSeconds: KEEP_SECONDS });
  return { submitted: urls.length, status: response.status };
}
