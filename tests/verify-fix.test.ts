import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ safeFetchHtml: vi.fn() }));

vi.mock("../src/lib/fetch-safe", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/lib/fetch-safe")>();
  return { ...actual, safeFetchHtml: mocks.safeFetchHtml };
});

import { UnsafeUrlError } from "../src/lib/fetch-safe";
import { auditPage } from "../src/lib/tools/audit-page";
import { TOOLS } from "../src/lib/tools";
import { VerifyFixInput } from "../src/lib/tools/schemas";
import { compareAudits, findingVerdict, verifyFix } from "../src/lib/tools/verify-fix";

const BEFORE_HTML = `<!doctype html>
<html>
<head><title>Acme</title></head>
<body>
  <div style="width: 1200px">
    <h1>Welcome</h1>
    <h1>Our product</h1>
    <p>Click here to find out more about what we offer and why you should care about it in general.</p>
    <img src="/a.png"><img src="/b.png"><img src="/c.png"><img src="/d.png">
  </div>
</body>
</html>`;

const AFTER_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Acme — ship a landing page this afternoon</title>
  <meta name="description" content="Acme gives teams production-ready sections, analytics and experiments so a landing page ships in an afternoon, not a quarter." />
  <link rel="canonical" href="https://acme.example/" />
  <meta property="og:title" content="Acme" />
  <meta property="og:description" content="Ship a landing page this afternoon." />
</head>
<body>
  <header><nav><a href="/">Acme</a><a href="/pricing">Pricing</a></nav></header>
  <main>
    <h1>Ship the page this afternoon</h1>
    <a href="/signup">Start free — no card</a>
    <p>Acme gives you production-ready sections, analytics and experiments without a redesign project. Used by 1,200 teams to launch faster, the library covers heroes, pricing, proof and checkout, and every section ships with the copy notes that make it convert.</p>
    <h2>Why teams switch</h2>
    <p>Every section is measured, every experiment is reproducible, and the whole page is built from components your team can edit without a developer. Customers say the first launch takes an afternoon instead of a quarter, and the audit trail shows exactly which change moved the number.</p>
    <h2>What you get</h2>
    <p>Start with a free plan and upgrade only when your agent gets busy. Limits are enforced per account and explained inside every response, including the exact upgrade link, so nothing is a surprise. Cancel anytime; there is no card required for the trial and no annual lock-in.</p>
    <form>
      <label for="email">Email</label>
      <input id="email" type="email" autocomplete="email" />
      <button type="submit">Get started</button>
    </form>
    <img src="/hero.webp" alt="A dashboard showing a page audit score of 92" width="1200" height="630" loading="lazy" />
    <img src="/feature.webp" alt="Section library with conversion annotations" width="1200" height="630" loading="lazy" />
    <img src="/proof.webp" alt="Customer logos and a testimonial" width="1200" height="630" loading="lazy" />
    <img src="/pricing.webp" alt="Pricing table with a plan comparison" width="1200" height="630" loading="lazy" />
  </main>
  <footer>
    <a href="/contact">Contact</a>
    <a href="/privacy">Privacy</a>
    <a href="mailto:hi@acme.example">Email</a>
  </footer>
</body>
</html>`;

function fetched(html: string, url: string) {
  return {
    status: 200,
    finalUrl: url,
    contentType: "text/html",
    html,
    bytes: Buffer.byteLength(html, "utf8"),
    ttfbMs: 42,
  };
}

beforeEach(() => {
  mocks.safeFetchHtml.mockReset();
});

describe("verify_fix verdicts", () => {
  it("decides from comparable findings, not the score", () => {
    expect(findingVerdict(3, 0)).toBe("improved");
    expect(findingVerdict(3, 1)).toBe("mixed");
    expect(findingVerdict(0, 1)).toBe("regressed");
    expect(findingVerdict(0, 0)).toBe("unchanged");
  });
});

describe("verify_fix comparison", () => {
  it("diffs real audits by rule id and partitions every finding exactly once", async () => {
    const before = await auditPage({ html: BEFORE_HTML, goal: "signup" });
    const after = await auditPage({ html: AFTER_HTML, goal: "signup" });
    const output = compareAudits(before, after, ["measured"]);

    expect(output.delta.overall).toBeGreaterThan(0);
    expect(output.delta.overall).toBe(after.scores.overall - before.scores.overall);
    expect(output.comparison.verdict).toBe("improved");
    expect(output.comparison.summary).toContain(`${before.scores.overall} → ${after.scores.overall}`);
    expect(output.before.grade).toBe(before.grade);
    expect(output.after.grade).toBe(after.grade);

    expect(output.resolved.map((finding) => finding.id)).toEqual(
      expect.arrayContaining([
        "viewport-missing",
        "h1-multiple",
        "cta-missing",
        "image-alt-missing",
        "images-no-dimensions",
        "trust-none",
        "footer-missing",
      ]),
    );
    expect(output.introduced).toEqual([]);
    expect(output.persisting).toEqual([]);
    expect(output.comparison.resolved_count).toBe(output.resolved.length);
    expect(output.comparison.persisting_count).toBe(0);
    expect(output.comparison.introduced_count).toBe(0);
    expect(output.notes).toEqual(["measured"]);

    const beforeIds = before.findings.map((finding) => finding.id).sort();
    const afterIds = after.findings.map((finding) => finding.id).sort();
    expect([...output.resolved, ...output.persisting].map((finding) => finding.id).sort()).toEqual(beforeIds);
    expect([...output.persisting, ...output.introduced].map((finding) => finding.id).sort()).toEqual(afterIds);
  });

  it("reports persisting findings with the current evidence", async () => {
    const before = await auditPage({ html: BEFORE_HTML, goal: "signup" });
    const after = await auditPage({ html: BEFORE_HTML, goal: "signup" });
    const output = compareAudits(before, after, []);

    expect(output.comparison.verdict).toBe("unchanged");
    expect(output.comparison.persisting_count).toBe(before.findings.length);
    expect(output.resolved).toEqual([]);
    expect(output.introduced).toEqual([]);
    expect(output.comparison.summary).toContain("0 resolved");
    expect(output.next[0]).toContain("The highest-impact remaining");
  });

  it("reports mixed when the score rises but a new finding appears", async () => {
    const base = `<!doctype html><html lang="en"><head><title>Acme — ship pages that convert</title><meta name="description" content="Acme gives teams production-ready sections so a landing page ships in an afternoon, not a quarter."></head><body><header><nav><a href="/">Acme</a></nav></header><main><h1>Ship the page this afternoon</h1><p>Acme gives you production-ready sections, analytics and experiments without a redesign project. Used by 1,200 teams to launch faster, with copy notes that make every section convert.</p><h2>Why teams switch</h2><p>Every section is measured, every experiment is reproducible, and the whole page is built from components your team can edit. Customers say the first launch takes an afternoon instead of a quarter.</p><h2>What you get</h2><p>Start with a free plan and upgrade only when your agent gets busy. Limits are enforced per account and explained inside every response. Cancel anytime; no card required for the trial.</p><footer><a href="/contact">Contact</a><a href="/privacy">Privacy</a></footer></main></body></html>`;
    const before = await auditPage({ html: base, goal: "signup" });
    const afterHtml = base
      .replace("<head>", '<head><meta name="viewport" content="width=device-width, initial-scale=1">')
      .replace("</h1>", "</h1><button>Submit</button>");
    const after = await auditPage({ html: afterHtml, goal: "signup" });
    const output = compareAudits(before, after, []);

    expect(output.delta.overall).toBeGreaterThan(0);
    expect(output.comparison.verdict).toBe("mixed");
    expect(output.resolved.map((finding) => finding.id)).toContain("cta-missing");
    expect(output.introduced.map((finding) => finding.id)).toContain("cta-vague");
    expect(output.next[0]).toContain("new finding");
  });

  it("treats the reverse direction as a regression with introduced findings", async () => {
    const before = await auditPage({ html: BEFORE_HTML, goal: "signup" });
    const after = await auditPage({ html: AFTER_HTML, goal: "signup" });
    const output = compareAudits(after, before, []);

    expect(output.delta.overall).toBeLessThan(0);
    expect(output.comparison.verdict).toBe("regressed");
    expect(output.introduced.length).toBeGreaterThan(0);
    expect(output.resolved).toEqual([]);
    expect(output.next[0]).toContain("new finding");
  });
});

describe("verify_fix input", () => {
  it("requires exactly one source per side", () => {
    expect(VerifyFixInput.safeParse({ before_html: BEFORE_HTML, after_html: AFTER_HTML }).success).toBe(true);
    expect(
      VerifyFixInput.safeParse({ before_url: "https://a.example", before_html: BEFORE_HTML, after_url: "https://b.example" })
        .success,
    ).toBe(false);
    expect(VerifyFixInput.safeParse({ before_url: "https://a.example", after_url: "https://b.example" }).success).toBe(
      true,
    );
    expect(VerifyFixInput.safeParse({}).success).toBe(false);
    expect(VerifyFixInput.safeParse({ before_html: BEFORE_HTML }).success).toBe(false);
  });

  it("caps each inline snapshot by UTF-8 bytes, not characters", () => {
    const huge = `<html><body><h1>${"x".repeat(250_001)}</h1></body></html>`;
    expect(VerifyFixInput.safeParse({ before_html: huge, after_html: AFTER_HTML }).success).toBe(false);

    const multibyte = (chars: number) => `<p>${"é".repeat(chars)}</p>`;
    expect(VerifyFixInput.safeParse({ before_html: multibyte(124_000), after_html: AFTER_HTML }).success).toBe(true);
    expect(VerifyFixInput.safeParse({ before_html: multibyte(125_001), after_html: AFTER_HTML }).success).toBe(false);
  });
});

describe("verify_fix execution", () => {
  it("audits both URLs once each and names them in the result", async () => {
    mocks.safeFetchHtml.mockImplementation(async (url: string) =>
      fetched(url.includes("before") ? BEFORE_HTML : AFTER_HTML, url),
    );

    const output = await verifyFix({
      before_url: "https://before.example.com",
      after_url: "https://after.example.com",
      goal: "signup",
    });

    expect(mocks.safeFetchHtml).toHaveBeenCalledTimes(2);
    expect(mocks.safeFetchHtml).toHaveBeenCalledWith("https://before.example.com", { maxBytes: 3_000_000 });
    expect(mocks.safeFetchHtml).toHaveBeenCalledWith("https://after.example.com", { maxBytes: 3_000_000 });
    expect(output.before.source).toBe("url");
    expect(output.before.status).toBe(200);
    expect(output.before.ttfb_ms).toBe(42);
    expect(output.after.value).toBe("https://after.example.com");
    expect(output.comparison.verdict).toBe("improved");
    expect(output.notes.some((note) => note.includes("fetched live"))).toBe(true);
    expect(output.notes[0]).toContain("caller-supplied");
  });

  it("marks inline snapshots so response-time checks are not implied", async () => {
    mocks.safeFetchHtml.mockImplementation(async (url: string) => fetched(AFTER_HTML, url));

    const output = await verifyFix({
      before_html: BEFORE_HTML,
      after_url: "https://after.example.com",
      goal: "signup",
    });

    expect(mocks.safeFetchHtml).toHaveBeenCalledTimes(1);
    expect(output.before.source).toBe("html");
    expect(output.before.status).toBeNull();
    expect(output.after.source).toBe("url");
    expect(output.notes.some((note) => note.includes("saved snapshot"))).toBe(true);
  });

  it("warns when both sides resolve to the same URL", async () => {
    mocks.safeFetchHtml.mockImplementation(async () => fetched(AFTER_HTML, "https://example.com/"));

    const output = await verifyFix({
      before_url: "https://example.com/",
      after_url: "https://example.com",
      goal: "signup",
    });

    expect(output.comparison.verdict).toBe("unchanged");
    expect(output.notes.some((note) => note.includes("same URL"))).toBe(true);
  });

  it("excludes a URL-only rule when the sides use different source types", async () => {
    mocks.safeFetchHtml.mockImplementation(async (url: string) => ({
      ...fetched(BEFORE_HTML, url),
      ttfbMs: 1500,
    }));

    const output = await verifyFix({
      before_url: "https://slow.example.com",
      after_html: BEFORE_HTML,
      goal: "signup",
    });

    expect(output.resolved.some((finding) => finding.id === "slow-ttfb")).toBe(false);
    expect(output.introduced.some((finding) => finding.id === "slow-ttfb")).toBe(false);
    expect(output.comparison.verdict).toBe("unchanged");
    expect(output.comparison.excluded_findings).toEqual(["slow-ttfb"]);
    expect(output.comparison.summary).toContain("Excluded from the finding diff");
    expect(output.notes.some((note) => note.includes("excluded"))).toBe(true);
  });

  it("does not treat a response-time difference as a fix", async () => {
    mocks.safeFetchHtml.mockImplementation(async (url: string) => ({
      ...fetched(AFTER_HTML, url),
      ttfbMs: url.includes("slow") ? 1500 : 42,
    }));

    const output = await verifyFix({
      before_url: "https://slow.example.com",
      after_url: "https://fast.example.com",
      goal: "signup",
    });

    expect(output.resolved).toEqual([]);
    expect(output.introduced).toEqual([]);
    expect(output.comparison.verdict).toBe("unchanged");
    expect(output.comparison.excluded_findings).toEqual(["slow-ttfb"]);
    expect(output.comparison.delta_basis).toBe("full_audit");
    expect(output.comparison.summary.startsWith("Unchanged. ")).toBe(true);
    expect(output.delta.overall).toBeGreaterThan(0);
    expect(output.next[0]).toContain("response-time-only");
  });

  it("names the side whose fetch failed", async () => {
    mocks.safeFetchHtml.mockImplementation(async (url: string) => {
      if (url.includes("after")) throw new UnsafeUrlError("Could not resolve after.example.com.");
      return fetched(BEFORE_HTML, url);
    });

    await expect(
      verifyFix({
        before_url: "https://before.example.com",
        after_url: "https://after.example.com",
        goal: "signup",
      }),
    ).rejects.toMatchObject({
      status: 400,
      code: "audit_fetch_failed",
      message: "After page: Could not resolve after.example.com.",
    });
  });

  it("ships a hermetic registry example that validates against the published schema", async () => {
    const definition = TOOLS.verify_fix;
    const result = await definition.run(definition.examples[0], {
      appUrl: "https://tact.dev",
      now: new Date("2026-12-01T00:00:00.000Z"),
      allowLlm: false,
    });

    expect(definition.outputSchema.safeParse(result.output).success).toBe(true);
    expect(result.tokensIn + result.tokensOut).toBe(0);
    expect(result.model).toBeNull();
    expect(mocks.safeFetchHtml).not.toHaveBeenCalled();

    const output = result.output as { comparison: { verdict: string }; persisting: unknown[] };
    expect(output.comparison.verdict).toBe("improved");
    expect(output.persisting.length).toBeGreaterThan(0);
  });
});
