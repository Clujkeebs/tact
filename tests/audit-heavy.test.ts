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

const svg = (size: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" ${size} viewBox="0 0 220 96"><title>Alder</title><path d="M0 0h9"/></svg>`)}`;
const page = (body: string) => `<!doctype html><html lang="en"><head><title>Hedge care in Leeds</title><meta name="viewport" content="width=device-width"></head><body><h1>Your hedge, cut every spring</h1>${body}</body></html>`;
const findings = async (html: string) => (await auditPage({ html, goal: "signup" } as never)).findings;

describe("pictures that are part of the HTML", () => {
  it("are not told to load lazily, and keep the size they carry", async () => {
    const found = await findings(page(Array.from({ length: 5 }, () => `<img alt="Alder logo" src="${svg('width="220" height="96"')}">`).join("")));
    expect(found.map((finding) => finding.id)).not.toContain("images-no-lazy");
    expect(found.map((finding) => finding.id)).not.toContain("images-no-dimensions");
  });

  it("with no size of their own still need one", async () => {
    const found = await findings(page(`<img alt="Alder logo" src="${svg("")}">`));
    expect(found.find((finding) => finding.id === "images-no-dimensions")?.evidence).toMatch(/1 of 1/);
  });

  it("leave the advice for picture files alone", async () => {
    const found = await findings(page(Array.from({ length: 5 }, (_, i) => `<img alt="Hedge ${i}" src="/hedge-${i}.jpg">`).join("")));
    expect(found.map((finding) => finding.id)).toEqual(expect.arrayContaining(["images-no-lazy", "images-no-dimensions"]));
  });
});

describe("a heavy page says what weighs", () => {
  it("names the largest parts, largest first", async () => {
    const found = await findings(page(`<script>/*${"x".repeat(420_000)}*/</script><style>/*${"y".repeat(120_000)}*/</style><img alt="Alder" width="9" height="9" src="data:image/png;base64,${"A".repeat(60_000)}">`));
    expect(found.find((finding) => finding.id === "heavy-html")?.evidence).toMatch(/inline scripts 41\dKB, inline styles 11\dKB, inline images 5\dKB/);
  });
});
