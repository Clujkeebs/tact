import journeys from "../src/data/references/journeys.json";
import intake from "../docs/reference-journeys.json";
import services from "../src/data/references/services.json";
import reviews from "../docs/reference-services.json";
import visits from "../docs/reference-commerce.json";
import commerce from "../src/data/references/commerce.json";
import studies from "../src/data/action-studies.json";
import evidence from "../docs/reference-navigation.json";
import navigation from "../src/data/references/navigation.json";
import {expect,it} from "vitest";
import decisions from "../docs/reference-edition.json";
import edition from "../src/data/references/field.json";
import regionalDecisions from "../docs/reference-regional.json";
import regional from "../src/data/references/regional.json";
import destinations from "../docs/reference-routes.json";
import routes from "../src/data/references/routes.json";
import links from "../src/data/explore-sites.json";
import { sites } from "../src/lib/design-references";
import { referenceOrder } from "../src/lib/reference-order";

it.each([
  { name:"journeys", receipts:intake, published:journeys },
  { name:"services", receipts:reviews, published:services },
  { name:"commerce", receipts:visits, published:commerce },
  { name:"navigation", receipts:evidence, published:navigation },
  { name:"destinations", receipts:destinations, published:routes },
  { name:"field", receipts:decisions, published:edition },
  { name:"regional", receipts:regionalDecisions, published:regional },
])("accounts for every $name decision without counting unavailable pages as studies",({receipts,published})=>{
  const groups = new Map<number, Set<string>>();
  const roots = new Set<string>();
  const selected = new Set<string>();
  for(const item of receipts){
    expect(roots.has(item.root)).toBe(false);
    roots.add(item.root);
    const group = groups.get(item.batch) ?? new Set<string>();
    group.add(item.group);
    groups.set(item.batch,group);
    const entry = published.find(row=>row.canonical === item.root);
    if ("hold" in item && item.hold) {
      expect(entry).toBeUndefined();
      continue;
    }
    expect(item.documentWidths?.[1] ?? Infinity).toBeLessThanOrEqual(500);
    expect(item.status).toBe(200);
    expect(item.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(item.documentWidths).toHaveLength(2);
    expect(item.headingIndexes).toHaveLength(2);
    expect(item.sizes).toHaveLength(2);
    expect(entry?.slug).toBe(item.slug);
    const source = "destination" in item ? item.destination : "https://www."+item.root+"/";
    expect(entry?.source).toBe(source);
    expect([item.root, "www."+item.root]).toContain(new URL(entry!.source).hostname);
    for(const size of item.sizes ?? []) expect(entry?.observed.type).toContain(size);
    expect(links.some(l=>l.root === item.root)).toBe(false);
    selected.add(item.root);
  }
  expect(selected.size).toBe(published.length);
  for(const [number, buckets] of groups){
    if (number === 0) continue; // Excluded before replay
    expect(buckets.size).toBeGreaterThan(1);
    expect(receipts.filter(d=>d.batch===number).length).toBeLessThanOrEqual(25);
  }
  const direct = sites.filter(r=>"observed" in r);
  const shuffled = referenceOrder(direct,"678932");
  const seen = new Set<string>();
  for(let i=0;i<shuffled.length;i+=24){
    for(const site of shuffled.slice(i,i+24)) seen.add(site.canonical);
  }
  expect(seen.size).toBe(direct.length);
  expect([...selected].every(root=>seen.has(root))).toBe(true);
});

it("reconciles prior redirects without promoting holds or duplicating the fresh intake",()=>{
  const prior = regionalDecisions.filter(d=>[301,302,307,308].includes(d.status)).map(d=>d.root);
  const revisited = destinations.filter(d=>d.viaRedirect).map(d=>d.root);
  expect(revisited.sort()).toEqual(prior.sort());
  for (const row of destinations) {
    if (row.batch === 0) expect(row.hold).toBeTruthy();
    if (!row.viaRedirect) expect(regionalDecisions.some(d=>d.root===row.root)).toBe(false);
    if (row.hold && !reviews.some(d=>d.root===row.root && d.slug) && !evidence.some(d=>d.root===row.root && d.slug)) expect(sites.some(d=>d.canonical===row.root)).toBe(false);
  }
});

it("requires matching prior HTML and new two-width evidence for stylesheet reviews",()=>{
  for (const receipt of evidence) {
    if ("slug" in receipt && receipt.slug) {
      expect(receipt.documentWidths).toEqual([1300,390]);
      expect(receipt.cachedStyleHashes?.length).toBeLessThanOrEqual(4);
      for (const hash of receipt.cachedStyleHashes ?? []) expect(hash).toMatch(/^[a-f0-9]{64}$/);
    }
    const earlier = destinations.find(d=>d.root===receipt.root);
    if (!earlier) {
      expect(receipt.priorWidth).toBeUndefined();
      continue;
    }
    expect(earlier.hold).toBe("Excess horizontal overflow");
    expect(receipt.sha256).toBe(earlier.sha256);
    expect(receipt.priorWidth).toBe(earlier.documentWidths?.[1]);
    expect(receipt.documentWidths).toHaveLength(2);
    if (!receipt.hold) expect(receipt.documentWidths?.[1]).toBeLessThanOrEqual(390);
  }
});

it("pairs every commerce study with measured controls inside both viewports",()=>{
  expect(studies.map(s=>s.slug).sort()).toEqual(commerce.map(s=>s.slug).sort());
  for(const study of studies) {
    const receipt = visits.find(r=>r.slug===study.slug)!;
    expect(receipt.documentWidths).toEqual([1300,390]);
    expect(receipt.cachedStyleHashes?.length).toBeLessThanOrEqual(4);
    expect(study.actions.length).toBeGreaterThan(0);
    expect(study.actions.length).toBeLessThanOrEqual(3);
    for(const action of study.actions){
      for(const [i,box] of [action.desktop,action.phone].entries()){
        expect(box).toHaveLength(4);
        expect(box.every(Number.isInteger)).toBe(true);
        const [x,y,w,h] = box;
        expect(x>=0 && y>=0 && w>0 && h>0).toBe(true);
        expect(x+w).toBeLessThanOrEqual(i===0?1300:390);
      }
    }
  }
});

it("ties recovered service pages to prior holds and new two-width checks",()=>{
  const history = [...visits, ...evidence, ...destinations];
  const redirects = [...visits, ...evidence].filter(r=>[301,302,307,308].includes(r.status ?? 0));
  const checked = reviews.filter(r=>r.review==="same-root" || r.review==="excluded");
  expect(checked.map(r=>r.root).sort()).toEqual(redirects.map(r=>r.root).sort());
  for (const row of reviews) {
    const prior = history.filter(r=>r.root===row.root);
    if (row.review==="excluded") expect(row.hold).toBeTruthy();
    if (row.review==="same-root" || row.review==="excluded") {
      expect(prior.some(r=>r.hold && [301,302,307,308].includes(r.status ?? 0))).toBe(true);
    } else if (row.review==="stylesheet") {
      expect(row.sha256).toBeTruthy();
      expect(prior.some(r=>r.hold && r.sha256===row.sha256)).toBe(true);
      if (row.slug) expect(row.cachedStyleHashes?.length).toBeGreaterThan(0);
    } else {
      expect(row.review).toBe("fresh");
      expect(prior).toHaveLength(0);
    }
    if (row.slug) {
      expect(row.documentWidths).toEqual([1300,390]);
      expect(row.cachedStyleHashes?.length).toBeLessThanOrEqual(4);
      for (const digest of row.cachedStyleHashes ?? []) expect(digest).toMatch(/^[a-f0-9]{64}$/);
    }
  }
});

it("accounts for the service redirect queue and rejects recycled sources",()=>{
  const pending = reviews.filter(r=>r.review==="fresh" && [301,302,307,308].includes(r.status));
  const handled = intake.filter(r=>r.review==="excluded" || r.review==="same-root");
  expect(handled.map(r=>r.root).sort()).toEqual(pending.map(r=>r.root).sort());
  const previous = new Set([...reviews,...visits,...evidence,...destinations,...regionalDecisions,...decisions].map(r=>r.root));
  for (const row of intake) {
    if (row.review==="fresh") expect(previous.has(row.root)).toBe(false);
    if (row.review==="stylesheet") {
      expect(row.sha256).toBeTruthy();
      expect(reviews.some(r=>r.hold && r.root===row.root && r.sha256===row.sha256)).toBe(true);
      if (row.slug) expect(row.cachedStyleHashes?.length).toBeGreaterThan(0);
    }
    if (row.review==="excluded") expect(row.hold).toBeTruthy();
    if (!row.slug) continue;
    expect(row.documentWidths).toEqual([1300,390]);
    expect(row.cachedStyleHashes?.length).toBeLessThanOrEqual(4);
    for (const digest of row.cachedStyleHashes ?? []) expect(digest).toMatch(/^[a-f0-9]{64}$/);
  }
});
