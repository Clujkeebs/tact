/**
 * Runs once when the production server starts. Announces new and changed
 * pages to IndexNow a minute after boot, once this deploy is the one serving
 * the key file. INDEXNOW=off turns it off (self-hosted copies, staging).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NODE_ENV !== "production" || process.env.INDEXNOW === "off") return;

  setTimeout(async () => {
    try {
      const [{ default: sitemap }, { submitChanged }, { getStore }, { appUrl }] = await Promise.all([
        import("./app/sitemap"),
        import("./lib/seo-loop/indexnow"),
        import("./lib/store"),
        import("./lib/env"),
      ]);
      const entries = sitemap().map((entry) => ({ url: entry.url, lastModified: entry.lastModified }));
      const result = await submitChanged(getStore(), entries, appUrl());
      console.info("[tact] indexnow", result);
    } catch (error) {
      console.warn("[tact] indexnow skipped", error);
    }
  }, 60_000).unref?.();
}
