import { describe, expect, it } from "vitest";
import { designLogo } from "../src/lib/tools/design-logo";
import { FORMAT_SPECS, makeCreatives } from "../src/lib/tools/make-creatives";
import { CREATIVE_FORMATS, DesignLogoInput, DesignLogoOutput, MakeCreativesInput, MakeCreativesOutput } from "../src/lib/tools/schemas-brand";
import { contrastRatio } from "../src/lib/wcag";

const logo = (input: Record<string, unknown>) => designLogo(DesignLogoInput.parse(input));
/** Every size asked for: an answer holds about four, so this asks again for what was left out, as an agent would. */
const creatives = (input: Record<string, unknown>) => {
  const out = makeCreatives(MakeCreativesInput.parse(input));
  const all = [...out.creatives];
  for (let left = out.left_out; left.length; ) {
    const next = makeCreatives(MakeCreativesInput.parse({ ...input, formats: left }));
    all.push(...next.creatives);
    left = next.left_out;
  }
  const order = MakeCreativesInput.parse(input).formats;
  return { ...out, left_out: [], notes: out.notes.filter((note) => !/left out to keep this answer/.test(note)), creatives: all.sort((a, b) => order.indexOf(a.format) - order.indexOf(b.format)) };
};

function wellFormed(svg: string) {
  expect(svg.startsWith("<svg xmlns=\"http://www.w3.org/2000/svg\"")).toBe(true);
  expect(svg.endsWith("</svg>")).toBe(true);
  expect(svg).not.toMatch(/<script|on[a-z]+=|javascript:/i);
}

/** A mark an agent might send: a rounded tile with a cut-out, on the 64 grid, in the brief's own colours. */
function cleanMark(mark: string, paper: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="6" y="6" width="52" height="52" rx="12" fill="${mark}"/><rect x="18" y="14" width="28" height="28" rx="6" fill="${paper}"/></svg>`;
}

const count = (text: string, pattern: RegExp) => (text.match(pattern) ?? []).length;

describe("design_logo without a mark", () => {
  const base = { brand: "Cluj Keebs", industry: "custom mechanical keyboards", vibe: "technical, warm", scheme: "dark" };

  it("returns three starter logos, each passing every gate, and the brief", () => {
    const out = logo(base);
    expect(DesignLogoOutput.parse(out)).toBeTruthy();
    expect(Object.keys(out)).toEqual(["starters", "brief", "review", "kit", "install", "next"]);
    expect(out).toMatchObject({ review: null, kit: null, install: null });
    expect(out.starters.map((s) => s.id)).toEqual(["idea", "letter", "wordmark"]);
    for (const starter of out.starters) {
      // A starter sent back is accepted as it is: every gate passes and the kit is built.
      const sent = logo({ ...base, mark_svg: starter.mark_svg });
      expect(sent.review?.passes).toBe(true);
      expect(sent.kit?.svg.horizontal).toContain("<svg");
      expect(starter.horizontal).toContain("<svg");
      expect(starter.horizontal).not.toContain("<text");
    }
    // Deterministic, and another business gets another drawing.
    expect(logo(base)).toEqual(out);
    expect(logo({ ...base, industry: "bakery" }).starters[0].mark_svg).not.toBe(out.starters[0].mark_svg);
  });

  it("briefs the agent on the name, the business and what to avoid", () => {
    const { brief } = logo(base);
    expect(brief.name_notes.join(" ")).toMatch(/initials C and K/);
    expect(brief.name_notes.join(" ")).toMatch(/double "ee"/);
    expect(brief.directions.map((d) => d.id)).toEqual(["idea", "letter", "wordmark"]);
    expect(brief.directions[0].idea).toMatch(/key|switch/i);
    expect(brief.avoid.join(" ")).toMatch(/whole keyboard outline/i);
    expect(brief.construction.view_box).toBe("0 0 64 64");
    expect(brief.gates).toHaveLength(9);
    expect(contrastRatio(brief.construction.colors.mark, brief.construction.colors.paper)).toBeGreaterThanOrEqual(3);
    // Short tokens match whole words only: a repair shop is not an AI company.
    expect(logo({ brand: "Fixit", industry: "bike repair" }).brief.avoid.join(" ")).not.toMatch(/brain|robot/i);
  });

  it("describes the loop: draw first, show it beside the starters, send, fix, use the files", () => {
    const { brief, next } = logo(base);
    expect(next[0]).toMatch(/^Draw first: .*brief\.directions/);
    expect(next[1]).toMatch(/starters/);
    expect(next.map((step) => step.split(":")[0])).toEqual(expect.arrayContaining(["Draw first", "Send the mark", "Use the files"]));
    expect(next.join(" ")).toMatch(/mark_svg/);
    expect(next.join(" ")).toMatch(/review\.fixes/);
    expect(brief.submit).toMatch(/mark_svg/);
    expect(brief.summary).toMatch(/starters/);
  });

  it("accepts the older style and count inputs and ignores them", () => {
    const legacy = { ...base, style: "symbol", count: 3 };
    const parsed = DesignLogoInput.safeParse(legacy);
    expect(parsed.success).toBe(true);
    expect(parsed.data).not.toHaveProperty("style");
    expect(parsed.data).not.toHaveProperty("count");
    expect(logo(legacy)).toEqual(logo(base));
    expect(logo({ ...base, style: "not-a-style", count: 99 })).toEqual(logo(base));
  });

  it("builds the brief's colours from the brand colour when one is given", () => {
    const { colors } = logo({ brand: "Verde", base_color: "#1f7a4d" }).brief.construction;
    expect(colors.mark).toMatch(/^#[0-9A-F]{6}$/i);
    expect(contrastRatio(colors.mark, colors.paper)).toBeGreaterThanOrEqual(3);
  });
});

describe("design_logo with the agent's mark", () => {
  const base = { brand: "Cluj Keebs", industry: "custom mechanical keyboards", vibe: "technical, warm", scheme: "dark" };

  it("passes a clean mark and builds one file set around it", () => {
    const { mark, paper } = logo(base).brief.construction.colors;
    const svg = cleanMark(mark, paper);
    const out = logo({ ...base, mark_svg: svg });
    expect(DesignLogoOutput.parse(out)).toBeTruthy();
    expect(Object.keys(out)).toEqual(["starters", "brief", "review", "kit", "install", "next"]);
    expect(out.starters).toEqual([]);
    expect(out.review).toMatchObject({ passes: true, score: 100, fixes: [] });
    expect(out.review?.checks.map((check) => check.id)).toEqual(out.brief.gates.map((gate) => gate.id));
    const kit = out.kit!;
    expect(Object.keys(kit)).toEqual(["colors", "font", "contrast", "svg", "usage"]);
    expect(Object.keys(kit.svg)).toEqual(["mark", "horizontal", "stacked", "app_icon", "favicon", "mono", "wordmark"]);
    for (const file of Object.values(kit.svg)) wellFormed(file);
    // The name on its own carries no part of the mark.
    expect(kit.svg.wordmark).not.toMatch(/<rect|<text/);
    expect(kit.colors.primary).toBe(mark.toUpperCase());
    expect(kit.contrast.passes).toBe(true);
    expect(kit.svg.favicon).toContain('width="32" height="32"');
    expect(kit.svg.app_icon).toContain('width="512" height="512"');
    // On the app icon the mark is reversed, and its cut-out takes the tile colour.
    expect(kit.svg.app_icon).toContain(`<rect x="18" y="14" width="28" height="28" rx="6" fill="${mark}"/>`);
    expect(out.install?.files.map((file) => file.from)).toEqual(["kit.svg.horizontal", "kit.svg.mark", "kit.svg.favicon", "kit.svg.app_icon", "public/icon-512.svg, rasterised at 512 by 512"]);
    // Every file the head asks for is one of the files it says to write.
    for (const [, href] of out.install!.head.matchAll(/href="\/([^"]+)"/g)) expect(out.install!.files.map((file) => file.path)).toContain(`public/${href}`);
    // Passing means the file is sound. The idea is asked about, never scored.
    expect(out.next[0]).toMatch(/passes all 9 production checks\. That is not a verdict on the idea/);
    expect(out.review?.concept.questions).toHaveLength(4);
    expect(out.review?.concept.questions[0]).toContain("a whole keyboard outline");
    expect(out.review?.concept.flags.join(" ")).toMatch(/one shape sitting inside a tile/);
    expect(logo({ ...base, mark_svg: svg })).toEqual(out);
  });

  it("draws nothing of its own: the files hold the agent's shapes and the typeset name", () => {
    const { mark, paper } = logo(base).brief.construction.colors;
    const { kit } = logo({ ...base, mark_svg: cleanMark(mark, paper) });
    // The mark and one-colour files are the two shapes that were sent, and nothing else.
    for (const file of [kit!.svg.mark, kit!.svg.mono]) {
      expect(count(file, /<rect/g)).toBe(2);
      expect(file).not.toMatch(/<path|<circle|<ellipse|<polygon|<line|<text/);
    }
    expect(kit!.svg.mark).toContain('rx="12"');
    // The lockups add the name as type and no ornament: no dot, rule or tile.
    for (const file of [kit!.svg.horizontal, kit!.svg.stacked]) {
      expect(count(file, /<rect/g)).toBe(2);
      expect(file).not.toMatch(/<circle|<ellipse|<polygon|<line/);
    }
    // The icons add only the tile the mark sits on.
    for (const file of [kit!.svg.app_icon, kit!.svg.favicon]) {
      expect(count(file, /<rect/g)).toBe(3);
      expect(file).not.toMatch(/<path|<circle|<ellipse|<polygon|<line|<text/);
    }
  });

  it("fails a careless mark with a fix for every gate, and strips anything unsafe", () => {
    const svg =
      '<svg viewBox="0 0 100 60" onload="x()"><defs><linearGradient id="g"><stop offset="0" stop-color="red"/></linearGradient></defs>' +
      '<script>alert(1)</script><text x="2" y="20">CK</text><circle cx="20" cy="20" r="8" fill="url(#g)" style="filter:blur(2px)" onclick="x()"/>' +
      '<path d="M5 5 L20 5" stroke="#222" stroke-width="0.5" fill="none"/><image href="https://example.com/a.png"/><use href="https://example.com/x.svg#a"/></svg>';
    const out = logo({ ...base, mark_svg: svg });
    expect(DesignLogoOutput.parse(out)).toBeTruthy();
    const failed = new Set(out.review?.checks.filter((check) => !check.ok).map((check) => check.id));
    expect([...failed].sort()).toEqual(["contrast", "fills_canvas", "flat", "no_live_text", "self_contained", "stroke", "view_box"]);
    expect(out.review?.passes).toBe(false);
    expect(out.review?.fixes).toHaveLength(failed.size);
    expect(out.next[0]).toMatch(/review\.fixes/);
    expect(out.next.join(" ")).toMatch(/Do not show the user or ship a mark that fails a gate/);
    // The draft is still readable, so the files show the agent's own (cleaned) shapes for it to judge.
    for (const file of Object.values(out.kit!.svg)) {
      wellFormed(file);
      expect(file).not.toMatch(/<text|<image|linearGradient|example\.com|style=/);
    }
  });

  it("keeps elements only: comments, CDATA and processing instructions never reach the files", () => {
    const { mark } = logo(base).brief.construction.colors;
    const shape = `<rect x="6" y="6" width="52" height="52" rx="12" fill="${mark}"/>`;
    const wrap = (extra: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${extra}${shape}</svg>`;
    const nothingHidden = (out: ReturnType<typeof logo>) => {
      for (const [name, file] of Object.entries(out.kit!.svg)) {
        wellFormed(file);
        if (name !== "wordmark") expect(file).toContain('rx="12"');
        expect(file).not.toMatch(/<!--|<!\[CDATA\[|<\?|alert|example\.com/);
      }
    };

    // An HTML parser ends a comment at `--!>`, an XML one does not: inline, this would have run.
    const comment = logo({ ...base, mark_svg: wrap("<!-- --!><script>alert(1)</script> -->") });
    nothingHidden(comment);
    // A plain comment is harmless in the source, so it is dropped without failing the gate.
    expect(comment.review).toMatchObject({ passes: true, fixes: [] });
    expect(logo({ ...base, mark_svg: wrap("\n  <!-- a keycap, seen from above -->\n  ") }).kit!.svg).toEqual(logo({ ...base, mark_svg: wrap("") }).kit!.svg);

    for (const [extra, name] of [
      ["<![CDATA[<script>alert(1)</script>]]>", "a CDATA section"],
      ['<?xml-stylesheet href="https://example.com/x.css"?>', "a processing instruction"],
      ["&lt;script&gt;alert(1)&lt;/script&gt;", "loose text"],
    ]) {
      const out = logo({ ...base, mark_svg: wrap(extra) });
      nothingHidden(out);
      const gate = out.review?.checks.find((check) => check.id === "self_contained");
      expect(gate?.ok, name).toBe(false);
      expect(gate?.detail, name).toContain(`Removed ${name}`);
      expect(out.review?.passes, name).toBe(false);
      // make_creatives places the same cleaned shapes.
      const creative = creatives({ product: "Cluj Keebs", headline: "Keyboards built to order", formats: ["og"], mark_svg: wrap(extra) }).creatives[0].svg;
      expect(creative).toContain('rx="12"');
      expect(creative).not.toMatch(/<!--|<!\[CDATA\[|<\?|alert|example\.com/);
    }
  });

  it("returns the review and no files when no mark can be read, with no fallback design", () => {
    const out = logo({ ...base, mark_svg: "<svg viewBox='0 0 64 64'><text>hello</text></svg>" });
    expect(DesignLogoOutput.parse(out)).toBeTruthy();
    expect(Object.keys(out)).toEqual(["starters", "brief", "review", "kit", "install", "next"]);
    expect(out.starters).toEqual([]);
    expect(out.review?.passes).toBe(false);
    expect(out.review?.fixes.length).toBeGreaterThan(0);
    expect(out.kit).toBeNull();
    expect(out.install).toBeNull();
    // The fixes name elements in words; no element is actually drawn.
    expect(JSON.stringify(out)).not.toMatch(/<svg|<path |<rect |<circle |<g[ >]/);
    expect(out.next[0]).toMatch(/No mark could be read/);
    expect(out.next.at(-1)).toMatch(/plain type/);
    expect(() => DesignLogoInput.parse({ ...base, mark_svg: "just some words, not markup" })).toThrow();
  });

  it("escapes the brand and tagline instead of injecting markup", () => {
    const hostile = { brand: '<script>x</script>"&', tagline: "a<b" };
    const { mark, paper } = logo(hostile).brief.construction.colors;
    const out = logo({ ...hostile, mark_svg: cleanMark(mark, paper) });
    for (const svg of Object.values(out.kit!.svg)) wellFormed(svg);
    expect(out.kit!.svg.horizontal).toContain("&lt;script&gt;");
    // The tagline is typeset as outlines like the name, so none of it is markup.
    expect(out.kit!.svg.stacked).not.toMatch(/a<b|<text/);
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
    expect(creatives({ ...base, formats: [...CREATIVE_FORMATS], url: "tact.dev" })).toEqual(out);
    // Nine placements, and no composition is another one scaled.
    expect(new Set(out.creatives.map((c) => c.layout.split("-")[0])).size).toBe(6);
    expect(out.creatives.every((c) => c.checks.every((check) => check.ok))).toBe(true);
  });

  it("stays short enough for an agent to read, and says what it left out", () => {
    const one = makeCreatives(MakeCreativesInput.parse(base));
    expect(one.creatives.map((c) => c.format)).toEqual(["og", "instagram_square"]);
    expect(JSON.stringify(one).length).toBeLessThan(45_000);
    const many = makeCreatives(MakeCreativesInput.parse({ ...base, formats: [...CREATIVE_FORMATS] }));
    expect(JSON.stringify(many).length).toBeLessThan(75_000);
    expect(many.left_out.length).toBeGreaterThan(0);
    expect([...many.creatives.map((c) => c.format), ...many.left_out].sort()).toEqual([...CREATIVE_FORMATS].sort());
    expect(many.notes.join(" ")).toContain("Call again with only");
    // Each letter is written once and placed again, never repeated.
    const ids = [...one.creatives[0].svg.matchAll(/<path id="([^"]+)" d="([^"]+)"/g)];
    expect(new Set(ids.map((match) => match[2])).size).toBe(ids.length);
    for (const [, id] of one.creatives[0].svg.matchAll(/<use href="#([^"]+)"/g)) expect(ids.some((match) => match[1] === id)).toBe(true);
  });

  it("takes the brand's own colours, type and picture", () => {
    const palette = { background: "#F4F7F8", text: "#12303B", accent: "#0F5C73" };
    const out = creatives({ ...base, palette, fonts: { heading: "Archivo", body: "Inter" }, image: { url: "https://example.com/a.jpg?w=1&h=2", focus: "top" } });
    expect(out.brand.palette).toMatchObject({ ...palette, accent_text: "#FFFFFF" });
    expect(out.brand.font).toMatchObject({ heading: "Archivo", body: "Inter" });
    for (const { svg } of out.creatives) {
      wellFormed(svg);
      expect(svg).toContain('<image href="https://example.com/a.jpg?w=1&amp;h=2"');
      expect(svg).toContain("xMidYMin slice");
    }
    expect(MakeCreativesInput.safeParse({ ...base, image: { url: 'https://x.example/"onload=' } }).success).toBe(false);
    expect(MakeCreativesInput.safeParse({ ...base, image: { url: "javascript:alert(1)" } }).success).toBe(false);
  });

  it("writes headlines only from the user's words and prints proof only when given", () => {
    const out = creatives({ product: "Ledger", benefit: "close your books in a day", audience: "freelancers", formats: ["og"] });
    expect(out.copy.headline).toBe("Close your books in a day");
    expect(out.copy.headline_variants).toContain("Ledger for freelancers");
    expect(out.creatives[0].svg).not.toMatch(/\d+%|\d+,\d{3}|customers|★/);
    const withProof = creatives({ ...base, proof: "Used by 40 design teams", formats: ["og"] });
    expect(withProof.creatives[0].svg).toContain("Used by 40 design teams");
  });

  it("sets the whole headline and never cuts the sentence", () => {
    const every = (headline: string, extra = {}) => creatives({ product: "Tact", headline, cta: "Start free", formats: [...CREATIVE_FORMATS], ...extra });
    for (const headline of ["The gas bill, split before the kettle boils", "Know what the contract says before you sign it", "Sourdough out of the oven at seven", "The manager for your coding agent.", "A remarkably long headline that still fits inside a medium rectangle ad unit"]) {
      const out = every(headline);
      expect(out.needs_headline, headline).toEqual([]);
      for (const creative of out.creatives) {
        expect(creative.headline, creative.format).toBe(headline);
        // Over the advisory length it is still set whole; the length check says so and nothing else fails.
        expect(creative.checks.filter((check) => !check.ok && !check.rule.startsWith("Headline ≤")), creative.format).toEqual([]);
        expect(creative.checks.find((check) => check.rule.startsWith("Headline ≤"))?.ok).toBe(headline.length <= FORMAT_SPECS[creative.format].headlineLimit);
      }
      expect(out.copy.headline_variants.join(" ")).not.toContain("Meet Tact");
    }
  });

  it("uses another whole sentence of the user's, marked for review, or leaves the size out", () => {
    const word = "Donaudampfschifffahrtsgesellschaftskapitaene";
    const at = (extra: object) => creatives({ product: "Tact", headline: word, cta: "Start free", formats: ["display_skyscraper"], ...extra });
    const borrowed = at({ benefit: "boats that run on time" }).creatives[0];
    expect(borrowed.headline).toBe("Boats that run on time");
    expect(borrowed.checks.find((check) => check.rule === "Your headline, whole")).toMatchObject({ ok: false });
    const none = at({});
    expect(none.creatives).toEqual([]);
    expect(none.left_out).toEqual([]);
    expect(none.needs_headline).toEqual(["display_skyscraper"]);
    expect(none.notes.join(" ")).toContain("Ask the user for a shorter headline");
  });

  it("keeps the brand on every size, with a picture and without", () => {
    for (const extra of [{}, { image: { url: "https://example.com/a.jpg" } }]) {
      const out = creatives({ ...base, formats: [...CREATIVE_FORMATS], ...extra });
      for (const creative of out.creatives) expect(creative.checks.find((check) => check.rule === "Brand is visible"), creative.format).toMatchObject({ ok: true, detail: "The name is on it." });
    }
  });

  it("does not invent a line under the headline from the audience", () => {
    expect(creatives({ product: "Ledger", headline: "Books closed by Friday", audience: "freelancers" }).copy.subhead).toBeNull();
  });

  it("requires a headline or a benefit and escapes text", () => {
    expect(MakeCreativesInput.safeParse({ product: "Tact" }).success).toBe(false);
    const out = creatives({ product: "<b>x</b>", headline: "Tom & Jerry's <tools>", formats: ["og"] });
    wellFormed(out.creatives[0].svg);
    expect(out.creatives[0].svg).toContain("Tom &amp; Jerry&apos;s &lt;tools&gt;");
  });
});

describe("make_creatives and the brand's mark", () => {
  const base = { product: "Tact", headline: "Give your coding agent taste", cta: "Start free", formats: [...CREATIVE_FORMATS] };
  const agentMark = cleanMark("#1F2937", "#F7F8F9");

  it("carries the product name in type only when no mark is sent", () => {
    const out = creatives(base);
    expect(MakeCreativesOutput.parse(out)).toBeTruthy();
    expect(out.notes.join(" ")).toMatch(/No mark_svg was sent, so each creative carries the product name in type only/);
    expect(out.notes.join(" ")).toMatch(/Tact does not draw a mark/);
    expect(out.next.at(-1)).toMatch(/mark_svg/);
    for (const creative of out.creatives) {
      wellFormed(creative.svg);
      // Backgrounds, the button and type outlines; no symbol, monogram tile or other drawn mark.
      expect(creative.svg).not.toMatch(/<circle|<ellipse|<polygon|<image|<text/);
      expect(creative.svg).not.toContain('rx="12"');
    }
  });

  it("places the caller's own mark, cleaned by the review, when one is sent", () => {
    const out = creatives({ ...base, mark_svg: agentMark });
    expect(MakeCreativesOutput.parse(out)).toBeTruthy();
    expect(out.notes.join(" ")).toMatch(/Your mark was cleaned by the same review design_logo runs/);
    expect(out.notes.join(" ")).not.toMatch(/type only/);
    const plain = creatives(base);
    out.creatives.forEach((creative, index) => {
      wellFormed(creative.svg);
      // The agent's two shapes are in every creative, and they are the only shapes added.
      expect(creative.svg).toContain('rx="12"');
      expect(plain.creatives[index].svg).not.toContain('rx="12"');
      expect(creative.svg).not.toMatch(/<circle|<ellipse|<polygon|<image/);
    });
    expect(creatives({ ...base, mark_svg: agentMark })).toEqual(out);
  });

  it("runs the mark through the same sanitiser as design_logo", () => {
    const dirty =
      '<svg viewBox="0 0 64 64" onload="x()"><script>alert(1)</script><image href="https://example.com/a.png"/>' +
      '<rect x="6" y="6" width="52" height="52" rx="12" fill="#1F2937" onclick="x()" style="filter:blur(2px)"/></svg>';
    const out = creatives({ ...base, formats: ["og", "display_mrec"], mark_svg: dirty });
    for (const creative of out.creatives) {
      wellFormed(creative.svg);
      expect(creative.svg).toContain('rx="12"');
      expect(creative.svg).not.toMatch(/<script|<image|example\.com|style=|onclick/);
    }
    expect(out.notes.join(" ")).toMatch(/fails \d of design_logo's gates/);
  });

  it("draws no mark and says so when the mark cannot be used", () => {
    const out = creatives({ ...base, mark_svg: "<svg viewBox='0 0 64 64'><text>hello</text></svg>" });
    expect(MakeCreativesOutput.parse(out)).toBeTruthy();
    expect(out.notes.join(" ")).toMatch(/mark_svg could not be used, so no mark was drawn/);
    expect(out.notes.join(" ")).toMatch(/review\.fixes/);
    // Exactly what a call with no mark draws: nothing stands in for it.
    expect(out.creatives.map((creative) => creative.svg)).toEqual(creatives(base).creatives.map((creative) => creative.svg));
    expect(MakeCreativesInput.safeParse({ ...base, mark_svg: "not markup at all, just words" }).success).toBe(false);
  });

  it("accepts the older logo_symbol input and ignores it", () => {
    const parsed = MakeCreativesInput.safeParse({ ...base, logo_symbol: "stack" });
    expect(parsed.success).toBe(true);
    expect(parsed.data).not.toHaveProperty("logo_symbol");
    expect(creatives({ ...base, logo_symbol: "stack" })).toEqual(creatives(base));
    expect(creatives({ ...base, logo_symbol: "not-a-symbol" })).toEqual(creatives(base));
  });
});

describe("audit_page form counting", () => {
  it("does not count honeypot or hidden fields as visible form fields", async () => {
    const { auditPage } = await import("../src/lib/tools/audit-page");
    const fields = (extra: string) => `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>Create your account</title></head><body><main><h1>Create an account</h1>
      <form><input name="name"><input type="email" name="email"><input name="role"><input type="password" name="password">${extra}<button>Create account</button></form>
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
