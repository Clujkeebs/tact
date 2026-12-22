import { afterEach, describe, expect, it, vi } from "vitest";
import * as safe from "@/lib/fetch-safe";
import { auditPage } from "@/lib/tools/audit-page";

afterEach(() => vi.restoreAllMocks());

/** Behaves as the real fetch does at its size limit. */
function serve(bytes: number) {
  const html = `<!doctype html><html lang="en"><head><title>Hedge care in Leeds</title><meta name="viewport" content="width=device-width"></head><body><h1>Your hedge, cut every spring</h1><!--${"x".repeat(bytes)}--></body></html>`;
  return vi.spyOn(safe, "safeFetchHtml").mockImplementation(async (url, options = {}) => {
    const max = options.maxBytes ?? 600_000;
    if (html.length > max) throw new safe.UnsafeUrlError(`Page is larger than ${Math.round(max / 1024)}KB; audit a lighter page or pass HTML directly.`);
    return { status: 200, finalUrl: url, contentType: "text/html", html, bytes: html.length, ttfbMs: 40 };
  });
}

describe("a heavy page is graded, not refused", () => {
  it("says the HTML is heavy", async () => {
    serve(740_000);
    const result = await auditPage({ url: "https://example.com/", goal: "signup" } as never);
    expect(JSON.stringify(result)).toMatch(/HTML is 7\d\dKB/);
  });

  it("still refuses a page with no sane size", async () => {
    serve(4_000_000);
    await expect(auditPage({ url: "https://example.com/", goal: "signup" } as never)).rejects.toThrow(/larger than/);
  });
});
