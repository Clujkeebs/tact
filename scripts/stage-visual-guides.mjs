// Offline queue only. Never fetch a candidate URL or promote a row to the gallery.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { guideIndex, stage } from "./guide-stage.mjs";
const file = process.argv[2];
if (!file || !statSync(file).isFile() || statSync(file).size > 2_000_000) throw Error("Supply a bounded local index");
const raw = readFileSync(file);
const index = guideIndex(JSON.parse(raw));
const hosts = new Map(index.map(row => [row.host,row]));
if (hosts.size !== index.length) throw Error("Duplicate publisher domain");
const dir = new URL("../src/data/references/",import.meta.url);
const sites = readdirSync(dir).filter(name => name.endsWith(".json")).flatMap(name => JSON.parse(readFileSync(new URL(name,dir))));
const credited = sites.filter(site => site.rights === "opendesignmd-mit");
const changed = credited.filter(site => {
  const row = hosts.get(site.canonical);
  return !row || row.slug !== site.slug || row.updated !== site.evidence.updated;
});
const queue = stage(index, [...hosts.keys()], sites.flatMap(site => [site.canonical,...site.aliases]));
const receipt = { source:"https://opendesignmd.com/api/designs.json", notice:"public/reference-notice.txt",
  sha256:createHash("sha256").update(raw).digest("hex"), rows:index.length, credited:credited.length,
  changed:changed.map(s=>s.slug), candidates:queue.length };
console.error(JSON.stringify(receipt));
if (process.argv[3] === "--links") {
  if (changed.length) throw Error("Review changed upstream dates first");
  const lines = queue.map(({slug,host,category,updated}) => JSON.stringify({slug,host,category,updated}));
  console.log("[\n"+lines.join(",\n")+"\n]");
} else console.log(JSON.stringify({receipt,queue}));
