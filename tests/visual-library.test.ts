import { approvedScreens } from "../src/lib/app-screens";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { expect, it } from "vitest";
import { GET } from "../src/app/api/v1/references/route";
import { sites } from "../src/lib/design-references";
import { selection } from "../src/lib/projects/design-selection";
import { visualFor, visualResults, visuals } from "../src/lib/visual-library";

import { checkImage } from "../scripts/frame-check";
import guides from "../src/data/guide-links.json";

it("decodes every supplied frame and rejects broken, blank or swapped captures",async()=>{
  expect(new Set(visuals.filter(v=>v.site.rights!=="public-demo").map(v=>v.site.rights==="licensed-screen"?v.site.slug:v.site.canonical)).size).toBe(15+approvedScreens.length);
  expect(new Set(visuals.map(v=>v.site.source)).size).toBe(28+approvedScreens.length);
  for(const {site,capture,tags} of visuals) {
    expect(capture.source).toBe(site.source);
    expect(capture.date).toBe(site.checked);
    expect(capture.author).toBeTruthy();
    expect(tags.length).toBeGreaterThan(1);
    expect(visualFor({...site,checked:"2020-01-01"})).toBeUndefined();
    expect(visualFor({...site,slug:"unknown"})).toBeUndefined();
    if (capture.phone) {
      await checkImage(readFileSync("public"+capture.desktop),1300,900);
      await checkImage(readFileSync("public"+capture.phone),390,844);
    }
    for(const other of visuals) if (site.slug!==other.site.slug)
      expect(selection(site.slug+","+other.site.slug)?.examples).toHaveLength(2);
  }
  const data = readFileSync("public"+visuals.find(v=>v.capture.phone)!.capture.phone);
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
  expect(found.items).toMatchObject([{id:"bootstrap-pricing",viewport:"390x844"},{id:"tact-plans",original:"https://www.tactmcp.com/pricing",viewport:"390x844"}]);
  expect(JSON.stringify(found)).not.toContain("untrusted.invalid");
  for(const name of ["ikea","fda","foundation","gallery.test"]) expect((await query(name).json()).items).toEqual([]);
  const all = Array.from({length:Math.ceil(visuals.length/3)},(_,i)=>i+1).flatMap(n=>visualResults("https://tact.dev","",n).items);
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

it("pins unmodified desktop images to individual sources, never fabricating a phone viewport",async()=>{
  const credits=readFileSync("public/app-screens/NOTICE.txt","utf8");
  const hashes=new Map([
    ...approvedScreens.map(({slug,sha256}):[string,string]=>[slug,sha256]),
    ["wordpress-admin","3552300443321d565553fc3db74cdd3f6057cd16653c442b2b2d97b86ec6c6b3"],
    ["audacity-timeline","d3bc4cdfcc9b6909f7ebc683d8132feb70c0d6cd32259e47572f9107ca57fb72"],
    ["dbeaver-schema","9003b1696ad9f7c8247a9b7df55ddd47b1b12f4af1398c56406ba750bc50b2ff"],
    ["jupyter-notebook","44f21c41ca354691447e758c7f6bfb07f403f24419981944d0fd06f92f3a51e1"],
    ["dolphin-files","0c187568293f48abe37aa221962fc5413d85428395473e56fee010c41f0b3dcc"],
    ["gimp-brush","65c5d508c04a9599b0be8c5b22f5ad67b0b73d33fd6faa2f29ca378a2dcf9da8"],
    ["octave-workspace","fc6af23d4856dbf8340307d4a30a5f5a4571fd57c1b764a562851a73eed63507"],
    ["kdenlive-workspace","d362d5a832d0567ca4fe4e4630d5a97868f99e614da4f36c8bc36e22e8aefcf8"],
  ]);
  const single=visuals.filter(v=>!v.capture.phone);
  expect(single).toHaveLength(8+approvedScreens.length);
  for(const {site,capture} of single) {
    const bytes=readFileSync("public"+capture.desktop);
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(hashes.get(site.slug));
    const image=sharp(bytes,{failOn:"warning",limitInputPixels:3044*2024});
    expect(await image.metadata()).toMatchObject({format:capture.desktop.endsWith(".webp")?"webp":"png",width:capture.width,height:capture.height});
    await image.raw().toBuffer();
    expect(credits).toContain(capture.proof);
    expect(readFileSync("public"+capture.terms,"utf8").length).toBeGreaterThan(10000);
    expect(visualResults("https://tact.dev","phone "+site.slug).total).toBe(0);
    expect(visualResults("https://tact.dev",site.slug).items).toMatchObject([{viewport:null,rights:capture.license,provenance:capture.proof}]);
    expect(selection(site.slug)?.examples[0].images).toEqual(capture.compact?[capture.desktop,capture.compact.path]:[capture.desktop]);
  }
});

it("limits editorial picks to reviewed patterns and separates narrow windows from phones",()=>{
  const ids=(q:string)=>visualResults("https://tact.dev",q).items.map(s=>s.id);
  expect(ids("picks")).toEqual(["bootstrap-checkout","blanket-mixer","calendar-agenda"]);
  expect(ids("compact")).toEqual(["calendar-agenda","dialect-picker"]);
  expect(ids("mobile onboarding")).toEqual(["tact-connect","tact-login","tcg-join"]);
  expect(ids("phone settings")).toEqual(["tact-color"]);
  expect(ids("forms")).toContain("tally-counters");
  expect(ids("checkout")).toEqual(["bootstrap-checkout"]);
  expect(ids("phone calendar")).toEqual([]);
});

it("decodes each approved demo state at three sizes with exact file identity and attribution",async()=>{
  const {images}=await import("./commerce-hashes.json");
  const seen=new Set<string>();
  for(const [device,width,height] of [["phone",390,844],["tablet",820,1180],["desktop",1300,900]] as const){
    for(const job of ["checkout","pricing"]){
      const result=visualResults("https://tact.dev",device+" "+job).items[0];
      expect(result.viewport).toBe(width+"x"+height);
      expect(result.medium).toContain("no live transaction");
      expect(result.views).toHaveLength(job==="pricing"?1:3);
      for(const frame of result.views!) {
        const path=new URL(frame.image).pathname;
        const bytes=readFileSync("public"+path);
        await checkImage(bytes,width,height);
        const hash=createHash("sha256").update(bytes).digest("hex");
        expect(images).toHaveProperty([path.split("/").at(-1)!],hash);
        seen.add(hash);
      }
    }
  }
  expect(seen.size).toBe(12);
  expect(Object.keys(images)).toHaveLength(12);
  expect(visualResults("https://tact.dev","tablet wordpress").total).toBe(0);
  const notice=readFileSync("public/commerce/NOTICE.txt","utf8");
  expect(notice).toContain("Copyright (c) 2011-2026 The Bootstrap Authors");
  expect(notice).toContain("https://creativecommons.org/licenses/by/3.0/");
});
