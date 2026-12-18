/**
 * The script map_code hands over. It runs on the user's machine, so code never
 * leaves it: it walks the project, records every file's imports and the names
 * it defines, and writes .tact/codemap.json plus a short .tact/CODEMAP.md the
 * agent reads instead of opening files one by one. Then it answers questions
 * (find, uses, deps, impact) from the map.
 *
 * Kept in String.raw, so the script itself must not use backticks or "${".
 */
export const CODEMAP_VERSION = "1";

export const CODEMAP_SCRIPT = String.raw`#!/usr/bin/env node
// Code map from Tact map_code. No dependencies: Node 18 or newer. Runs locally; nothing is sent anywhere.
// Usage: node .tact/codemap.mjs [build|find <word>|uses <file or name>|deps <file>|impact <file>|stats] [--json]
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, existsSync } from "node:fs";
import { join, relative, dirname, extname, resolve, sep } from "node:path";

const VERSION = "1";
const ROOT = process.cwd();
const OUT = join(ROOT, ".tact");
const MAP = join(OUT, "codemap.json");
const SKIP = new Set(["node_modules", ".git", ".next", "dist", "build", "out", "coverage", "vendor", "target", ".venv", "venv", "__pycache__", ".tact", ".turbo", ".cache", ".svelte-kit", ".nuxt"]);
const CODE = new Set([".js", ".jsx", ".mjs", ".cjs", ".ts", ".tsx", ".mts", ".cts", ".py", ".go", ".rs", ".rb", ".java", ".kt", ".swift", ".php", ".cs", ".vue", ".svelte", ".sql", ".md", ".mdx"]);
const JS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts", ".vue", ".svelte"];
const MAX_BYTES = 400000;

const posix = (p) => p.split(sep).join("/");

function walk(dir, files) {
  let entries = [];
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return files; }
  for (const entry of entries) {
    if (entry.name.startsWith(".") && entry.name !== ".github") continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) { if (!SKIP.has(entry.name)) walk(full, files); }
    else if (entry.isFile() && CODE.has(extname(entry.name).toLowerCase()) && !/\.min\.js$/.test(entry.name)) files.push(full);
  }
  return files;
}

function uniq(list) { return [...new Set(list)].filter(Boolean); }

function scan(text, ext) {
  const imports = [];
  const defines = [];
  let m;
  if (JS.includes(ext)) {
    const imp = /(?:import|export)\s[^'";]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|require\(\s*['"]([^'"]+)['"]\s*\)|^\s*import\s*['"]([^'"]+)['"]/gm;
    while ((m = imp.exec(text))) imports.push(m[1] || m[2] || m[3] || m[4]);
    const def = /^\s*export\s+(?:default\s+)?(?:async\s+)?(?:function\*?|class|const|let|var|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm;
    while ((m = def.exec(text))) defines.push(m[1]);
    const local = /^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)|^class\s+([A-Za-z_$][\w$]*)/gm;
    while ((m = local.exec(text))) defines.push(m[1] || m[2]);
  } else if (ext === ".py") {
    const imp = /^\s*from\s+([.\w]+)\s+import|^\s*import\s+([\w.]+)/gm;
    while ((m = imp.exec(text))) imports.push(m[1] || m[2]);
    const def = /^(?:async\s+)?def\s+(\w+)|^class\s+(\w+)/gm;
    while ((m = def.exec(text))) defines.push(m[1] || m[2]);
  } else if (ext === ".go") {
    const block = /import\s*\(([\s\S]*?)\)/g;
    while ((m = block.exec(text))) for (const q of m[1].match(/"[^"]+"/g) || []) imports.push(q.slice(1, -1));
    const one = /^import\s+(?:\w+\s+)?"([^"]+)"/gm;
    while ((m = one.exec(text))) imports.push(m[1]);
    const def = /^func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)|^type\s+([A-Za-z_]\w*)/gm;
    while ((m = def.exec(text))) defines.push(m[1] || m[2]);
  } else if (ext === ".rs") {
    const imp = /^\s*(?:use|mod)\s+([\w:]+)/gm;
    while ((m = imp.exec(text))) imports.push(m[1]);
    const def = /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:fn|struct|enum|trait)\s+([A-Za-z_]\w*)/gm;
    while ((m = def.exec(text))) defines.push(m[1]);
  } else if (ext === ".md" || ext === ".mdx") {
    const head = /^#{1,3}\s+(.+)$/gm;
    while ((m = head.exec(text))) defines.push(m[1].trim().slice(0, 80));
  } else if (ext === ".sql") {
    const def = /create\s+(?:or\s+replace\s+)?(?:table|view|function|index)\s+(?:if\s+not\s+exists\s+)?([\w."]+)/gi;
    while ((m = def.exec(text))) defines.push(m[1].replace(/"/g, ""));
  } else {
    const def = /^\s*(?:public\s+|private\s+|protected\s+|internal\s+|static\s+|final\s+|abstract\s+|open\s+)*(?:class|interface|struct|enum|func|fun|def|function)\s+([A-Za-z_]\w*)/gm;
    while ((m = def.exec(text))) defines.push(m[1]);
  }
  return { imports: uniq(imports), defines: uniq(defines).slice(0, 60) };
}

function aliases() {
  const out = [];
  for (const name of ["tsconfig.json", "jsconfig.json"]) {
    try {
      const raw = readFileSync(join(ROOT, name), "utf8").replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (all, str) => str || "").replace(/,(\s*[}\]])/g, "$1");
      const opts = JSON.parse(raw).compilerOptions || {};
      const base = opts.baseUrl || ".";
      for (const [key, targets] of Object.entries(opts.paths || {})) {
        if (!Array.isArray(targets) || !targets.length) continue;
        out.push({ prefix: key.replace(/\*$/, ""), target: posix(join(base, String(targets[0]).replace(/\*$/, ""))) });
      }
    } catch {}
  }
  return out;
}

function resolveImport(from, spec, known, alias) {
  let base = null;
  if (spec.startsWith(".")) {
    if (extname(from) === ".py") {
      const dots = spec.match(/^\.+/)[0].length;
      let dir = dirname(from);
      for (let i = 1; i < dots; i++) dir = dirname(dir);
      const rest = spec.slice(dots).replace(/\./g, "/");
      base = posix(join(dir, rest));
    } else base = posix(join(dirname(from), spec));
  } else {
    const hit = alias.find((a) => spec.startsWith(a.prefix));
    if (hit) base = posix(join(hit.target, spec.slice(hit.prefix.length)));
    else if (extname(from) === ".py") base = spec.replace(/\./g, "/");
    else return null;
  }
  base = base.replace(/^\.\//, "");
  const tries = [base, base.replace(/\.(m|c)?js$/, ".ts"), base.replace(/\.js$/, ".tsx")];
  for (const ext of [...JS, ".py"]) tries.push(base + ext);
  for (const ext of JS) tries.push(base + "/index" + ext);
  tries.push(base + "/__init__.py");
  return tries.find((t) => known.has(t)) || null;
}

function load() {
  try { return JSON.parse(readFileSync(MAP, "utf8")); } catch { return null; }
}

function build(quiet) {
  const old = load();
  const before = old && old.version === VERSION ? old.files : {};
  const paths = walk(ROOT, []).map((f) => posix(relative(ROOT, f))).sort();
  const known = new Set(paths);
  const alias = aliases();
  const files = {};
  let bytes = 0;
  let reused = 0;
  for (const path of paths) {
    let st;
    try { st = statSync(join(ROOT, path)); } catch { continue; }
    bytes += st.size;
    const prev = before[path];
    if (prev && prev.mtime === st.mtimeMs && prev.size === st.size) { files[path] = prev; reused++; continue; }
    if (st.size > MAX_BYTES) { files[path] = { size: st.size, mtime: st.mtimeMs, lines: 0, imports: [], external: [], defines: [], skipped: "too big" }; continue; }
    const text = readFileSync(join(ROOT, path), "utf8");
    const { imports, defines } = scan(text, extname(path).toLowerCase());
    files[path] = { size: st.size, mtime: st.mtimeMs, lines: text.split("\n").length, raw: imports, defines };
  }
  for (const [path, file] of Object.entries(files)) {
    if (!file.raw) continue;
    const local = [];
    const external = [];
    for (const spec of file.raw) {
      const hit = resolveImport(path, spec, known, alias);
      if (hit && hit !== path) local.push(hit); else if (!spec.startsWith(".")) external.push(spec.split("/").slice(0, spec.startsWith("@") ? 2 : 1).join("/"));
    }
    file.imports = uniq(local);
    file.external = uniq(external);
    delete file.raw;
  }
  const usedBy = {};
  for (const [path, file] of Object.entries(files)) for (const dep of file.imports) (usedBy[dep] = usedBy[dep] || []).push(path);
  const map = { version: VERSION, root: posix(ROOT).split("/").pop(), built_at: new Date().toISOString(), totals: { files: paths.length, bytes, reused }, files, used_by: usedBy };
  mkdirSync(OUT, { recursive: true });
  writeFileSync(MAP, JSON.stringify(map));
  const md = summary(map);
  writeFileSync(join(OUT, "CODEMAP.md"), md);
  if (!existsSync(join(OUT, ".gitignore"))) writeFileSync(join(OUT, ".gitignore"), "codemap.json\n");
  if (!quiet) {
    const t = tokens(map, md);
    console.log("Mapped " + paths.length + " files (" + reused + " unchanged since last build) into .tact/CODEMAP.md and .tact/codemap.json.");
    console.log("Reading CODEMAP.md costs about " + t.map + " tokens; reading every file costs about " + t.all + " (" + t.ratio + "x).");
  }
  return map;
}

function tokens(map, md) {
  const all = Math.round(map.totals.bytes / 4);
  const small = Math.max(1, Math.round(Buffer.byteLength(md) / 4));
  return { all, map: small, ratio: Math.max(1, Math.round(all / small)) };
}

function summary(map) {
  const entries = Object.entries(map.files);
  const hubs = Object.entries(map.used_by).sort((a, b) => b[1].length - a[1].length).slice(0, 15);
  const dirs = {};
  for (const [path, file] of entries) { const d = path.includes("/") ? path.split("/").slice(0, 2).join("/") : "."; (dirs[d] = dirs[d] || { files: 0, lines: 0 }); dirs[d].files++; dirs[d].lines += file.lines || 0; }
  const ext = {};
  for (const [, file] of entries) for (const e of file.external || []) ext[e] = (ext[e] || 0) + 1;
  const lines = [];
  lines.push("# Code map: " + map.root);
  lines.push("");
  lines.push("Built " + map.built_at + " by Tact map_code. " + map.totals.files + " files. Read this before opening files; ask the map with node .tact/codemap.mjs find|uses|deps|impact. Rebuild with node .tact/codemap.mjs after changes.");
  lines.push("");
  lines.push("## Most depended on (change with care)");
  for (const [path, users] of hubs) lines.push("- " + path + " <- " + users.length + " files");
  lines.push("");
  lines.push("## Folders");
  for (const [d, v] of Object.entries(dirs).sort((a, b) => b[1].files - a[1].files).slice(0, 25)) lines.push("- " + d + ": " + v.files + " files, " + v.lines + " lines");
  lines.push("");
  lines.push("## Outside packages used most");
  lines.push(Object.entries(ext).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([k, v]) => k + " (" + v + ")").join(", ") || "none");
  lines.push("");
  lines.push("## Files and what they define");
  for (const [path, file] of entries) {
    if (/\.(md|mdx)$/.test(path) && !(map.used_by[path] || []).length && path.split("/").length > 2) continue;
    const names = (file.defines || []).slice(0, 12).join(", ");
    lines.push("- " + path + (names ? ": " + names : "") + (file.skipped ? " (" + file.skipped + ")" : ""));
  }
  return lines.join("\n") + "\n";
}

function fileArg(map, arg) {
  if (!arg) return null;
  const clean = posix(arg).replace(/^\.\//, "");
  if (map.files[clean]) return clean;
  const hits = Object.keys(map.files).filter((p) => p.endsWith("/" + clean) || p.endsWith(clean) || p.replace(/\.[^.]+$/, "").endsWith(clean));
  return hits.length === 1 ? hits[0] : hits.length ? hits : null;
}

function definedIn(map, name) {
  return Object.entries(map.files).filter(([, f]) => (f.defines || []).includes(name)).map(([p]) => p);
}

function mentions(map, name) {
  const word = new RegExp("\\b" + name.replace(/[.*+?^$()|[\]\\{}]/g, "\\$&") + "\\b");
  const out = [];
  for (const path of Object.keys(map.files)) {
    if (map.files[path].skipped) continue;
    let text = "";
    try { text = readFileSync(join(ROOT, path), "utf8"); } catch { continue; }
    const lines = text.split("\n");
    for (let i = 0; i < lines.length; i++) if (word.test(lines[i])) out.push(path + ":" + (i + 1) + ": " + lines[i].trim().slice(0, 140));
  }
  return out;
}

function main() {
  const args = process.argv.slice(2).filter((a) => a !== "--json");
  const json = process.argv.includes("--json");
  const cmd = args[0] || "build";
  const say = (value, text) => console.log(json ? JSON.stringify(value, null, 2) : text);
  if (cmd === "--help" || cmd === "help" || cmd === "-h") {
    console.log("Usage: node .tact/codemap.mjs [build|find <word>|uses <file or name>|deps <file>|impact <file>|stats] [--json]");
    return 0;
  }
  if (cmd === "--version") { console.log(VERSION); return 0; }
  if (cmd === "build") { const map = build(json); if (json) say(map.totals, ""); return 0; }
  const map = build(true);
  const arg = args.slice(1).join(" ");
  if (cmd === "stats") {
    const t = tokens(map, readFileSync(join(OUT, "CODEMAP.md"), "utf8"));
    return say({ ...map.totals, tokens_all_files: t.all, tokens_codemap: t.map, ratio: t.ratio }, map.totals.files + " files. All files about " + t.all + " tokens; CODEMAP.md about " + t.map + " (" + t.ratio + "x smaller)."), 0;
  }
  if (!arg) { console.error("Give a word or a file: node .tact/codemap.mjs " + cmd + " <word or file>"); return 2; }
  if (cmd === "find") {
    const q = arg.toLowerCase();
    const files = Object.keys(map.files).filter((p) => p.toLowerCase().includes(q));
    const names = Object.entries(map.files).flatMap(([p, f]) => (f.defines || []).filter((d) => d.toLowerCase().includes(q)).map((d) => d + " in " + p));
    return say({ files, names }, (files.length ? "Files:\n  " + files.join("\n  ") : "No file names match.") + "\n" + (names.length ? "Defined:\n  " + names.join("\n  ") : "No defined names match.")), 0;
  }
  const file = fileArg(map, arg);
  if (Array.isArray(file)) { console.error("More than one file matches '" + arg + "':\n  " + file.join("\n  ")); return 2; }
  if (cmd === "deps") {
    if (!file) { console.error("No file matches '" + arg + "'. Try: node .tact/codemap.mjs find " + arg); return 1; }
    const f = map.files[file];
    return say({ file, imports: f.imports, external: f.external }, file + " imports:\n  " + (f.imports.join("\n  ") || "(no files in this project)") + "\nOutside packages: " + (f.external.join(", ") || "none")), 0;
  }
  if (cmd === "uses") {
    if (file) {
      const users = map.used_by[file] || [];
      return say({ file, used_by: users }, file + " is imported by " + users.length + " files:\n  " + (users.join("\n  ") || "(none)")), 0;
    }
    const where = definedIn(map, arg);
    const lines = mentions(map, arg);
    return say({ name: arg, defined_in: where, mentions: lines }, arg + " is defined in: " + (where.join(", ") || "no mapped file") + "\nMentioned on " + lines.length + " lines:\n  " + lines.slice(0, 60).join("\n  ")), 0;
  }
  if (cmd === "impact") {
    if (!file) { console.error("No file matches '" + arg + "'. Try: node .tact/codemap.mjs find " + arg); return 1; }
    const seen = new Set([file]);
    const queue = [file];
    while (queue.length) for (const user of map.used_by[queue.shift()] || []) if (!seen.has(user)) { seen.add(user); queue.push(user); }
    seen.delete(file);
    const list = [...seen].sort();
    const tests = list.filter((p) => /(^|\/)(tests?|__tests__|spec)\/|\.(test|spec)\.\w+$/.test(p));
    return say({ file, affected: list, tests }, "Changing " + file + " can affect " + list.length + " files" + (tests.length ? ", " + tests.length + " of them tests to run:\n  " + tests.join("\n  ") : ".") + (list.length ? "\nAll:\n  " + list.join("\n  ") : "")), 0;
  }
  console.error("Unknown command '" + cmd + "'. Use build, find, uses, deps, impact or stats.");
  return 2;
}

process.exitCode = main();
`;
