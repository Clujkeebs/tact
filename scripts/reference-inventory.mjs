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
const indexBytes = read(indexFile);
const index = JSON.parse(indexBytes);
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
const direct = [...registry("initial"), ...registry("public-services-and-commerce")];
const published = registry("opendesignmd");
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
  if (guideDir) {
    const bytes = read(guideDir + "/" + row.slug);
    const text = bytes.toString("utf8");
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
if (process.argv[6]) {
  const page = Number(process.argv[6]);
  if (!Number.isSafeInteger(page) || page < 1 || page > Math.ceil(queue.length / 25)) throw Error("Invalid review group");
  console.log("Unverified domains", queue.sort().slice((page - 1) * 25, page * 25));
}
