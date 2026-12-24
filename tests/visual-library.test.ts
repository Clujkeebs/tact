import { readFileSync } from "node:fs";
import sharp from "sharp";
import { expect, it } from "vitest";
import { GET } from "../src/app/api/v1/references/route";
import { sites } from "../src/lib/design-references";
import { selection } from "../src/lib/projects/design-selection";
import { visualFor, visualResults, visuals } from "../src/lib/visual-library";

import { checkImage } from "../scripts/frame-check";
import guides from "../src/data/guide-links.json";

it("decodes both frames of every editorial pick and rejects broken, blank or swapped captures",async()=>{
  expect(new Set(visuals.map(v=>v.site.canonical)).size).toBe(7);
  expect(new Set(visuals.map(v=>v.site.source)).size).toBe(18);
  for(const {site,capture,tags} of visuals) {
    expect(capture.source).toBe(site.source);
    expect(capture.date).toBe(site.checked);
    expect(capture.author).toBeTruthy();
    expect(tags.length).toBeGreaterThan(1);
    expect(visualFor({...site,checked:"2020-01-01"})).toBeUndefined();
    expect(visualFor({...site,slug:"unknown"})).toBeUndefined();
    await checkImage(readFileSync("public"+capture.desktop),1300,900);
    await checkImage(readFileSync("public"+capture.phone),390,844);
    for(const other of visuals) if (site.slug!==other.site.slug)
      expect(selection(site.slug+","+other.site.slug)?.examples).toHaveLength(2);
  }
  const data = readFileSync("public"+visuals[0].capture.phone);
  await expect(checkImage(data,1300,900)).rejects.toThrow();
  await expect(checkImage(data.subarray(0,100),390,844)).rejects.toThrow();
  const blank = await sharp({create:{width:390,height:844,channels:3,background:"white"}}).webp().toBuffer();
  await expect(checkImage(blank,390,844)).rejects.toThrow(/Blank/);
},30000);

it("keeps text-only material and unapproved sources out of search and every result page",async()=>{
  expect(sites.filter(s=>s.rights==="opendesignmd-mit").every(s=>!visualFor(s))).toBe(true);
  const query = (q:string) => GET(new Request("https://untrusted.invalid/api/v1/references?q="+encodeURIComponent(q)));
  expect(query("x".repeat(81)).status).toBe(400);
  const found=await query("phone pricing").json();
  expect(found.items).toMatchObject([{id:"tact-plans",original:"https://www.tactmcp.com/pricing",viewport:"390x844"}]);
  expect(JSON.stringify(found)).not.toContain("untrusted.invalid");
  for(const name of ["ikea","fda","foundation","gallery.test"]) expect((await query(name).json()).items).toEqual([]);
  const all = [1,2,3,4,5,6].flatMap(n=>visualResults("https://tact.dev","",n).items);
  expect(all.map(x=>x.id)).toEqual(visuals.map(x=>x.site.slug));
});

it("keeps the publisher link export bounded to metadata and out of selection",()=>{
  expect(guides).toHaveLength(631);
  expect(new Set(guides.map(g=>g.host)).size).toBe(guides.length);
  for(const g of guides){
    expect(Object.keys(g).sort()).toEqual(["category","host","slug","updated"]);
    expect(g.slug).toMatch(/^[a-z0-9-]{1,80}$/);
    expect(g.host).toMatch(/^(?:[a-z0-9-]+\.)+[a-z]{2,63}$/);
  }
  expect(selection("agentation-dev")).toBeUndefined();
  expect(visualResults("https://tact.dev","agentation.dev").total).toBe(0);
  expect(visualResults("https://tact.dev","phone calculator").items).toMatchObject([
    {id:"tcg-profit",viewport:"390x844",credit:"TCG Speed Shipper"},
  ]);
});
