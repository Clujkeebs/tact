import { describe, expect, it } from "vitest";
import { designLogo } from "../src/lib/tools/design-logo";
import { FORMAT_SPECS, makeCreatives } from "../src/lib/tools/make-creatives";
import { CREATIVE_FORMATS, DesignLogoInput, DesignLogoOutput, MakeCreativesInput, MakeCreativesOutput } from "../src/lib/tools/schemas-brand";
import { contrastRatio } from "../src/lib/wcag";

const logo = (input: Record<string, unknown>) => designLogo(DesignLogoInput.parse(input));
const creatives = (input: Record<string, unknown>) => makeCreatives(MakeCreativesInput.parse(input));

function wellFormed(svg: string) {
  expect(svg.startsWith("<svg xmlns=\"http://www.w3.org/2000/svg\"")).toBe(true);
  expect(svg.endsWith("</svg>")).toBe(true);
  expect(svg).not.toMatch(/<script|on[a-z]+=|javascript:/i);
}

describe("design_logo", () => {
  it("returns valid, deterministic concepts with every file a product needs", () => {
    const input = { brand: "Tact", industry: "developer tools", vibe: "technical, editorial", scheme: "dark", count: 3 };
    const first = logo(input);
    expect(DesignLogoOutput.parse(first)).toBeTruthy();
    expect(logo(input)).toEqual(first);
    expect(first.concepts).toHaveLength(3);
    expect(new Set(first.concepts.map((c) => c.id)).size).toBe(3);
    // Starting points lead with what Tact does properly (type), and end on a stock symbol.
    expect(first.concepts.map((c) => c.kind)).toEqual(["wordmark", "monogram", "symbol"]);
    expect(first.review).toBeNull();
    for (const concept of first.concepts) {
      for (const svg of Object.values(concept.svg)) wellFormed(svg);
      expect(concept.svg.favicon).toContain('width="32" height="32"');
      expect(concept.svg.app_icon).toContain('width="512" height="512"');
      expect(contrastRatio(concept.colors.primary, concept.colors.paper)).toBeGreaterThanOrEqual(3);
      expect(concept.contrast.passes).toBe(true);
    }
  });

  it("matches symbols to the brief and lets style choose what leads", () => {
    const dev = logo({ brand: "Forge", industry: "developer tools api", style: "symbol", count: 1 });
    expect(["bracket", "stack"]).toContain(dev.concepts[0].symbol);
    const health = logo({ brand: "Calma", industry: "wellness", vibe: "calm, organic, green", style: "symbol", count: 1 });
    expect(["leaf", "wave", "orbit"]).toContain(health.concepts[0].symbol);
    expect(logo({ brand: "Paper Trail", style: "monogram", count: 2 }).concepts[0]).toMatchObject({ kind: "monogram", name: "PT monogram" });
    expect(logo({ brand: "Acme", style: "wordmark", count: 1 }).concepts[0].kind).toBe("wordmark");
  });

  it("escapes the brand and tagline instead of injecting markup", () => {
    const out = logo({ brand: '<script>x</script>"&', tagline: "a<b", style: "monogram", count: 1 });
    for (const svg of Object.values(out.concepts[0].svg)) wellFormed(svg);
    expect(out.concepts[0].svg.horizontal).toContain("&lt;script&gt;");
    expect(out.concepts[0].svg.stacked).toContain("a&lt;b");
  });

  it("uses the brand colour when one is given", () => {
    const out = logo({ brand: "Verde", base_color: "#1f7a4d", count: 1 });
    expect(out.concepts[0].colors.primary).toMatch(/^#[0-9A-F]{6}$/i);
  });
});

describe("design_logo as a coach", () => {
  const base = { brand: "Cluj Keebs", industry: "custom mechanical keyboards", vibe: "technical, warm", scheme: "dark" };

  it("briefs the agent on the name, the business and what to avoid", () => {
    const { brief, recommendation, next } = logo(base);
    expect(brief.name_notes.join(" ")).toMatch(/initials C and K/);
    expect(brief.name_notes.join(" ")).toMatch(/double "ee"/);
    expect(brief.directions.map((d) => d.id)).toEqual(["idea", "letter", "wordmark"]);
    expect(brief.directions[0].idea).toMatch(/key|switch/i);
    expect(brief.avoid.join(" ")).toMatch(/whole keyboard outline/i);
    expect(brief.construction.view_box).toBe("0 0 64 64");
    expect(brief.gates).toHaveLength(9);
    expect(recommendation.why).toMatch(/mark_svg/);
    expect(next[0]).toMatch(/brief/);
    // Short tokens match whole words only: a repair shop is not an AI company.
    expect(logo({ brand: "Fixit", industry: "bike repair" }).brief.avoid.join(" ")).not.toMatch(/brain|robot/i);
  });

  it("passes a clean mark and builds every file around it", () => {
    const { mark, paper } = logo(base).brief.construction.colors;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="6" y="6" width="52" height="52" rx="12" fill="${mark}"/><rect x="18" y="14" width="28" height="28" rx="6" fill="${paper}"/></svg>`;
    const out = logo({ ...base, mark_svg: svg });
    expect(DesignLogoOutput.parse(out)).toBeTruthy();
    expect(out.review).toMatchObject({ passes: true, score: 100, fixes: [] });
    expect(out.review?.checks.map((check) => check.id)).toEqual(out.brief.gates.map((gate) => gate.id));
    expect(out.concepts).toHaveLength(3);
    expect(out.concepts[0]).toMatchObject({ kind: "custom", symbol: "custom" });
    expect(out.concepts[0].colors.primary).toBe(mark.toUpperCase());
    for (const file of Object.values(out.concepts[0].svg)) wellFormed(file);
    expect(out.concepts[0].svg.mark).toContain('rx="12"');
    // On the app icon the mark is reversed, and its cut-out takes the tile colour.
    expect(out.concepts[0].svg.app_icon).toContain(`<rect x="18" y="14" width="28" height="28" rx="6" fill="${mark}"/>`);
    expect(out.recommendation.concept_id).toBe(out.concepts[0].id);
    expect(logo({ ...base, mark_svg: svg })).toEqual(out);
  });

  it("fails a careless mark with a fix for every gate, and strips anything unsafe", () => {
    const svg =
      '<svg viewBox="0 0 100 60" onload="x()"><defs><linearGradient id="g"><stop offset="0" stop-color="red"/></linearGradient></defs>' +
      '<script>alert(1)</script><text x="2" y="20">CK</text><circle cx="20" cy="20" r="8" fill="url(#g)" style="filter:blur(2px)" onclick="x()"/>' +
      '<path d="M5 5 L20 5" stroke="#222" stroke-width="0.5" fill="none"/><image href="https://example.com/a.png"/><use href="https://example.com/x.svg#a"/></svg>';
    const out = logo({ ...base, mark_svg: svg });
    const failed = new Set(out.review?.checks.filter((check) => !check.ok).map((check) => check.id));
    expect([...failed].sort()).toEqual(["contrast", "fills_canvas", "flat", "no_live_text", "self_contained", "stroke", "view_box"]);
    expect(out.review?.passes).toBe(false);
    expect(out.review?.fixes).toHaveLength(failed.size);
    expect(out.next[0]).toMatch(/review\.fixes/);
    for (const file of Object.values(out.concepts[0].svg)) {
      wellFormed(file);
      expect(file).not.toMatch(/<text|<image|linearGradient|example\.com|style=/);
    }
  });

  it("falls back to the starting points when the markup has nothing to draw", () => {
    const out = logo({ ...base, mark_svg: "<svg viewBox='0 0 64 64'><text>hello</text></svg>" });
    expect(out.review?.passes).toBe(false);
    expect(out.concepts[0].kind).toBe("wordmark");
    expect(() => DesignLogoInput.parse({ ...base, mark_svg: "just some words, not markup" })).toThrow();
  });

  it("flags too many shapes, too many colours and artwork outside the canvas", () => {
    const shapes = Array.from({ length: 10 }, (_, i) => `<rect x="${i * 8}" y="10" width="6" height="40" fill="${["#F0A08A", "#8AF0A0", "#A08AF0"][i % 3]}"/>`).join("");
    const out = logo({ ...base, mark_svg: `<svg viewBox="0 0 64 64">${shapes}</svg>` });
    const failed = out.review?.checks.filter((check) => !check.ok).map((check) => check.id);
    expect(failed).toEqual(["simple", "colors", "fills_canvas"]);
  });
});

describe("make_creatives", () => {
  const base = { product: "Tact", headline: "Give your coding agent taste", benefit: "design decisions as JSON", cta: "Start free" };

  it("produces every format at the platform's exact size with passing checks", () => {
    const out = creatives({ ...base, formats: [...CREATIVE_FORMATS], url: "tact.dev" });
    expect(MakeCreativesOutput.parse(out)).toBeTruthy();
    expect(out.creatives.map((c) => c.format)).toEqual([...CREATIVE_FORMATS]);
    for (const creative of out.creatives) {
      const spec = FORMAT_SPECS[creative.format];
      expect([creative.width, creative.height]).toEqual([spec.width, spec.height]);
      expect(creative.svg).toContain(`width="${spec.width}" height="${spec.height}"`);
      wellFormed(creative.svg);
      expect(creative.file_name).toMatch(new RegExp(`${spec.width}x${spec.height}\\.svg$`));
      expect(creative.checks.find((check) => check.rule.startsWith("Text contrast"))?.ok).toBe(true);
      expect(creative.checks.find((check) => check.rule.startsWith("Button contrast"))?.ok).toBe(true);
    }
    expect(makeCreatives(MakeCreativesInput.parse({ ...base, formats: [...CREATIVE_FORMATS], url: "tact.dev" }))).toEqual(out);
  });

  it("writes headlines only from the user's words and prints proof only when given", () => {
    const out = creatives({ product: "Ledger", benefit: "close your books in a day", audience: "freelancers", formats: ["og"] });
    expect(out.copy.headline).toBe("Close your books in a day");
    expect(out.copy.headline_variants).toContain("Ledger for freelancers");
    expect(out.creatives[0].svg).not.toMatch(/\d+%|\d+,\d{3}|customers|★/);
    const withProof = creatives({ ...base, proof: "Used by 40 design teams", formats: ["og"] });
    expect(withProof.creatives[0].svg).toContain("Used by 40 design teams");
  });

  it("flags a headline that is too long for a small placement", () => {
    const long = creatives({ ...base, headline: "A remarkably long headline that will never fit inside a medium rectangle ad unit at all", formats: ["display_mrec"] });
    const checks = long.creatives[0].checks;
    expect(checks.find((check) => check.rule.startsWith("Headline ≤"))?.ok).toBe(false);
  });

  it("requires a headline or a benefit and escapes text", () => {
    expect(MakeCreativesInput.safeParse({ product: "Tact" }).success).toBe(false);
    const out = creatives({ product: "<b>x</b>", headline: "Tom & Jerry's <tools>", formats: ["og"] });
    wellFormed(out.creatives[0].svg);
    expect(out.creatives[0].svg).toContain("Tom &amp; Jerry&apos;s &lt;tools&gt;");
  });
});

describe("audit_page form counting", () => {
  it("does not count honeypot or hidden fields as visible form fields", async () => {
    const { auditPage } = await import("../src/lib/tools/audit-page");
    const fields = (extra: string) => `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>Contact us today</title></head><body><main><h1>Contact</h1>
      <form><input name="name"><input type="email" name="email"><select name="topic"><option>a</option></select><textarea name="m"></textarea>${extra}<button>Send</button></form>
      <p>${"Words about the product and how support works. ".repeat(20)}</p></main></body></html>`;
    const honeypot = await auditPage({ html: fields('<input name="website" aria-hidden="true" tabindex="-1">'), goal: "signup" });
    expect(honeypot.findings.some((finding) => finding.id === "form-too-long")).toBe(false);
    const visible = await auditPage({ html: fields('<input name="company">'), goal: "signup" });
    expect(visible.findings.some((finding) => finding.id === "form-too-long")).toBe(true);
  });
});

describe("audit_page fixed widths", () => {
  it("flags a fixed width but not a max-width constraint", async () => {
    const { auditPage } = await import("../src/lib/tools/audit-page");
    const page = (style: string) => `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>Fixed width check for the audit</title></head><body><main><h1>Hello</h1><div style="${style}"><p>${"Copy about the page. ".repeat(40)}</p></div></main></body></html>`;
    expect((await auditPage({ html: page("max-width:780px"), goal: "read" })).findings.some((f) => f.id === "fixed-width")).toBe(false);
    expect((await auditPage({ html: page("width:980px"), goal: "read" })).findings.some((f) => f.id === "fixed-width")).toBe(true);
  });
});
