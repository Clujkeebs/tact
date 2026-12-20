// Run after npm ci on Linux x64. No downloads or dependency code execution.
import { readFileSync, readdirSync, existsSync, writeFileSync } from "node:fs";
const read = (file) => readFileSync(file, "utf8").trim();
const { packages } = JSON.parse(read("package-lock.json"));
const groups = new Map();
function add(label, text) {
  if (!text) throw Error(`Empty notice for ${label}`);
  if (!groups.has(text)) groups.set(text, new Set());
  groups.get(text).add(label);
}

const notices = /^(licen[sc]e|notice|copying|third.party)([.-]|$)/i;
for (const [dir, pkg] of Object.entries(packages)) {
  if (!dir || pkg.dev) continue;
  if (!existsSync(dir) && pkg.optional) continue;
  const { name, version } = JSON.parse(read(dir + "/package.json"));
  if (version !== pkg.version) throw Error(`Run npm ci for ${dir}`);
  const label = `${name}@${version} (${pkg.license ?? "see notice"})`;
  const files = readdirSync(dir).filter(file => notices.test(file)).sort();
  for (const file of files) add(label + " / " + file, read(dir + "/" + file));
  if (files.length) continue;
  if (name === "pg-types" || name === "pgpass") {
    const text = read(dir + "/README.md");
    const offset = text.indexOf(name === "pg-types" ? "The MIT License" : "## License");
    if (offset < 0) throw Error(label);
    add(label + " / README.md", text.slice(offset));
  } else if (name === "undici-types") {
    add(label, read(`scripts/notices/undici-types-${version}.txt`));
  } else if (name.startsWith("@next/")) {
    add(label + " / Next.js project license", read("node_modules/next/license.md"));
  } else if (name.startsWith("@img/sharp-libvips-")) {
    add(label + " / native library inventory only", read(dir + "/README.md") + "\n" + read(dir + "/versions.json"));
  } else {
    add(label, "Metadata only. No separate license text in the package root. Review before redistribution.");
  }
}

const next = packages["node_modules/next"].version;
const compiled = "node_modules/next/dist/compiled";
for (const file of readdirSync(compiled, { recursive: true }).sort()) {
  if (notices.test(file.split("/").at(-1))) add(`next@${next} / dist/compiled/${file}`, read(compiled + "/" + file));
}

const output = [
  "Tact | Installed non-dev lockfile packages and available Next.js compiled notices",
  "Linux x64 snapshot. Includes server dependencies and optional packages present at generation.",
  "Not a deployment manifest. Missing texts and native components need separate review.",
  ...Array.from(groups, ([text, labels]) => "\n" + [...labels].join("\n") + "\n\n" + text + "\n"),
  "Imported skill notices from THIRD_PARTY.md", read("THIRD_PARTY.md"), "",
].join("\n");
writeFileSync("public/third-party-notices.txt", output.replaceAll("\r", "").replace(/[ \t]+$/gm, ""));
