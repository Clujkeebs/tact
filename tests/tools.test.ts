import { beforeAll, describe, expect, it } from "vitest";
import { TOOL_LIST } from "../src/lib/tools";
import { isUnlimitedTool, unlimitedToolsFor } from "../src/lib/tool-plans";
import { auditPage } from "../src/lib/tools/audit-page";
import { chooseImages } from "../src/lib/tools/choose-images";
import { getLayoutPatterns } from "../src/lib/tools/layout-patterns";
import { deterministicVariants } from "../src/lib/tools/optimize-copy";
import { pickColors } from "../src/lib/tools/pick-colors";
import { pickFonts } from "../src/lib/tools/pick-fonts";

beforeAll(() => {
  delete process.env.ANTHROPIC_API_KEY;
});

const GOOD_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Taste — design intelligence for AI agents</title>
  <meta name="description" content="Six tools that give your coding agent taste: fonts, colour, copy, imagery, layout and page audits over MCP and the REST API." />
  <link rel="canonical" href="https://example.com/" />
  <meta property="og:title" content="Taste" />
  <meta property="og:description" content="Design intelligence for AI agents." />
</head>
<body>
  <header><nav><a href="/">Home</a><a href="/pricing">Pricing</a></nav></header>
  <main>
    <h1>Give your agent taste</h1>
    <p>Six tools return structured design decisions your agent can apply immediately, with WCAG contrast checks and conversion scoring built into every response.</p>
    <a href="/signup">Start free — no card</a>
    <h2>Trusted by teams that ship</h2>
    <p>Used by 1,400 teams. SOC 2 compliant, with a 30-day money-back guarantee on every paid plan. No setup fees and no annual lock-in.</p>
    <h2>What customers say</h2>
    <blockquote>“It replaced three prompt templates and an entire design review cycle.” — Ana Ruiz, Acme</blockquote>
    <p>Every tool is cached, versioned and documented. The deterministic tools run on curated datasets, so the same brief returns the same tokens, and an audit produces the same prioritized fixes next week.</p>
    <form>
      <label for="email">Email</label>
      <input id="email" type="email" autocomplete="email" />
      <button type="submit">Get started</button>
    </form>
    <p>Start with the free plan and upgrade only when your agent gets busy. Limits are enforced per account and explained inside the response your agent sees, including the exact upgrade link.</p>
    <img src="/hero.webp" alt="A dashboard showing a page audit score of 92" width="1200" height="630" loading="lazy" />
  </main>
  <footer>
    <a href="/contact">Contact</a>
    <a href="/privacy">Privacy</a>
    <a href="mailto:hi@example.com">Email</a>
  </footer>
</body>
</html>`;

const BAD_HTML = `<!doctype html>
<html>
<head><title>Untitled</title></head>
<body>
  <div style="width:1200px">
    <h1>Welcome</h1>
    <h1>Our product</h1>
    <div style="font-size:9px">We do things differently.</div>
    <p>Click here to find out more about what we offer and why you should care about it in general.</p>
    <img src="a.png"><img src="b.png"><img src="c.png"><img src="d.png">
    <script src="/a.js"></script><script src="/b.js"></script><script src="/c.js"></script>
    <script src="/d.js"></script><script src="/e.js"></script><script src="/f.js"></script>
    <script src="/g.js"></script><script src="/h.js"></script><script src="/i.js"></script>
    <script src="/j.js"></script><script src="/k.js"></script><script src="/l.js"></script>
    <script src="/m.js"></script><script src="/n.js"></script><script src="/o.js"></script>
    <script src="/p.js"></script>
  </div>
</body>
</html>`;

describe("tool contracts", () => {
  it("derives plan gates from the registry, not a second table", () => {
    expect(unlimitedToolsFor("builder")).toEqual(["audit_page"]);
    expect(unlimitedToolsFor("pro")).toEqual([]);
    expect(isUnlimitedTool("builder", "audit_page")).toBe(true);
    expect(isUnlimitedTool("pro", "audit_page")).toBe(false);
    expect(isUnlimitedTool("builder", "not_a_tool")).toBe(false);
  });

  it("validates every example against its published output schema", async () => {
    for (const definition of TOOL_LIST) {
      const result = await definition.run(definition.examples[0], {
        appUrl: "http://localhost:3001",
        now: new Date("2026-12-01T00:00:00.000Z"),
        allowLlm: false,
      });
      const parsed = definition.outputSchema.safeParse(result.output);
      if (!parsed.success) {
        throw new Error(`${definition.name} output failed schema: ${JSON.stringify(parsed.error.issues.slice(0, 4))}`);
      }
      expect(parsed.success).toBe(true);
    }
  });
});

describe("pick_fonts", () => {
  it("is deterministic for the same brief", () => {
    const input = { vibe: "technical, editorial, bold", industry: "developer tools", use_case: "landing" as const, count: 2 };
    expect(pickFonts(input)).toEqual(pickFonts(input));
  });

  it("respects count, exclusions and returns Google Fonts URLs plus a full scale", () => {
    const output = pickFonts({ vibe: "editorial, premium", industry: "media", count: 1, exclude: ["Inter"] });
    expect(output.pairs).toHaveLength(1);
    expect(output.pairs[0].body.family).not.toBe("Inter");
    expect(output.pairs[0].heading.google_fonts_url).toContain("fonts.googleapis.com/css2");
    expect(output.pairs[0].scale.length).toBeGreaterThanOrEqual(7);
    expect(output.pairs[0].css.heading).toContain("--font-heading");
    expect(output.pairs[0].tailwind.fontFamily.heading[0]).toBe(output.pairs[0].heading.family);
    expect(output.recommendation.pair_id).toBe(output.pairs[0].id);
  });

  it("never exceeds the documented three-pair cap", () => {
    const output = pickFonts({ vibe: "warm, friendly", count: 3 });
    expect(output.pairs.length).toBeLessThanOrEqual(3);
    expect(output.pairs.length).toBeGreaterThan(0);
  });
});

describe("pick_colors", () => {
  it("returns only WCAG AA text pairs, with measured ratios", () => {
    const output = pickColors({ mood: "technical, bold, editorial", industry: "developer tools", scheme: "both", count: 3 });
    expect(output.palettes.length).toBeGreaterThan(0);
    for (const palette of output.palettes) {
      expect(palette.wcag.aa_text).toBe(true);
      expect(palette.wcag.worst_ratio).toBeGreaterThanOrEqual(4.5);
      for (const pair of palette.contrast) {
        expect(pair.passes_aa, `${palette.id}: ${pair.pair} = ${pair.ratio}`).toBe(true);
        expect(pair.ratio).toBeLessThanOrEqual(21);
      }
      expect(palette.css).toContain("--color-background");
      expect(palette.css).toContain("--color-accent");
      expect(palette.roles.background).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it("derives a palette from a base colour and keeps it accessible", () => {
    const output = pickColors({ base_color: "#FF5C39", scheme: "dark", count: 1 });
    const derived = output.palettes[0];
    expect(derived.id).toContain("ff5c39");
    expect(derived.scheme).toBe("dark");
    expect(derived.wcag.aa_text).toBe(true);
  });

  it("is deterministic", () => {
    const input = { mood: "calm, premium", scheme: "dark" as const, count: 2 };
    expect(pickColors(input)).toEqual(pickColors(input));
  });
});

describe("optimize_copy", () => {
  it("produces variants with no unfilled placeholders", () => {
    const variants = deterministicVariants({
      kind: "headline",
      product: "Taste",
      audience: "developers",
      benefit: "ship pages that convert",
      problem: "guessing at design",
      count: 4,
    });
    expect(variants.length).toBeGreaterThan(0);
    for (const variant of variants) {
      expect(variant.text).not.toMatch(/\{\w+\}/);
      expect(variant.text.length).toBeGreaterThan(4);
      expect(variant.rationale.length).toBeGreaterThan(10);
      expect(variant.length_words).toBe(variant.text.split(/\s+/).filter(Boolean).length);
    }
  });

  it("skips formulas that would need data the caller did not provide", () => {
    const variants = deterministicVariants({ kind: "cta", product: "Taste", count: 6 });
    for (const variant of variants) {
      expect(variant.text).not.toMatch(/undefined|null|\{\w+\}/);
      expect(variant.text).not.toMatch(/Start\s+free\s+free/i);
    }
  });

  it("uses no model when generation is disabled", async () => {
    const definition = TOOL_LIST.find((tool) => tool.name === "optimize_copy")!;
    const result = await definition.run(
      { kind: "headline", product: "Acme", benefit: "ship faster", count: 2 },
      { appUrl: "http://localhost:3001", now: new Date(), allowLlm: false },
    );
    const output = result.output as { model: string | null; variants: unknown[] };
    expect(output.model).toBeNull();
    expect(output.variants.length).toBeGreaterThan(0);
    expect(result.tokensIn + result.tokensOut).toBe(0);
  });
});

describe("choose_images", () => {
  it("returns both stock sources with usable search URLs and alt text", () => {
    const output = chooseImages({ niche: "fintech", section: "hero", orientation: "landscape", count: 3 });
    const sources = new Set(output.searches.map((search) => search.source));
    expect(sources.has("unsplash")).toBe(true);
    expect(sources.has("pexels")).toBe(true);
    for (const search of output.searches) {
      expect(search.url.startsWith("https://")).toBe(true);
      expect(search.query.length).toBeGreaterThan(2);
    }
    expect(output.alt_text[0].length).toBeGreaterThan(10);
    expect(output.generation_prompt).toContain("fintech");
    expect(output.direction.avoid.length).toBeGreaterThan(0);
  });

  it("falls back gracefully for an unknown niche", () => {
    const output = chooseImages({ niche: "artisanal lamp shades", section: "feature", orientation: "square", count: 2 });
    expect(output.searches.length).toBeGreaterThan(0);
    expect(output.notes.length).toBeGreaterThan(0);
  });
});

describe("audit_page", () => {
  it("scores a good page higher than a bad one and prioritizes findings", async () => {
    const good = await auditPage({ html: GOOD_HTML, goal: "signup", viewport: "both" });
    const bad = await auditPage({ html: BAD_HTML, goal: "signup", viewport: "both" });

    expect(good.scores.overall).toBeGreaterThan(bad.scores.overall);
    expect(good.scores.overall).toBeGreaterThanOrEqual(70);
    expect(bad.scores.overall).toBeLessThan(60);
    expect(good.findings.some((finding) => finding.id === "cta-missing")).toBe(false);
    expect(bad.findings.some((finding) => finding.id === "cta-missing")).toBe(true);
    expect(bad.findings.some((finding) => finding.id === "viewport-missing")).toBe(true);

    const ids = new Set(good.findings.map((finding) => finding.id));
    for (const priority of good.priorities) {
      expect(ids.has(priority.finding_id)).toBe(true);
      expect(priority.rank).toBeGreaterThan(0);
    }
    expect(good.quick_wins.every((win) => typeof win === "string" && win.length > 10)).toBe(true);
    expect(good.stats.words).toBeGreaterThan(120);
  });

  it("rejects documents with no parseable content", async () => {
    await expect(auditPage({ html: "<html><head></head><body></body></html>", goal: "signup", viewport: "both" })).rejects.toMatchObject({
      code: "audit_empty_document",
    });
  });
});

describe("get_layout_patterns", () => {
  it("resolves aliases and trims sections", () => {
    const output = getLayoutPatterns({ page_type: "landing page", include_markup: false, max_sections: 4 });
    expect(output.pattern.page_type).toBe("saas_landing");
    expect(output.pattern.sections).toHaveLength(4);
    expect(output.pattern.markup).toBeUndefined();
    expect(output.alternatives.length).toBeGreaterThan(0);
  });

  it("includes markup when asked", () => {
    const output = getLayoutPatterns({ page_type: "pricing", include_markup: true });
    expect(output.pattern.page_type).toBe("pricing");
    expect(output.pattern.markup).toContain("<section");
  });

  it("explains when the page type is unknown", () => {
    const output = getLayoutPatterns({ page_type: "holographic menu", include_markup: false });
    expect(output.pattern.page_type).toBe("saas_landing");
    expect(output.next[0]).toContain("did not match");
  });
});
