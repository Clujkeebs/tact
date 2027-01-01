/**
 * Runs once when the production server starts. Announces new and changed
 * pages to IndexNow once this deploy is the one serving the key file, retrying
 * at 1, 5 and 20 minutes when the endpoint refuses (it answers 403 until it has
 * fetched the key). INDEXNOW=off turns it off (self-hosted copies, staging).
 */
const ATTEMPTS_MS = [60_000, 5 * 60_000, 20 * 60_000];

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NODE_ENV !== "production" || process.env.INDEXNOW === "off") return;

  const attempt = async (index: number) => {
    try {
      const [{ default: sitemap, pageContents }, { submitChanged }, { getStore }, { appUrl }] = await Promise.all([
        import("./lib/sitemap"),
        import("./lib/seo-loop/indexnow"),
        import("./lib/store"),
        import("./lib/env"),
      ]);
      const contents = pageContents();
      const entries = sitemap().map((entry) => ({ url: entry.url, lastModified: entry.lastModified, content: contents.get(entry.path) }));
      const result = await submitChanged(getStore(), entries, appUrl());
      console.info("[tact] indexnow", { attempt: index + 1, ...result });
      if (result.status && result.status !== 200 && result.status !== 202) schedule(index + 1);
    } catch (error) {
      console.warn("[tact] indexnow skipped", error);
      schedule(index + 1);
    }
  };
  const schedule = (index: number) => {
    if (index < ATTEMPTS_MS.length) setTimeout(() => void attempt(index), ATTEMPTS_MS[index]).unref?.();
  };
  schedule(0);
}
