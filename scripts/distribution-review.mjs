// Local evidence only. Run after next build. No environment values or user data.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";

const list = (root, suffix) => readdirSync(root, { recursive: true })
  .filter(file => file.endsWith(suffix)).map(file => join(root, file));
const table = readFileSync("node_modules/tr46/lib/mappingTable.json");
const sample = JSON.parse(readFileSync("src/data/logo-fonts.generated.json", "utf8")).heading["Instrument Serif"].glyphs["0"][1];
const markers = { table, sample, boolbase: "trueFunc", clientOnly: "This module cannot be imported from a Server Component module.", native: "libvips-cpp" };
for (const root of [".next/static", ".next/server"]) {
  const files = list(root, ".js");
  const counts = Object.fromEntries(Object.keys(markers).map(key => [key, 0]));
  for (const file of files) {
    const bytes = readFileSync(file);
    for (const [name, marker] of Object.entries(markers)) if (bytes.includes(marker)) counts[name]++;
  }
  console.log(root, files.length, counts);
}

const traces = list(".next", ".nft.json").map(file => JSON.parse(readFileSync(file, "utf8")).files);
console.log("File traces", traces.length);
for (const name of ["boolbase", "tr46", "client-only", "sharp", "@img/sharp-libvips-linux-x64", "@next/swc-linux-x64-gnu"]) {
  console.log(name, traces.filter(files => files.some(path => path.includes(`/node_modules/${name}/`))).length);
}
const binaries = new Set(traces.flat().filter(path => /\.(node|wasm|so(\.\d+)*)$/.test(path)).map(path => path.slice(path.indexOf("node_modules/"))));
for (const file of [...binaries].sort()) console.log(file, createHash("sha256").update(readFileSync(file)).digest("hex"));
