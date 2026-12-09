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
    expect(first.concepts.map((c) => c.kind)).toEqual(["symbol", "monogram", "symbol"]);
    for (const concept of first.concepts) {
      for (const svg of Object.values(concept.svg)) wellFormed(svg);
      expect(concept.svg.favicon).toContain('width="32" height="32"');
      expect(concept.svg.app_icon).toContain('width="512" height="512"');
      expect(contrastRatio(concept.colors.primary, concept.colors.paper)).toBeGreaterThanOrEqual(3);
      expect(concept.contrast.passes).toBe(true);
    }
  });

  it("matches symbols to the brief and lets style choose what leads", () => {
    const dev = logo({ brand: "Forge", industry: "developer tools api", count: 1 });
    expect(["bracket", "stack"]).toContain(dev.concepts[0].symbol);
    const health = logo({ brand: "Calma", industry: "wellness", vibe: "calm, organic, green", count: 1 });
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
