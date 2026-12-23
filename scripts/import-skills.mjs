#!/usr/bin/env node
/**
 * Imports skills from public repositories whose license allows copying
 * (MIT, Apache-2.0, BSD, ISC, MPL-2.0, Unlicense) into src/data/imported-skills.json,
 * and writes THIRD_PARTY.md with the source, license and attribution of each.
 *
 * Usage: node scripts/import-skills.mjs <dir-with-clones>
 * Each clone sits in <dir>/<owner>_<repo>. The clones are read as data only:
 * nothing in them is run.
 *
 * Rules:
 * - A repo is used only when its root license is permissive (checked below).
 * - A skill folder with its own LICENSE file is used only when that file is permissive.
 * - A skill whose front matter says Proprietary, CC-* or "All rights reserved" is skipped.
 * - Repos marked strict need a permissive LICENSE file inside each skill folder.
 * - Duplicates (same title, or a title already in Tact's own catalog) are dropped;
 *   the first copy wins, and the repo order below decides which is first.
 */
import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from "node:fs";
import { join, relative, dirname, basename } from "node:path";

const ROOT = process.argv[2];
if (!ROOT) {
  console.error("Usage: node scripts/import-skills.mjs <dir-with-clones>");
  process.exit(1);
}

/** Order matters: earlier repos win duplicate titles. */
const REPOS = [
  { dir: "anthropics_skills", repo: "anthropics/skills", strict: true },
  { dir: "obra_superpowers", repo: "obra/superpowers" },
  { dir: "anthropics_claude-cookbooks", repo: "anthropics/claude-cookbooks" },
  { dir: "github_spec-kit", repo: "github/spec-kit" },
  { dir: "nextlevelbuilder_ui-ux-pro-max-skill", repo: "nextlevelbuilder/ui-ux-pro-max-skill" },
  { dir: "wshobson_agents", repo: "wshobson/agents" },
  { dir: "VoltAgent_awesome-claude-code-subagents", repo: "VoltAgent/awesome-claude-code-subagents" },
  { dir: "SuperClaude-Org_SuperClaude_Framework", repo: "SuperClaude-Org/SuperClaude_Framework" },
  { dir: "bmad-code-org_BMAD-METHOD", repo: "bmad-code-org/BMAD-METHOD" },
  { dir: "coleam00_context-engineering-intro", repo: "coleam00/context-engineering-intro" },
  { dir: "steveyegge_beads", repo: "steveyegge/beads" },
  { dir: "ruvnet_claude-flow", repo: "ruvnet/claude-flow" },
  { dir: "davila7_claude-code-templates", repo: "davila7/claude-code-templates" },
];

/** The other clones in the folder: only SKILL.md files they ship, not the ones for working on that repo itself. */
const LISTED = new Set(REPOS.map((source) => source.dir));
const NEVER = new Set(["eyaltoledano_claude-task-master", "humanlayer_12-factor-agents"]);
for (const dir of readdirSync(ROOT).sort()) {
  if (LISTED.has(dir) || NEVER.has(dir) || !statSync(join(ROOT, dir)).isDirectory()) continue;
  const cut = dir.indexOf("_");
  REPOS.push({ dir, repo: `${dir.slice(0, cut)}/${dir.slice(cut + 1)}`, shipped: true });
}

/** Checked and left out, with the reason recorded in THIRD_PARTY.md. */
const EXCLUDED = [
  { repo: "Significant-Gravitas/AutoGPT", reason: "Polyform Shield license for the platform: not permissive, nothing was copied." },
  { repo: "eyaltoledano/claude-task-master", reason: "MIT with the Commons Clause: not a permissive license, so nothing was copied." },
  { repo: "humanlayer/12-factor-agents", reason: "Code is Apache-2.0 but the written content is CC BY-SA: used as ideas only, nothing copied." },
];

function licenseOf(text) {
  if (!text) return null;
  const head = text.slice(0, 3000);
  if (/commons clause/i.test(text)) return null;
  if (/all rights reserved/i.test(head) && !/permission is hereby granted|apache license|redistribution and use/i.test(head)) return null;
  if (/apache license/i.test(head) && /version 2\.0/i.test(head)) return "Apache-2.0";
  if (/permission is hereby granted, free of charge/i.test(head)) return "MIT";
  if (/mozilla public license/i.test(head) && /2\.0/.test(head)) return "MPL-2.0";
  if (/permission to use, copy, modify, and\/or distribute/i.test(head)) return "ISC";
  if (/this is free and unencumbered software/i.test(head)) return "Unlicense";
  if (/redistribution and use in source and binary forms/i.test(head)) return "BSD";
  return null;
}

function licenseFileIn(dir) {
  for (const name of ["LICENSE", "LICENSE.txt", "LICENSE.md", "LICENCE", "license", "LICENSE-MIT"]) {
    const path = join(dir, name);
    if (existsSync(path) && statSync(path).isFile()) return { path, text: readFileSync(path, "utf8") };
  }
  return null;
}

const SKIP_DIRS = /(^|\/)(node_modules|\.git|docs?|evals?|tests?|__tests__|fixtures|examples?|i18n|locales?|translations?|zh|zh-cn|zh-tw|ja|ko|es|fr|de|pt|ru|vi|it|tr|archive|staged-for-removal|deprecated|drafts?)(\/|$)/i;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    let stat;
    try {
      stat = statSync(path);
    } catch {
      continue;
    }
    if (stat.isDirectory()) {
      if (name === "node_modules" || name === ".git") continue;
      walk(path, out);
    } else if (name.endsWith(".md")) out.push(path);
  }
  return out;
}

function frontMatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!match) return null;
  const fields = {};
  let key = null;
  for (const line of match[1].split(/\r?\n/)) {
    const field = /^([A-Za-z_-]+):\s*(.*)$/.exec(line);
    if (field) {
      key = field[1].toLowerCase();
      fields[key] = field[2].trim();
    } else if (key && /^\s+\S/.test(line) && (fields[key] === "" || fields[key] === "|" || fields[key] === ">" || fields[key] === ">-" || fields[key] === "|-")) {
      fields[key] = `${fields[key] === "|" || fields[key] === ">" || fields[key] === ">-" || fields[key] === "|-" ? "" : fields[key]} ${line.trim()}`.trim();
    } else if (key && /^\s+\S/.test(line) && typeof fields[key] === "string" && !/^\[/.test(fields[key])) {
      fields[key] = `${fields[key]} ${line.trim()}`;
    }
  }
  for (const [name, value] of Object.entries(fields)) fields[name] = value.replace(/^["']|["']$/g, "").trim();
  return { fields, body: match[2] };
}

function clean(text) {
  return text
    .replace(/<[^>]+>/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[`*_]{1,3}/g, "")
    .replace(/\\n/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function clip(text, max) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("; "));
  return (stop > max * 0.5 ? cut.slice(0, stop + 1) : `${cut.slice(0, cut.lastIndexOf(" "))}…`).trim();
}

function nonAscii(text) {
  const letters = text.replace(/\s/g, "");
  if (!letters) return 1;
  return (letters.match(/[^\x00-\x7F]/g) ?? []).length / letters.length;
}

/** The first concrete instructions in the body: list items, else headings. */
function stepsOf(body) {
  // A list item wrapped over several lines is one item.
  const lines = [];
  for (const line of body.replace(/```[\s\S]*?```/g, "").split(/\r?\n/)) {
    const prev = lines.length - 1;
    if (prev >= 0 && /^\s{2,}\S/.test(line) && !/^\s*(?:[-*+]|\d+[.)])\s/.test(line) && /^\s{0,3}(?:[-*+]|\d+[.)])\s/.test(lines[prev])) lines[prev] += ` ${line.trim()}`;
    else lines.push(line);
  }
  const items = [];
  for (const line of lines) {
    const item = /^\s{0,3}(?:[-*+]|\d+[.)])\s+(.{12,})$/.exec(line);
    if (!item) continue;
    const text = clean(item[1]);
    if (text.length < 12 || /^(https?:|see |note:)/i.test(text) || nonAscii(text) > 0.2) continue;
    if (!/[a-z]/i.test(text)) continue;
    items.push(clip(text, 170));
    if (items.length >= 5) break;
  }
  if (items.length >= 2) return items;
  const heads = lines
    .map((line) => /^#{2,4}\s+(.+)$/.exec(line)?.[1])
    .filter(Boolean)
    .map((text) => clean(text))
    .filter((text) => text.length > 3 && nonAscii(text) < 0.2 && !/^(overview|introduction|summary|table of contents|examples?|usage|notes?|references?|license)$/i.test(text));
  return [...items, ...heads.slice(0, 5 - items.length).map((text) => clip(text, 170))];
}

function checkOf(body, when) {
  for (const line of body.split(/\r?\n/)) {
    const text = clean(line.replace(/^\s*(?:[-*+]|\d+[.)]|#+)\s*/, ""));
    if (text.length > 20 && text.length < 220 && /\b(verify|verified|success criteria|done when|definition of done|must pass|confirm that|check that)\b/i.test(text) && nonAscii(text) < 0.2) {
      return clip(text, 200);
    }
  }
  return `The result does what the skill is for: ${clip(when, 140)}`;
}

function titleOf(name) {
  const words = name.replace(/\.md$/, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function slug(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
}

/** Tact's own categories, matched by the words in a skill's path, name and description. */
const CATEGORY_RULES = [
  ["security", /\b(security|vulnerab|pentest|owasp|threat|secret|xss|csrf|auth[sz]?\b|cve|exploit|compliance|gdpr|soc ?2)/i],
  ["test", /\b(test|tdd|qa\b|quality assurance|e2e|playwright|cypress|jest|vitest|pytest|coverage)/i],
  ["debug", /\b(debug|bug|error|incident|troubleshoot|root cause|stack trace|diagnos)/i],
  ["review", /\b(review|audit|lint|code quality)/i],
  ["deploy", /\b(deploy|release|vercel|netlify|railway|render|heroku|fly\.io)/i],
  ["ci", /\b(ci\/cd|ci\b|github actions|pipeline|workflow automation)/i],
  ["infra", /\b(kubernetes|k8s|terraform|helm|aws|gcp|azure|cloud|infrastructure|devops|sre|docker|container)/i],
  ["database", /\b(database|sql|postgres|mysql|mongo|redis|schema|migration|orm|prisma|supabase)/i],
  ["api", /\b(api|rest|graphql|grpc|endpoint|openapi|webhook)/i],
  ["mcp", /\b(mcp|model context protocol)/i],
  ["agent", /\b(agent|subagent|orchestrat|swarm|multi-agent|autonomous|hive)/i],
  ["prompt", /\b(prompt|llm|rag|embedding|fine-?tun|model eval|ai engineer|langchain|claude api)/i],
  ["data", /\b(data (scien|engineer|analy|pipeline)|analytics|etl|pandas|spark|notebook|jupyter|statistic|machine learning|ml\b)/i],
  ["design", /\b(design|ui\b|ux\b|figma|typograph|color|brand|layout|tailwind|css|theme|visual)/i],
  ["react", /\b(react|next\.?js|nextjs|frontend|vue|svelte|angular|web component)/i],
  ["mobile", /\b(mobile|ios|android|swift|kotlin|flutter|react native|expo)/i],
  ["performance", /\b(performance|optimi[sz]|latency|profil|benchmark|cache|caching)/i],
  ["marketing", /\b(marketing|seo|growth|social media|content strateg|copywrit|campaign|newsletter|ads?\b)/i],
  ["product", /\b(product manag|prd|roadmap|user stor|requirements|spec\b|specification|founder|startup|business)/i],
  ["docs", /\b(documentation|docs?\b|readme|technical writ|changelog|tutorial)/i],
  ["git", /\b(git\b|commit|branch|pull request|merge|rebase)/i],
  ["plan", /\b(plan|planning|task|project manag|sprint|brainstorm|estimate)/i],
  ["research", /\b(research|investigat|analy[sz]e|compare|competitive)/i],
  ["trading", /\b(trading|crypto|finance|quant|portfolio|defi|blockchain|web3)/i],
  ["payments", /\b(payment|stripe|billing|checkout|subscription)/i],
  ["code", /\b(refactor|typescript|python|golang|go\b|rust|java\b|c\+\+|ruby|php|elixir|scala|language|code)/i],
  ["context", /\b(context|memory|token|compact)/i],
];

const CATEGORY_KINDS = {
  security: ["bugfix", "review", "ops"],
  test: ["test", "bugfix", "feature"],
  debug: ["bugfix"],
  review: ["review", "refactor"],
  deploy: ["ops", "launch"],
  ci: ["ops"],
  infra: ["ops"],
  database: ["feature", "bugfix"],
  api: ["feature", "bugfix"],
  mcp: ["feature"],
  agent: ["general", "feature"],
  prompt: ["feature", "research"],
  data: ["research", "feature"],
  design: ["build", "redesign", "improve", "brand"],
  react: ["feature", "build", "bugfix"],
  mobile: ["feature", "build"],
  performance: ["improve", "bugfix", "refactor"],
  marketing: ["marketing", "launch", "copy"],
  product: ["goal", "docs", "research"],
  docs: ["docs"],
  git: ["ops", "review"],
  plan: ["general", "goal"],
  research: ["research"],
  trading: ["research", "goal"],
  payments: ["feature", "launch"],
  code: ["feature", "refactor", "bugfix"],
  context: ["general"],
  general: ["general"],
};

function categoryOf(text) {
  for (const [category, pattern] of CATEGORY_RULES) if (pattern.test(text)) return category;
  return "general";
}

function isSkillFile(rel) {
  const name = basename(rel);
  if (/^(readme|changelog|contributing|license|claude|agents|security|code_of_conduct|index)\.md$/i.test(name)) return false;
  if (name === "SKILL.md") return true;
  const parts = dirname(rel).split("/");
  return parts.some((part) => /^(agents|commands|subagents)$/i.test(part)) || /^categories\//.test(rel);
}

function normTitle(title) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\b(the|a|an|skill|agent|expert|specialist|command)\b/g, "").replace(/\s+/g, " ").trim();
}

async function existingTitles() {
  // Tact's own catalog, so an import never shadows a hand-written skill.
  const text = readFileSync(new URL("../src/lib/agent/skills.ts", import.meta.url), "utf8");
  const packs = text.match(/from "\.\/(skills-[a-z-]+)"/g)?.map((line) => line.slice(8, -1)) ?? [];
  const titles = new Set();
  for (const pack of packs) {
    const source = readFileSync(new URL(`../src/lib/agent/${pack}.ts`, import.meta.url), "utf8");
    for (const line of source.split("\n")) {
      const parts = line.split(" | ");
      if (parts.length === 7) titles.add(normTitle(parts[2]));
    }
  }
  return titles;
}

const skills = [];
const used = new Map();
const skipped = { license: 0, duplicate: 0, empty: 0, language: 0 };
const seen = await existingTitles();
const seenIds = new Set();

for (const source of REPOS) {
  const repoDir = join(ROOT, source.dir);
  if (!existsSync(repoDir)) {
    console.warn(`missing clone: ${source.dir}`);
    continue;
  }
  const rootLicense = licenseFileIn(repoDir);
  const repoLicense = licenseOf(rootLicense?.text);
  if (!repoLicense && !source.strict) {
    console.warn(`skipping ${source.repo}: root license is not permissive`);
    if (rootLicense && !EXCLUDED.some((entry) => entry.repo === source.repo)) EXCLUDED.push({ repo: source.repo, reason: "Its license is not one that allows copying (checked the LICENSE file): nothing was copied." });
    continue;
  }
  let count = 0;
  for (const path of walk(repoDir)) {
    const rel = relative(repoDir, path);
    if (SKIP_DIRS.test(dirname(rel)) || !isSkillFile(rel)) continue;
    // From the other repos: skills they ship, not .claude/ or .agents/ skills for developing that repo.
    if (source.shipped && (basename(rel) !== "SKILL.md" || /(^|\/)\.[a-z]/i.test(rel))) continue;
    const text = readFileSync(path, "utf8");
    const parsed = frontMatter(text);
    if (!parsed) continue;
    const { fields, body } = parsed;
    const declared = fields.license ?? "";
    if (/proprietary|cc-by|creative commons|all rights reserved/i.test(declared) || /all rights reserved/i.test(body.slice(0, 2000))) {
      skipped.license++;
      continue;
    }
    // A license file in the skill's own folder (or between it and the repo root) decides.
    let license = source.strict ? null : repoLicense;
    for (let dir = dirname(path); dir.startsWith(repoDir) && dir !== repoDir; dir = dirname(dir)) {
      const own = licenseFileIn(dir);
      if (own) {
        license = licenseOf(own.text);
        break;
      }
    }
    if (!license) {
      skipped.license++;
      continue;
    }
    const name = fields.name || (basename(path) === "SKILL.md" ? basename(dirname(path)) : basename(path, ".md"));
    const description = clean(fields.description ?? "");
    if (!description || description.length < 20) {
      skipped.empty++;
      continue;
    }
    if (nonAscii(`${name} ${description}`) > 0.15) {
      skipped.language++;
      continue;
    }
    const title = titleOf(clean(name));
    const key = normTitle(title);
    if (!key || seen.has(key)) {
      skipped.duplicate++;
      continue;
    }
    seen.add(key);
    const when = clip(description.replace(/\buse proactively\b/gi, "Use").replace(/\bMUST BE USED\b/g, "Use"), 300);
    const steps = stepsOf(body);
    if (steps.length === 0) steps.push(clip(description, 170));
    const dirs = dirname(rel).replace(/\b(agents?|commands?|skills?|components?|plugins?|categories|cli-tool|src|\.claude|\.agents|v3|@claude-flow)\b/gi, " ").replace(/^\d+-/g, "");
    const category = [name.replace(/[-_]/g, " "), dirs, description].map((text) => categoryOf(text)).find((value) => value !== "general") ?? "general";
    let id = `x.${slug(source.repo.split("/")[0])}.${slug(name)}`;
    for (let n = 2; seenIds.has(id); n++) id = `x.${slug(source.repo.split("/")[0])}.${slug(name)}-${n}`;
    seenIds.add(id);
    skills.push({
      id,
      category,
      title,
      when,
      steps,
      check: checkOf(body, when),
      kinds: CATEGORY_KINDS[category] ?? ["general"],
      origin: {
        repo: source.repo,
        path: rel,
        license,
        url: `https://github.com/${source.repo}/blob/HEAD/${rel.split("/").map(encodeURIComponent).join("/")}`,
      },
    });
    count++;
  }
  if (count === 0) continue;
  const noticeFile = ["NOTICE", "NOTICE.txt", "NOTICE.md"].map((name) => join(repoDir, name)).find((path) => existsSync(path));
  used.set(source.repo, { notice: noticeFile ? readFileSync(noticeFile, "utf8").trim() : "", count, license: source.strict ? "per skill (Apache-2.0)" : repoLicense, licensePath: rootLicense ? relative(repoDir, rootLicense.path) : null, text: rootLicense?.text ?? "" });
  console.log(`${source.repo}: ${count}`);
}

writeFileSync(new URL("../src/data/imported-skills.json", import.meta.url), `${JSON.stringify(skills)}\n`);

const lines = [
  "# Third-party skills",
  "",
  "Tact's skills catalog includes skills imported from the public repositories below.",
  "Each was checked for a license that allows copying (MIT, Apache-2.0, BSD, ISC, MPL-2.0, Unlicense)",
  "before anything was copied. Every imported skill keeps its source repository, file path, license",
  "and a link back in `src/data/imported-skills.json` (field `origin`), and Tact shows that source",
  "next to the skill. Skills were shortened into Tact's format (when to use it, steps, check).",
  "",
  `Imported: ${skills.length} skills. Generated by \`scripts/import-skills.mjs\`.`,
  "",
  "## Sources",
  "",
];
for (const [repo, info] of used) {
  lines.push(`### ${repo}`, "", `- Skills imported: ${info.count}`, `- License: ${info.license}`, `- Source: https://github.com/${repo}`, "");
  const notice = info.text.split(/\r?\n/).slice(0, 40).join("\n").trim();
  if (info.license === "MIT" && notice) lines.push("```text", notice, "```", "");
  if (info.license !== "MIT") {
    lines.push(
      "Licensed under the Apache License, Version 2.0 (the \"License\"); you may not use these files except",
      "in compliance with the License. You may obtain a copy of the License at",
      "http://www.apache.org/licenses/LICENSE-2.0. Unless required by applicable law or agreed to in writing,",
      "software distributed under the License is distributed on an \"AS IS\" BASIS, WITHOUT WARRANTIES OR",
      "CONDITIONS OF ANY KIND. Changes made: each skill was condensed into Tact's skill format.",
      "",
    );
    if (info.notice) lines.push("NOTICE from the repository:", "", "```text", info.notice, "```", "");
  }
}
lines.push("## Checked and not copied", "");
for (const entry of EXCLUDED) lines.push(`- ${entry.repo}: ${entry.reason}`);
lines.push(
  "- Skills that declare a Proprietary or Creative Commons license, or sit in a folder whose own LICENSE file is not permissive, were skipped one by one.",
  "- Repositories listed only as ideas were read for ideas; no code or text was copied from them.",
  "",
  `Skipped while importing: ${skipped.license} for license, ${skipped.duplicate} duplicates, ${skipped.empty} with no description, ${skipped.language} not in English.`,
  "",
);
// The credits for adapted skills are written by hand: carry them over.
const credits = new URL("../THIRD_PARTY.md", import.meta.url);
const adapted = existsSync(credits) ? readFileSync(credits, "utf8").split(/^(?=## Adapted design skills$)/m)[1] : undefined;
writeFileSync(credits, [lines.join("\n"), adapted].filter(Boolean).join("\n"));
console.log(`total ${skills.length}`, skipped);
