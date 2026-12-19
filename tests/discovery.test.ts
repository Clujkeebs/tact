import { expect, it } from "vitest";
import { load } from "cheerio";
import { allTemplateRefs, buildTemplate } from "../src/lib/templates/catalog";
import { renderPage } from "../src/lib/templates/render";
import { auditPage } from "../src/lib/tools/audit-page";
import { designPage } from "../src/lib/tools/design-page";
import { CanonicalUrl, discoveryPlan } from "../src/lib/tools/discovery";
import { DesignPageInput } from "../src/lib/tools/schemas-design";
import { optimizePrompt } from "../src/lib/prompts/optimize";

it("checks HTML evidence even when other parts of the audit pass", async () => {
  const result = await auditPage({ html: `<head><meta name="robots" content="NOINDEX, max-snippet:0">
    <script type="application/ld+json">{"@graph":[{"@type":"Article"}]}</script>
    <script type="application/ld+json">broken</script></head>
    <main><h1>What is included?</h1><p>All plans include <a href="https://example.org/docs">exports</a>.</p>
    <div hidden><h2>Hidden?</h2><p>Yes</p></div><time datetime="2026-12-19">Today</time><a rel="author">Alex</a></main>`, goal:"read" });
  expect(result.discovery.seo).toMatchObject({ noindex:true, nosnippet:true });
  expect(result.discovery.aeo).toEqual({ question_answers:1, lead_paragraph:true });
  expect(result.discovery.geo).toEqual({ linked_references:1, byline:true, dated:true, schema_types:["Article"], malformed_jsonld:1 });
  expect(result.discovery.actions).toHaveLength(3);
});

it("reads a completed streamed article instead of the busy placeholder or hidden decoy", async () => {
  const result = await auditPage({ html: `<main aria-busy="true">Loading…</main>
    <div hidden><main><h1>Ignore this</h1></main></div>
    <div id="S:0" hidden><main><article><a rel="author">Editor</a><time datetime="2026-12-19">Today</time>
    <h1>Can I export?</h1><p>Yes. <a href="https://example.org/docs">Instructions</a></p>
    </article></main></div>`, goal:"read" });
  expect(result.discovery.aeo).toEqual({ lead_paragraph:true, question_answers:1 });
  expect(result.discovery.geo).toMatchObject({ byline:true, dated:true, linked_references:1 });
});

it("plans public articles and keeps transactional pages out of search", () => {
  const page = designPage(DesignPageInput.parse({ brief:"A practical blog post on solo travel", vibe:"editorial", page_type:"blog_post", canonical_url:"https://example.org/blog/solo" }));
  expect(page.discovery.schema_type).toBe("BlogPosting");
  expect(page.discovery.canonical_url).toBe("https://example.org/blog/solo");
  expect(discoveryPlan("checkout", "https://example.org/checkout")).toMatchObject({ robots:"noindex", canonical_url:null });
  for (const url of ["/x","javascript:void(0)","https://name@example.org","https://example.org/#x"]) expect(CanonicalUrl.safeParse(url).success).toBe(false);
});

it("exports a page whose visible description round trips through JSON-LD", async () => {
  const doc = buildTemplate(allTemplateRefs()[0]);
  doc.content.subhead = 'A <tag> & </script> "demo"';
  const canonical = "https://example.org/product?a=1&b=2";
  const html = renderPage(doc, { canonical });
  const $ = load(html);
  expect($('meta[property="og:url"]').attr("content")).toBe(canonical);
  expect(JSON.parse($('script[type="application/ld+json"]').text())).toMatchObject({ description: doc.content.subhead, url:canonical });
  expect((await auditPage({ html, goal:"signup" })).discovery.seo.canonical).toBe(canonical);
});

it("keeps exact identifiers and gives different tasks different checks", () => {
  const request = "Um, checkout fails when I tap twice. Keep API_URL and `tommarow` unchanged.";
  const result = optimizePrompt(request, "review");
  expect(result.constraints).toEqual(["Keep API_URL and `tommarow` unchanged."]);
  expect(result.prompt).toContain("regression test");
  expect(result.prompt).toContain("one order per cart");
  expect(result.prompt).toContain("counterexample");
  expect(optimizePrompt("What is DNS?").prompt).not.toMatch(/regression test|counterexample/);
  expect(optimizePrompt("Make it better").vague).toBe(true);
  expect(optimizePrompt("   ").prompt).toBe("");
});
