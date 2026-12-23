/**
 * Checks a CLAUDE.md, AGENTS.md or Cursor rule. It is plain text work with no imports, so the page runs it in the
 * browser and nothing pasted there has to leave it.
 *
 * It only reports what the text itself shows. Which numbers come from where:
 *   200 lines    Claude Code's own target for a CLAUDE.md      code.claude.com/docs/en/memory
 *   32 KiB       what Codex reads of AGENTS.md by default      learn.chatgpt.com, project_doc_max_bytes
 *   500 lines    Cursor's advice for one rule                  docs.grok.com/build/agents-window/rules
 * The score is ours. It counts problems found here and is not a measure of how well an agent follows the file.
 */
export const RULES_KINDS = ["claude", "agents", "cursor"] as const;
export type RulesKind = (typeof RULES_KINDS)[number];
export type FindingId = "secret" | "too-long" | "conflict" | "frontmatter" | "no-import" | "stale-command" | "duplicate" | "vague";
export type Grade = "A" | "B" | "C" | "D" | "F";

export interface Finding {
  id: FindingId;
  title: string;
  /** What was found. A secret is never quoted. */
  evidence: string;
  fix: string;
  /** Line numbers in the pasted text, from 1. Empty when it is about the whole file. */
  lines: number[];
}

export interface RulesReport {
  /** Null when there is nothing to grade. */
  score: number | null;
  grade: Grade | null;
  findings: Finding[];
  /** The file with secrets blanked and safe repeats removed. Everything else is as it was pasted. */
  cleaned: string;
  removedLines: number;
  stats: { lines: number; characters: number; rules: number };
  /** Commands the file tells the agent to run, for a person to check. */
  commands: string[];
  packageJson: "none" | "read" | "unreadable";
}

interface Line {
  n: number; text: string; fence: boolean; comment: boolean; front: boolean; rule: string;
  /** The headings and the parent bullets it stands under. */
  section: string[];
  list: "" | "bullet" | "number";
  /** Shown as what not to do: under a "Don't" heading, or marked as bad. */
  refused: boolean;
}

/** Points for the first one, for each one after it, and the most one kind can cost. */
export const COST: Record<FindingId, readonly [first: number, next: number, most: number]> = {
  secret: [45, 5, 60],
  "too-long": [15, 0, 15],
  conflict: [12, 12, 36],
  frontmatter: [15, 15, 15],
  "no-import": [8, 0, 8],
  "stale-command": [6, 6, 24],
  duplicate: [3, 3, 15],
  vague: [4, 4, 24],
};
const ORDER = Object.keys(COST) as FindingId[];

export function gradeFor(score: number): Grade {
  return score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : "F";
}

/* ---- reading the file ---------------------------------------------------- */

const REFUSED_HEADING = /^\W*(?:don['’]?ts?\b|do nots?\b|never\b|avoid\b|forbidden\b|prohibited\b|not allowed\b|anti-?patterns?\b|bad\b|wrong\b)/i;
const REFUSED_LINE = /^\W*(?:❌|✗|✘|🚫|⛔)|^\W*(?:bad|wrong|incorrect|don['’]?t|avoid)\W*:/iu;
const indentOf = (value: string) => value.length - value.trimStart().length;

function readLines(text: string): Line[] {
  let fence = "";
  let comment = false;
  let front = false;
  let section: { level: number; name: string }[] = [];
  let parents: { indent: number; name: string }[] = [];
  return text.split("\n").map((raw, index) => {
    const line: Line = { n: index + 1, text: raw, fence: false, comment: false, front: false, section: [], rule: "", list: "", refused: false };
    if (index === 0 && raw.trim() === "---" && /\n---[ \t]*(\n|$)/.test(text)) {
      front = true;
      return { ...line, front: true };
    }
    if (front) {
      if (raw.trim() === "---") front = false;
      return { ...line, front: true };
    }
    const mark = raw.match(/^\s*(`{3,}|~{3,})/)?.[1];
    if (fence) {
      if (mark && mark[0] === fence[0] && mark.length >= fence.length) fence = "";
      return { ...line, fence: true };
    }
    if (comment || /^\s*<!--/.test(raw)) {
      comment = !raw.includes("-->");
      return { ...line, comment: true };
    }
    if (mark) {
      fence = mark;
      return { ...line, fence: true };
    }
    const heading = raw.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      parents = [];
      section = section.filter((entry) => entry.level < level);
      // The one title at the top is the whole file, not a part of it.
      if (level > 1) section.push({ level, name: `${index}:${heading[2]}` });
      return line;
    }
    const mapped = section.map((entry) => entry.name);
    // A table holds facts in cells. Read as rules, its header row looks like a repeat and its cells like choices.
    if (/^\s*\|/.test(raw)) return { ...line, section: mapped };
    const marker = raw.match(/^\s*([-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/);
    const rule = raw.slice(marker?.[0].length ?? 0).trim();
    const list = !marker ? "" : /\d/.test(marker[1]) ? "number" : "bullet";
    if (rule && !list && indentOf(raw) === 0) parents = [];
    if (list) parents = parents.filter((entry) => entry.indent < indentOf(raw));
    const under = parents.map((entry) => entry.name);
    if (list) parents.push({ indent: indentOf(raw), name: `${index}:${rule}` });
    const refused = REFUSED_LINE.test(rule) || section.some((entry) => REFUSED_HEADING.test(entry.name.slice(entry.name.indexOf(":") + 1)));
    return { ...line, section: [...mapped, ...under], rule, list, refused };
  });
}

/* ---- secrets ------------------------------------------------------------- */

const SECRETS: { name: string; pattern: RegExp; group?: number }[] = [
  { name: "a private key", pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g },
  { name: "an API key", pattern: /\b(?:sk|rk)[-_][A-Za-z0-9_-]{16,}/g },
  { name: "an AWS key", pattern: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g },
  { name: "a GitHub token", pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})/g },
  { name: "a Slack token", pattern: /\bxox[abeoprs]-[A-Za-z0-9-]{10,}/g },
  { name: "a Google key", pattern: /\bAIza[A-Za-z0-9_-]{30,}/g },
  { name: "a Tact key", pattern: /\btct_live_[A-Za-z0-9_-]{12,}/g },
  { name: "a signed token", pattern: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g },
  { name: "an address with its password", pattern: /\b[a-z][a-z0-9+.-]{1,20}:\/\/[^\s:/@"'`]{1,80}:([^\s@/"'`]{3,200})@/gi, group: 1 },
  { name: "a password or token", pattern: /\b(?:password|passwd|pwd|secret|token|api[_-]?key|access[_-]?key)["']?\s*[:=]\s*["'`]?([^\s"'`,;]{8,200})/gi, group: 1 },
];
const REMOVED = "[removed]";
const PLACEHOLDER = /your|example|sample|placeholder|change.?me|xxx|\.\.\.|\*\*\*|<|>|\$|\{|\(|process\.env|os\.environ|getenv|removed|dummy|fake|redacted/i;
const COMMON_WORD = /^(?:password|passwd|pass|pwd|secret|token|user|root|admin|postgres|test|dev|localhost)\d{0,3}$/i;

/** A name for something, not its value: S3_ACCESS_KEY_ID, access_token_v2, sha256-hashed. */
const NAME = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+$|^[a-z]+(?:[_-](?:[a-z]+|v?\d{1,2}))+$|^(?:sha|md|hs|rs|es|aes|bcrypt|argon|base|oauth|utf)-?\d/i;
/** A database on this computer or in the same compose file. Its password opens nothing for anyone else. */
const LOCAL_HOST = /^(?:localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|\[::1\]|host\.docker\.internal|[\w-]+)(?=[:/?\s"'`)]|$)/i;

function harmless(name: string, whole: string, value: string, after: string): boolean {
  if (PLACEHOLDER.test(value) || COMMON_WORD.test(value)) return true;
  // sk-loading-spinner-container is a class name. A real key has a long run with digits in it.
  if (name === "an API key") return !value.split(/[-_]/).some((part) => part.length >= 12 && /\d/.test(part) && /[a-z]/i.test(part));
  if (name === "an address with its password") return LOCAL_HOST.test(after) || whole.includes(`//${value}:${value}@`);
  if (name === "a password or token") return NAME.test(value.replace(/[.)\]]+$/, "")) || !(/\d/.test(value) && /[a-z]/i.test(value));
  return false;
}

function blankSecrets(text: string): { text: string; found: { name: string; line: number; length: number }[] } {
  const found: { name: string; line: number; length: number }[] = [];
  let out = text;
  for (const { name, pattern, group } of SECRETS) {
    let line = 1;
    let counted = 0;
    out = out.replace(pattern, (...args) => {
      const whole = String(args[0]);
      const value = group ? String(args[group]) : whole;
      const offset = args.find((arg): arg is number => typeof arg === "number")!;
      if (harmless(name, whole, value, out.slice(offset + whole.length, offset + whole.length + 80))) return whole;
      for (; counted < offset; counted += 1) if (out.charCodeAt(counted) === 10) line += 1;
      found.push({ name, line, length: value.length });
      // Keep the line count, so the numbers in other findings stay right.
      const blank = REMOVED + "\n".repeat(value.split("\n").length - 1);
      return group ? whole.slice(0, whole.lastIndexOf(value)) + blank + whole.slice(whole.lastIndexOf(value) + value.length) : blank;
    });
  }
  return { text: out, found: found.sort((a, b) => a.line - b.line) };
}

/* ---- rules --------------------------------------------------------------- */

/** Something an agent or a reviewer can check: code, a path, a number, a file, or a choice between two things. */
const CONCRETE = /`|\d|@\w|\b[\w-]+\/[\w-]+|\.[a-z]{2,4}\b|\binstead of\b|\bnot\b|\brather than\b|\bover\b/i;
/** Tells the agent to do something. "The job fails when the cache is not warmed correctly" only describes. */
const ORDERS = /^(?:(?:please|always|also|and|you (?:must|should)|try to)\s+)*(?:add|adhere|aim|apply|be|build|check|code|comment|create|design|do|document|ensure|follow|format|give|handle|implement|keep|leave|maintain|make|name|optimi[sz]e|organi[sz]e|prefer|produce|provide|refactor|respect|stick|strive|structure|test|think|use|validate|write)\b|\b(?:must|should)\b/i;
const orders = (rule: string) => ORDERS.test(rule.replace(/^[*_]+/, "")) || ORDERS.test(rule.replace(/^[^:]{1,40}:[*_\s]*/, ""));
const VAGUE: { pattern: RegExp; fix: string }[] = [
  { pattern: /\bclean(?:er)? code\b|\b(?:keep|write)\b(?!.*\b(?:tree|git|branch|history)\b).*\b(?:clean(?![- ]?up)|elegant|tidy)\b/i, fix: "Say what clean means here in a way a reviewer could check, such as \"functions stay under 40 lines\" or \"no commented-out code\"." },
  { pattern: /\bbest practices?\b|\bindustry standards?\b/i, fix: "Name the practice you care about. The agent already knows the general ones, so this line adds nothing." },
  { pattern: /\b(?:properly|correctly|appropriately|carefully|be careful|with care)\b/i, fix: "Say what the right way is: the command to run, the function to call or the file to copy." },
  { pattern: /\b(?:good|high|great)[- ]quality\b|\bmaintainable\b|\breadable\b|\brobust\b|\bscalable\b/i, fix: "Replace the quality word with the check that would prove it, such as a test command or a limit." },
  { pattern: /\b(?:as needed|when appropriate|if necessary|where possible|when it makes sense)\b/i, fix: "Say when. An agent cannot tell what counts as needed, so name the case." },
  { pattern: /\bkeep\b.*\b(?:organi[sz]ed|simple|consistent|neat)\b|\buser[- ]friendly\b/i, fix: "Point at an example to copy, such as \"new handlers go in src/api/handlers/ and follow orders.ts\"." },
];

const plain = (rule: string) => rule.toLowerCase().replace(/[`*_"'“”‘’]/g, "").replace(/[^\p{L}\p{N}@/.\s-]/gu, " ").replace(/[./-]+(?=\s|$)/g, "").replace(/\s+/g, " ").trim();
const NEGATIVE = /^(?:please )?(?:never|dont|do not|avoid|no)\b/;
const FILLER = new Set("a an the please always must should never dont do not avoid no to in on of for and".split(" "));

/** "use pnpm", "install with `pnpm`": a choice. "Bun is a runtime" and a path called npm.rs are not. */
const picks = (name: string) => new RegExp(`\\b(?:use|uses|using|prefer|with|package manager(?: is|:)?)\\s+(?:only\\s+)?[\`*]*${name}\\b(?!\\.\\w)(?!\\s+(?:view|info|publish|pack|version|audit|link|login|whoami|dist-tag|create|init)\\b)`, "i");

/** Past this a line is pasted data and not a rule, and some patterns below would take seconds on it. */
const LONGEST_RULE = 600;

interface Topic { name: string; about: RegExp; options: Record<string, RegExp> }
const TOPICS: Topic[] = [
  { name: "the package manager", about: /\b(?:npm|pnpm|yarn|bun)\b/i, options: Object.fromEntries(["npm", "pnpm", "yarn", "bun"].map((name) => [name, picks(name)])) },
  { name: "indentation", about: /\bindent|\btabs?\b|\bspaces\b/i, options: { tabs: /\btabs\b/i, "2 spaces": /\b(?:2|two)[- ]spaces?\b/i, "4 spaces": /\b(?:4|four)[- ]spaces?\b/i } },
  { name: "quotes", about: /\bquotes?\b/i, options: { "single quotes": /\bsingle[- ]quotes?\b/i, "double quotes": /\bdouble[- ]quotes?\b/i } },
  { name: "exports", about: /\b(?:use|prefer|always)\b/i, options: { "named exports": /\bnamed exports?\b/i, "default exports": /\bdefault exports?\b/i } },
  { name: "semicolons", about: /\bsemicolons?\b/i, options: { "no semicolons": /\b(?:no|without|omit|skip|never use|dont use|don't use|avoid) semicolons?\b/i, semicolons: /\b(?:use|with|add|require|end (?:lines|statements) with) semicolons?\b/i } },
];
/** "in packages/web", "for the api/ folder": a rule about one part does not contradict a rule about another. */
const SCOPED = /\b(?:in|for|under|inside|within)\s+(?:the\s+)?`?[\w@.-]+\/|\b(?:in|for)\s+`[^`]+`/i;
const TURNED_DOWN = /(?:\bnot|\bnever|\binstead of|\brather than|\bover|\bavoid|\bwithout|n't use|\bno longer(?: use)?|n't)\s+(?:[\w`]+\s+(?:or|and)\s+)?`?$/i;

/** A part of the code or a language. "4 spaces" under Python and "2 spaces" under TypeScript are both right. */
const PART = /\b(?:typescript|javascript|tsx?|jsx?|python|golang|go|rust|ruby|java|kotlin|swift|php|sql|s?css|html|json|ya?ml|markdown|makefiles?|shell|bash|frontend|backend|web|api|mobile|ios|android|server|client|docs|pages?|layouts?|components?|routes?|hooks?)\b|[\w@.-]+\/[\w@.-]*/gi;
const EVERYWHERE = /\b(?:every|all)\s+(?:the\s+)?(?:files?|code|languages?|folders?|packages?)\b|\beverywhere\b/i;

interface Pick { option: string; line: Line; parts: string[]; everywhere: boolean }

/** The one option a rule picks on a topic, or null when it picks none or names several on purpose. */
function choice(topic: Topic, line: Line): Pick | null {
  const { rule } = line;
  if (line.refused || rule.length > LONGEST_RULE || !topic.about.test(rule) || SCOPED.test(rule)) return null;
  if (topic.name !== "semicolons" && NEGATIVE.test(plain(rule))) return null;
  if (topic.name === "quotes" && /\b(?:inside|nested|within)\b/i.test(rule)) return null;
  if (topic.name === "the package manager" && /\bpublish/i.test(rule)) return null;
  const picked = Object.entries(topic.options).filter(([, pattern]) => {
    const match = pattern.exec(rule);
    return match !== null && !TURNED_DOWN.test(rule.slice(0, match.index));
  });
  if (picked.length !== 1) return null;
  const parts = (text: string) => [...new Set((text.match(PART) ?? []).map((part) => part.toLowerCase().replace(/s$/, "")))].sort();
  const own = parts(rule);
  return { option: picked[0][0], line, parts: own.length ? own : parts(line.section.map((name) => name.slice(name.indexOf(":") + 1)).join(" ")), everywhere: EVERYWHERE.test(rule) };
}

/** Two picks clash when they cover the same ground. A general rule with an exception for one part does not. */
const clash = (a: Pick, b: Pick) => a.option !== b.option && (a.everywhere || b.everywhere || (!a.parts.length && !b.parts.length) || a.parts.some((part) => b.parts.includes(part)));

const quote = (text: string) => (text.length > 90 ? `${text.slice(0, 87).trimEnd()}...` : text);
const COMMAND = /\b(?:npm\s+(?:run\s+[\w:.-]*\w|ci|install|test|start|publish)\b|(?:pnpm|yarn|bun)\s+(?:run\s+)?[a-z][\w:.-]*\w|npx\s+[\w@/.-]*\w|make\s+[\w-]+|cargo\s+\w+|go\s+(?:test|build|run|vet)|pytest|docker compose \w+)/g;
const SCRIPT = /\b(?:npm|pnpm|yarn|bun)\s+(?:run\s+([\w:.-]*\w)|(test|start)\b)/g;
const OTHER_PACKAGE = /\s-w\b|--workspace|--filter|--prefix|--cwd|\bcd\s/;

function frontmatter(lines: Line[]): Finding | null {
  const front = lines.filter((line) => line.front).map((line) => line.text);
  if (!front.length) {
    return { id: "frontmatter", title: "The rule has no frontmatter", evidence: "The file does not start with a --- block.", lines: [1],
      fix: "Start the .mdc file with a --- block that sets alwaysApply, globs or description. Without one, nothing says when the rule applies." };
  }
  const has = (key: string) => {
    const at = front.findIndex((line) => new RegExp(`^${key}\\s*:`).test(line));
    if (at < 0) return false;
    const value = front[at].slice(front[at].indexOf(":") + 1).trim();
    return value !== "" && value !== '""' && value !== "[]" ? true : /^\s+-\s+\S/.test(front[at + 1] ?? "");
  };
  const always = front.some((line) => /^alwaysApply\s*:\s*true\b/i.test(line));
  if (always && has("globs")) {
    return { id: "frontmatter", title: "The file pattern does nothing", evidence: "alwaysApply is true, so globs is ignored and the rule loads in every chat.", lines: front.flatMap((line, i) => (/^globs\s*:/.test(line) ? [i + 1] : [])),
      fix: "Set alwaysApply to false to load the rule only for those files, or remove globs if it should always load." };
  }
  if (!always && !has("globs") && !has("description")) {
    return { id: "frontmatter", title: "The rule only loads when you mention it", evidence: "alwaysApply is not true, and there is no globs or description.", lines: [1],
      fix: "Add alwaysApply: true, a globs pattern or a description. Leave it as it is only if you mean to type @ and its name each time." };
  }
  return null;
}

/** Sends the agent to the AGENTS.md beside this file. One in another folder has a path in front and loads there. */
const POINTS_AT_AGENTS = /\b(?:read|see|follow|check(?! that\b)|refer to|use|open)\b[^.]{0,60}?(?<![\w@.-]\/)(?:\.\/)?\bAGENTS\.md\b/i;

/* ---- the check ----------------------------------------------------------- */

export function checkRules(input: string, kind: RulesKind, packageText = ""): RulesReport {
  const text = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const blanked = blankSecrets(text);
  const lines = readLines(blanked.text);
  // Claude Code drops HTML comments before it loads a CLAUDE.md. The other two do not say that they do.
  const loaded = lines.filter((line) => !(kind === "claude" && line.comment));
  const body = loaded.map((line) => line.text).join("\n").trim();
  const rules = lines.filter((line) => line.rule && !line.fence && !line.comment && !line.front);
  const stats = { lines: body ? body.split("\n").length : 0, characters: body.length, rules: rules.length };

  let scripts: Set<string> | null = null;
  let packageJson: RulesReport["packageJson"] = "none";
  if (packageText.trim()) {
    try {
      const parsed = JSON.parse(packageText) as { scripts?: Record<string, unknown> } | null;
      scripts = new Set(Object.keys(parsed?.scripts ?? {}));
      packageJson = "read";
    } catch {
      packageJson = "unreadable";
    }
  }

  const findings: Finding[] = blanked.found.map((secret) => ({
    id: "secret", title: `This looks like ${secret.name}`, lines: [secret.line],
    evidence: `${secret.length} characters, not shown here.`,
    fix: "Delete it here, then replace the key where it was issued, because it is also in your git history. Tell the agent the name of the environment variable instead.",
  }));
  if (!lines.some((line) => !line.comment && line.text.trim()) || !body) {
    return { score: null, grade: null, findings: [], cleaned: blanked.text, removedLines: 0, stats, commands: [], packageJson };
  }

  const limit = kind === "cursor" ? 500 : 200;
  const bytes = new TextEncoder().encode(body).length;
  if (kind === "agents" && bytes > 32 * 1024) {
    findings.push({ id: "too-long", title: "Codex will not read all of it", lines: [], evidence: `${Math.round(bytes / 1024)} KiB. Codex stops at 32 KiB for all AGENTS.md files together, unless you raise project_doc_max_bytes.`,
      fix: "Move what only one folder needs into an AGENTS.md in that folder, and cut what the agent can see in the code." });
  } else if (stats.lines > limit) {
    findings.push({ id: "too-long", title: `Longer than ${limit} lines`, lines: [], evidence: `${stats.lines} lines load every time.`,
      fix: kind === "cursor" ? "Split it into smaller rules, each with its own globs or description, so only the part that fits the file loads."
        : kind === "claude" ? "Move rules for one part of the code into .claude/rules/ with a paths pattern. An @import does not help: the imported file loads too."
          : "Move rules for one folder into an AGENTS.md in that folder, and cut what the agent can see in the code." });
  }

  if (kind === "cursor") {
    const problem = frontmatter(lines);
    if (problem) findings.push(problem);
  }

  if (kind === "claude" && !lines.some((line) => !line.fence && /(?:^|\s)@(?:\.{1,2}\/)*AGENTS\.md\b/.test(line.text.replace(/`[^`]*`/g, "")))) {
    // A symlink checked out on Windows turns into a text file that holds only the path.
    const link = rules.length === 1 && body.split("\n").length === 1 && /^(?:\.{0,2}\/)*AGENTS\.md$/.test(rules[0].rule);
    const said = link ? rules[0] : rules.find((line) => !line.refused && POINTS_AT_AGENTS.test(line.rule) && !/\b(?:do not|don['’]t|never|its own|their own|each|every|nested)\b/i.test(line.rule));
    if (said) {
      findings.push({ id: "no-import", title: "AGENTS.md is mentioned, not loaded", lines: [said.n], evidence: `"${quote(said.rule)}"`,
        fix: "Write @AGENTS.md on a line of its own, without backticks. By default Claude Code does not load AGENTS.md when a CLAUDE.md exists, so a sentence about it only works if Claude decides to open the file." });
    }
  }

  for (const topic of TOPICS) {
    const kinds = new Map<string, Pick>();
    for (const line of rules) {
      const pick = choice(topic, line);
      const key = pick && `${pick.option}|${pick.everywhere}|${pick.parts.join()}`;
      if (key && !kinds.has(key)) kinds.set(key, pick);
    }
    const chosen = [...kinds.values()];
    const first = chosen.find((pick) => chosen.some((next) => clash(pick, next)));
    const other = first && chosen.find((next) => clash(first, next));
    if (first && other) {
      findings.push({ id: "conflict", title: `Two answers on ${topic.name}`, lines: [first.line.n, other.line.n], evidence: `"${quote(first.line.rule)}" and "${quote(other.line.rule)}"`,
        fix: `Keep ${first.option} or ${other.option}, not both. If each is right in a different folder, name the folder in the rule.` });
    }
  }

  /** A list item, or a paragraph of one line. Part of a wrapped sentence, or a line that introduces what follows, is not a rule of its own. */
  const wholeRule = (line: Line) => {
    if (/:[*_]*$/.test(line.rule)) return false;
    const ends = (next: Line | undefined) => !next?.text.trim() || !next.rule || next.list !== "";
    return line.list !== "" ? ends(lines[line.n]) : ends(lines[line.n]) && ends(lines[line.n - 2]) && lines[line.n - 2]?.list !== "bullet";
  };

  const sides = new Map<string, Line & { negative: boolean }>();
  const seen = new Map<string, Line>();
  const repeats = new Map<string, { first: Line; again: Line[] }>();
  for (const line of rules) {
    const key = plain(line.rule);
    const words = key.split(" ");
    if (words.length >= 2 && !line.refused) {
      const negative = NEGATIVE.test(key);
      const content = [...new Set(words.filter((word) => !FILLER.has(word)))].sort().join(" ");
      const before = sides.get(content);
      if (before && before.negative !== negative) {
        findings.push({ id: "conflict", title: "One rule says do it, another says do not", lines: [before.n, line.n], evidence: `"${quote(before.rule)}" and "${quote(line.rule)}"`,
          fix: "Delete the one you no longer mean. When two rules disagree, the agent may follow either." });
      } else if (!before && content.includes(" ")) sides.set(content, { ...line, negative });
    }
    if (words.length >= 4 && wholeRule(line)) {
      const first = seen.get(key);
      if (!first) seen.set(key, line);
      // The same step in two procedures, or the same bullet under two parents, belongs in both places.
      else if (first.section.join() !== line.section.join() && ((first.list === "number" && line.list === "number") || (indentOf(first.text) > 0 && indentOf(line.text) > 0))) continue;
      else repeats.set(key, { first, again: [...(repeats.get(key)?.again ?? []), line] });
    }
  }

  const drop = new Set<number>();
  for (const { first, again } of repeats.values()) {
    // Safe to remove only when the first copy already covers the place where the second one stands.
    const covered = again.filter((line) => first.section.every((name, depth) => line.section[depth] === name));
    for (const line of covered) {
      const next = lines[line.n];
      if (!next?.text.trim() || indentOf(next.text) <= indentOf(line.text)) drop.add(line.n);
    }
    findings.push({ id: "duplicate", title: "The same rule twice", lines: [first.n, ...again.map((line) => line.n)], evidence: `"${quote(first.rule)}"`,
      fix: covered.length === again.length ? "Keep the first and delete the rest. The cleaned file has done this." : "These sit under different headings, so the cleaned file keeps both. If the rule is for the whole project, move it to the top and say it once." });
  }

  if (scripts) {
    const missing = new Map<string, number[]>();
    let elsewhere = false;
    for (const line of loaded) {
      // After a cd, the rest of a code block runs in another folder with its own package.json.
      elsewhere = line.fence && (elsewhere || /^\s*(?:\$\s*)?cd\s/.test(line.text));
      if (elsewhere || OTHER_PACKAGE.test(line.text)) continue;
      for (const match of line.text.matchAll(SCRIPT)) {
        const name = match[1] ?? match[2];
        // bun has its own test runner, and "test:*" or "db:<name>" stands for a family of scripts.
        if (/^bun\s+test$/.test(match[0]) || /^[:*<]/.test(line.text.slice(match.index + match[0].length))) continue;
        if (!scripts.has(name)) missing.set(name, [...(missing.get(name) ?? []), line.n]);
      }
    }
    for (const [name, at] of missing) {
      findings.push({ id: "stale-command", title: "The command is not in package.json", lines: at, evidence: `There is no script called "${name}".`,
        fix: "Change it to the script you use now, or delete the line. An agent that hits a missing command tends to guess another one." });
    }
  }

  for (const line of rules) {
    if (line.rule.length > LONGEST_RULE || line.rule.split(/\s+/).length > 16 || CONCRETE.test(line.rule) || line.refused || !orders(line.rule)) continue;
    // "Keep it simple: no new abstraction for one caller" explains itself after the colon.
    const colon = line.rule.indexOf(": ");
    const lead = line.rule.slice(0, Math.max(colon, 0));
    if (line.rule.slice(colon).split(/\s+/).length > 3 && VAGUE.some((entry) => entry.pattern.test(lead))) continue;
    const hit = VAGUE.find((entry) => entry.pattern.test(line.rule));
    if (hit) findings.push({ id: "vague", title: "Nothing here can be checked", lines: [line.n], evidence: `"${quote(line.rule)}"`, fix: hit.fix });
  }

  findings.sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id) || (a.lines[0] ?? 0) - (b.lines[0] ?? 0));
  const lost = ORDER.reduce((sum, id) => {
    const count = findings.filter((finding) => finding.id === id).length;
    const [first, next, most] = COST[id];
    return count ? sum + Math.min(most, first + next * (count - 1)) : sum;
  }, 0);
  const score = Math.max(0, 100 - lost);
  return {
    score, grade: gradeFor(score), findings, stats, packageJson,
    cleaned: lines.filter((line) => !drop.has(line.n)).map((line) => line.text).join("\n"),
    removedLines: drop.size,
    commands: [...new Set(loaded.flatMap((line) => (line.fence ? [line.text] : line.text.match(/`[^`]+`/g) ?? []).flatMap((code) => code.match(COMMAND) ?? [])))].slice(0, 20),
  };
}

/* ---- sharing ------------------------------------------------------------- */

/** The score sits after the #, which a browser keeps to itself. It holds a number and nothing about the file. */
export const scoreLink = (page: string, score: number) => `${page}#score=${score}`;

export function readSharedScore(hash: string): number | null {
  const match = hash.match(/^#score=(\d{1,3})$/);
  return match && Number(match[1]) <= 100 ? Number(match[1]) : null;
}
