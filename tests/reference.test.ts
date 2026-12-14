import { describe, expect, it } from "vitest";
import { applyPatch, PageDocSchema } from "../src/lib/projects/patch";
import { readReference, reorderSections } from "../src/lib/projects/reference";
import { remixFromBrief, RemixInput } from "../src/lib/projects/remix";
import { buildTemplate, parseTemplateSlug } from "../src/lib/templates/catalog";
import { renderPage } from "../src/lib/templates/render";

const PHOTO_SITE = `<!doctype html><html><head><title>Orchard</title><style>
  :root{--bg:#ffffff}
  body{background:var(--bg);color:#1d1d1f;font-family:"Helvetica Neue",Arial,sans-serif}
  h1,h2,h3,p{font-family:"Helvetica Neue",Arial,sans-serif}
  .btn{background:#0071e3;border-radius:8px}.link{color:#0071e3}.pill{background:#0071e3;border-radius:8px}
  .card{border-radius:8px}
</style></head><body>
  <header><nav>SECRET NAV WORDS</nav></header>
  <section class="hero"><picture><img src="/secret-hero.jpg" alt="x"></picture><h1>SECRET HEADLINE</h1></section>
  <section><picture><img src="/b.jpg" alt=""></picture></section>
  <section><picture><img src="/c.jpg" alt=""></picture></section>
</body></html>`;

const DARK_MONO = `<html><head><style>
  html{background:#0b0d10} body{font-family:"JetBrains Mono",monospace;color:#e6e6e6}
  code,pre{font-family:"JetBrains Mono",ui-monospace,monospace}
  h1,h2{font-family:"JetBrains Mono",monospace} p{font-family:"JetBrains Mono",monospace} a{font-family:Menlo,monospace}
  .a{color:#22c55e}.b{background:#22c55e}.c{border-color:#22c55e;border-radius:0}
</style></head><body><h1>Terminal things</h1></body></html>`;

describe("reference reader", () => {
  it("reads the look of a light, picture-led site", () => {
    const traits = readReference(PHOTO_SITE, "https://orchard.example/");
    expect(traits.scheme).toBe("light");
    expect(traits.accent?.toLowerCase()).toBe("#0071e3");
    expect(traits.heroMedia).toBe(true);
    expect(["cinematic", "atelier"]).toContain(traits.direction);
    expect(traits.borrowed.length).toBeGreaterThan(2);
  });

  it("reads a dark, monospaced site as a blueprint", () => {
    const traits = readReference(DARK_MONO, "https://term.example/");
    expect(traits.scheme).toBe("dark");
    expect(traits.direction).toBe("blueprint");
  });

  it("never carries the reference's words or image links", () => {
    const traits = readReference(PHOTO_SITE, "https://orchard.example/");
    const dump = JSON.stringify(traits);
    expect(dump).not.toMatch(/SECRET/);
    expect(dump).not.toMatch(/secret-hero/);
  });

  it("reorders only the sections the page already has, nav first and footer last", () => {
    const out = reorderSections(["nav", "hero", "features", "steps", "cta", "footer"], ["hero", "steps", "features", "pricing"]);
    expect(out[0]).toBe("nav");
    expect(out.at(-1)).toBe("footer");
    expect([...out].sort()).toEqual(["nav", "hero", "features", "steps", "cta", "footer"].sort());
    expect(out.indexOf("steps")).toBeLessThan(out.indexOf("features"));
  });
});

describe("remix from a brief", () => {
  const input = RemixInput.parse({
    business: {
      name: "Cluj Keebs",
      description: "Hand-built mechanical keyboards. Tuned and lubed before they ship.",
      cta: "Shop keyboards",
      features: [
        { title: "Built by hand", body: "Every board is assembled and tested on a bench." },
        { title: "Tuned stabilisers", body: "No rattle on the long keys." },
        { title: "Your layout", body: "65%, 75% or TKL." },
      ],
    },
    reference_url: "https://orchard.example/",
  });

  it("uses only the brief's words in the reference's look", () => {
    const traits = readReference(PHOTO_SITE, "https://orchard.example/");
    const result = remixFromBrief(input, traits);
    expect(PageDocSchema.safeParse(result.doc).success).toBe(true);
    expect(result.doc.content.headline).toBe("Hand-built mechanical keyboards.");
    expect(result.doc.content.subhead).toBe("Tuned and lubed before they ship.");
    expect(result.doc.style.direction).toBe(traits.direction);
    expect(result.doc.sections).not.toContain("quote");
    expect(result.doc.sections).not.toContain("pricing");
    expect(result.reference?.url).toBe("https://orchard.example/");
    const html = renderPage(result.doc);
    expect(html).toContain("Cluj Keebs");
    expect(html).not.toMatch(/SECRET|secret-hero|Orchard/);
  });

  it("returns photograph briefs for the business, with a labelled stand-in from the library", () => {
    const result = remixFromBrief(input);
    expect(result.doc.images?.hero?.prompt).toMatch(/Cluj Keebs/);
    expect(result.doc.images?.hero?.src).toBe("/photos/devtools.webp");
    expect(result.doc.images?.hero?.credit).toMatch(/Stand-in/);
  });

  it("leaves the picture empty when no library photograph fits", () => {
    const result = remixFromBrief(RemixInput.parse({ business: { name: "Zorb", description: "Quantum widgets for llamas." } }));
    expect(result.doc.images?.hero?.src).toBeUndefined();
    expect(result.doc.images?.hero?.prompt).toMatch(/Zorb/);
  });

  it("needs exactly one source", () => {
    expect(RemixInput.safeParse({ reference_url: "https://a.example/" }).success).toBe(false);
    expect(RemixInput.safeParse({ url: "https://a.example/", business: { name: "A", description: "B co" } }).success).toBe(false);
  });
});

describe("page images", () => {
  const doc = buildTemplate(parseTemplateSlug("saas_landing--coffee--cinematic")!);

  it("ships a photograph with every photo-led template", () => {
    expect(doc.images?.hero?.src).toBe("/photos/coffee.webp");
    const html = renderPage(doc, { assetBase: "https://www.tactmcp.com" });
    expect(html).toContain('src="https://www.tactmcp.com/photos/coffee.webp"');
    expect(html).toMatch(/<img[^>]+alt="[^"]+"/);
  });

  it("lets an agent replace a photograph and rejects unsafe links", () => {
    const next = applyPatch(doc, { set: { "images.hero": { src: "https://cdn.example.com/a.webp", alt: "A flat white on a oak bar" } } });
    expect(next.doc.images?.hero?.src).toBe("https://cdn.example.com/a.webp");
    expect(renderPage(next.doc)).toContain("https://cdn.example.com/a.webp");
    expect(() => applyPatch(doc, { set: { "images.hero": { src: "javascript:alert(1)", alt: "x" } } })).toThrow();
    expect(() => applyPatch(doc, { set: { "images.hero": { src: "http://insecure.example/a.png", alt: "x" } } })).toThrow();
  });
});
