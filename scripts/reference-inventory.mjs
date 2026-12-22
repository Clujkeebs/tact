import { guideIndex, stage } from "./guide-stage.mjs";
// Offline metadata only. No guide execution, fetching or publication.
import { readFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { getDomain } from "tldts-icann";

function read(path) {
  const stat = statSync(path);
  if (!stat.isFile() || stat.size > 4_000_000) throw Error("Use a small regular JSON file");
  return readFileSync(path);
}
const [indexFile, voltFile, duplyFile, guideDir] = process.argv.slice(2);
// Optional, offline first-party reachability receipts: one [root,[final URL,title]] per line.
// No fetching or rendering, and a matching title is not a visual inspection.
const receipts = process.argv[7] ? new Map(read(process.argv[7]).toString("utf8")
  .trim().split(/\r?\n/).map(line => JSON.parse(line))) : null;
const compact = s => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const indexBytes = read(indexFile);
const index = guideIndex(JSON.parse(indexBytes));
const held = new Set();
for (const [file, sha] of [
  [voltFile, "990a5dcc995de6690a4af28ad65c2cad0b2eb475"],
  [duplyFile, "fe8fdae011d7bbf3dec7671cea16ebd45cc86c37"],
]) {
  const tree = JSON.parse(read(file));
  if (tree.sha !== sha || tree.truncated !== false) throw Error("Check the pinned GitHub tree");
  const guides = tree.tree.filter(row => row.type === "blob" && /\/DESIGN\.md$/.test(row.path));
  for (const guide of guides) held.add(guide.path.split("/")[1].toLowerCase());
  console.log(sha, guides.length);
}

const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const registry = key => JSON.parse(read("src/data/references/" + key + ".json"));
const direct = [...registry("initial"), ...registry("public-services-and-commerce"), ...registry("institutions"), ...registry("field"), ...registry("regional"), ...registry("routes"), ...registry("navigation"), ...registry("commerce"), ...registry("services"), ...registry("journeys"), ...registry("captures")];
const published = [...registry("opendesignmd"), ...registry("studies"), ...registry("tech-guides")];
const occupied = new Set([...direct, ...published].flatMap(row => [
  getDomain(new URL(row.source).hostname), ...row.aliases,
]));
const roots = new Map();
for (const {host, slug} of index) {
  if (!/^[a-z0-9.-]+$/.test(host) || !/^[a-z0-9-]+$/.test(slug)) throw Error("Review unexpected index field");
  const domain = getDomain(host);
  if (!domain) throw Error("Unresolved root");
  if (!roots.has(domain)) roots.set(domain, []);
  roots.get(domain).push({host, slug});
}
for (const row of published) {
  const entry = index.find(item => item.slug === row.slug);
  if (entry?.host !== row.canonical || entry.updated !== row.evidence.updated || held.has(row.slug)) {
    throw Error("Review publisher identity or date for " + row.slug);
  }
  if (!/^[a-z0-9-]+$/.test(row.slug)) throw Error("Invalid guide path");
  if (receipts && row.evidence.titleChecked) {
    const [url, title] = receipts.get(row.canonical) ?? [];
    const u = new URL(url);
    if (u.protocol !== "https:" || u.port || u.username || u.password || u.search || u.hash ||
        ![row.canonical, "www." + row.canonical].includes(u.hostname) ||
        !compact(title).includes(compact(row.canonical.split(".")[0])) ||
        /shut down|not found|for sale|access denied|captcha|parked|suspended|coming soon|no longer available/i.test(title))
      throw Error("Recheck destination for " + row.slug);
  }
  if (guideDir) {
    const bytes = read(guideDir + "/" + row.slug);
    const text = bytes.toString("utf8");
    if (row.evidence.palette) {
      const prose = text.replaceAll("**", "");
      const excerpts = [row.reported.type, row.reported.layout,
        row.proposal.adapt.replace(/^Pattern to consider: /, ""), row.proposal.cost.replace(/^Risk to check: /, ""),
        ...row.proposal.flow];
      if (!excerpts.every(note => prose.toLowerCase().includes(note.toLowerCase().replace(/\.$/, ""))) ||
          !row.evidence.palette.every(hex => text.toLowerCase().includes("#" + hex)))
        throw Error("Recheck excerpt or palette for " + row.slug);
    }
    if (sha256(bytes) !== row.evidence.sha256 || !text.includes(row.canonical) ||
        !text.includes("<!-- MIT licensed. Copyright and license: https://opendesignmd.com/licenses/ -->") ||
        /getdesign\.md|duply\.ai|^license:|^source:|all rights reserved/im.test(text)) {
      throw Error("Recheck source rights for " + row.slug);
    }
  }
}
const queue = [];
const counts = { alreadyListed:0, complexRoot:0, conflictingProvider:0, ambiguousIdentity:0, unreviewed:0 };
for (const [root, group] of roots) {
  const label = root.split(".")[0];
  if (occupied.has(root)) counts.alreadyListed++;
  else if (root.split(".").length !== 2) counts.complexRoot++;
  else if (held.has(label) || group.some(item => held.has(item.slug))) counts.conflictingProvider++;
  else if (!group.some(item => item.host === root && (item.slug === label || item.slug === root.replace(".", "-")))) counts.ambiguousIdentity++;
  else {
    counts.unreviewed++;
    queue.push(root);
  }
}
console.log({indexHash:sha256(indexBytes), rows:index.length, roots:roots.size, grouped:index.length-roots.size,
  ...counts, current:direct.length+published.length, verifiedFiles:guideDir ? published.length : 0});

// Local planning only. Report the next bounded review group, never write the registry.
if (process.argv[6] === "--stage") {
  const selected = stage(index, queue, [...occupied, ...JSON.parse(read("src/data/explore-sites.json")).map(r => r.root)]);
  console.log(JSON.stringify({indexHash:sha256(indexBytes), source:"https://opendesignmd.com/api/designs.json",
    count:selected.length, candidates:selected.slice(0,25)}));
} else if (process.argv[6]) {
  const page = Number(process.argv[6]);
  if (!Number.isSafeInteger(page) || page < 1 || page > Math.ceil(queue.length / 25)) throw Error("Invalid review group");
  console.log("Unverified domains", queue.sort().slice((page - 1) * 25, page * 25));
}
