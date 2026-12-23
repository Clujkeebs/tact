#!/usr/bin/env node
/**
 * Checks one handwritten skill pack (src/lib/agent/skills-pack-<name>.ts) against the
 * rules the parser and the tests enforce, before it is wired into SKILLS.
 * Usage: node scripts/check-skill-pack.mjs src/lib/agent/skills-pack-x.ts <id-prefix>[,<id-prefix>] [--min=40]
 * Exits 1 and lists every problem when the pack would break the library.
 */
import { readFileSync, readdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";

const [file, prefixArg, ...flags] = process.argv.slice(2);
if (!file || !prefixArg) {
  console.error("usage: node scripts/check-skill-pack.mjs <pack file> <id prefix[,prefix]> [--min=40]");
  process.exit(2);
}
const min = Number((flags.find((flag) => flag.startsWith("--min=")) ?? "--min=40").slice(6));
const prefixes = prefixArg.split(",");

/** Every tool a skill may name: the registered tools plus the ones this release adds. */
const TOOLS = new Set(
  (
    "pick_fonts pick_colors optimize_copy choose_images audit_page verify_fix get_layout_patterns design_page design_logo make_creatives design_cli map_code plan_site audit_seo make_seo_files plan_post grade_post make_image_prompt plan_game review_diff match_writing_style compare_products " +
    "audit_seo make_seo_files plan_post grade_post plan_site " +
    "start finish setup save_skill next_step start_mission review_plan check_sources find_skills get_skill find_mcp_servers recall remember forget import_context export_rules " +
    "save_checkpoint load_checkpoint context_budget create_project remix_site list_projects get_project update_project export_project " +
    "waiting_on_user digest_text double_check marketing_plan train open_asks tact_guide"
  ).split(" "),
);
const HYPE = /seamless|revolutionary|next-gen|cutting-edge|game-chang|world-class|best-in-class|award-winning|trusted by/i;

function rows(path) {
  const source = readFileSync(path, "utf8");
  const match = source.match(/String\.raw`([\s\S]*?)`;?\s*$/m) ?? source.match(/String\.raw`([\s\S]*?)`/);
  if (!match) return null;
  return match[1].split("\n").map((line) => line.trim()).filter(Boolean);
}

const problems = [];
const lines = rows(file);
if (!lines) {
  console.error("No `export const PACK_X_SKILLS = String.raw` template found.");
  process.exit(1);
}
const source = readFileSync(file, "utf8");
if (!/^skills-[a-z-]+\.ts$/.test(basename(file))) problems.push(`file name must match skills-[a-z-]+.ts: ${basename(file)}`);
if (!/export const PACK_[A-Z_]+_SKILLS = String\.raw`/.test(source)) problems.push("export must be named PACK_<NAME>_SKILLS and use String.raw");
if ((source.match(/`/g) ?? []).length !== 2) problems.push("exactly two backticks allowed in the file (the template's own): remove backticks from skill text and comments");
if (source.includes("${")) problems.push("no ${ in the template");

// Ids and titles already in the library, so nothing is silently dropped as a duplicate.
const dir = dirname(file);
const taken = new Map();
const titles = new Map();
for (const other of readdirSync(dir).filter((name) => /^skills-[a-z-]+\.ts$/.test(name) && name !== basename(file) && name !== "skills.ts")) {
  for (const line of rows(join(dir, other)) ?? []) {
    const parts = line.split(" | ");
    if (parts.length !== 7) continue;
    taken.set(parts[0].trim(), other);
    titles.set(parts[2].trim().toLowerCase(), other);
  }
}

const seenIds = new Set();
const seenTitles = new Set();
lines.forEach((line, index) => {
  const at = `line ${index + 1}`;
  const parts = line.split(" | ").map((part) => part.trim());
  if (parts.length !== 7) {
    problems.push(`${at}: ${parts.length} fields, need exactly 7 separated by " | " (${line.slice(0, 50)}...)`);
    return;
  }
  const [id, category, title, when, steps, check, tools] = parts;
  const tag = `${at} ${id}`;
  if (!/^[a-z0-9-]+\.[a-z0-9-]+$/.test(id)) problems.push(`${tag}: id must look like prefix.slug`);
  if (!prefixes.includes(id.split(".")[0])) problems.push(`${tag}: id prefix must be one of ${prefixes.join(", ")}`);
  if (seenIds.has(id)) problems.push(`${tag}: id repeated in this pack`);
  if (taken.has(id)) problems.push(`${tag}: id already used in ${taken.get(id)}`);
  seenIds.add(id);
  if (!/^[a-z][a-z0-9-]*$/.test(category)) problems.push(`${tag}: category must be a lowercase slug`);
  if (title.length < 14 || title.length > 90) problems.push(`${tag}: title is ${title.length} chars, keep 14 to 90`);
  if (/[.!]$/.test(title)) problems.push(`${tag}: title must not end in a full stop`);
  const lower = title.toLowerCase();
  if (seenTitles.has(lower)) problems.push(`${tag}: title repeated in this pack`);
  if (titles.has(lower)) problems.push(`${tag}: title already used in ${titles.get(lower)}`);
  seenTitles.add(lower);
  if (when.length < 25 || when.length > 220) problems.push(`${tag}: when is ${when.length} chars, keep 25 to 220`);
  const list = steps.split("; ").map((step) => step.trim());
  if (list.length < 3 || list.length > 7) problems.push(`${tag}: ${list.length} steps, keep 3 to 7 separated by "; "`);
  for (const step of list) if (step.length < 15) problems.push(`${tag}: step too short to act on: "${step}"`);
  if (steps.length > 900) problems.push(`${tag}: steps are ${steps.length} chars, keep under 900`);
  if (check.length < 30 || check.length > 260) problems.push(`${tag}: check is ${check.length} chars, keep 30 to 260`);
  const text = [title, when, steps, check].join(" ");
  if (/[\u2013\u2014]/.test(text)) problems.push(`${tag}: no en or em dashes`);
  if (/[^\x20-\x7E]/.test(text)) problems.push(`${tag}: plain ASCII only (found "${text.match(/[^\x20-\x7E]/)[0]}")`);
  if (HYPE.test(text.replace(/"[^"]*"/g, ""))) problems.push(`${tag}: hype word`);
  if (/\b\d+(\.\d+)?\s?(stars?|out of 5)\b/i.test(text)) problems.push(`${tag}: no star ratings`);
  if (tools !== "-") for (const tool of tools.split(",").map((name) => name.trim())) if (!TOOLS.has(tool)) problems.push(`${tag}: unknown tool "${tool}"`);
  // A snake_case word in the text reads as a tool name: it must be one.
  for (const word of text.match(/\b[a-z]+(?:_[a-z]+)+\b/g) ?? []) if (!TOOLS.has(word)) problems.push(`${tag}: "${word}" looks like a tool name but is not one (write it another way)`);
});
if (lines.length < min) problems.push(`${lines.length} skills, need at least ${min}`);

if (problems.length > 0) {
  console.error(problems.join("\n"));
  console.error(`\n${problems.length} problem(s) in ${lines.length} skills.`);
  process.exit(1);
}
const categories = [...new Set(lines.map((line) => line.split(" | ")[1].trim()))];
console.log(`OK: ${lines.length} skills, ids unique against ${taken.size} existing, categories: ${categories.join(", ")}`);
