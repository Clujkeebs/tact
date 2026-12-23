import { expect, it } from "vitest";
import { sites } from "../src/lib/design-references";
import { currentLinks } from "../src/lib/explore-sites";
import batch from "../docs/reference-pilot.json";
import links from "../src/data/explore-sites.json";
import sitemap from "../src/lib/sitemap";

it("keeps candidate outcomes separate and requires receipts for approved items", () => {
  expect(batch.length).toBeLessThanOrEqual(25);
  expect(new Set(batch.map(r => r.root)).size).toBe(batch.length);
  expect(new Set(batch.map(r => r.group)).size).toBe(4);
  for (const r of batch) {
    const study = sites.find(s => s.canonical === r.root);
    const link = links.find(l => l.root === r.root);
    if (r.outcome !== "hold") {
      expect(r.status).toBe(200);
      expect(r.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(r.widths).toHaveLength(2);
      expect(r.checked).toBe(study?.checked ?? link?.checked);
    }
    if (r.outcome === "study") {
      expect(study).toMatchObject({slug:r.slug,rights:"original-notes-only",source:"https://www."+r.root+"/"});
      expect(study).toHaveProperty("observed.mobile");
      expect(link).toBeUndefined();
    } else {
      expect(study).toBeUndefined();
      expect(r.reason).toBeTruthy();
      expect(Boolean(link)).toBe(r.outcome === "link");
    }
  }
});

it("expires links, rejects URL tricks and excludes links from study routes", () => {
  const link = links[0];
  const start = Date.parse(link.checked);
  expect(currentLinks(start, [link,link,{...link,root:sites[0].canonical}])).toEqual([link]);
  expect(currentLinks(start-1,[link])).toEqual([]);
  expect(currentLinks(start+30*86400000,[link])).toEqual([]);
  for (const root of ["bad.org/redirect","private@other.org","127.0.0.1","nested.site.org"]) {
    expect(()=>currentLinks(start,[{...link,root}])).toThrow();
  }
  const paths = new Set(sitemap().map(s=>new URL(s.url).pathname));
  for (const l of links) expect(paths.has("/references/"+l.root.split(".")[0])).toBe(false);
});

it("preflights cached roots only, rejects drift and holds failed destinations", async () => {
  const { execFileSync } = await import("node:child_process");
  const { mkdtempSync, writeFileSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const cache = mkdtempSync(join(tmpdir(),"reference-test-"));
  const input = join(cache,"manifest.json");
  const run = (rows: unknown[]) => {
    writeFileSync(input,JSON.stringify(rows));
    return JSON.parse(execFileSync(process.execPath,["scripts/review-tranche.mjs",input,cache],{encoding:"utf8",stdio:"pipe"}));
  };
  try {
    const first = {root:"example.org",record:"example.org",group:"education",status:200};
    const second = {root:"sample.com",record:"sample.com",group:"company",status:301};
    writeFileSync(join(cache,first.root),"<title>Example</title>");
    expect(run([first,second])[0]).toMatchObject({outcome:"hold",reason:"No static heading candidate"});
    writeFileSync(join(cache,first.root),"<title>Human verification</title><h1>Checking</h1>");
    expect(run([first,second])[0]).toMatchObject({outcome:"hold",reason:"Empty or uncertain identity"});
    writeFileSync(join(cache,first.root),"<title>無効なURLです</title><h1>Error</h1>");
    expect(run([first,second])[0]).toMatchObject({outcome:"hold",reason:"Empty or uncertain identity"});
    writeFileSync(join(cache,first.root),"<title>Example</title><H2 class='sample'>Heading</H2>");
    const reviews = run([first,second]);
    expect(reviews.map((r:{outcome:string})=>r.outcome)).toEqual(["review","hold"]);
    for (const destination of ["https://example.org/", "https://www.example.org/en/visit"]) {
      expect(run([{...first,destination},second])[0]).toMatchObject({destination,outcome:"review"});
    }
    for (const destination of [
      "http://example.org/", "https://example.org.other.org/", "https://cdn.example.org/",
      "https://other.org@example.org/", "https://example.org/start?next=elsewhere",
      "https://example.org/../visit", "https://example.org:8000/",
    ]) expect(()=>run([{...first,destination},second])).toThrow();
    writeFileSync(join(cache,first.root),"<title>Changed</title>");
    expect(()=>run(reviews)).toThrow();
    expect(()=>run([first,first,second])).toThrow();
    expect(()=>run([{...first,root:"../secret"},second])).toThrow();
    expect(()=>run(Array(26).fill(first))).toThrow();
  } finally {
    rmSync(cache,{recursive:true,force:true});
  }
},30000);
