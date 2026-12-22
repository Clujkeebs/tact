import {expect,it} from "vitest";
import decisions from "../docs/reference-edition.json";
import edition from "../src/data/references/field.json";
import regionalDecisions from "../docs/reference-regional.json";
import regional from "../src/data/references/regional.json";
import links from "../src/data/explore-sites.json";
import { sites } from "../src/lib/design-references";
import { referenceOrder } from "../src/lib/reference-order";

it.each([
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
    expect(entry?.source).toBe("https://www."+item.root+"/");
    for(const size of item.sizes ?? []) expect(entry?.observed.type).toContain(size);
    expect(links.some(l=>l.root === item.root)).toBe(false);
    selected.add(item.root);
  }
  expect(selected.size).toBe(published.length);
  for(const [number, buckets] of groups){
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
