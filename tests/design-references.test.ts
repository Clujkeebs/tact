import { expect, it } from "vitest";
import { sites, reviewSites, checkBatch } from "../src/lib/design-references";
import { EDITED } from "../src/lib/reference-index";
import sitemap from "../src/lib/sitemap";
import { GET as retired } from "../src/app/api/v1/templates/route";

it("counts canonical sites once, excludes copies, unreviewed rights and asset payloads", () => {
  const first = sites[0];
  if (!("observed" in first)) throw Error("Expected direct record");
  expect(sites.length).toBeGreaterThanOrEqual(14);
  expect(new Set(sites.map(site=>site.industry)).size).toBeGreaterThanOrEqual(10);
  expect(() => reviewSites([first, {...sites[1], source:"https://apple.com/another-launch"}])).toThrow();
  expect(() => reviewSites([first, {...sites[1], canonical:"news.apple.com", source:"https://news.apple.com/"}])).toThrow();
  expect(() => reviewSites([{ ...first, source: "http://example.test/" }])).toThrow();
  expect(() => reviewSites([{ ...first, rights: "unknown" }])).toThrow();
  expect(() => reviewSites([{ ...first, screenshot: "example.png" }])).toThrow();
  expect(() => reviewSites([first, {...sites[1], proposal:{...sites[1].proposal,adapt:first.proposal.adapt}}])).toThrow();
});

it("keeps single-site notes out of the sitemap and retires generated API listings", async () => {
  const urls = sitemap().map(page => new URL(page.url).pathname);
  expect(urls.filter(path=>path.startsWith("/templates"))).toHaveLength(0);
  expect(urls).toContain("/references");
  expect(sites.filter(s => urls.includes("/references/" + s.slug)).map(s => s.slug)).toEqual([...EDITED.keys()]);
  expect(retired().status).toBe(410);
  expect(await retired().json()).not.toHaveProperty("templates");
});

it("requires dated evidence, original graphics and a specific editorial proposal", () => {
  const [first, next] = sites;
  if (!("observed" in first) || !("observed" in next)) throw Error("Expected direct pair");
  for (const change of [
    { checked:"9999-01-01" }, { checked:"2026-02-30" },
    { evidence:{...first.evidence,externalAssets:"photograph"} },
    { evidence:{...first.evidence,widths:[1300,1300]} },
    { observed:{...first.observed,mobile:"TBD"} },
    { proposal:{...first.proposal,flow:["News","News","More"]} },
    { source:"https://apple.com.evil.org/" }, { source:"https://www.apple.com/?tracking=1" },
  ]) expect(() => reviewSites([{...first,...change}])).toThrow();
  expect(() => reviewSites([first,{...next,name:"A p p l e!"}])).toThrow(/Duplicate/);
  expect(() => reviewSites([first,{...next,aliases:["apple.com"]}])).toThrow(/Duplicate/);
  expect(() => reviewSites([first,{...next,observed:{...next.observed,mobile:first.observed.mobile.toUpperCase()}}])).toThrow(/Duplicate/);
});

it("preflights a JSON batch without publishing or treating variants as additional sites", () => {
  const count = sites.length;
  const candidate = {
    ...sites[0], canonical:"fixture.org", source:"https://fixture.org/", slug:"test-only", name:"Synthetic intake fixture",
    observed: {
      layout:"Three training panels below a local exercise selector share one heading.",
      mobile:"The exercise selector moves above the title on the training screen.",
      type:"The fixture uses a system font at sixteen pixels in the heading.",
    },
    proposal: {
      adapt:"Use an explicit reset action to clear only the currently displayed exercise.",
      cost:"An extra control adds visual weight. Test whether learners can find the reset.",
      flow:["Select exercise","Open panel","Reset"],
    },
  };
  expect(checkBatch([candidate])).toEqual({published:count,candidates:1,ifApproved:count+1});
  expect(() => checkBatch([candidate,candidate])).toThrow(/Duplicate/);
  expect(() => checkBatch([sites[0]])).toThrow(/Duplicate/);
  expect(() => checkBatch(Array(26).fill(candidate))).toThrow(/25/);
  expect(() => checkBatch([])).toThrow();
  expect(sites.length).toBe(count);
});

it("keeps publisher analysis plain, attributed and separate from direct inspections", () => {
  const guides = sites.filter(site => "reported" in site);
  expect(guides.length).toBeGreaterThanOrEqual(25);
  const sample = guides[0];
  expect(sample).not.toHaveProperty("observed");
  for (const patch of [
    {rights:"original-notes-only"}, {observed: {}}, {pattern:"search"},
    {evidence:{...sample.evidence,sha256:"unknown"}}, {evidence:{...sample.evidence,externalAssets:"logo"}},
    {reported:{...sample.reported,layout:"![remote image](https://example.invalid/asset) " + sample.reported.layout}},
    {proposal:{...sample.proposal,adapt:"```sh " + sample.proposal.adapt}},
  ]) expect(() => reviewSites([{...sample,...patch}])).toThrow();
  expect(() => reviewSites([sample,{...guides[1],evidence:sample.evidence}])).toThrow(/Duplicate/);
});

it("shuffles before pagination and keeps the full filtered set reproducible", async () => {
  const { referenceOrder } = await import("../src/lib/reference-order");
  const entries = Array.from({length:10000}, (_, i) => i);
  const result = referenceOrder(entries, "87132134");
  expect(result.slice(0,24).some(i => i >= 24)).toBe(true);
  expect(new Set(result).size).toBe(entries.length);
  expect(referenceOrder(entries, "87132134")).toEqual(result);
  expect(referenceOrder(entries, "invalid")).toBe(entries);
  expect(entries[0]).toBe(0);
});

it("keeps indexed excerpts tied to a checked title and legible local study", () => {
  const batch = sites.filter(s => "reported" in s && s.evidence.titleChecked);
  expect(batch.length).toBeGreaterThan(300);
  for (const row of batch) {
    expect(row).not.toHaveProperty("observed");
    expect(row.evidence).toMatchObject({titleChecked:row.checked, externalAssets:"none"});
  }
  const sample = batch[0];
  for (const patch of [
    {palette:undefined}, {titleChecked:undefined}, {titleChecked:"1990-01-01"},
    {palette:["000000","000001","ff0000"]}, {palette:["url(x)","ffffff","111111"]},
  ]) expect(() => reviewSites([{...sample,evidence:{...sample.evidence,...patch}}])).toThrow();
  const original = sites[0];
  expect(() => reviewSites([original, {...sites[1],canonical:"app-le.org",source:"https://app-le.org/"}])).toThrow(/Duplicate/);
});

it("curates both landing and shuffle from a stable, distinct product set", async () => {
  const { featured, picks, landingOrder } = await import("../src/lib/reference-picks");
  const { referenceOrder } = await import("../src/lib/reference-order");
  expect(featured.map(s=>s.slug)).toEqual(picks);
  expect(new Set(picks).size).toBe(picks.length);
  expect(picks).toEqual(expect.arrayContaining(["ikea","railway","apple","teenage-engineering","github-docs","groq"]));
  for (const seed of ["112233445","556677889","122334455"]) {
    for (const list of [landingOrder(seed), referenceOrder(featured,seed)]) {
      expect(new Set(list)).toEqual(new Set(featured));
      expect(list.some(s=>/\.gov$|foundation|regulatory/i.test(s.canonical+" "+s.name) || s.canonical.endsWith(".gov"))).toBe(false);
    }
    expect(landingOrder(seed)).toEqual(landingOrder(seed));
  }
  expect(landingOrder("112233445")).not.toEqual(landingOrder("556677889"));
});

it("stages only sanitized metadata and keeps overlapping site labels out", async () => {
  const { guideIndex, stage } = await import("../scripts/guide-stage.mjs");
  const record = { host:"example.org", slug:"example", category:"ai", updated:"2026-01-01", shots:["unused"], description:"ignored" };
  expect(guideIndex([record])[0]).not.toHaveProperty("shots");
  expect(() => guideIndex([record, record])).toThrow();
  for (const host of ["x@y.com","https://example.org","x.org?q=1","x.org/path"])
    expect(() => guideIndex([{ ...record, host }])).toThrow();
  expect(stage(guideIndex([record]), ["example.org"], ["example.com"])).toEqual([]);
  expect(stage(guideIndex([record]), ["example.org"], [])).toMatchObject([{status:"unreviewed"}]);
});

it("binds approved screenshot bytes to the reviewed pages and dates", async () => {
  const { readFileSync, readdirSync } = await import("node:fs");
  const { createHash } = await import("node:crypto");
  const { captureFor } = await import("../src/lib/reference-captures");
  const approved = sites.filter(captureFor);
  expect(approved.map(s=>s.slug)).toEqual(["tact","tcg","semver","choose","commits","comments","oss"]);
  const { landingOrder } = await import("../src/lib/reference-picks");
  for (const seed of ["112233445","334455667"]) {
    expect(new Set(landingOrder(seed).slice(0,approved.length))).toEqual(new Set(approved));
  }
  expect(captureFor(approved.at(-1)!)?.license).toBe("4.0");
  const { screens } = await import("../src/lib/reference-screens");
  const all = [...approved,...screens];
  const manifest = readFileSync("tests/captures.sha256","utf8").trim().split("\n");
  expect(manifest).toHaveLength(all.length * 2);
  expect(readdirSync("public/captures")).toHaveLength(manifest.length);
  expect(new Set(manifest.map(line => line.slice(0,64))).size).toBe(manifest.length);
  for (const site of all) {
    const shot = captureFor(site)!;
    expect(captureFor({...site,source:site.source+"other"})).toBeUndefined();
    expect(captureFor({...site,checked:"2026-01-01"})).toBeUndefined();
    for (const path of [shot.desktop,shot.phone]) {
      expect(readFileSync("public"+path).length).toBeLessThan(120 * 1024);
      const digest = createHash("sha256").update(readFileSync("public"+path)).digest("hex");
      expect(manifest).toContain(digest+"  public"+path);
    }
  }
});
