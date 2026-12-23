import type { ReviewDiffFinding, ReviewDiffInput, ReviewDiffKind, ReviewDiffOutput } from "./schemas-review-diff";

export {
  REVIEW_DIFF_DESCRIPTION,
  REVIEW_DIFF_EXAMPLE,
  REVIEW_DIFF_TITLE,
  ReviewDiffInput,
  ReviewDiffOutput,
  ReviewDiffShape,
} from "./schemas-review-diff";
export type { ReviewDiffFinding } from "./schemas-review-diff";

/**
 * review_diff: reads a unified diff the way a careful reviewer does, before the
 * agent says the work is done. Deterministic: no model call and no request, so
 * the same diff always gets the same answer.
 *
 * A false alarm costs more than a miss, so each check reads the code of a line
 * with its strings and comments taken out, leaves tests, docs and generated
 * files to the checks that fit them, and stays quiet about a line that only
 * moved. The caller's text is searched, never followed, and secrets are masked
 * in every field of the reply.
 */

/** The reply must stay under 14,000 characters as JSON. */
const REPLY_LIMIT = 13_000;
const MAX_FINDINGS = 25;
/** A line longer than this is data or minified code: only the secret check reads all of it. */
const MAX_LINE = 2_000;
/** Lines of real code, added plus removed, above which a change is hard to review in one sitting. */
const LARGE_LINES = 600;
const HUGE_LINES = 1_500;

type Severity = ReviewDiffFinding["severity"];

/* ---------------------------- Reading the diff ---------------------------- */

interface DiffLine {
  sign: "+" | "-" | " ";
  text: string;
  /** Line number in the new file. For a removed line, where it used to sit. Null when the diff gives no numbers. */
  at: number | null;
  hunk: number;
  /** The line ended in a carriage return. */
  cr: boolean;
}

interface FileChange {
  path: string;
  oldPath: string;
  status: "modified" | "added" | "deleted" | "renamed" | "copied";
  binary: boolean;
  modeOnly: string;
  lines: DiffLine[];
  /** The text after the second @@ of each hunk: usually the enclosing function. */
  sections: string[];
  added: number;
  removed: number;
}

const ANSI = /\u001b\[[0-9;]{0,20}[A-Za-z]/g;

/** Git quotes a path with unusual bytes and writes them in octal. */
function unquote(path: string): string {
  if (!path.startsWith('"')) return path;
  const inner = path.slice(1, path.endsWith('"') && path.length > 1 ? -1 : undefined);
  const bytes: number[] = [];
  for (let index = 0; index < inner.length; index += 1) {
    const char = inner[index];
    if (char !== "\\") {
      bytes.push(...Buffer.from(char, "utf8"));
      continue;
    }
    const octal = inner.slice(index + 1, index + 4);
    if (/^[0-7]{3}$/.test(octal)) {
      bytes.push(parseInt(octal, 8) & 255);
      index += 3;
    } else {
      const next = inner[index + 1] ?? "";
      bytes.push(...Buffer.from(next === "t" ? "\t" : next === "n" ? "\n" : next, "utf8"));
      index += 1;
    }
  }
  return Buffer.from(bytes).toString("utf8");
}

/** The path of a ---, +++ or "diff --git" side, without its a/ or b/ and without a trailing date. */
function cleanPath(raw: string): string {
  const text = raw.split("\t")[0].trim();
  const path = unquote(text);
  if (path === "/dev/null") return "";
  return path.replace(/^[abciow12]\//, "").replace(/^\.\//, "").slice(0, 1_000);
}

/** "a/x b/x" split in the middle. A rename names both sides again on its own lines, so equal halves are the case that matters. */
function gitHeaderPaths(rest: string): [string, string] {
  if (rest.startsWith('"')) {
    const end = rest.indexOf('" ', 1);
    if (end > 0) return [cleanPath(rest.slice(0, end + 1)), cleanPath(rest.slice(end + 2))];
  }
  const middle = (rest.length - 1) / 2;
  if (Number.isInteger(middle) && rest[middle] === " " && cleanPath(rest.slice(0, middle)) === cleanPath(rest.slice(middle + 1))) {
    return [cleanPath(rest.slice(0, middle)), cleanPath(rest.slice(middle + 1))];
  }
  const split = rest.search(/ "?b\//);
  if (split > 0) return [cleanPath(rest.slice(0, split)), cleanPath(rest.slice(split + 1))];
  const space = rest.indexOf(" ");
  return space > 0 ? [cleanPath(rest.slice(0, space)), cleanPath(rest.slice(space + 1))] : [cleanPath(rest), cleanPath(rest)];
}

const HUNK = /^@@ -\d{1,9}(?:,(\d{1,9}))? \+(\d{1,9})(?:,(\d{1,9}))? @@ ?/;
const COMBINED_HUNK = /^(@{3,9}) (?:-\d{1,9}(?:,\d{1,9})? ){2,8}\+(\d{1,9})(?:,\d{1,9})? @{3,9} ?/;

interface Parsed {
  files: FileChange[];
  cutOff: boolean;
  unnumbered: boolean;
}

function parseDiff(source: string): Parsed {
  const rows = source.replace(ANSI, "").split("\n");
  // A copy pasted on Windows ends every row in a carriage return. Then it says nothing about the files.
  const crRows = rows.reduce((sum, row) => sum + (row.endsWith("\r") ? 1 : 0), 0);
  const allCr = crRows >= rows.length - 1;

  const files: FileChange[] = [];
  let file: FileChange | null = null;
  let inHunk = false;
  let columns = 1;
  let oldLeft = 0;
  let newLeft = 0;
  let at: number | null = null;
  let cutOff = false;
  let unnumbered = false;
  /** Set while the last header was "diff --git", so its --- and +++ lines belong to it. */
  let headerOpen = false;

  const open = (oldPath: string, path: string): FileChange => {
    const next: FileChange = { path: path || oldPath, oldPath: oldPath || path, status: "modified", binary: false, modeOnly: "", lines: [], sections: [], added: 0, removed: 0 };
    files.push(next);
    return next;
  };
  const closeHunk = () => {
    if (inHunk && columns === 1 && (oldLeft > 0 || newLeft > 0) && at !== null) cutOff = true;
    inHunk = false;
  };

  for (let index = 0; index < rows.length; index += 1) {
    const cr = rows[index].endsWith("\r");
    const row = cr ? rows[index].slice(0, -1) : rows[index];

    if (inHunk && file) {
      const counted = at !== null && columns === 1;
      const expecting = counted && (oldLeft > 0 || newLeft > 0);
      const first = row[0];
      const header =
        row.startsWith("diff --") ||
        row.startsWith("@@") ||
        row.startsWith("*** ") ||
        row.startsWith("```") ||
        row === "-- " ||
        (!expecting && ((row.startsWith("--- ") && (rows[index + 1] ?? "").startsWith("+++ ")) || row === "--"));
      if (!header) {
        if (first === "\\") continue;
        if (columns > 1) {
          const prefix = row.slice(0, columns);
          if (/^[ +-]*$/.test(prefix) && prefix.length === columns) {
            const sign = prefix.includes("-") ? "-" : prefix.includes("+") ? "+" : " ";
            file.lines.push({ sign, text: row.slice(columns), at, hunk: file.sections.length - 1, cr: cr && !allCr });
            if (sign === "+") file.added += 1;
            if (sign === "-") file.removed += 1;
            else if (at !== null) at += 1;
            continue;
          }
        } else if (first === "+" || first === "-" || first === " " || (row === "" && (expecting || (!counted && index < rows.length - 1)))) {
          const sign = first === "+" || first === "-" ? first : " ";
          file.lines.push({ sign, text: row.slice(1), at, hunk: file.sections.length - 1, cr: cr && !allCr });
          if (sign !== "+") oldLeft -= 1;
          if (sign !== "-") newLeft -= 1;
          if (sign === "+") file.added += 1;
          if (sign === "-") file.removed += 1;
          else if (at !== null) at += 1;
          continue;
        }
      }
      closeHunk();
    }

    if (row.startsWith("diff --git ")) {
      const [oldPath, path] = gitHeaderPaths(row.slice(11));
      file = open(oldPath, path);
      headerOpen = true;
    } else if (row.startsWith("diff --cc ") || row.startsWith("diff --combined ")) {
      const path = cleanPath(row.slice(row.indexOf(" ", 7) + 1));
      file = open(path, path);
      headerOpen = true;
    } else if (row.startsWith("*** Update File: ") || row.startsWith("*** Add File: ") || row.startsWith("*** Delete File: ")) {
      const path = cleanPath(row.slice(row.indexOf(": ") + 2));
      file = open(path, path);
      file.status = row.startsWith("*** Add") ? "added" : row.startsWith("*** Delete") ? "deleted" : "modified";
      file.sections.push("");
      headerOpen = false;
      at = null;
      columns = 1;
      unnumbered = true;
      inHunk = file.status === "added";
    } else if (row.startsWith("--- ") && (rows[index + 1] ?? "").startsWith("+++ ")) {
      const oldPath = cleanPath(row.slice(4));
      const path = cleanPath(rows[index + 1].replace(/\r$/, "").slice(4));
      if (!file || !headerOpen) file = open(oldPath, path);
      else {
        file.path = path || oldPath || file.path;
        file.oldPath = oldPath || file.oldPath;
      }
      if (!oldPath && path) file.status = "added";
      else if (!path && oldPath) file.status = "deleted";
      headerOpen = false;
      index += 1;
    } else if (file && row.startsWith("new file mode")) file.status = "added";
    else if (file && row.startsWith("deleted file mode")) file.status = "deleted";
    else if (file && row.startsWith("new mode ")) file.modeOnly = row.slice(9).trim();
    else if (file && (row.startsWith("rename from ") || row.startsWith("copy from "))) {
      file.oldPath = unquote(row.slice(row.indexOf("from ") + 5).trim());
      file.status = row.startsWith("rename") ? "renamed" : "copied";
    } else if (file && (row.startsWith("rename to ") || row.startsWith("copy to "))) file.path = unquote(row.slice(row.indexOf("to ") + 3).trim());
    else if (file && (row.startsWith("Binary files ") || row === "GIT binary patch")) file.binary = true;
    else if (file && row.startsWith("@@")) {
      const plain = HUNK.exec(row);
      const combined = plain ? null : COMBINED_HUNK.exec(row);
      inHunk = true;
      headerOpen = false;
      if (plain) {
        columns = 1;
        oldLeft = Number(plain[1] ?? 1);
        newLeft = Number(plain[3] ?? 1);
        at = Number(plain[2]);
        // A deleted file, or one emptied, starts at line 0.
        if (at === 0) at = 1;
        file.sections.push(row.slice(plain[0].length, plain[0].length + 200));
      } else if (combined) {
        columns = combined[1].length - 1;
        at = Math.max(1, Number(combined[2]));
        file.sections.push(row.slice(combined[0].length, combined[0].length + 200));
      } else {
        columns = 1;
        at = null;
        unnumbered = true;
        file.sections.push(row.replace(/^@@+/, "").replace(/@@+$/, "").trim().slice(0, 200));
      }
    }
  }
  closeHunk();
  const kept = files.filter((entry) => entry.path && (entry.lines.length > 0 || entry.binary || entry.modeOnly || entry.status !== "modified"));
  return { files: kept, cutOff, unnumbered: unnumbered && kept.length > 0 };
}

/* ------------------------------ Kinds of file ------------------------------ */

type FileKind = "code" | "test" | "fixture" | "docs" | "lock" | "generated" | "config" | "data";
/** How comments and strings are written in the file. */
type Family = "c" | "hash" | "sql" | "markup" | "css" | "raw";

const LOCK_FILES = new Set(
  "package-lock.json npm-shrinkwrap.json yarn.lock pnpm-lock.yaml bun.lock bun.lockb deno.lock cargo.lock poetry.lock uv.lock pdm.lock pipfile.lock gemfile.lock composer.lock go.sum flake.lock packages.lock.json gradle.lockfile podfile.lock pubspec.lock mix.lock package.resolved .terraform.lock.hcl".split(" "),
);
const MANIFEST_FILES = new Set("package.json pyproject.toml cargo.toml go.mod gemfile composer.json pipfile pubspec.yaml podfile mix.exs flake.nix deno.json setup.py setup.cfg build.gradle build.gradle.kts pom.xml package.swift".split(" "));

const isManifest = (base: string) => MANIFEST_FILES.has(base) || /^(?:requirements|constraints)[^/]{0,40}\.txt$/.test(base) || base.endsWith(".csproj");

const C_LIKE = new Set("ts tsx js jsx mjs cjs mts cts java kt kts scala go rs c h cc cpp hpp cs swift dart php m mm groovy gradle proto vue svelte astro zig".split(" "));
const HASH_LIKE = new Set("py pyi rb sh bash zsh fish pl r ex exs yml yaml toml tf tfvars hcl nix ps1 jl ini cfg conf env properties cr".split(" "));
const MARKUP = new Set("html htm xml svg xhtml hbs ejs erb jinja j2 plist csproj".split(" "));
const CONFIG_EXT = new Set("yml yaml toml ini cfg conf env properties tf tfvars hcl json jsonc json5 plist csproj".split(" "));
const DATA_EXT = new Set("csv tsv svg xml parquet ndjson jsonl geojson po pot xlf lottie".split(" "));
const DOC_EXT = new Set("md mdx rst txt adoc markdown org".split(" "));
const JS_EXT = new Set("ts tsx js jsx mjs cjs mts cts vue svelte astro".split(" "));
const TS_EXT = new Set("ts tsx mts cts vue svelte astro".split(" "));
const UI_EXT = new Set("tsx jsx vue svelte astro html htm css scss sass less erb hbs ejs".split(" "));

const TEST_PATH = /(?:^|\/)(?:tests?|specs?|__tests__|e2e|cypress|androidtest|testing)\/|[._-](?:test|spec|cy|e2e)\.[a-z]{1,6}$|_(?:test|spec)\.[a-z]{1,4}$|(?:^|\/)test_[^/]{1,200}\.py$|(?:^|\/)conftest\.py$/i;
const TEST_CLASS = /(?:^|\/)[A-Za-z0-9_]{1,150}Tests?\.(?:java|kt|cs|swift|php|scala|groovy)$/;
const FIXTURE_PATH = /(?:^|\/)(?:fixtures?|__fixtures__|testdata|__snapshots__|snapshots|__mocks__|mocks|cassettes|golden)\/|\.snap$/i;
const GENERATED_PATH = /(?:^|\/)(?:dist|node_modules|vendor|third_party|__generated__|generated|\.next|\.nuxt)\/|\.min\.(?:js|css|mjs)$|\.generated\.[a-z]{1,6}$|_pb2(?:_grpc)?\.pyi?$|\.pb\.(?:go|cc|h|swift|dart)$|\.(?:g|freezed)\.dart$|\.designer\.cs$|\.(?:js|css|mjs)\.map$/i;
const GENERATED_MARK = /@generated\b|code generated by .{0,120}do not edit|(?:auto-?generated|automatically generated)\b.{0,120}(?:do not|don't) (?:edit|modify)|this file (?:is|was) (?:auto-?|automatically )generated/i;
const MIGRATION_PATH = /(?:^|\/)(?:migrations?|migrate|versions|changesets?)\/[^/]+\.(?:sql|py|rb|ts|js|mjs|cjs|php|java|kt|xml|ya?ml|go|cs)$|(?:^|\/)V\d[\d_.]{0,20}__[^/]{1,150}\.sql$/i;
/** Places where printing is the job. */
const PRINTS_PATH = /(?:^|\/)(?:scripts?|bin|tools|cli|cmd|examples?|samples?|benchmarks?|playground|tasks|commands|management)\/|(?:^|\/)(?:cli|main|manage|setup|build|gulpfile|seed)[^/]{0,40}\.[a-z]{1,5}$/i;

interface FileFacts extends FileChange {
  kind: FileKind;
  ext: string;
  base: string;
  family: Family;
  migration: boolean;
  /** The new file, as far as the diff shows it: context and added lines, in order. */
  now: ScannedLine[];
  /** The old file, as far as the diff shows it: context and removed lines, in order. */
  before: ScannedLine[];
}

const baseName = (path: string) => path.slice(path.lastIndexOf("/") + 1);

function extensionOf(path: string): string {
  const base = baseName(path).toLowerCase();
  if (/^\.env(?:\.|$)/.test(base)) return "env";
  if (/^(?:dockerfile|makefile|procfile|jenkinsfile|gemfile|rakefile|podfile)/.test(base)) return base.startsWith("jenkins") ? "groovy" : base.startsWith("gem") || base.startsWith("rake") || base.startsWith("pod") ? "rb" : "sh";
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(dot + 1) : "";
}

function familyOf(ext: string): Family {
  if (C_LIKE.has(ext)) return "c";
  if (HASH_LIKE.has(ext)) return "hash";
  if (ext === "sql" || ext === "lua" || ext === "hs") return "sql";
  if (MARKUP.has(ext)) return "markup";
  if (ext === "css" || ext === "scss" || ext === "less" || ext === "sass") return "css";
  return "raw";
}

function kindOf(file: FileChange, ext: string): FileKind {
  const { path } = file;
  const base = baseName(path).toLowerCase();
  if (LOCK_FILES.has(base)) return "lock";
  if (isManifest(base)) return "config";
  if (GENERATED_PATH.test(path)) return "generated";
  if (file.lines.slice(0, 12).some((line) => line.text.length < 400 && /^\s{0,8}(?:\/\/|\/\*|\*|#|--|<!--|;)/.test(line.text) && GENERATED_MARK.test(line.text))) return "generated";
  if (FIXTURE_PATH.test(path)) return "fixture";
  if (DOC_EXT.has(ext) && !/^(?:requirements|constraints)[^/]{0,40}\.txt$/.test(base) && base !== "cmakelists.txt" && base !== "robots.txt") return "docs";
  if (/^(?:license|licence|changelog|readme|authors|notice|contributing|codeowners)(?:\.|$)/.test(base) && !C_LIKE.has(ext)) return "docs";
  if (TEST_PATH.test(path) || TEST_CLASS.test(path)) return ext === "json" || DATA_EXT.has(ext) ? "fixture" : "test";
  if (/(?:^|\/)(?:docs?|documentation)\//i.test(path) && !C_LIKE.has(ext) && !HASH_LIKE.has(ext)) return "docs";
  if (ext === "ipynb" || DATA_EXT.has(ext)) return "data";
  if (CONFIG_EXT.has(ext) || base.startsWith(".") || ext === "txt") return "config";
  if (ext === "" || C_LIKE.has(ext) || HASH_LIKE.has(ext) || familyOf(ext) !== "raw" || ["graphql", "gql", "prisma", "sol", "erl", "clj", "ml", "bat"].includes(ext)) return "code";
  return "data";
}

/* ----------------------- Code, strings and comments ----------------------- */

interface ScannedLine extends DiffLine {
  /** The line with the content of its strings and its comments taken out. */
  code: string;
  /** The line with its comments taken out and its strings kept. */
  live: string;
  comment: string;
}

type Mode = { in: "code" } | { in: "block" } | { in: "template" } | { in: "triple"; quote: string };

interface ScanState {
  mode: Mode;
  /** Open brace counts of the template expressions the scan is inside. */
  braces: number[];
}

const freshState = (): ScanState => ({ mode: { in: "code" }, braces: [] });

/** Split one line into code and comment, carrying the state of a comment, template or docstring to the next line. */
function scanLine(text: string, family: Family, ext: string, state: ScanState): { code: string; live: string; comment: string } {
  if (family === "raw") return { code: text, live: text, comment: "" };
  const code: string[] = [];
  const live: string[] = [];
  const comment: string[] = [];
  const slashes = family === "c" || ext === "scss" || ext === "less";
  const blocks = family === "c" || family === "css" || family === "sql";
  const hashes = family === "hash" || ext === "php";
  const templates = JS_EXT.has(ext);
  const triples = ext === "py" || ext === "pyi";
  let last = "";
  let index = 0;
  while (index < text.length) {
    const char = text[index];
    const next = text[index + 1];
    const mode = state.mode;
    if (mode.in === "block") {
      const close = family === "markup" ? "-->" : "*/";
      const end = text.indexOf(close, index);
      comment.push(text.slice(index, end < 0 ? undefined : end));
      if (end < 0) break;
      index = end + close.length;
      state.mode = { in: "code" };
      continue;
    }
    if (mode.in === "triple") {
      const end = text.indexOf(mode.quote, index);
      live.push(text.slice(index, end < 0 ? undefined : end + 3));
      if (end < 0) break;
      code.push('""');
      index = end + 3;
      state.mode = { in: "code" };
      continue;
    }
    if (mode.in === "template") {
      live.push(char);
      if (char === "\\") {
        live.push(next ?? "");
        index += 2;
      } else if (char === "`") {
        code.push("`");
        state.mode = { in: "code" };
        index += 1;
      } else if (char === "$" && next === "{") {
        live.push("{");
        code.push("${");
        state.braces.push(0);
        state.mode = { in: "code" };
        index += 2;
      } else index += 1;
      continue;
    }
    if (slashes && char === "/" && next === "/" && (family !== "css" || text[index - 1] !== ":")) {
      comment.push(text.slice(index + 2));
      break;
    }
    if (blocks && char === "/" && next === "*") {
      state.mode = { in: "block" };
      index += 2;
      continue;
    }
    if (family === "markup" && text.startsWith("<!--", index)) {
      state.mode = { in: "block" };
      index += 4;
      continue;
    }
    if (family === "sql" && char === "-" && next === "-") {
      comment.push(text.slice(index + 2));
      break;
    }
    if (hashes && char === "#" && (index === 0 || /\s/.test(text[index - 1])) && !(ext === "php" && next === "[")) {
      comment.push(text.slice(index + 1));
      break;
    }
    if (triples && (char === '"' || char === "'") && next === char && text[index + 2] === char) {
      state.mode = { in: "triple", quote: char.repeat(3) };
      live.push(char.repeat(3));
      index += 3;
      continue;
    }
    if (templates && char === "`") {
      state.mode = { in: "template" };
      code.push("`");
      live.push("`");
      index += 1;
      continue;
    }
    if (templates && char === "/" && (last === "" || "(,=:[!&|?{};>".includes(last))) {
      const end = regexEnd(text, index);
      if (end > 0) {
        code.push("/ /");
        live.push(text.slice(index, end));
        last = "/";
        index = end;
        continue;
      }
    }
    if (family !== "markup" && (char === '"' || char === "'" || char === "`")) {
      let end = index + 1;
      while (end < text.length && text[end] !== char) end += text[end] === "\\" ? 2 : 1;
      code.push(char, end < text.length ? char : "");
      live.push(text.slice(index, end + 1));
      last = char;
      index = end + 1;
      continue;
    }
    if (state.braces.length > 0) {
      if (char === "{") state.braces[state.braces.length - 1] += 1;
      if (char === "}") {
        if (state.braces[state.braces.length - 1] === 0) {
          state.braces.pop();
          state.mode = { in: "template" };
          code.push("}");
          live.push("}");
          index += 1;
          continue;
        }
        state.braces[state.braces.length - 1] -= 1;
      }
    }
    code.push(char);
    live.push(char);
    if (char !== " " && char !== "\t") last = char;
    index += 1;
  }
  return { code: code.join(""), live: live.join(""), comment: comment.join(" ").trim() };
}

/** Where a regular expression that starts here ends, or 0 when the slash is a division or part of a tag. */
function regexEnd(text: string, start: number): number {
  let inClass = false;
  for (let index = start + 1; index < Math.min(text.length, start + 1_000); index += 1) {
    const char = text[index];
    if (char === "\\") index += 1;
    else if (char === "[") inClass = true;
    else if (char === "]") inClass = false;
    else if (char === "/" && !inClass) return index + 1;
  }
  return 0;
}

/** A hunk can start inside a comment, a template or a docstring. The first closing mark in it says so. */
function startState(lines: DiffLine[], ext: string, family: Family): ScanState {
  const state = freshState();
  if (lines[0].at === 1) return state;
  for (const { text } of lines.slice(0, 400)) {
    const line = text.trim().slice(0, 300);
    if (family === "c" || family === "css") {
      // "src/**/*.ts" in a string holds the same marks, so a closing one counts only at the end of a line that opens nothing.
      if (line.endsWith("*/") && !line.includes("/*") && !/["'`]/.test(line)) return { mode: { in: "block" }, braces: [] };
      if (line.startsWith("/*")) return state;
    }
    if (JS_EXT.has(ext) && line.includes("`")) {
      if (/^`(?:$|[;,).\]])/.test(line) || /^[^`]{1,280}`[;,)]{1,3}$/.test(line)) return { mode: { in: "template" }, braces: [] };
      return state;
    }
    if (ext === "py" && (line.includes('"""') || line.includes("'''"))) {
      const quote = line.includes('"""') ? '"""' : "'''";
      if (line === quote && /^\s*[A-Z][a-z]/.test(lines[0].text)) return { mode: { in: "triple", quote }, braces: [] };
      return state;
    }
  }
  return state;
}

function scanSide(file: FileChange, ext: string, family: Family, skip: "+" | "-"): ScannedLine[] {
  const result: ScannedLine[] = [];
  let hunk = -1;
  let state = freshState();
  const side = file.lines.filter((line) => line.sign !== skip);
  side.forEach((line, index) => {
    if (line.hunk !== hunk) {
      hunk = line.hunk;
      const end = side.findIndex((other, place) => place > index && other.hunk !== hunk);
      state = startState(side.slice(index, end < 0 ? Math.min(side.length, index + 400) : Math.min(end, index + 400)), ext, family);
    }
    if (line.text.length > MAX_LINE) {
      state = freshState();
      result.push({ ...line, code: "", live: "", comment: "" });
    } else result.push({ ...line, ...scanLine(line.text, family, ext, state) });
  });
  return result;
}

/* --------------------------------- Secrets --------------------------------- */

const SECRET_SHAPES: [label: string, pattern: RegExp][] = [
  ["an AWS access key", /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g],
  ["a GitHub token", /(?:gh[pousr]_[A-Za-z0-9]{30,255}|github_pat_[A-Za-z0-9_]{40,255})/g],
  ["a GitLab token", /\bglpat-[A-Za-z0-9_-]{18,64}\b/g],
  ["a live payment key", /\b(?:sk|rk)_live_[A-Za-z0-9]{16,255}\b/g],
  ["a webhook signing secret", /\bwhsec_[A-Za-z0-9+/=]{24,255}/g],
  ["an API key", /\bsk-[A-Za-z0-9][A-Za-z0-9_-]{24,255}\b/g],
  ["a Slack token", /\bxox[abeoprs]-[A-Za-z0-9-]{16,255}\b/g],
  ["a Slack webhook address", /https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9/_-]{20,120}/g],
  ["a Google API key", /\bAIza[0-9A-Za-z_-]{35}\b/g],
  ["an npm token", /\bnpm_[A-Za-z0-9]{36}\b/g],
  ["a SendGrid key", /\bSG\.[A-Za-z0-9_-]{16,32}\.[A-Za-z0-9_-]{30,64}\b/g],
  ["an access token", /\b(?:sbp|hf|dop_v1|shpat|shpss|lin_api|figd|pypi|re)_[A-Za-z0-9_-]{28,255}\b/g],
  ["a signed token", /\beyJ[A-Za-z0-9_-]{12,2000}\.eyJ[A-Za-z0-9_-]{12,4000}\.[A-Za-z0-9_-]{20,1000}\b/g],
];
const PRIVATE_KEY = /-----BEGIN (?:[A-Z0-9]{1,12} ){0,3}PRIVATE KEY(?: BLOCK)?-----/;
const CREDENTIAL_URL = /\b[a-z][a-z0-9+.-]{1,20}:\/\/([^\s:/@"'`<>]{0,100}):([^\s@/"'`<>]{3,200})@([^\s/"'`:<>]{1,200})/gi;
const SECRET_NAME = "(?:password|passwd|passphrase|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|auth[_-]?key|encryption[_-]?key|credential)s?";
const BEARER = /\bBearer\s{1,4}([A-Za-z0-9._~+/=-]{20,400})(?=["'`\s]|$)/g;
const NAMED_LITERAL = new RegExp(`(${SECRET_NAME}[A-Za-z0-9_]{0,20})["'\\]]{0,2}(?:\\s{0,4}:\\s{0,2}[A-Za-z]{1,20})?\\s{0,8}(?::=|=>|=|:)\\s{0,8}["'\`]([^"'\`\\s]{12,400})["'\`]`, "gi");
const NAMED_BARE = new RegExp(`^\\s{0,40}(?:(?:export|ENV|ARG)\\s{1,4}|-\\s{1,4})?([A-Za-z0-9_.-]{0,60}${SECRET_NAME}[A-Za-z0-9_]{0,20})\\s{0,8}[:=]\\s{0,8}([^\\s"'\`#]{12,400})\\s*(?:#.{0,200})?$`, "i");

/** "Server=db;User Id=sa;Password=..." as database drivers read it. */
const CONNECTION_PASSWORD = /\b(?:password|pwd)\s?=\s?([^;"'`\s{}<>$%*]{6,100})(?=[;"'`]|$)/gi;
const isConnection = (text: string) => /\b(?:server|data source|host|user id|uid)\s?=[^;]{1,200};/i.test(text);

const OBVIOUS_FAKE = /example|x{4}|your|fake|dummy|redacted|placeholder|changeme|\.\.\.|0{8}/i;
/** A key typed as a run of letters or digits is most likely made up, but nobody can tell that from a live key for sure. */
const TYPED_RUN = /1234567|abcdefg/i;
const PLACEHOLDER = /example|x{3}|your|my[_-]|change.?me|placeholder|dummy|fake|sample|redacted|test|[<>{}$%*]|\.\.\.|^process\.|^env\.|^os\.|^secrets?\.|1234567|abcdef|0{6}|^\/|:\/\//i;
const WEAK_DEFAULTS = new Set("password postgres pass secret user test root guest admin example mysql redis changeme pwd pw rabbitmq minio".split(" "));

const distinct = (value: string) => new Set(value).size;

/** Random looking: letters and digits mixed inside a piece, not a list of words. "session.token.refresh" and "app-tls-cert-2024" are names. */
function looksRandom(value: string): boolean {
  if (PLACEHOLDER.test(value) || distinct(value) < 8) return false;
  if (!/\d/.test(value) || !/[A-Za-z]/.test(value)) return false;
  if (/[()\s]/.test(value) || /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)+$/.test(value)) return false;
  return value.split(/[-_.:/]/).some((piece) => piece.length >= 8 && /\d/.test(piece) && /[A-Za-z]/.test(piece) && !/^[A-Za-z]{3,30}\d{1,4}$/.test(piece));
}

interface FoundSecret {
  label: string;
  value: string;
  certain: boolean;
  /** Has the shape of a real key and looks typed by hand. */
  doubtful?: true;
}

/** Secrets in one line. The shapes a provider issues are read on the whole line, the guesses by name on its first part. */
function secretsIn(text: string, bare: boolean): FoundSecret[] {
  const found: FoundSecret[] = [];
  if (text.length < 12) return found;
  if (PRIVATE_KEY.test(text)) found.push({ label: "a private key", value: "", certain: true });
  for (const [label, pattern] of SECRET_SHAPES) {
    for (const match of text.matchAll(pattern)) {
      if (!OBVIOUS_FAKE.test(match[0]) && distinct(match[0]) >= 10 && /\d|[A-Z]/.test(match[0].slice(5))) found.push({ label, value: match[0], certain: true, ...(TYPED_RUN.test(match[0]) ? { doubtful: true as const } : {}) });
    }
  }
  const head = text.slice(0, 4_000);
  const known = (value: string) => found.some((entry) => entry.value !== "" && (entry.value.includes(value) || value.includes(entry.value)));
  for (const match of head.matchAll(CREDENTIAL_URL)) {
    const [, user, pass, host] = match;
    if (!WEAK_DEFAULTS.has(pass.toLowerCase()) && pass !== user && !PLACEHOLDER.test(pass) && !/^(?:localhost|127\.|example|host|db$)|example\.(?:com|org|net)$/i.test(host)) {
      found.push({ label: "a password inside a connection address", value: pass, certain: false });
    }
  }
  if (isConnection(head)) {
    for (const match of head.matchAll(CONNECTION_PASSWORD)) {
      if (!WEAK_DEFAULTS.has(match[1].toLowerCase()) && !PLACEHOLDER.test(match[1])) found.push({ label: "a password inside a connection string", value: match[1], certain: false });
    }
  }
  for (const match of head.matchAll(BEARER)) if (looksRandom(match[1]) && !known(match[1])) found.push({ label: "an access token in a request header", value: match[1], certain: false });
  for (const match of head.matchAll(NAMED_LITERAL)) if (looksRandom(match[2]) && !known(match[2])) found.push({ label: `a value for ${(/[A-Za-z0-9_-]{0,40}$/.exec(head.slice(Math.max(0, match.index - 40), match.index))![0] + match[1]).slice(-60)}`, value: match[2], certain: false });
  if (bare) {
    const match = NAMED_BARE.exec(head);
    if (match && looksRandom(match[2]) && !known(match[2])) found.push({ label: `a value for ${match[1].slice(-40)}`, value: match[2], certain: false });
  }
  return found;
}

const MASK = "[masked]";

/** Take out anything shaped like a secret, real or not, before a piece of the diff is quoted. */
function maskShapes(text: string): string {
  let result = text;
  if (PRIVATE_KEY.test(result)) result = result.slice(0, result.search(PRIVATE_KEY)) + "[masked private key]";
  for (const [, pattern] of SECRET_SHAPES) result = result.replace(pattern, MASK);
  result = result.replace(CREDENTIAL_URL, (whole, _user: string, pass: string) => whole.replace(`:${pass}@`, `:${MASK}@`));
  if (isConnection(result)) result = result.replace(CONNECTION_PASSWORD, (whole, pass: string) => whole.replace(pass, MASK));
  result = result.replace(BEARER, (whole, value: string) => (/\d/.test(value) ? whole.replace(value, MASK) : whole));
  result = result.replace(NAMED_LITERAL, (whole, _name: string, value: string) => (/\d/.test(value) ? whole.replace(value, MASK) : whole));
  // The body of a key file, and other long random strings.
  result = result.replace(/[A-Za-z0-9+/_=-]{40,}/g, (whole) => (/\d/.test(whole) && /[a-z]/.test(whole) && /[A-Z]/.test(whole) ? MASK : whole));
  const bare = NAMED_BARE.exec(result);
  return bare && /\d/.test(bare[2]) ? result.replace(bare[2], MASK) : result;
}

/* ------------------------------- Line checks ------------------------------- */

interface LineRule {
  kind: ReviewDiffKind;
  severity: Severity;
  /** Every pattern given must match. code has no strings or comments, live has strings, comment is the comment alone. */
  code?: RegExp;
  live?: RegExp;
  comment?: RegExp;
  only?: (file: FileFacts) => boolean;
  /** Also applies in test files. */
  tests?: true;
  why: string;
  fix: string;
}

const isJs = (file: FileFacts) => JS_EXT.has(file.ext);
const isShell = (file: FileFacts) => ["sh", "bash", "zsh", "fish", "yml", "yaml"].includes(file.ext);
const isWorkflow = (file: FileFacts) => /(?:^|\/)\.github\/workflows\/|\.gitlab-ci|azure-pipelines|\.circleci\//.test(file.path);
const ext = (...list: string[]) => (file: FileFacts) => list.includes(file.ext);
const prints = (file: FileFacts) => PRINTS_PATH.test(file.path) || file.lines.some((line) => line.sign === " " && line.text.startsWith("#!"));

/** Closing something that may be closed already: ignoring the error is the normal way to write it. */
const CLEANUP = /^\s*void\s|\b(?:cancel|close|abort|dispose|destroy|unlink|rm|remove|cleanup|clean|release|unlock|kill|disconnect|teardown|unsubscribe|play|pause)\w{0,30}\s*\(/i;

const DEBUG_WHY = "This looks like output left over from debugging. It runs for every user and can leak data into the logs.";
const DEBUG_FIX = "Delete it. If the message is meant to stay, send it through the project's logger.";
const REASON = "Remove it and fix what the check reports. If it has to stay, limit it to one rule on one line and write the reason beside it.";

const UNSAFE_SQL = "A value is pasted into the SQL text. Whoever controls it can change the query and read or delete other rows.";
const UNSAFE_SQL_FIX = "Use a placeholder in the query and pass the value beside it, as the database driver documents.";

const LINE_RULES: LineRule[] = [
  // Debug output.
  { kind: "debug_output", severity: "medium", code: /^\s*debugger\s*;?\s*$/, only: isJs, tests: true, why: "A debugger statement stops the page in every browser that has its tools open.", fix: "Delete it." },
  { kind: "debug_output", severity: "medium", code: /(?:^|[;{)]|=>)\s*console\.(?:log|debug|dir|table|trace)\s*\(/, only: (file) => isJs(file) && !prints(file), why: DEBUG_WHY, fix: DEBUG_FIX },
  { kind: "debug_output", severity: "medium", code: /^\s*alert\s*\(/, only: isJs, why: "An alert box stops the page until the user closes it.", fix: "Delete it, or show the message in the page." },
  { kind: "debug_output", severity: "medium", code: /^\s*(?:breakpoint\s*\(\s*\)|import\s+i?pdb\b|i?pdb\.set_trace\s*\()/, only: ext("py"), tests: true, why: "A breakpoint hangs the program wherever nobody is at the terminal.", fix: "Delete it." },
  { kind: "debug_output", severity: "medium", code: /^\s*(?:binding\.(?:pry|irb)|byebug)\b/, only: ext("rb"), tests: true, why: "A breakpoint hangs the program wherever nobody is at the terminal.", fix: "Delete it." },
  { kind: "debug_output", severity: "medium", code: /^\s*(?:var_dump|dd|print_r|dump)\s*\(/, only: ext("php"), why: DEBUG_WHY, fix: DEBUG_FIX },
  { kind: "debug_output", severity: "medium", code: /\bdbg!\s*\(/, only: ext("rs"), tests: true, why: DEBUG_WHY, fix: DEBUG_FIX },
  { kind: "debug_output", severity: "medium", code: /\bspew\.Dump\s*\(/, only: ext("go"), why: DEBUG_WHY, fix: DEBUG_FIX },
  { kind: "debug_output", severity: "low", code: /^\s*(?:fmt\.Print(?:ln|f)?|System\.out\.print(?:ln|f)?)\s*\(|\.printStackTrace\s*\(/, only: (file) => (file.ext === "go" || file.ext === "java" || file.ext === "kt") && !prints(file), why: DEBUG_WHY, fix: DEBUG_FIX },
  { kind: "debug_output", severity: "low", live: /^\s*print\s*\(\s*f?["'](?:debug|here|test|got|xxx|>>>|===|---|\*\*\*)/i, only: (file) => file.ext === "py" && !prints(file), why: DEBUG_WHY, fix: DEBUG_FIX },

  // Errors that vanish.
  { kind: "error_swallowed", severity: "medium", code: /\bcatch\s*(?:\([^)]{0,120}\))?\s*\{\s*\}/, why: "Any error here vanishes: the user sees nothing, and neither does the log.", fix: "Handle the error, pass it on, or log it. If ignoring it is right, catch only that error and say why in a comment." },
  { kind: "error_swallowed", severity: "medium", code: /\.catch\s*\(\s*(?:\(\s*\w{0,40}\s*\)|\w{1,40})\s*=>\s*\{\s*\}\s*\)/, only: isJs, why: "A failed promise ends here in silence, so a broken call looks like a working one.", fix: "Log the error or show it. If ignoring it is right, say why in a comment beside it." },
  { kind: "error_swallowed", severity: "low", code: /\.catch\s*\(\s*(?:\(\s*\w{0,40}\s*\)|\w{1,40})\s*=>\s*(?:undefined|void 0)\s*\)/, only: isJs, why: "A failed promise turns into undefined here, and nothing records that it failed.", fix: "Make sure the code after this handles undefined, and log the error if someone would need to know." },
  { kind: "error_swallowed", severity: "medium", code: /^\s*except\s*(?:\(?\s*(?:Base)?Exception\b[^:]{0,80})?:\s*pass\s*$/, only: ext("py"), why: "Any error here vanishes, including ones you did not think of.", fix: "Catch the exact exception you expect and handle it. Let the rest through." },
  { kind: "error_swallowed", severity: "medium", code: /\brescue\s+nil\b/, only: ext("rb"), why: "Any error here turns into nil and shows up somewhere else.", fix: "Rescue the exact error you expect and handle it." },

  // Checks switched off.
  { kind: "check_disabled", severity: "high", comment: /^\s*@ts-nocheck\b/, only: isJs, tests: true, why: "This turns type checking off for the whole file.", fix: "Remove it and fix the type errors it hides." },
  { kind: "check_disabled", severity: "medium", comment: /^\s*\*?\s*@ts-ignore\b/, only: isJs, tests: true, why: "This hides whatever type error is on the next line, now and after later edits.", fix: "Fix the type. If the library's types are wrong, use @ts-expect-error with the reason, so it complains once it is no longer needed." },
  { kind: "check_disabled", severity: "low", comment: /^\s*\*?\s*@ts-expect-error\s*$/, only: isJs, why: "This hides a type error and gives no reason.", fix: "Fix the type, or write the reason after @ts-expect-error." },
  { kind: "check_disabled", severity: "medium", comment: /^\s*eslint-disable(?:\b(?!-)(?!.*\s--\s)|-(?:next-)?line\s*$)/, only: isJs, tests: true, why: "This turns lint rules off for more than one rule on one line, and gives no reason.", fix: REASON },
  { kind: "check_disabled", severity: "low", comment: /^\s*eslint-disable-(?:next-)?line\s+[@\w](?!.*\s--\s)/, only: isJs, why: "This turns a lint rule off and gives no reason.", fix: "Fix what the rule reports, or write the reason after two dashes on the same line." },
  { kind: "check_disabled", severity: "low", code: /\bas\s+any\b|:\s*any\b(?=\s*[,)=;])/, only: (file) => TS_EXT.has(file.ext), why: "any switches type checking off for this value and everything made from it.", fix: "Write the real type, or use unknown and narrow it before use." },
  { kind: "check_disabled", severity: "medium", comment: /^\s*(?:type:\s*ignore(?!\[)|noqa(?!\s*:\s*[A-Z])|mypy:\s*ignore-errors|pyright:\s*ignore(?!\[))\b/i, only: ext("py", "pyi"), why: "This hides whatever the checker reports on the line.", fix: REASON },
  { kind: "check_disabled", severity: "medium", comment: /^\s*(?:nolint\b|#?nosec\b|NOSONAR\b|phpcs:ignore|@phpstan-ignore|rubocop:disable|swiftlint:disable)(?!.{0,80}(?:\/\/|--))/, why: "This hides whatever the checker reports on the line.", fix: REASON },
  { kind: "check_disabled", severity: "medium", code: /^\s*(?:@SuppressWarnings\b|#!?\[allow\()/, why: "This hides compiler warnings for the code below it.", fix: REASON },
  { kind: "check_disabled", severity: "high", live: /\b(?:ignoreBuildErrors|ignoreDuringBuilds)["']?\s*:\s*true\b/, why: "The build now passes with type or lint errors in it, so broken code can ship.", fix: "Take it out and fix the errors the build reports." },
  { kind: "check_disabled", severity: "high", live: /"(?:strict|strictNullChecks|noImplicitAny|noUncheckedIndexedAccess)"\s*:\s*false\b/, only: (file) => /tsconfig[^/]{0,60}\.json$/.test(file.path), why: "This loosens type checking for the whole project.", fix: "Put it back to true and fix the errors in the files you touched." },
  { kind: "check_disabled", severity: "medium", live: /["'][@\w/-]{3,80}["']\s*:\s*(?:\[\s*)?(?:["']off["']|0\b)/, only: (file) => /(?:^|\/)\.?eslint(?:rc|\.config)/.test(file.path), why: "This turns a lint rule off for the whole project.", fix: "Fix the lines it reports, or turn the rule off for the one folder that needs it and say why." },
  { kind: "check_disabled", severity: "medium", live: /^\s*-?\s*continue-on-error\s*:\s*true\b/, only: isWorkflow, why: "The pipeline stays green when this step fails.", fix: "Remove it, or name the step as optional so nobody reads green as passed." },
  { kind: "check_disabled", severity: "medium", live: /\b(?:test|lint|typecheck|type-check|tsc|eslint|pytest|audit|check|vitest|jest|mypy|ruff)\b[^|]{0,200}\|\|\s*(?:true|exit 0|:)(?:\s|"|'|$)/, only: (file) => isShell(file) || file.base === "package.json", why: "The check can fail and the step still passes.", fix: "Remove the part after || so a failure stops the run." },
  { kind: "check_disabled", severity: "medium", live: /\bgit\s+(?:commit|push)\b.{0,100}--no-verify\b/, only: (file) => isShell(file) || file.base === "package.json", why: "This skips the hooks that check a commit.", fix: "Remove --no-verify and fix what the hooks report." },

  { kind: "check_disabled", severity: "high", live: /^\s*"(?:test|lint|typecheck|type-check|check|validate)(?::[\w:-]{1,40})?"\s*:\s*"\s*(?:echo\b[^"\\&|;]{0,200}|true|:|exit 0)\s*"/, only: (file) => file.base === "package.json", why: "This script now passes without checking anything.", fix: "Put the real command back. If the check fails, fix what it reports." },

  // Commands that wipe things.
  { kind: "data_loss", severity: "high", live: /\brm\s+(?:-[A-Za-z]{1,8}\s+|--\w{1,20}\s+){0,4}(?:-[A-Za-z]{0,7}[rR][A-Za-z]{0,7}|--recursive)\s+(?:-[A-Za-z]{1,8}\s+|--[\w-]{0,20}\s+){0,4}["']?(?:\/|~|\$\{?HOME\}?)\/?["']?\*?["']?(?=\s|;|&|$)/, only: isShell, why: "This deletes the whole disk or the whole home folder.", fix: "Name the one folder to delete." },
  { kind: "data_loss", severity: "medium", live: /\brm\s+(?:-[A-Za-z]{1,8}\s+|--\w{1,20}\s+){0,4}(?:-[A-Za-z]{0,7}[rR][A-Za-z]{0,7}|--recursive)\s+(?:-[A-Za-z]{1,8}\s+|--[\w-]{0,20}\s+){0,4}["']?\$(?!HOME\b|\{HOME\})(?:\w{1,60}|\{\w{1,60}\})\/["']?\*?["']?(?=\s|;|&|$)/, only: isShell, why: "If this variable is empty the command starts at the root of the disk.", fix: 'Write it as "${NAME:?}/" so the script stops when the variable is empty.' },
  { kind: "data_loss", severity: "medium", live: /\bgit\s+push\b(?!.{0,200}\bgh-pages\b)(?:\s+[^\s;&|]{1,200}){0,6}?\s+(?:--force(?!-)|-f)(?=\s|$|["';&])/, only: (file) => isShell(file) || file.base === "package.json", why: "A forced push throws away commits other people pushed since your last fetch.", fix: "Use --force-with-lease on your own branch, and never force a shared one." },

  // Code that is not there.
  { kind: "placeholder", severity: "high", comment: /\b(?:rest of (?:the |your |my )?(?:code|file|function|component|implementation|logic|method|class)|(?:your|add|insert) (?:code|implementation|logic) here|existing code(?: here| remains| unchanged|\s*\.{3})|(?:remains?|stays?) (?:the same|unchanged) as (?:before|above)|implementation (?:goes |omitted|left out)|same as (?:before|above)\s*\.{3})|^\s*\.{3}\s*(?:rest|existing|other|remaining|more)\b/i, why: "This comment stands where real code should be. If it replaced code, that code is gone.", fix: "Write the code it stands for, or bring back the lines it replaced from git." },
  { kind: "placeholder", severity: "medium", live: /\b(?:throw|raise|panic\s*\(|return|reject\s*\()\s*(?:new\s+)?(?:Error|Exception|errors\.New)?\s*\(?\s*["'`](?:not (?:yet )?implemented|todo|unimplemented)\b/i, why: "This path fails for every caller that reaches it.", fix: "Write it, or take the entry point out until it exists. Tell the user if you leave it." },
  { kind: "placeholder", severity: "medium", code: /\b(?:todo|unimplemented)!\s*\(/, only: ext("rs"), why: "This path panics for every caller that reaches it.", fix: "Write it, or take the entry point out until it exists. Tell the user if you leave it." },
  { kind: "placeholder", severity: "medium", live: /\blorem ipsum\b/i, only: (file) => UI_EXT.has(file.ext), why: "Filler text would reach users.", fix: "Write the real text, or ask the user for it." },

  // Connections that check nobody.
  { kind: "tls_off", severity: "high", code: /\brejectUnauthorized\s*:\s*false\b|\bInsecureSkipVerify\s*:\s*true\b|\bverify(?:_ssl)?\s*=\s*False\b|\bssl\.(?:_create_unverified_context|CERT_NONE)\b|\bdanger_accept_invalid_certs\s*\(\s*true\b|\bVERIFY_NONE\b|\bCURLOPT_SSL_VERIFYPEER\b.{0,10}(?:false|0)\b/, why: "The program no longer checks who it is talking to, so anyone on the network can read or change the traffic.", fix: "Remove it. For a private certificate, add that certificate authority to the client's trusted list." },
  { kind: "tls_off", severity: "high", live: /\bNODE_TLS_REJECT_UNAUTHORIZED["'\]]{0,2}\s*[=:]\s*["']?0\b|\bstrict-ssl\s*=\s*false\b|\bhttp\.sslVerify\s*[= ]\s*["']?false\b/i, why: "Certificate checks are off for every connection the program makes.", fix: "Remove it. For a private certificate, add that certificate authority to the trusted list." },
  { kind: "tls_off", severity: "high", live: /\bcurl\b(?:\s+\S{1,200}){0,8}?\s(?:-[a-zA-Z]{0,8}k[a-zA-Z]{0,8}|--insecure)(?=\s|$|["'])|\bwget\b.{0,200}--no-check-certificate\b/, only: isShell, why: "The download is accepted from anyone who can answer for that address.", fix: "Remove the flag and fix the certificate or the trusted list." },

  // Doors opened wider.
  { kind: "permission_widened", severity: "high", live: /\bchmod\s+(?:-[A-Za-z]{1,4}\s+)?0?777\b|\bchmod(?:Sync)?\s*\([^)]{0,200}0o?777\b/, why: "Every account on the machine can now change these files.", fix: "Use 755 for folders and programs, 644 for files, and give the right user ownership." },
  { kind: "permission_widened", severity: "medium", live: /access-control-allow-origin["'\]]{0,2}\s*[,:=]\s*["']?\*/i, why: "Any website can now read these replies from a visitor's browser.", fix: "List the origins that need it. A star is only right for data that is public anyway." },
  { kind: "permission_widened", severity: "medium", code: /\borigins?\s*:\s*(?:true\b|["'])|\ballow_origins\s*=/, live: /\borigins?\s*:\s*(?:true\b|["']\*["'])|\ballow_origins\s*=\s*\[\s*["']\*["']/, why: "Any website can now call this from a visitor's browser.", fix: "List the origins that need it." },
  { kind: "permission_widened", severity: "high", live: /["']?\b(?:Action|Resource|Principal)["']?\s*[:=]\s*\[?\s*["']\*["']/, only: (file) => ["json", "yml", "yaml", "tf", "ts", "py"].includes(file.ext), why: "This policy grants everything, not the one thing the job needs.", fix: "Name the exact actions and resources." },
  { kind: "permission_widened", severity: "high", live: /\bdisable\s+row\s+level\s+security\b|\bgrant\s+all\b.{0,200}\bto\s+(?:public|anon|authenticated)\b/i, why: "Rows that were limited to their owner can now be read or changed by anyone with access to the table.", fix: "Keep row level security on and write a policy for the case that fails." },
  { kind: "permission_widened", severity: "medium", live: /^\s*(?:permissions\s*:\s*write-all|pull_request_target\s*:?)/, only: isWorkflow, why: "Code from outside the project may run with write access to it.", fix: "Give the job only the permissions it uses, and do not check out a contributor's code in a job that has secrets." },
  { kind: "permission_widened", severity: "medium", live: /\b(?:cidr_blocks|CidrIp|source_ranges|sourceRanges)\b.{0,40}["']0\.0\.0\.0\/0["']/, why: "The port is open to the whole internet.", fix: "Limit it to the addresses that need it. Leave it only on ports 80 and 443 of a public web server." },
  { kind: "permission_widened", severity: "medium", live: /^\s*-?\s*privileged\s*:\s*true\b|\bdocker\s+run\b.{0,300}--privileged\b/, only: isShell, why: "The container can control the machine it runs on.", fix: "Grant the single capability it needs." },
  { kind: "permission_widened", severity: "medium", code: /^\s*@csrf_exempt\b|\bcsrfProtection\s*:\s*false\b|\bskip_before_action\s+:verify_authenticity_token\b/, why: "Another website can now make a signed-in user send this request.", fix: "Send the token from the client, or limit this to endpoints that check a signature." },

  // Input that is run. Tagged templates such as sql`...` bind their values, so they are left alone.
  { kind: "unsafe_input", severity: "medium", code: /(?<![\w.$])eval\s*\(\s*(?!["'`)\s])|\bnew\s+Function\s*\(\s*(?!["'`)\s])/, only: (file) => (isJs(file) || ["py", "php", "rb"].includes(file.ext)) && !prints(file), why: "This runs text as code. If any of it comes from a user or a request, they can run what they like.", fix: "Parse the few shapes you expect with a parser, a lookup or JSON, and run nothing." },
  { kind: "unsafe_input", severity: "medium", live: /(?<![\w.$])(?:exec|execSync)\s*\(\s*`[^`]{0,300}\$\{|\b(?:os\.(?:system|popen)|subprocess\.\w{2,15})\s*\(\s*f["'][^"']{0,300}\{(?!.{0,300}shell\s*=\s*False)|\b(?:shell_exec|passthru|system|exec)\s*\(\s*"[^"]{0,300}\$\w/, only: (file) => (isJs(file) || ["py", "php"].includes(file.ext)) && !prints(file), why: 'A value is pasted into a shell command. A value such as "a; rm -r b" would run as a second command.', fix: "Pass the program and its arguments as a list, with no shell (execFile, or subprocess.run with a list)." },
  { kind: "unsafe_input", severity: "medium", live: /(?:^|[^\w>`])`[^`]{0,200}\b(?:SELECT|INSERT|UPDATE|DELETE|select|insert|update|delete)\s[^`]{1,300}(?:=|\b(?:LIKE|like)|\b(?:VALUES|values)\s?\()\s?'?%?\$\{(?!\s?\w{0,30}(?:[Pp]laceholder|[Pp]aram|[Mm]ark|[Bb]ind)|[A-Z][A-Z0-9_]{0,60}\})/, only: isJs, why: UNSAFE_SQL, fix: UNSAFE_SQL_FIX },
  { kind: "unsafe_input", severity: "medium", live: /\bf(?:"{1,3}|'{1,3})\s{0,20}(?:SELECT|INSERT|UPDATE|DELETE)\s.{1,300}(?:=|\bLIKE|\bVALUES\s?\()\s?\\?'?%?\{(?!\s?\w{0,30}(?:placeholder|param|mark|bind))/, only: ext("py"), why: UNSAFE_SQL, fix: UNSAFE_SQL_FIX },
  { kind: "unsafe_input", severity: "medium", live: /["'](?:SELECT|INSERT INTO|UPDATE|DELETE FROM)\s.{1,300}(?:=|\bLIKE|\bVALUES\s?\()\s?\\?'?%?["']\s{0,3}[+.]\s{0,3}[$A-Za-z_]/, only: (file) => file.family === "c" || file.ext === "py" || file.ext === "rb", why: UNSAFE_SQL, fix: UNSAFE_SQL_FIX },

  // Paths from one machine.
  { kind: "machine_path", severity: "low", live: /["'`](?:\/(?:Users|home)\/(?!(?:runner|app|user|node|ubuntu|vscode)\b)[A-Za-z0-9._-]{2,40}\/|[A-Z]:\\{1,2}Users\\)/, why: "This path exists on one computer only.", fix: "Use a path relative to the project, or read it from a setting." },
];

const TICKET = /#\d{1,8}\b|\b[A-Z][A-Z0-9]{1,9}-\d{1,8}\b|https?:\/\//;
const TODO = /(?:^|[\s*(])(?:TODO|FIXME|HACK)(?=[:(\s-]|$)/;

/** A comment line that reads as code: "const a = 1;", "if (x) {", "return total(x)". Prose ends in words and full stops. */
const CODE_IN_COMMENT = /^\s*(?:(?:const|let|var|import|export|return|if|for|while|function|def|class|elif|else|try|await|public|private|func|fn)\b.{0,300}[;:{}()=\]]\s*$|[\w$.\]['"]{1,80}\s*(?:=|\+=|:=)\s*\S.{0,300}[;)\]}]\s*$|[\w$.]{2,80}\(.{0,300}\)\s*[;{,]?\s*$|<\/?[A-Za-z][^>]{0,300}>\s*$|[)}\]]{1,4}[;,)]{0,3}\s*(?:else\s*\{)?\s*$)/;

/* --------------------------------- Findings --------------------------------- */

interface Draft extends ReviewDiffFinding {
  /** Findings that say the same thing in one file are shown once. */
  group: string;
}

/** One line of the diff, safe to quote: masked, on one line and short. */
function quote(line: Pick<DiffLine, "sign" | "text">): string {
  const text = maskShapes(line.text.slice(0, MAX_LINE)).replace(/[\u0000-\u001f\u007f\u2028-\u202e\u2066-\u2069]+/g, " ").trim();
  const chars = [...text];
  return `${line.sign}${chars.length > 150 ? `${chars.slice(0, 147).join("")}...` : text}`;
}

const names = (list: string[], limit = 4) => (list.length <= limit ? list.join(", ") : `${list.slice(0, limit).join(", ")} and ${list.length - limit} more`);
const plural = (value: number, word: string) => `${value} ${word}${value === 1 ? "" : "s"}`;
const shortPath = (path: string) => (path.length > 160 ? `${path.slice(0, 60)}...${path.slice(-97)}` : path);

class Findings {
  readonly list: Draft[] = [];
  private readonly groups = new Map<string, Draft>();

  add(file: FileChange, kind: ReviewDiffKind, severity: Severity, line: DiffLine | null, why: string, fix: string, code = line ? quote(/(?:^|\/)\.env(?:\.|$)/.test(file.path) ? { sign: line.sign, text: line.text.replace(/=.*$/, "=...") } : line) : ""): void {
    const group = `${file.path}\n${kind}\n${why}`;
    const open = this.groups.get(group);
    if (open) {
      if (line?.at && line.at !== open.line) {
        open.also_lines ??= [];
        if (open.also_lines.length < 6 && !open.also_lines.includes(line.at)) open.also_lines.push(line.at);
      }
      return;
    }
    const draft: Draft = { group, severity, kind, file: shortPath(file.path), line: line?.at ?? null, code, why, fix };
    this.groups.set(group, draft);
    this.list.push(draft);
  }
}

/* ------------------------------- Whole checks ------------------------------- */

interface Context {
  files: FileFacts[];
  findings: Findings;
  /** Removed lines, trimmed, so a line that only moved is not called new. */
  removedText: Set<string>;
  addedText: Set<string>;
  task: string;
}

const strips = (text: string) => text.trim().replace(/\s+/g, " ");
const isLogic = (kind: FileKind) => kind === "code";

function checkSecrets({ files, findings }: Context, seen: Set<string>): void {
  const removedOnly: { file: FileFacts; line: DiffLine; secret: FoundSecret }[] = [];
  const added = new Set<string>();
  for (const file of files) {
    const practice = file.kind === "test" || file.kind === "fixture" || file.kind === "docs" || /\.(?:example|sample|template|dist)$/i.test(file.path) || /(?:^|\/)examples?\//i.test(file.path);
    const bare = file.kind === "config" || file.family === "hash";
    for (const [index, line] of file.lines.entries()) {
      if (line.sign === " ") continue;
      for (const secret of secretsIn(line.text, bare)) {
        if (secret.value) seen.add(secret.value);
        // The first line of a key alone is documentation. A key has its body on this line or the next.
        else if (!/[A-Za-z0-9+/]{30}/.test(line.text) && !/[A-Za-z0-9+/]{30}/.test(file.lines[index + 1]?.text ?? "") && !/^(?:Proc-Type|Version|Comment):/.test(file.lines[index + 1]?.text ?? "")) continue;
        if ((!secret.certain || secret.doubtful) && practice) continue;
        if (secret.doubtful && /placeholder|example|e\.g\.|sample/i.test(line.text)) continue;
        const unsure = practice || secret.doubtful;
        if (line.sign === "-") {
          if (secret.certain && secret.value && !secret.doubtful) removedOnly.push({ file, line, secret });
          continue;
        }
        added.add(secret.value);
        findings.add(
          file,
          "secret",
          unsure ? "medium" : "high",
          line,
          unsure
            ? `This looks like ${secret.label}. If it is real, everyone who can read the project has it.`
            : `This adds ${secret.label} to the code. Everyone who can read the project, now or later, has it.`,
          "Read it from an environment variable or a secret store. If this was ever committed or shared, revoke it and make a new one: deleting the line leaves it in the history.",
        );
      }
    }
    if (file.status === "added" && /(?:^|\/)\.env(?:\.(?!example|sample|template|dist)[\w.-]{1,40})?$/.test(file.path) && file.added > 0) {
      findings.add(file, "secret", "high", null, "An environment file is part of this change. These hold secrets and belong on the machine, not in git.", "Take it out of the change, add it to .gitignore, and commit a .env.example with the names and no values.");
    }
  }
  for (const file of files) {
    if (file.base !== ".gitignore") continue;
    const covers = (text: string) => /^\/?(?:\*\*\/)?(?:\.env(?:\.?\*|\.local)?|\*\.env)\s*$/.test(text);
    const gone = file.lines.find((line) => line.sign === "-" && covers(line.text));
    if (gone && !file.lines.some((line) => line.sign !== "-" && covers(line.text))) findings.add(file, "secret", "medium", gone, "Git no longer ignores the environment file, so the next git add can commit the secrets in it.", "Put the line back. Commit a .env.example with the names and no values instead.");
  }
  for (const { file, line, secret } of removedOnly) {
    if (added.has(secret.value) || file.kind === "fixture") continue;
    findings.add(file, "secret", "medium", line, `This removes ${secret.label} from the file, but it is still in the git history.`, "Ask the owner to revoke it and issue a new one. Removing the line does not make the old one safe.");
  }
}

function checkMarkers({ files, findings }: Context): void {
  for (const file of files) {
    if (file.kind === "fixture") continue;
    const marker = file.lines.find((line) => line.sign === "+" && (/^<{7}(?: |$)/.test(line.text) || /^>{7}(?: |$)/.test(line.text)));
    if (marker) findings.add(file, "conflict_marker", "high", marker, "A merge conflict was saved with its markers still in the file.", "Read both sides, keep what each was for, and delete the three marker lines. Then run the tests that cover this file.");
  }
}

const EMPTY_BLOCK_WHY = "Any error here vanishes: the user sees nothing, and neither does the log.";
const EMPTY_BLOCK_FIX = "Handle the error, pass it on, or log it. If ignoring it is right, catch only that error and say why in a comment.";

function checkLines({ files, findings, removedText, task }: Context): void {
  const wantsOutput = /\b(?:console|log|logs|logging|print|debug)\b/i.test(task);
  for (const file of files) {
    if (file.kind !== "code" && file.kind !== "config" && file.kind !== "test") continue;
    const testing = file.kind === "test";
    const rules = LINE_RULES.filter((rule) => (!testing || rule.tests) && (!rule.only || rule.only(file)) && !(wantsOutput && rule.severity !== "high" && rule.kind === "debug_output" && rule.why === DEBUG_WHY));
    const usesConsole = file.now.some((line) => line.sign === " " && /\bconsole\.(?:log|debug)\s*\(/.test(line.code));
    let run: ScannedLine[] = [];
    const endRun = () => {
      const real = run.filter((line) => CODE_IN_COMMENT.test(line.comment));
      if (!testing && file.kind === "code" && run.length >= 3 && real.length >= 3 && real.length / run.length >= 0.6) {
        findings.add(file, "commented_out", "low", run[0], `${plural(run.length, "line")} of code are commented out. The next reader cannot tell if they still matter.`, "Delete them. Git keeps the old version.");
      }
      run = [];
    };

    file.now.forEach((line) => {
      const onlyComment = line.sign === "+" && line.code.trim() === "" && line.comment !== "" && !/^\s*(?:\/\*\*|\*)/.test(line.text) && !/^[!/]/.test(line.comment);
      if (onlyComment && run.length > 0 && run[run.length - 1].hunk === line.hunk) run.push(line);
      else {
        endRun();
        if (onlyComment) run.push(line);
      }
      if (line.sign !== "+") return;
      const moved = removedText.has(strips(line.text)) && line.text.trim().length > 4;
      if (moved) return;

      if (file.kind !== "config" && /[\u202a-\u202e\u2066-\u2069]/.test(line.text)) findings.add(file, "check_disabled", "medium", line, "Hidden characters on this line change the order it is shown in, so the code can run differently from how it reads.", "Delete the hidden characters, or write them as \\u escapes if the text needs them.");
      for (const rule of rules) {
        if (rule.code && !rule.code.test(line.code)) continue;
        if (rule.live && !rule.live.test(line.live)) continue;
        if (rule.comment && !rule.comment.test(line.comment)) continue;
        if (rule.why === DEBUG_WHY && usesConsole) continue;
        if (rule.kind === "error_swallowed" && (line.comment.length > 3 || CLEANUP.test(line.code))) continue;
        findings.add(file, rule.kind, rule.severity, line, rule.why, rule.fix);
      }
      if (!testing && TODO.test(line.comment) && !TICKET.test(line.comment)) {
        findings.add(file, "todo_left", "low", line, "A note for later with no owner. If it is part of the task, the task is not done.", "Do it now, or tell the user it is left and put the ticket number in the comment.");
      }
    });
    endRun();
  }
}

/**
 * Handlers with nothing in them, spread over lines: "} catch {" then "}", or
 * "except Exception:" then "pass". Python that passes over one named error made
 * a decision, so only the ones that catch everything count.
 */
function emptyHandlers(lines: ScannedLine[], file: FileFacts): ScannedLine[] {
  const found: ScannedLine[] = [];
  const after = (index: number) => {
    let next = index + 1;
    while (next < lines.length && next < index + 6 && lines[next].hunk === lines[index].hunk && lines[next].text.trim() === "") next += 1;
    return lines[next]?.hunk === lines[index].hunk ? next : -1;
  };
  lines.forEach((line, index) => {
    if (line.comment || line.code.length > 300) return;
    const isCatch = file.family === "c" && /\bcatch\b/.test(line.code);
    const isGo = file.ext === "go" && /\bif\s+err\s*!=\s*nil\s*\{\s*$/.test(line.code);
    const isPython = file.ext === "py" && /^\s*except\s*(?:\(?\s*(?:Base)?Exception\b[^:]{0,120})?:\s*$/.test(line.code);
    if (!isCatch && !isGo && !isPython) return;
    let next = after(index);
    // The brace on its own line, as C# and Java often have it.
    if (isCatch && /\bcatch\s*(?:\([^)]{0,160}\))?\s*$/.test(line.code) && next >= 0 && lines[next].code.trim() === "{") next = after(next);
    else if (isCatch && !/\bcatch\s*(?:\([^)]{0,160}\))?\s*\{\s*$/.test(line.code)) return;
    if (next < 0 || lines[next].comment) return;
    const closes = lines[next].code.trim();
    if (isPython ? closes !== "pass" : !closes.startsWith("}")) return;
    if (index > 0 && lines[index - 1].hunk === line.hunk && CLEANUP.test(lines[index - 1].code)) return;
    found.push(line);
  });
  return found;
}

const GUARD =
  /\b(?:require|ensure|assert|verify|validate|enforce|authorize|authenticate|check)(?:Is|Current|Valid)?_?(?:Admin|Auth\w{0,20}|Login|LoggedIn|SignedIn|User|Role|Permissions?|Session|Owner\w{0,10}|Access|Csrf|Token|Signature|RateLimit|admin|auth\w{0,20}|login|user|role|permissions?|session|owner\w{0,10}|access|csrf|token|signature|rate_limit)\s*\(|\b(?:unauthorized|forbidden|hash_equals|password_verify|compare_digest|timingSafeEqual|constructEvent)\s*\(|^\s*@(?:login_required|permission_required|requires_auth\w{0,20}|roles_required|PreAuthorize|RolesAllowed|UseGuards)\b|^\s*before_action\s+:(?:authenticate|authorize|require)\w{0,40}/;

/** A line that decided who may do something is gone, and no other such line came in. */
function checkGuards({ files, findings, addedText, task }: Context): void {
  const wanted = /\b(?:remove|delete|drop|without|open|public|no longer)\b/i.test(task) && /\b(?:auth\w*|login|sign.?in|permissions?|roles?|admin|session|public|check|guard|middleware)\b/i.test(task);
  for (const file of files) {
    if (file.kind !== "code" || file.status === "deleted") continue;
    if (file.now.some((line) => line.sign === "+" && line.code.length <= 300 && GUARD.test(line.code))) continue;
    for (const line of file.before) {
      if (line.sign !== "-" || line.code.length > 300 || !GUARD.test(line.code) || addedText.has(strips(line.text)) || /^\s*(?:export\s+)?(?:async\s+)?(?:function|def|func|fn|import)\b/.test(line.code)) continue;
      findings.add(file, "check_disabled", wanted ? "low" : "medium", line, "This removes a check on who may do this, and nothing in this file takes its place.", "Put the check back, or show where it now happens and test the request signed out and as another user.");
    }
  }
}

/** Report the handlers that are empty now and were not before, including one whose body was deleted. */
function checkHandlers({ files, findings }: Context): void {
  const sources = files.filter((file) => file.kind === "code");
  const before = new Map<string, number>();
  for (const file of sources) for (const line of emptyHandlers(file.before, file)) before.set(strips(line.text), (before.get(strips(line.text)) ?? 0) + 1);
  for (const file of sources) {
    for (const line of emptyHandlers(file.now, file)) {
      const known = before.get(strips(line.text)) ?? 0;
      if (known > 0) before.set(strips(line.text), known - 1);
      else findings.add(file, "error_swallowed", "medium", line, EMPTY_BLOCK_WHY, EMPTY_BLOCK_FIX);
    }
    if (file.ext !== "py") continue;
    file.now.forEach((line, index) => {
      const next = file.now[index + 1];
      if (line.sign === "+" && !line.comment && /^\s*except(?:\s+(?:Base)?Exception)?(?:\s+as\s+\w{1,40})?\s*:\s*$/.test(line.code) && next?.hunk === line.hunk && /^\s*(?:continue|return(?:\s+(?:None|True|False|\[\]|\{\}|""|0))?)\s*$/.test(next.code) && !next.comment) {
        findings.add(file, "error_swallowed", "low", line, `Every error, a typo in the code included, ends in "${next.code.trim()}" and leaves no trace.`, "Catch the exact exception you expect, and log it before you carry on.");
      }
    });
  }
}

/* ----------------------------------- Tests ---------------------------------- */

const TEST_NAMED = /^\s*(?:it|test|specify|scenario|context)(?:\.(?:only|skip|concurrent|todo|fails|serial))*\s*(?:\(\s*|\s+)(["'`])(.{0,300})/;
const TEST_OTHER = /^\s*(?:(?:async\s+)?def\s+(test_\w{1,150})|func\s+(?:\([^)]{0,80}\)\s*)?(Test\w{0,150}|test\w{1,150})\s*\(|(?:it|test)\.each\b|#\[(?:\w{1,30}::)?test\]|@(?:Test|ParameterizedTest)\b|\[(?:Fact|Theory|Test|TestMethod)\])/;
const ASSERTION = /(?:^|[\s;{(])(?:expect|assert\w{0,40}|should|XCTAssert\w{0,30}|EXPECT_\w{1,30}|ASSERT_\w{1,30})\s*(?:\.\w{1,40}\s*)?!?\s*\(|^\s*assert\s|\bt\.(?:Error|Errorf|Fatal|Fatalf)\s*\(|\b(?:require|assert)\.\w{1,40}\s*\(|^\s*expect\s*\{/;
const SKIP = /(?:^|\s)(?:(?:it|test|describe|suite|context)\.(?:skip|todo)|x(?:it|describe|test|context))\s*\(\s*["'`]|^\s*@(?:pytest\.mark\.skip\b(?!if)|unittest\.skip\b(?!If|Unless)|Disabled\b|Ignore\b)|^\s*#\[ignore\b|\bt\.Skip(?:Now|f)?\s*\(|^\s*\[(?:Fact|Theory)\s*\(\s*Skip\b|^\s*(?:pytest\.skip|self\.skipTest)\s*\(/;
const FOCUS = /(?:^|\s)(?:(?:it|test|describe|suite|context)\.only|f(?:it|describe|context))\s*\(\s*["'`]/;
const WEAK = /\.(?:toBeTruthy|toBeDefined|toBeInstanceOf)\s*\(|\.not\.(?:toThrow|toBeNull|toBeUndefined)\s*\(|\bexpect\.anything\s*\(/;
const STRONG = /\.(?:toBe|toEqual|toStrictEqual|toMatchObject|toMatchInlineSnapshot|toHaveLength|toContain|toHaveBeenCalledWith|toThrow)\s*\(/;
const EMPTY_ASSERTION = /\bexpect\s*\(\s*(true|false|1)\s*\)\s*\.(?:toBe|toEqual)\s*\(\s*\1\s*\)|^\s*assert\s+True\s*$|\bassertTrue\s*\(\s*True\s*\)|\bassert(?:\.ok)?\s*\(\s*true\s*\)/;

interface TestCase {
  name: string;
  line: ScannedLine;
}

function testCases(lines: ScannedLine[], sign: "+" | "-"): TestCase[] {
  const cases: TestCase[] = [];
  for (const line of lines) {
    if (line.sign !== sign || line.code.trim() === "") continue;
    const named = TEST_NAMED.exec(line.live);
    if (named) {
      const end = named[2].indexOf(named[1]);
      cases.push({ name: end >= 0 ? named[2].slice(0, end) : named[2], line });
      continue;
    }
    const other = TEST_OTHER.exec(line.live);
    if (other) cases.push({ name: other[1] ?? other[2] ?? "", line });
  }
  return cases;
}

/** "expect(total(cart)).toBe(5)" split into what is checked and how. */
function assertionParts(text: string): { subject: string; rest: string } | null {
  const start = text.indexOf("expect(");
  if (start < 0) {
    const python = /^\s*assert\s+([^=!<>]{1,300}?)\s*(==|$)/.exec(text.slice(0, 700));
    return python ? { subject: strips(python[1]), rest: python[2] ? text.slice(python[0].length).replace(/,\s{0,4}f?["'][^"']{0,200}["']\s{0,4}$/, "").trim() : "" } : null;
  }
  const match = /\)\s*\.(?:not\.|resolves\.|rejects\.)?to[A-Z]/.exec(text.slice(start));
  if (!match) return null;
  return { subject: strips(text.slice(start, start + match.index)), rest: text.slice(start + match.index + 1).trim() };
}

function checkTests(context: Context): void {
  const { files, findings, removedText, addedText, task } = context;
  const tests = files.filter((file) => file.kind === "test");
  if (tests.length === 0) return;
  const codeChanged = files.some((file) => file.kind !== "test" && file.kind !== "docs" && file.kind !== "fixture");
  const removing = /\b(?:remove|delete|drop|clean ?up|get rid of|prune|retire)\b/i.test(task);
  const wanted = removing && /\btests?\b/i.test(task);
  // Names the change deletes: a test that covered one of them has nothing left to test.
  const goneNames = new Set<string>();
  const freshNames = new Set<string>();
  for (const file of files) {
    if (file.kind !== "code") continue;
    for (const line of file.before) if (line.sign === "-") for (const { name } of declaredIn(line, file)) goneNames.add(name);
    for (const line of file.now) for (const { name } of declaredIn(line, file)) freshNames.add(name);
  }
  for (const name of freshNames) goneNames.delete(name);

  const addedNames = new Map<string, number>();
  let addedTotal = 0;
  const perFile = tests.map((file) => ({ file, gone: testCases(file.before, "-"), fresh: testCases(file.now, "+") }));
  for (const { fresh } of perFile) {
    addedTotal += fresh.length;
    for (const { name } of fresh) addedNames.set(name, (addedNames.get(name) ?? 0) + 1);
  }

  for (const { file, gone, fresh } of perFile) {
    const missing = gone.filter(({ name }) => {
      const left = name ? (addedNames.get(name) ?? 0) : 0;
      if (left > 0) addedNames.set(name, left - 1);
      return left === 0;
    });
    const own = new Set(gone.map(({ name }) => name));
    const replaced = fresh.filter(({ name }) => !name || !own.has(name)).length;
    const lost = missing.length - replaced;
    const caseCountHeld = lost <= 0;
    if (lost > 0) {
      const listed = missing.map(({ name }) => name).filter(Boolean).map((name) => `"${maskShapes(name).slice(0, 80)}"`);
      const covered = addedTotal >= gone.length;
      const retired = file.before.some((line) => line.sign === "-" && [...line.code.matchAll(/[A-Za-z_$][\w$]{2,120}/g)].some(([word]) => goneNames.has(word)));
      findings.add(
        file,
        "test_removed",
        retired && removing ? "low" : wanted || covered || retired || replaced > 0 ? "medium" : "high",
        missing[0].line,
        `${file.status === "deleted" ? `This deletes a test file with ${plural(lost, "test")}` : `This file has ${plural(lost, "test")} fewer than before`}.${listed.length > 0 ? ` Gone: ${names(listed, 3)}.` : ""} What they checked can now break without anyone seeing it.`,
        "Put them back and make the code pass them. If the behaviour itself is gone on purpose, tell the user which tests went and why.",
      );
    }

    for (const [index, line] of file.now.entries()) {
      if (line.sign !== "+" || removedText.has(strips(line.text))) continue;
      if (FOCUS.test(line.live)) {
        findings.add(file, "test_skipped", "high", line, "With .only here, every other test in the file is left out, and the run still says passed.", "Remove .only and run the whole file.");
      } else if (SKIP.test(line.live) && line.code.trim() !== "") {
        const guarded = file.now.slice(Math.max(0, index - 2), index).some((earlier) => /^\s*(?:if|unless|elif|\} else if)\b/.test(earlier.code)) && !/["'`]$/.test(line.live.trim().slice(0, 1));
        if (!(guarded && /Skip|skip/.test(line.code) && /^\s*(?:t\.|pytest\.|self\.)/.test(line.code))) {
          findings.add(file, "test_skipped", "high", line, "This test no longer runs, so a pass says nothing about what it covers.", "Run it and fix what fails. If it has to wait, tell the user and put the ticket number in the skip reason.");
        }
      }
      if (EMPTY_ASSERTION.test(line.code)) findings.add(file, "test_weakened", "medium", line, "This check passes whatever the code does.", "Check the value the code returns or the change it makes.");
    }

    if (caseCountHeld && file.status !== "deleted") checkAssertions(file, findings, addedText, codeChanged);
  }
}

function checkAssertions(file: FileFacts, findings: Findings, addedText: Set<string>, codeChanged: boolean): void {
  const gone = file.before.filter((line) => line.sign === "-" && ASSERTION.test(line.code) && !addedText.has(strips(line.text)));
  const fresh = file.now.filter((line) => line.sign === "+" && ASSERTION.test(line.code));
  const lost = gone.length - fresh.length;
  if (lost > 0) {
    findings.add(
      file,
      "test_weakened",
      fresh.length === 0 && gone.length >= 2 ? "high" : "medium",
      gone[0],
      `${plural(lost, "check")} fewer than before in this file, while the tests around them stay. They still pass, and check less.`,
      "Put the checks back. If one no longer applies, replace it with a check of the new behaviour.",
    );
    return;
  }
  // The same subject checked another way: compare each removed check with the added ones.
  const bySubject = new Map<string, ScannedLine>();
  for (const line of gone) {
    const parts = assertionParts(line.live);
    if (parts) bySubject.set(parts.subject, line);
  }
  for (const line of fresh) {
    const parts = assertionParts(line.live);
    const old = parts && bySubject.get(parts.subject);
    if (!parts || !old) continue;
    const before = assertionParts(old.live)!;
    if (before.rest !== "" && parts.rest === "" && !line.live.includes("expect(")) {
      findings.add(file, "test_weakened", "medium", line, "This check used to name the exact result and now accepts almost any value.", "Go back to the exact expected value. If the result changed on purpose, write the new value.");
    } else if (WEAK.test(line.code) && STRONG.test(old.code) && !/toBe\(\s*(?:true|false)\s*\)/.test(old.code)) {
      findings.add(file, "test_weakened", "medium", line, "This check used to name the exact result and now accepts almost any value.", "Go back to the exact expected value. If the result changed on purpose, write the new value.");
    } else if (!codeChanged && before.rest !== parts.rest && !WEAK.test(line.code)) {
      findings.add(file, "test_weakened", "medium", line, "The expected value changed and no code did, so the test may have been bent to fit a bug.", "Work out which value is right from the spec or the user. If the old one was, fix the code and put the test back.");
    }
  }
}

/* --------------------------------- Database --------------------------------- */

const DOWN = /^\s*(?:async\s+)?def\s+(?:downgrade|down)\b|\b(?:exports\.down|function\s+down|const\s+down|async\s+down|public\s+function\s+down)\b|^\s*down\s*[(:=]/i;
const UP = /^\s*(?:async\s+)?def\s+(?:upgrade|up|change)\b|\b(?:exports\.up|function\s+up|const\s+up|async\s+up|public\s+function\s+up)\b|^\s*up\s*[(:=]/i;
const DROPS: [RegExp, string][] = [
  [/\bdrop\s+table\b(?:\s+if\s+exists)?\s+([^\s;(]{1,120})/i, "drops a table and every row in it"],
  [/\bdrop\s+(?:column\s+)(?:if\s+exists\s+)?([^\s;,]{1,120})/i, "drops a column and every value in it"],
  [/\bdrop\s+(?:database|schema)\b(?:\s+if\s+exists)?\s+([^\s;(]{1,120})/i, "drops a whole database or schema"],
  [/^\s*truncate\b(?:\s+table)?\s+([^\s;]{1,120})/i, "empties a table"],
  [/\b(?:op\.drop_table|dropTable(?:IfExists)?|drop_table)\s*\(?\s*["'`:]([^"'`,)\s]{1,120})/, "drops a table and every row in it"],
  [/\b(?:op\.drop_column|dropColumns?|remove_columns?|removeColumn)\s*\(?\s*["'`:]([^"'`)\s]{1,120})/, "drops a column and every value in it"],
  [/\bmigrations\.(?:DeleteModel|RemoveField)\s*\(/, "removes a model or a field and its data"],
];

function checkDatabase({ files, findings, task }: Context): void {
  const wanted = /\b(?:drop|remove|delete|truncate|clear|wipe|purge)\b/i.test(task);
  for (const file of files) {
    if (file.ext === "prisma") {
      const kept = new Set(file.now.map((line) => /^\s+(\w{1,80})\s+[A-Z]/.exec(line.text)?.[1]).filter(Boolean));
      for (const line of file.lines) {
        const field = line.sign === "-" ? /^\s+(\w{1,80})\s+(?:String|Int|BigInt|Boolean|DateTime|Float|Decimal|Json|Bytes)\b/.exec(line.text) : null;
        if (field && !kept.has(field[1])) findings.add(file, "data_loss", wanted ? "low" : "medium", line, `The field ${field[1]} is gone from the schema, so the next migration drops the column and its values.`, "If it was renamed, keep the column with @map. If it should go, get a yes from the owner and a backup first.");
      }
    }
    const sql = file.ext === "sql" && file.kind === "code";
    if (!file.migration && !sql) continue;
    if (file.kind === "test" || file.kind === "fixture") continue;
    let down = false;
    let hunk = -1;
    file.now.forEach((line, index) => {
      if (line.hunk !== hunk) {
        hunk = line.hunk;
        down = DOWN.test(file.sections[hunk] ?? "");
      }
      if (DOWN.test(line.code) || /^\s*(?:\+\w{1,20}\s+down|migrate:down|@?down|rollback|down migration)\b/i.test(line.comment)) down = true;
      else if (UP.test(line.code) || /^\s*(?:\+\w{1,20}\s+up|migrate:up|@?up)\b/i.test(line.comment)) down = false;
      if (line.sign !== "+" || down || /(?:^|\/)[^/]*\bdown\.sql$/i.test(file.path)) return;
      if (/\btemp(?:orary)?\b/i.test(line.live)) return;
      for (const [pattern, what] of DROPS) {
        const match = pattern.exec(line.live);
        if (!match) continue;
        const target = match[1] ?? "";
        const rebuilt = target !== "" && file.now.some((other) => other.sign === "+" && other.live.length < 500 && /\bcreate\s+table\b/i.test(other.live) && other.live.includes(target));
        findings.add(
          file,
          "data_loss",
          wanted || rebuilt ? "medium" : "high",
          line,
          `This ${what}. Rolling the code back does not bring the data back.`,
          "Get a clear yes from the owner and a tested backup first. The safe order is: stop reading and writing it, ship that, then drop it in a later migration.",
        );
        return;
      }
      const update = /(?:^\s*|;\s*)update\s+(?:only\s+)?([^\s;]{1,120})(?:\s|$)/i.exec(line.live);
      if (update) {
        let statement = line.live;
        for (let next = index + 1; next < Math.min(file.now.length, index + 20) && !statement.includes(";"); next += 1) statement += ` ${file.now[next].live}`;
        // Filling a column this same change adds is meant to touch every row.
        const column = /\bset\s+["'`]?(\w{1,80})/i.exec(statement)?.[1];
        const fresh = column !== undefined && file.now.some((other) => other.live.length < 500 && /\badd\s/i.test(other.live) && new RegExp(`\\b${column}\\b`, "i").test(other.live));
        if (column && !fresh && !/\bwhere\b/i.test(statement)) findings.add(file, "data_loss", "medium", line, "This changes every row in the table: there is no WHERE.", "Add the WHERE. If every row is meant, say so to the user and back up the old values first.");
      }
      if (/^\s*delete\s+from\s/i.test(line.live) || /;\s*delete\s+from\s/i.test(line.live)) {
        let statement = line.live;
        for (let next = index + 1; next < Math.min(file.now.length, index + 20) && !statement.includes(";"); next += 1) statement += ` ${file.now[next].live}`;
        if (!/\bwhere\b/i.test(statement) && !/\busing\b/i.test(statement)) {
          findings.add(file, "data_loss", wanted ? "medium" : "high", line, "This deletes every row: there is no WHERE.", "Add the WHERE. Run it as a SELECT count first and compare the number with what you expect.");
        }
      }
    });
    if (file.migration && file.status === "modified" && file.kind === "code" && /\d{3,}/.test(baseName(file.path)) && file.removed > 0) {
      findings.add(file, "migration_edited", "medium", file.lines.find((line) => line.sign !== " ") ?? null, "This edits a migration that already exists. A database that ran it will not run it again, so the two drift apart.", "Undo the edit and put the change in a new migration. Editing is only safe if this one has never run outside your machine.");
    }
  }
}

/* ---------------------------------- Exports --------------------------------- */

interface Declared {
  name: string;
  /** The parameter list when it is on one line. */
  params: string | null;
  exported: boolean;
}

const JS_DECLARED = /^\s*(export\s+)?(?:default\s+)?(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:function\s*\*?|const|let|var|class|type|interface|enum|namespace)\s+([A-Za-z_$][\w$]{0,120})/;
const JS_LIST = /^\s*export\s+(?:type\s+)?\{([^}]{0,1000})\}/;
const JS_COMMON = /^\s*(?:module\.)?exports\.([A-Za-z_$][\w$]{0,120})\s*=/;
/** Files a framework finds by their name: nothing imports what they export. */
const FRAMEWORK_FILE = /(?:^|\/)(?:page|layout|loading|error|global-error|not-found|template|default|route|middleware|proxy|instrumentation|sitemap|robots|manifest|icon|apple-icon|opengraph-image|twitter-image|\+(?:page|layout|server)(?:\.server)?)\.(?:tsx?|jsx?|mjs|svelte)$|(?:^|\/)pages\/|\.(?:config|stories|story)\.[a-z]{2,4}$/;
/** A page or an endpoint whose address comes from its folder. */
const ADDRESS_FILE = /(?:^|\/)(?:app|routes)\/(.{0,300}?)\/?\+?(?:page|route|server)\.(?:tsx?|jsx?|svelte)$/;
const PY_DECLARED = /^(?:async\s+)?(?:def|class)\s+([A-Za-z]\w{0,120})/;
const GO_DECLARED = /^(?:func(?:\s+\([^)]{0,120}\))?|type|var|const)\s+([A-Z]\w{0,120})/;
const RUST_DECLARED = /^\s*pub\s+(?:async\s+|unsafe\s+|const\s+)?(?:fn|struct|enum|trait|type|const|static|mod)\s+([A-Za-z_]\w{0,120})/;
const PUBLIC_TYPE = /^\s*public\s+(?:(?:static|final|abstract|sealed|partial|open|data)\s+){0,4}(?:class|interface|enum|record|struct)\s+([A-Za-z_]\w{0,120})/;
const PUBLIC_METHOD = /^\s*public\s+(?:(?:static|final|abstract|async|virtual|override|synchronized)\s+){0,4}(?:[\w<>[\],.?]{1,120}\s+)?([A-Za-z_]\w{0,120})\s*\(/;
const ROUTE = /\b(?:app|router|server|api|routes?)\.(get|post|put|patch|delete)\s*\(\s*["'`]([^"'`]{1,120})["'`]/;

/** The text between the first bracket and the one that closes it. */
function paramsOf(code: string, from: number): string | null {
  const start = code.indexOf("(", from);
  if (start < 0 || start - from > 200) return null;
  let depth = 0;
  for (let index = start; index < code.length; index += 1) {
    if (code[index] === "(") depth += 1;
    else if (code[index] === ")" && (depth -= 1) === 0) return code.slice(start + 1, index);
  }
  return null;
}

function declaredIn(line: ScannedLine, file: FileFacts): Declared[] {
  const { code } = line;
  if (code.trim() === "") return [];
  if (JS_EXT.has(file.ext)) {
    const list = JS_LIST.exec(code);
    if (list) return list[1].split(",").map((part) => part.trim().split(/\s+as\s+/).pop()!.replace(/^type\s+/, "").trim()).filter((name) => /^[\w$]{1,120}$/.test(name)).map((name) => ({ name, params: null, exported: true }));
    const common = JS_COMMON.exec(code);
    if (common) return [{ name: common[1], params: null, exported: true }];
    const match = JS_DECLARED.exec(code);
    // A default export is imported under any name, so its own name says nothing.
    if (!match || /\bdefault\b/.test(match[0])) return [];
    const isFunction = /\bfunction\b/.test(match[0]) || /=\s*(?:async\s*)?\(/.test(code.slice(match[0].length, match[0].length + 40));
    return [{ name: match[2], params: isFunction ? paramsOf(code, match[0].length) : null, exported: !!match[1] }];
  }
  const pattern = file.ext === "py" ? PY_DECLARED : file.ext === "go" ? GO_DECLARED : file.ext === "rs" ? RUST_DECLARED : ["java", "cs", "php", "swift", "kt"].includes(file.ext) ? PUBLIC_TYPE : null;
  if (!pattern) return [];
  const match = pattern.exec(code) ?? (pattern === PUBLIC_TYPE ? PUBLIC_METHOD.exec(code) : null);
  if (!match) return [];
  const callable = /\b(?:def|func)\b/.test(match[0]) || match[0].endsWith("(");
  return [{ name: match[1], params: callable ? paramsOf(code, match[0].endsWith("(") ? match[0].length - 1 : match[0].length) : null, exported: true }];
}

/** How many arguments a caller must pass, and how many it may. */
function arity(params: string): { needed: number; most: number } {
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  for (let index = 0; index < params.length; index += 1) {
    const char = params[index];
    if ("([{<".includes(char)) depth += 1;
    else if (")]}".includes(char) || (char === ">" && params[index - 1] !== "=")) depth -= 1;
    else if (char === "," && depth === 0) {
      parts.push(params.slice(from, index));
      from = index + 1;
    }
  }
  parts.push(params.slice(from));
  const real = parts.map((part) => part.trim()).filter((part) => part !== "" && part !== "self" && part !== "cls" && part !== "/");
  const star = real.findIndex((part) => part.startsWith("*") || part.startsWith("..."));
  const needed = real.filter((part) => !part.startsWith("*") && !part.startsWith("...") && !/^[\w$]{1,100}\s*\?/.test(part) && !/=(?!>)/.test(part)).length;
  return { needed, most: star >= 0 ? Infinity : real.length };
}

function checkExports({ files, findings, task }: Context): void {
  const sources = files.filter((file) => file.kind === "code" && !file.migration);
  const now = new Map<string, Declared>();
  const nowLocal = new Set<string>();
  const routes = new Set<string>();
  for (const file of sources) {
    for (const line of file.now) {
      // A context line still exports what it says.
      for (const entry of declaredIn(line, file)) {
        if (entry.exported) now.set(`${line.sign === "+" ? "" : file.path}\n${entry.name}`, entry);
        else nowLocal.add(`${file.path}\n${entry.name}`);
      }
      const route = line.sign === "+" ? ROUTE.exec(line.live) : null;
      if (route) routes.add(`${route[1]} ${route[2]}`);
    }
  }

  const gone: { file: FileFacts; line: ScannedLine; name: string }[] = [];
  const addressOf = (path: string) => ADDRESS_FILE.exec(path)?.[1].split("/").filter((part) => part !== "" && !/^\(.{0,100}\)$/.test(part)).join("/");
  const live = new Set(files.filter((file) => file.status !== "deleted").map((file) => addressOf(file.path)));
  for (const file of sources) {
    if (file.status === "deleted" || file.status === "renamed") {
      const address = addressOf(file.oldPath);
      if (address !== undefined && !live.has(address)) {
        findings.add(file, "export_removed", /\b(?:remove|delete|drop|replace|move|rename|retire)\w{0,3}\b/i.test(task) ? "low" : "medium", null, `The address /${maskShapes(address)} is gone with this file. Links, bookmarks and search results that point to it will break.`, "Add a redirect to the page that replaces it, and search the project for links to the old address.");
      }
    }
    if (FRAMEWORK_FILE.test(file.path)) continue;
    for (const line of file.before) {
      if (line.sign !== "-") continue;
      for (const old of declaredIn(line, file)) {
        if (!old.exported) continue;
        const fresh = now.get(`\n${old.name}`) ?? now.get(`${file.path}\n${old.name}`);
        if (!fresh) {
          gone.push({ file, line, name: old.name });
          continue;
        }
        if (old.params === null || fresh.params === null) continue;
        const [was, is] = [arity(old.params), arity(fresh.params)];
        if (is.needed > was.needed || is.most < was.most) {
          const place = file.now.find((entry) => entry.sign === "+" && declaredIn(entry, file).some(({ name }) => name === old.name)) ?? line;
          findings.add(
            file,
            "signature_changed",
            "low",
            place,
            is.needed > was.needed ? `${old.name} now needs ${is.needed} arguments and used to need ${was.needed}. A caller outside this diff would break.` : `${old.name} takes fewer arguments than before. A caller that still passes them would be ignored or refused.`,
            `Search for every call of ${old.name} and update each one, or give the new argument a default.`,
          );
        }
      }
      const route = ROUTE.exec(line.live);
      if (route && line.code.trim() !== "" && !routes.has(`${route[1]} ${route[2]}`)) {
        findings.add(file, "export_removed", "medium", line, `The address ${route[1].toUpperCase()} ${maskShapes(route[2])} is gone. Apps and saved links that call it will fail.`, "Check who calls it. Keep it with a redirect or a clear 410 until they have moved.");
      }
    }
  }
  if (gone.length === 0) return;

  // Where a removed name is still used, as far as the diff shows.
  const wanted = new Map<string, Set<string>>();
  for (const { name, file } of gone) {
    if (!wanted.has(name)) wanted.set(name, new Set());
    wanted.get(name)!.add(file.path);
  }
  const uses = new Map<string, string>();
  for (const file of files) {
    if (file.kind !== "code" && file.kind !== "test") continue;
    for (const line of file.now) {
      const importing = /\bimport\b|\bfrom\b|\brequire\b|\buse\b/.test(line.code);
      for (const [word] of line.code.matchAll(/[A-Za-z_$][\w$]{2,120}/g)) {
        const homes = wanted.get(word);
        if (homes && !homes.has(file.path) && importing && !uses.has(word)) uses.set(word, `${shortPath(file.path)}${line.at ? `:${line.at}` : ""}`);
      }
    }
  }

  const asked = /\b(?:remove|delete|drop|rename|clean|dead code|unused|get rid|replace|move|split|merge)\w{0,3}\b/i.test(task);
  const byFile = new Map<FileFacts, { line: ScannedLine; name: string }[]>();
  for (const { file, line, name } of gone) byFile.set(file, [...(byFile.get(file)?.slice(0, 500) ?? []), { line, name }]);
  for (const [file, list] of byFile) {
    const used = list.filter(({ name }) => uses.has(name));
    const shown = names([...new Set((used.length > 0 ? used : list).map(({ name }) => name))]);
    if (used.length > 0) {
      findings.add(file, "export_removed", "high", used[0].line, `This removes ${shown}, and ${uses.get(used[0].name)} still imports ${used[0].name}.`, "Update that file, or keep the export.");
      continue;
    }
    const unexported = list.every(({ name }) => nowLocal.has(`${file.path}\n${name}`));
    findings.add(
      file,
      "export_removed",
      asked || unexported ? "low" : "medium",
      list[0].line,
      unexported ? `${shown} can no longer be imported from this file.` : `This removes ${shown}, which other files could import. The diff cannot show who still does.`,
      `Search the whole project for ${list.length === 1 ? list[0].name : "each name"}, strings and config included, then run the type check or the build.`,
    );
  }
}

/* ------------------------------- Files and scope ------------------------------- */

const normalPath = (path: string) => path.trim().replace(/\\/g, "/").replace(/^\.?\//, "").replace(/\/+$/, "").toLowerCase();

/** "src/cart", "src/cart/**", "*.css" and "package.json" against a path. A bare name matches a file or folder at any depth. */
function pathMatches(path: string, pattern: string): boolean {
  const target = normalPath(path);
  const wanted = normalPath(pattern);
  if (wanted === "" || wanted === "**" || wanted === "*" || wanted === ".") return true;
  if (!/[*?]/.test(wanted)) {
    if (target === wanted || target.startsWith(`${wanted}/`)) return true;
    return !wanted.includes("/") && target.split("/").includes(wanted);
  }
  const whole = wanted.includes("/") ? wanted : `**/${wanted}`;
  return globMatches(target.split("/"), whole.split("/")) || globMatches(target.split("/"), [...whole.split("/"), "**"]);
}

function globMatches(path: string[], glob: string[]): boolean {
  // Row by row over the pattern's parts: linear in path times pattern, with no backtracking.
  let reach = new Array<boolean>(path.length + 1).fill(false);
  reach[0] = true;
  for (const part of glob) {
    const next = new Array<boolean>(path.length + 1).fill(false);
    if (part === "**") {
      let open = false;
      for (let index = 0; index <= path.length; index += 1) next[index] = open ||= reach[index];
    } else for (let index = 0; index < path.length; index += 1) if (reach[index] && segmentMatches(path[index], part)) next[index + 1] = true;
    reach = next;
  }
  return reach[path.length];
}

function segmentMatches(text: string, glob: string): boolean {
  let star = -1;
  let mark = 0;
  let at = 0;
  let place = 0;
  while (at < text.length) {
    if (place < glob.length && (glob[place] === "?" || (glob[place] !== "*" && glob[place] === text[at]))) {
      at += 1;
      place += 1;
    } else if (glob[place] === "*") {
      star = place;
      mark = at;
      place += 1;
    } else if (star >= 0) {
      place = star + 1;
      mark += 1;
      at = mark;
    } else return false;
  }
  while (glob[place] === "*") place += 1;
  return place === glob.length;
}

const HANDS_OFF = /\b(?:do not|don'?t|dont|never|without|not to|avoid|leave)\s+(?:ever\s+|please\s+)?(?:touch(?:ing)?|chang(?:e|ing)|edit(?:ing)?|modify(?:ing)?|alter(?:ing)?|break(?:ing)?|alone)?\s*((?:[^\s.,;!?\n]|[.](?=\w)){1,200}(?:[ \t]+(?:[^\s.,;!?\n]|[.](?=\w)){1,200}){0,6})/gi;
const HANDS_OFF_VERB = /\b(?:touch|chang|edit|modify|alter|alone)/i;
const HANDS_OFF_STOP = new Set(
  "the a an any my our your this that these those it its anything everything else other others file files folder code page pages part parts stuff thing things to in on of for at all and or but so please ok okay just with from is are was were be how what way when while touch change changing edit also same existing current currently rest behavior behaviour style project work working works app site unless until i you we need needs want wants have has do does".split(" "),
);

/** Files people name by what they are: "dont touch the css", "leave the tests alone". */
const STYLES = (file: FileFacts) => ["css", "scss", "sass", "less"].includes(file.ext);
const TESTS = (file: FileFacts) => (file.kind === "test" || file.kind === "fixture") && file.status !== "added";
const FILE_GROUPS = new Map<string, (file: FileFacts) => boolean>([
  ["css", STYLES],
  ["stylesheet", STYLES],
  ["stylesheets", STYLES],
  ["test", TESTS],
  ["tests", TESTS],
  ["docs", (file) => file.kind === "docs"],
  ["readme", (file) => file.base.startsWith("readme")],
  ["migrations", (file) => file.migration],
  ["lockfile", (file) => file.kind === "lock"],
  ["dockerfile", (file) => file.base.startsWith("dockerfile")],
]);

/** What the user said to leave alone, read out of the task: paths they named, and plain words that name a folder or file. */
function handsOff(task: string): { paths: string[]; words: string[]; groups: string[] } {
  const paths: string[] = [];
  const words: string[] = [];
  const groups: string[] = [];
  for (const match of task.slice(0, 8_000).matchAll(HANDS_OFF)) {
    if (!HANDS_OFF_VERB.test(match[0])) continue;
    for (const raw of match[1].split(/\s+/).slice(0, 7)) {
      if (/^(?:but|and|just|only|because|unless|until|instead|when|while|if|except|so)$/i.test(raw)) {
        if (raw.toLowerCase() === "and") continue;
        break;
      }
      const token = raw.replace(/^[`"'(]+|[`"'):]+$/g, "");
      if (/\/|\.[A-Za-z]{1,6}$/.test(token) && token.length > 2) paths.push(token);
      else if (FILE_GROUPS.has(token.toLowerCase())) groups.push(token.toLowerCase());
      // "Do not change the button color" is about behaviour. Only "do not touch" and "leave alone" are about files.
      else if (/touch|alone/i.test(match[0]) && token.length >= 4 && /^[A-Za-z-]+$/.test(token) && !HANDS_OFF_STOP.has(token.toLowerCase())) words.push(token.toLowerCase());
    }
  }
  return { paths: paths.slice(0, 50), words: words.slice(0, 50), groups: [...new Set(groups)] };
}

/** The files in "only change styles.css and src/cart": path-like words right after the verb, so "only change it when a.b is set" names none. */
function onlyThese(task: string): string[] {
  const match = /\b(?:only|just)\s+(?:change|edit|touch|modify|update)\b|\b(?:change|edit|touch|modify|update)\s+(?:only|just)\b/i.exec(task.slice(0, 8_000));
  if (!match || /\b(?:not|don'?t|never)\s+$/i.test(task.slice(0, match.index))) return [];
  const paths: string[] = [];
  for (const raw of task.slice(match.index + match[0].length, match.index + match[0].length + 1_000).trim().split(/\s+/).slice(0, 20)) {
    const token = raw.replace(/^[`"'(]+|[`"'),;:.!?]+$/g, "");
    if (/^(?:the|this|these|in|inside|within|file|files|folder|and|or|&)$/i.test(token)) continue;
    if (!/^[\w@.*[\]()-]*(?:\/[\w@.*[\]()-]*)*$/.test(token) || !/\/|\w\.[A-Za-z]{1,6}$/.test(token)) break;
    paths.push(token);
    if (/[.;:!?]$/.test(raw)) break;
  }
  return paths;
}

/** "CartTotal.test.tsx" as "cart", "total", "test", "tsx". */
const wordsIn = (text: string) =>
  text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 3);

const stem = (word: string) => (word.length > 5 && word.endsWith("ing") ? word.slice(0, -3) : word.length > 4 && word.endsWith("ies") ? word.slice(0, -3) : word.length > 4 && word.endsWith("ed") ? word.slice(0, -2) : word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word).replace(/e$/, "");

const TASK_FILLER = new Set(
  "the and for you your with that this from into have has are was were but not can could would should please make sure add fix change update new use using like just need want also all any some when where what which who how why its it's too very really get got let lets put set way file files code page app site thing stuff working work does doing done only then than there here them they our out off now more less still broken bug issue problem better good bad instead user users dont don't touch edit keep one two".split(" ").map(stem),
);

function checkScope({ files, findings, task }: Context, input: { allowed: string[]; forbidden: string[] }): void {
  const said = handsOff(task);
  const only = input.allowed.length > 0 ? [] : onlyThese(task);
  const manifestAllowed = input.allowed.some((pattern) => MANIFEST_FILES.has(baseName(normalPath(pattern))));
  for (const file of files) {
    const paths = file.oldPath !== file.path ? [file.path, file.oldPath] : [file.path];
    const first = file.lines.find((line) => line.sign !== " ") ?? null;
    const listed = input.forbidden.find((pattern) => paths.some((path) => pathMatches(path, pattern)));
    const named = listed ?? said.paths.find((pattern) => paths.some((path) => pathMatches(path, pattern)));
    if (named) {
      findings.add(file, "forbidden_file", "high", first, `The user said not to touch ${maskShapes(named).slice(0, 120)}, and this change does.`, "Undo your edits in this file only and find another way. If the task cannot be done without it, stop and ask the user.");
      continue;
    }
    const segments = file.kind === "docs" || file.kind === "test" ? [] : file.path.toLowerCase().split(/[/._-]/).map(stem);
    const word = said.groups.find((entry) => FILE_GROUPS.get(entry)!(file)) ?? said.words.find((entry) => segments.includes(stem(entry)));
    if (word) findings.add(file, "forbidden_file", "medium", first, `The user asked you to leave "${word}" alone, and this file fits that name.`, "If this is what they meant, undo your edits here. If not, tell them why this file had to change.");
    if (input.allowed.length > 0 && !input.allowed.some((pattern) => pathMatches(file.path, pattern)) && !(file.kind === "lock" && manifestAllowed)) {
      findings.add(file, "outside_allowed", "high", first, "This file is not on the list of files the user said may change.", "Undo the edits here, or ask the user for a yes before you keep them.");
    } else if (only.length > 0 && !only.some((pattern) => pathMatches(file.path, pattern))) {
      findings.add(file, "outside_allowed", "medium", first, `The user said to change only ${maskShapes(names(only, 3)).slice(0, 160)}.`, "Undo the edits here, or ask the user for a yes before you keep them.");
    }
  }
}

function checkUnrelated({ files, findings, task }: Context): void {
  const words = new Set(wordsIn(task).map(stem).filter((word) => word.length >= 3 && !TASK_FILLER.has(word)));
  const pool = files.filter((file) => (file.kind === "code" || file.kind === "config") && !file.binary && !isManifest(file.base) && file.lines.length > 0);
  if (words.size < 2 || pool.length < 2) return;

  const idents = new Map<FileFacts, Set<string>>();
  const linked = new Set<FileFacts>();
  for (const file of pool) {
    const own = new Set<string>();
    let meets = wordsIn(file.path).some((word) => words.has(stem(word)));
    for (const line of file.lines) {
      const changed = line.sign !== " ";
      if (line.text.length > MAX_LINE) continue;
      for (const [name] of line.text.matchAll(/[A-Za-z_$][A-Za-z0-9_$]{3,60}/g)) {
        if (changed && own.size < 5_000 && (name.length >= 6 || /[a-z][A-Z]|_/.test(name))) own.add(name);
        if (changed && !meets && wordsIn(name).some((word) => words.has(stem(word)))) meets = true;
      }
    }
    for (const section of file.sections.slice(0, 50)) if (!meets && wordsIn(section).some((word) => words.has(stem(word)))) meets = true;
    own.add(file.base.replace(/\.[^.]{1,8}$/, ""));
    idents.set(file, own);
    if (meets) linked.add(file);
  }
  if (linked.size === 0) return;

  // A file that shares a rarer name with a linked file is part of the same change.
  const holders = new Map<string, FileFacts[]>();
  for (const [file, own] of idents) for (const name of own) holders.set(name, [...(holders.get(name)?.slice(0, 11) ?? []), file]);
  const queue = [...linked];
  while (queue.length > 0) {
    const file = queue.pop()!;
    for (const name of idents.get(file)!) {
      const group = holders.get(name)!;
      if (group.length > 10) continue;
      for (const other of group) {
        if (linked.has(other)) continue;
        linked.add(other);
        queue.push(other);
      }
    }
  }
  // One finding per file about scope is enough.
  const reported = new Set(findings.list.filter((finding) => finding.kind === "outside_allowed" || finding.kind === "forbidden_file").map((finding) => finding.file));
  const stray = pool.filter((file) => !linked.has(file) && !reported.has(shortPath(file.path)));
  if (stray.length === 0 || stray.length > pool.length / 2) return;
  const others = stray.slice(1).map((file) => shortPath(file.path));
  findings.add(
    stray[0],
    "unrelated_file",
    "low",
    stray[0].lines.find((line) => line.sign !== " ") ?? null,
    `Nothing in this file's change shares a word with the task or a name with the files that do${others.length > 0 ? `. The same goes for ${names(others, 5)}` : ""}.`,
    "If the task needs it, say why when you report. If not, undo it and offer it as a separate change.",
  );
}

const STRAY = /(?:^|\/)(?:\.DS_Store|Thumbs\.db|desktop\.ini|npm-debug\.log[^/]*|core\.\d+)$|\.(?:orig|rej|swp|swo|bak|pyc|tmp)$|~$|(?:^|\/)(?:node_modules|__pycache__|\.idea|\.pytest_cache|\.venv|venv)\/|\.log$/;

function checkFiles({ files, findings, task }: Context): void {
  const bases = new Set(files.filter((file) => file.lines.length > 0).map((file) => file.base));
  const sourceChanged = files.some((file) => (file.kind === "code" || file.kind === "config" || file.kind === "data") && (file.added > 0 || file.removed > 0));
  const talksLock = /\b(?:lock ?file|update|upgrade|bump|audit|dedupe|dependenc\w{1,4}|install)\b/i.test(task);
  const manifestFor = (lock: string): string[] =>
    /^(?:package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?)$/.test(lock) ? ["package.json", "pnpm-workspace.yaml"] : lock === "cargo.lock" ? ["cargo.toml"] : /^(?:poetry|uv|pdm)\.lock$/.test(lock) ? ["pyproject.toml"] : lock === "pipfile.lock" ? ["pipfile"] : lock === "gemfile.lock" ? ["gemfile"] : lock === "composer.lock" ? ["composer.json"] : lock === "go.sum" ? ["go.mod"] : [];

  for (const file of files) {
    if (file.status === "added" && STRAY.test(file.path)) {
      findings.add(file, "stray_file", "medium", null, "This file is left over from a tool or your computer. It is not part of the project.", "Take it out of the change with git rm --cached and add its pattern to .gitignore.");
      continue;
    }
    const first = file.lines.find((line) => line.sign !== " ") ?? null;
    if (file.kind === "lock" && file.status === "modified" && !talksLock) {
      const manifests = manifestFor(file.base);
      if (manifests.length > 0 && !manifests.some((name) => bases.has(name))) {
        findings.add(file, "lock_file", "medium", first, `The lock file changed and ${manifests[0]} did not. Either an install rewrote it by accident or it was edited by hand.`, "Undo it unless the task was to update packages. Never edit it by hand: change the manifest and run the package manager.");
      }
    }
    if (file.kind === "generated" && file.status === "modified" && !file.binary && !sourceChanged) {
      findings.add(file, "generated_file", "medium", first, "This file is written by a tool, and nothing it could be built from changed. The next run of that tool will undo this edit.", "Undo it. Find the generator in the file's header or the package scripts, change its source, and run it.");
    }
  }
}

/* -------------------------------- Dependencies -------------------------------- */

const VERSION = /^(?:[\^~<>=v]{0,2}\d[\w.*+-]{0,60}(?: .{0,60})?|latest|next|\*|x|workspace:.{1,60}|npm:.{1,120}|(?:git|github|https?|file|link|git\+\w{2,6}):.{1,300})$/;
const NOT_A_PACKAGE = new Set("version node npm pnpm yarn bun packageManager name main module types license homepage repository url type lockfileVersion".split(" "));

function packageOf(line: ScannedLine, file: FileFacts, section: string): { name: string; loose: boolean } | null {
  const text = line.text.slice(0, 500);
  if (file.base === "package.json" || file.base === "composer.json") {
    if (section && !/dependenc|require/i.test(section)) return null;
    const match = /^\s*"([^"]{1,214})"\s*:\s*"([^"]{1,300})"\s*,?\s*$/.exec(text);
    if (!match || NOT_A_PACKAGE.has(match[1]) || !VERSION.test(match[2])) return null;
    return { name: match[1], loose: /^(?:latest|next|\*|x|git|github|https?:|file:)/.test(match[2]) };
  }
  if (/^(?:requirements|constraints)[^/]{0,40}\.txt$/.test(file.base)) {
    const match = /^\s*([A-Za-z0-9][\w.-]{0,100})(?:\[[^\]]{0,100}\])?\s*(?:([=<>~!]=?)|$|;|#)/.exec(text);
    return match ? { name: match[1], loose: !match[2] } : null;
  }
  if (file.base === "go.mod") {
    const match = /^\s*(?:require\s+)?([a-z0-9.-]{1,80}\.[a-z]{2,10}\/[^\s]{1,200})\s+v\d/.exec(text);
    return match && !text.includes("// indirect") ? { name: match[1], loose: false } : null;
  }
  if (file.base === "gemfile") {
    const match = /^\s*gem\s+["']([\w.-]{1,100})["']/.exec(text);
    return match ? { name: match[1], loose: false } : null;
  }
  if (file.base === "cargo.toml" || file.base === "pyproject.toml") {
    if (section && !/dependenc/i.test(section)) return null;
    const table = /^\s*([A-Za-z0-9][\w.-]{0,100})\s*=\s*(?:"[\^~<>=]{0,2}\d|"\*"|\{\s*(?:version|git|path|workspace)\b)/.exec(text);
    if (table && section) return { name: table[1], loose: /"\*"|\bgit\b/.test(text) };
    const listed = /^\s*"([A-Za-z0-9][\w.-]{0,100})(?:\[[^\]"]{0,100}\])?\s*(?:[=<>~!]=?[^"]{0,100})?"\s*,?\s*$/.exec(text);
    return listed && section ? { name: listed[1], loose: false } : null;
  }
  return null;
}

function checkDependencies({ files, findings, task }: Context): { added: string[]; bumped: string[] } {
  const every = { added: [] as string[], bumped: [] as string[] };
  const lockChanged = files.some((file) => file.kind === "lock");
  const lowerTask = task.toLowerCase();
  for (const file of files) {
    if (file.kind === "test" || file.kind === "fixture") continue;
    const list = (lines: ScannedLine[], sign: "+" | "-") => {
      const found: { name: string; loose: boolean; line: ScannedLine }[] = [];
      let section = "";
      let hunk = -1;
      for (const line of lines) {
        if (line.hunk !== hunk) {
          hunk = line.hunk;
          section = file.ext === "toml" ? (/^\s*\[([^\]]{1,120})\]/.exec(file.sections[hunk] ?? "")?.[1] ?? "") : (/"(\w{1,60})"\s*:\s*\{/.exec(file.sections[hunk] ?? "")?.[1] ?? "");
        }
        const json = /^\s*"([^"]{1,120})"\s*:\s*\{\s*$/.exec(line.text.slice(0, 300));
        const toml = file.ext === "toml" ? (/^\s*\[{1,2}([^\]]{1,120})\]/.exec(line.text.slice(0, 300)) ?? /^\s*(dependencies|[\w-]{1,60})\s*=\s*\[\s*$/.exec(line.text.slice(0, 300))) : null;
        if (json) section = json[1];
        else if (toml) section = toml[1];
        else if (/^\s*[}\]],?\s*$/.test(line.text)) section = "";
        if (line.sign !== sign) continue;
        const entry = packageOf(line, file, section);
        if (entry) found.push({ ...entry, line });
      }
      return found;
    };
    const fresh = list(file.now, "+");
    if (fresh.length === 0) continue;
    const old = new Set(list(file.before, "-").map(({ name }) => name));
    const added = fresh.filter(({ name }) => !old.has(name));
    every.bumped.push(...fresh.filter(({ name }) => old.has(name)).map(({ name }) => name));
    every.added.push(...added.map(({ name }) => name));
    const unasked = added.filter(({ name, loose }) => loose || !lowerTask.includes(name.toLowerCase().replace(/^@[^/]{1,100}\//, "")));
    if (unasked.length > 0 && file.status !== "added") {
      const loose = unasked.filter((entry) => entry.loose);
      findings.add(
        file,
        "dependency_added",
        loose.length > 0 ? "medium" : "low",
        (loose[0] ?? unasked[0]).line,
        `New ${unasked.length === 1 ? "package" : "packages"} the task did not name: ${names(unasked.map(({ name }) => name), 6)}.${loose.length > 0 ? ` ${loose[0].name} has no fixed version, so the next install can bring different code.` : ""}`,
        `Check on the registry that the name is the real one, that it is still looked after, and what its license is. See if the project already has something that does this.${loose.length > 0 ? " Pin the version." : ""} Then tell the user you added it.`,
      );
    }
    if (added.length + every.bumped.length > 0 && file.base === "package.json" && !lockChanged && file.status !== "added") {
      findings.add(file, "lock_file", "low", (added[0] ?? fresh[0]).line, "The package list changed and no lock file did, so others may install different versions.", "Run the project's install command and include the lock file, unless the project does not keep one in git.");
    }
  }
  return every;
}

/* ------------------------------ Whitespace, size ------------------------------ */

function checkWhitespace({ files, findings }: Context): Set<FileFacts> {
  const only = new Set<FileFacts>();
  for (const file of files) {
    if (file.kind === "lock" || file.kind === "generated" || file.kind === "fixture" || file.status !== "modified") continue;
    let churn = 0;
    let first: DiffLine | null = null;
    let endings = 0;
    let gone: DiffLine[] = [];
    let fresh: DiffLine[] = [];
    const settle = () => {
      const squash = (lines: DiffLine[]) => lines.map((line) => line.text.replace(/\s+/g, "")).join("");
      if (gone.length + fresh.length > 0 && squash(gone) === squash(fresh)) {
        churn += gone.length + fresh.length;
        first ??= fresh[0] ?? gone[0];
        if (gone.length === fresh.length && gone.every((line, index) => line.text === fresh[index].text)) endings += gone.length;
      }
      gone = [];
      fresh = [];
    };
    let previous: DiffLine | null = null;
    for (const line of file.lines) {
      if (line.sign === " " || (previous && previous.hunk !== line.hunk) || (line.sign === "-" && fresh.length > 0)) settle();
      if (line.sign === "-") gone.push(line);
      if (line.sign === "+") fresh.push(line);
      previous = line;
    }
    settle();
    const total = file.added + file.removed;
    if (total > 0 && churn === total) only.add(file);
    if (churn < 10 || (churn < total && churn < total / 4)) continue;
    findings.add(
      file,
      "whitespace_only",
      churn === total ? "medium" : "low",
      first,
      endings * 2 >= churn - 1 && endings > 0
        ? `${churn} of the ${total} changed lines differ only in their line endings.`
        : `${churn} of the ${total} changed lines differ only in spaces or line breaks. They hide the real change from a reviewer.`,
      endings * 2 >= churn - 1 && endings > 0 ? "Save the file with the line endings it had. Then set them for the project in .gitattributes." : "Undo the formatting here, or land it as its own commit. Compare with git diff -w.",
    );
  }
  return only;
}

function checkMissingTests({ files, findings, task }: Context, whitespace: Set<FileFacts>): void {
  if (files.some((file) => (file.kind === "test" || file.kind === "fixture") && (file.added > 0 || file.status === "renamed"))) return;
  if (/\b(?:copy|wording|typo|text|docs?|readme|comment|colou?rs?|style|styling|css)\b/i.test(task)) return;
  let logic = 0;
  let home: FileFacts | null = null;
  let most = 0;
  for (const file of files) {
    if (!isLogic(file.kind) || whitespace.has(file) || file.migration || file.family === "css" || file.family === "markup" || PRINTS_PATH.test(file.path) || /(?:^|\/)[^/]{1,80}\.config\.[a-z]{2,4}$/.test(file.path)) continue;
    const own = file.now.filter((line) => line.sign === "+" && /\b(?:if|return|for|while|switch|await|throw|raise|elif|match|catch|except)\b|=>|\?\?|&&|\|\|/.test(line.code) && !/^\s*(?:import|export\s*\{)/.test(line.code)).length;
    logic += own;
    if (own > most) {
      most = own;
      home = file;
    }
  }
  if (!home || logic < 6) return;
  findings.add(home, "no_test_changed", logic >= 20 ? "medium" : "low", null, `${logic} added lines make decisions or return values, and no test changed with them.`, "Add a test that fails without this change and passes with it. If the project has no tests, say how you checked it.");
}

const topOf = (path: string, depth: number) => path.split("/").slice(0, -1).slice(0, depth).join("/") || "the project root";

/** The name a test and its source share: "src/lib/cart-total.ts" and "tests/cart-total.test.ts" are both "cart-total". */
const subjectOf = (path: string) => baseName(path).toLowerCase().replace(/^test_/, "").replace(/(?:[._-](?:test|spec|cy|e2e))?(?:\.[a-z0-9]{1,6})+$/, "");

function planSplit(files: FileFacts[]): NonNullable<ReviewDiffOutput["split"]> {
  // Two folders deep, or three when most of the change sits in one of those.
  const weight = new Map<string, number>();
  let whole = 0;
  for (const file of files) {
    if (file.kind !== "code" && file.kind !== "config") continue;
    const top = topOf(file.path, 2);
    weight.set(top, (weight.get(top) ?? 0) + file.added + file.removed);
    whole += file.added + file.removed;
  }
  const depth = Math.max(0, ...weight.values()) > whole / 2 ? 3 : 2;
  const parts = new Map<string, { rank: number; files: FileFacts[]; lines: number }>();
  const put = (part: string, rank: number, file: FileFacts) => {
    const entry = parts.get(part) ?? { rank, files: [], lines: 0 };
    entry.files.push(file);
    entry.lines += file.added + file.removed;
    parts.set(part, entry);
  };
  const homes = new Map<string, string>();
  const later: FileFacts[] = [];
  for (const file of files) {
    if (file.kind === "lock" || isManifest(file.base)) put("Packages and lock file", 0, file);
    else if (file.migration || file.ext === "sql" || file.ext === "prisma") put("Database changes", 1, file);
    else if (file.kind === "generated" || file.kind === "data") put("Generated files and data", 5, file);
    else if (file.kind === "docs") put("Docs", 6, file);
    else if (file.kind === "test" || file.kind === "fixture") later.push(file);
    else {
      const part = `Code in ${topOf(file.path, depth)}`;
      homes.set(subjectOf(file.path), part);
      put(part, UI_EXT.has(file.ext) ? 3 : 2, file);
    }
  }
  for (const file of later) {
    const home = homes.get(subjectOf(file.path));
    put(home ?? "Tests that match no changed file by name", home ? parts.get(home)!.rank : 4, file);
  }
  const ordered = [...parts.entries()].map(([part, entry]) => ({ part, ...entry })).sort((a, b) => a.rank - b.rank || b.lines - a.lines);
  // The small parts of the code go together, so the list stays short enough to act on.
  const areas = ordered.filter((part) => part.rank === 2 || part.rank === 3).sort((a, b) => b.lines - a.lines);
  const small = areas.length < 3 ? [] : areas.filter((part, index) => index >= 4 || part.lines < whole / 20);
  const rest = small.length > 1 ? small : [];
  const kept = ordered.filter((part) => !rest.includes(part));
  const list = kept.map(({ part, files: own, lines }) => ({ part, files: own.sort((a, b) => b.added + b.removed - a.added - a.removed), lines }));
  if (rest.length > 0) list.push({ part: `Code in ${rest.length} smaller places`, files: rest.flatMap((part) => part.files), lines: rest.reduce((sum, part) => sum + part.lines, 0) });
  return list.map(({ part, files: own, lines }) => ({ part, files: [...own.slice(0, 5).map((file) => shortPath(file.path)), ...(own.length > 5 ? [`and ${own.length - 5} more`] : [])], lines }));
}

/* ------------------------------ What to run next ------------------------------ */

/** A path as one shell word. Paths come from the diff, so anything unusual is quoted. */
const shell = (path: string) => (/^[\w./@+-]+$/.test(path) && !path.startsWith("-") ? path : `'${(path.startsWith("-") ? `./${path}` : path).replace(/[\u0000-\u001f\u007f]/g, "").replace(/'/g, "'\\''")}'`);

function whatToRun(files: FileFacts[], findings: Draft[], packages: boolean): string[] {
  const live = files.filter((file) => file.status !== "deleted" && !file.binary);
  const run: string[] = [];
  const tests = live.filter((file) => file.kind === "test");
  const code = live.filter((file) => file.kind === "code" || file.kind === "test");
  const list = (group: FileFacts[]) => group.slice(0, 5).map((file) => shell(shortPath(file.path))).join(" ");
  const has = (pattern: RegExp) => tests.some((file) => file.lines.slice(0, 200).some((line) => line.text.length < 300 && pattern.test(line.text)));

  const js = tests.filter((file) => JS_EXT.has(file.ext));
  if (js.length > 0) {
    const e2e = js.filter((file) => /(?:^|\/)e2e\/|\.e2e\./.test(file.path) || file.lines.slice(0, 40).some((line) => line.text.includes("@playwright/test")));
    const unit = js.filter((file) => !e2e.includes(file));
    if (e2e.length > 0) run.push(`npx playwright test ${list(e2e)}`);
    if (unit.length > 0) run.push(has(/from ["']vitest["']/) ? `npx vitest run ${list(unit)}` : has(/@jest\/globals|\bjest\./) ? `npx jest ${list(unit)}` : has(/node:test/) ? `node --test ${list(unit)}` : `The project's test command on ${list(unit)}`);
  }
  const py = tests.filter((file) => file.ext === "py");
  if (py.length > 0) run.push(`python -m pytest ${list(py)}`);
  const go = code.filter((file) => file.ext === "go");
  if (go.length > 0) run.push(`go vet ./... && go test ${[...new Set(go.map((file) => shell(`./${file.path.includes("/") ? file.path.slice(0, file.path.lastIndexOf("/")) : ""}`)))].slice(0, 5).join(" ")}`);
  if (code.some((file) => file.ext === "rs")) run.push("cargo test && cargo clippy");
  const rb = tests.filter((file) => file.ext === "rb");
  if (rb.length > 0) run.push(`bundle exec rspec ${list(rb)}`);
  if (code.some((file) => ["java", "kt"].includes(file.ext))) run.push("The Gradle or Maven test task for the module you changed");
  if (code.some((file) => file.ext === "cs")) run.push("dotnet test");

  if (code.some((file) => TS_EXT.has(file.ext))) run.push("npx tsc --noEmit");
  if (tests.length === 0 && code.some((file) => file.kind === "code" && !["css", "scss", "sql", "prisma"].includes(file.ext) && !file.base.startsWith("dockerfile"))) run.push("The full test suite: no test file is in this diff, so an existing test has to catch a break");
  const removed = findings.find((finding) => finding.kind === "export_removed" && /^This removes [\w$]/.test(finding.why));
  const name = removed && /^This removes ([\w$]{3,120})/.exec(removed.why)?.[1];
  if (name) run.push(`git grep -n -w ${shell(name)}`);
  if (packages) run.push("A clean install from the lock file, then the build");
  if (live.some((file) => file.migration || file.ext === "sql")) run.push("The migration on a copy of the real database, up and then down");
  const shells = live.filter((file) => ["sh", "bash"].includes(file.ext) && file.base.includes("."));
  if (shells.length > 0) run.push(`bash -n ${shell(shortPath(shells[0].path))}`);
  if (live.some((file) => file.base.startsWith("dockerfile"))) run.push("docker build .");
  if (live.some((file) => file.ext === "tf")) run.push("terraform validate && terraform plan, and read every line that destroys or replaces");
  if (live.some((file) => file.ext === "prisma")) run.push("npx prisma validate, then read the SQL of the migration it writes");
  if (live.some(isWorkflow)) run.push("The pipeline on a branch, and read its log: a workflow file cannot be tested by reading it");
  if (live.some((file) => (file.kind === "code" && UI_EXT.has(file.ext)))) run.push("Open the changed screen at 375 and 1440 pixels wide and use it once by hand");
  if (live.some((file) => file.path.endsWith(".snap"))) run.push("Read the snapshot changes line by line: a snapshot update accepts whatever the code does now");
  if (run.length === 0 && live.length > 0) run.push(live.every((file) => file.kind === "docs") ? "Read the changed text once in its rendered form and open every link you added" : "The project's own check or build command");
  return run.slice(0, 7);
}

/* ------------------------------- Commit message ------------------------------- */

const SECTION_NAME = /(?:function\s*\*?|class|def|func(?:\s+\([^)]{0,80}\))?|fn|interface|struct|impl|trait|module)\s+([A-Za-z_$][\w$]{1,60})|(?:const|let|var)\s+([A-Za-z_$][\w$]{1,60})\s*=\s*(?:async\s*)?(?:\(|function\b|\w{1,40}\s*=>)/;

interface Touched {
  added: string[];
  removed: string[];
  changed: string[];
}

/** The functions, types and tests a file's change adds, removes or edits. */
function touchedNames(file: FileFacts): Touched {
  if (file.kind === "test") return { added: testCases(file.now, "+").map(({ name }) => name).filter(Boolean), removed: testCases(file.before, "-").map(({ name }) => name).filter(Boolean), changed: [] };
  // What other files can use comes first: the constants behind it are detail.
  const top = (lines: ScannedLine[], sign: "+" | "-") => {
    const all = lines.filter((line) => line.sign === sign && (!/^\s/.test(line.text) || ["java", "cs", "php", "kt"].includes(file.ext))).flatMap((line) => declaredIn(line, file));
    return new Set([...all.filter(({ exported }) => exported), ...all.filter(({ exported }) => !exported)].map(({ name }) => name));
  };
  const added = top(file.now, "+");
  const removed = top(file.before, "-");
  const changed = new Set([...added].filter((name) => removed.has(name)));
  let inside = "";
  let hunk = -1;
  for (const line of file.lines) {
    if (line.hunk !== hunk) {
      hunk = line.hunk;
      const match = SECTION_NAME.exec(file.sections[hunk] ?? "");
      inside = match ? (match[1] ?? match[2]) : "";
    }
    const own = line.text.length < 500 && !/^(?:\s|\/\/|\/\*|\*|#|--)/.test(line.text) ? SECTION_NAME.exec(line.text) : null;
    if (own) {
      inside = own[1] ?? own[2];
      // Languages declaredIn does not read still name what a line opens.
      if (line.sign === "+" && !removed.has(inside) && !changed.has(inside)) added.add(inside);
      if (line.sign === "-" && !added.has(inside) && !changed.has(inside)) removed.add(inside);
    }
    else if (/^[}\])]/.test(line.text) && line.sign === " ") inside = "";
    else if (line.sign !== " " && line.text.trim() !== "" && inside && !added.has(inside) && !removed.has(inside)) changed.add(inside);
  }
  return { added: [...added].filter((name) => !removed.has(name)), removed: [...removed].filter((name) => !added.has(name)), changed: [...changed] };
}

const fit = (options: string[]) => options.find((option) => option.length <= 72) ?? `${options[options.length - 1].slice(0, 69)}...`;

function commitMessage(files: FileFacts[], task: string, packages: { added: string[]; bumped: string[] }): string {
  const size = (file: FileFacts) => file.added + file.removed;
  const order = { code: 0, config: 1, test: 2, docs: 3, data: 4, fixture: 5, generated: 6, lock: 7 } as const;
  const sorted = [...files].sort((a, b) => order[a.kind] - order[b.kind] || size(b) - size(a));
  const touched = new Map(sorted.slice(0, 40).map((file) => [file, touchedNames(file)]));
  const main = sorted[0];
  const all = (test: (file: FileFacts) => boolean) => files.every(test);
  const at = shortPath(main.path);
  const base = baseName(at);
  const more = files.filter((file) => file.kind === main.kind).length - 1;
  const and = more > 0 ? ` and ${plural(more, "more file")}` : "";
  const fixes = /\b(?:fix|bug|broken|crash|wrong|fails?|failing|not working|doesn'?t work)\b/i.test(task);
  const own = touched.get(main)!;

  let subject: string;
  if (main.status === "renamed" && size(main) === 0) subject = fit([`Rename ${shortPath(main.oldPath)} to ${at}${and}`, `Rename ${baseName(main.oldPath)} to ${base}${and}`]);
  else if (all((file) => file.status === "deleted")) subject = fit([`Remove ${at}${and}`, `Remove ${base}${and}`]);
  else if (all((file) => file.kind === "lock" || isManifest(file.base)) && packages.added.length + packages.bumped.length > 0) {
    subject = packages.added.length > 0 ? fit([`Add ${names(packages.added, 3)}`, `Add ${plural(packages.added.length, "package")}`]) : fit([`Update ${names(packages.bumped, 3)}`, `Update ${plural(packages.bumped.length, "package")}`]);
  } else if (main.kind === "test") subject = own.added.length > 0 ? fit([`Test ${own.added[0]}`, `Add ${plural(own.added.length, "test")} to ${base}`]) : fit([`Update ${at}`, `Update ${base}`]);
  else if (main.kind === "docs") subject = fit([`${main.status === "added" ? "Add" : "Update"} ${at}${and}`, `${main.status === "added" ? "Add" : "Update"} ${base}${and}`]);
  else {
    const place = (verb: string, list: string[], joint: string) => [`${verb} ${names(list, 2)} ${joint} ${at}${and}`, `${verb} ${names(list, 2)} ${joint} ${base}${and}`, `${verb} ${list[0]} ${joint} ${base}`, `${verb} ${base}${and}`];
    if (main.status === "added") subject = fit(own.added.length > 0 ? place("Add", own.added, "in") : [`Add ${at}${and}`, `Add ${base}${and}`]);
    else if (fixes && own.changed.length > 0) subject = fit(place("Fix", own.changed, "in"));
    else if (own.added.length > 0) subject = fit(place("Add", own.added, "to"));
    else if (own.changed.length > 0) subject = fit(place("Change", own.changed, "in"));
    else if (own.removed.length > 0) subject = fit(place("Remove", own.removed, "from"));
    else subject = fit([`${fixes ? "Fix" : "Update"} ${at}${and}`, `${fixes ? "Fix" : "Update"} ${base}${and}`]);
  }

  const body: string[] = [];
  for (const file of sorted) {
    if (body.length >= 8) break;
    if (file.kind === "lock" || file.kind === "generated") continue;
    const { added, removed, changed } = touched.get(file) ?? { added: [], removed: [], changed: [] };
    const say = file.kind === "test" ? (list: string[]) => (list.length === 1 ? `the test "${list[0].slice(0, 70)}"` : `${list.length} tests, first "${list[0].slice(0, 70)}"`) : (list: string[]) => names(list, 3);
    const parts = [added.length > 0 && `add ${say(added)}`, changed.length > 0 && `change ${say(changed)}`, removed.length > 0 && `remove ${say(removed)}`].filter(Boolean);
    const state = file.status === "added" ? "new file" : file.status === "deleted" ? "deleted" : file.status === "renamed" ? `renamed from ${shortPath(file.oldPath)}` : file.status === "copied" ? `copied from ${shortPath(file.oldPath)}` : "";
    const detail = file.status === "deleted" ? "deleted" : [state, ...parts].filter(Boolean).join(", ") || (file.binary ? "binary file changed" : file.modeOnly && size(file) === 0 ? "file mode changed" : `${plural(file.added, "line")} added, ${file.removed} removed`);
    body.push(`- ${shortPath(file.path)}: ${detail}`);
  }
  const left = files.length - body.length;
  if (files.length === 1 && (body.length === 0 || /: \d{1,9} lines? added,|: deleted$/.test(body[0]) || body[0].split(", ").length < 3)) return subject;
  if (left > 0) body.push(`- ${plural(left, "other file")}`);
  return [subject, "", ...body].join("\n");
}

/* ----------------------------------- Reply ----------------------------------- */

const RANK: Record<Severity, number> = { high: 0, medium: 1, low: 2 };
/** Within one severity, what can hurt most first. */
const KIND_ORDER: ReviewDiffKind[] = ["secret", "data_loss", "conflict_marker", "forbidden_file", "outside_allowed", "tls_off", "permission_widened", "unsafe_input", "placeholder", "test_removed", "test_skipped", "test_weakened", "export_removed", "check_disabled", "error_swallowed"];
const kindRank = (kind: ReviewDiffKind) => (KIND_ORDER.includes(kind) ? KIND_ORDER.indexOf(kind) : KIND_ORDER.length);

function unreadable(diff: string): ReviewDiffOutput {
  const empty = diff.trim() === "";
  return {
    verdict: "unreadable",
    summary: empty ? "The diff is empty, so nothing was reviewed." : "No diff was found in this text, so nothing was reviewed.",
    findings: [],
    hidden: 0,
    changed: { files: 0, added: 0, removed: 0, code_files: 0, test_files: 0 },
    run: [],
    commit_message: "",
    notes: [],
    next: empty
      ? "Run git status --short. If your change is already committed, send git show HEAD. If it is in new files, git diff leaves them out until they are added: send git diff --staged after adding them, or git diff --no-index /dev/null FILE for each."
      : "Send the full output of git diff HEAD, from the first line that starts with diff --git. A list of file names or git diff --stat is not enough: the review reads the + and - lines.",
  };
}

/** Swap every secret that was found for a mask, in every string of the reply. */
function maskAll<T>(value: T, secrets: string[]): T {
  if (typeof value === "string") {
    let text: string = value;
    for (const secret of secrets) if (text.includes(secret)) text = text.split(secret).join(MASK);
    return text as T;
  }
  if (Array.isArray(value)) return value.map((entry) => maskAll(entry, secrets)) as T;
  // The fixed words of the reply are not text from the diff.
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, key === "severity" || key === "kind" || key === "verdict" ? entry : maskAll(entry, secrets)])) as T;
  return value;
}

export function reviewDiff(input: ReviewDiffInput): ReviewDiffOutput {
  const { files: changes, cutOff, unnumbered } = parseDiff(input.diff);
  if (changes.length === 0) return unreadable(input.diff);

  const files: FileFacts[] = changes.map((change) => {
    const extension = extensionOf(change.path);
    const kind = kindOf(change, extension);
    const family = familyOf(extension);
    const reads = kind === "code" || kind === "test" || kind === "config";
    return {
      ...change,
      kind,
      ext: extension,
      base: baseName(change.path).toLowerCase(),
      family,
      migration: MIGRATION_PATH.test(change.path) && !DOC_EXT.has(extension),
      now: reads ? scanSide(change, extension, family, "-") : [],
      before: reads ? scanSide(change, extension, family, "+") : [],
    };
  });

  const task = input.task;
  const findings = new Findings();
  const removedText = new Set<string>();
  const addedText = new Set<string>();
  for (const file of files) for (const line of file.lines) if (line.sign !== " " && line.text.length <= MAX_LINE) (line.sign === "-" ? removedText : addedText).add(strips(line.text));
  const context: Context = { files, findings, removedText, addedText, task };

  const secrets = new Set<string>();
  for (const { value } of secretsIn(task, true)) if (value) secrets.add(value);
  checkSecrets(context, secrets);
  checkMarkers(context);
  checkScope(context, { allowed: input.allowed_files ?? [], forbidden: input.forbidden_files ?? [] });
  checkLines(context);
  checkHandlers(context);
  checkGuards(context);
  checkTests(context);
  checkDatabase(context);
  checkExports(context);
  const packages = checkDependencies(context);
  checkFiles(context);
  const whitespace = checkWhitespace(context);
  checkMissingTests(context, whitespace);
  checkUnrelated(context);

  const real = files.filter((file) => file.kind === "code" || file.kind === "config" || file.kind === "test");
  const lines = real.reduce((sum, file) => sum + file.added + file.removed, 0);
  const codeLines = real.filter((file) => file.kind !== "test").reduce((sum, file) => sum + file.added + file.removed, 0);
  let split: ReviewDiffOutput["split"];
  if (codeLines > LARGE_LINES || real.filter((file) => file.kind !== "test").length > 30) {
    const parts = planSplit(files);
    if (parts.length > 1) {
      split = parts;
      const biggest = real.filter((file) => file.kind !== "test").sort((a, b) => b.added + b.removed - a.added - a.removed)[0];
      findings.add(biggest, "large_change", codeLines > HUGE_LINES ? "medium" : "low", null, `${lines} lines of code and tests changed in ${plural(real.length, "file")}. That is more than a person can check in one sitting. This is the biggest file.`, "Land it in the parts listed under split, in that order, each with its own tests passing. If the user wants one change, tell them which part to read first.");
    }
  }

  const sorted = findings.list
    .map((finding, index) => ({ finding, index }))
    .sort((a, b) => RANK[a.finding.severity] - RANK[b.finding.severity] || kindRank(a.finding.kind) - kindRank(b.finding.kind) || a.index - b.index)
    .map(({ finding }) => finding);
  const counts = { high: 0, medium: 0, low: 0 };
  for (const { severity } of sorted) counts[severity] += 1;

  const binary = files.filter((file) => file.binary);
  const modules = files.filter((file) => file.lines.some((line) => line.sign === "+" && line.text.startsWith("Subproject commit ")));
  const added = files.reduce((sum, file) => sum + file.added, 0);
  const removed = files.reduce((sum, file) => sum + file.removed, 0);
  const notes = [
    cutOff && "The diff looks cut off: a block has fewer lines than its header says. Send the rest, or this review has missed part of the change.",
    unnumbered && "Some blocks have no line numbers, so their findings give the line text only.",
    binary.length > 0 && `Binary files cannot be read here, open them yourself: ${names(binary.map((file) => shortPath(file.path)), 5)}.`,
    modules.length > 0 && `Only the commit pointer of ${names(modules.map((file) => shortPath(file.path)), 3)} changed. What is inside it was not reviewed.`,
    files.some((file) => file.lines.some((line) => line.sign === "+" && line.text.length > MAX_LINE)) && `Lines longer than ${MAX_LINE} characters were checked for secrets only.`,
  ].filter((note): note is string => typeof note === "string");

  const verdict = counts.high > 0 ? "fix_first" : counts.medium > 0 ? "fix_or_explain" : "ready";
  const totals = [counts.high > 0 && `${counts.high} high`, counts.medium > 0 && `${counts.medium} medium`, counts.low > 0 && `${counts.low} low`].filter(Boolean).join(", ");
  const size = `${plural(files.length, "file")}, ${added} added and ${removed} removed`;
  const output: ReviewDiffOutput = {
    verdict,
    summary: sorted.length === 0 ? `Nothing found in ${size}. This reads the diff only: it does not prove the code works.` : `${totals} in ${size}.`,
    findings: sorted.slice(0, MAX_FINDINGS).map(({ severity, kind, file, line, also_lines, code, why, fix }) => ({ severity, kind, file, line, ...(also_lines ? { also_lines } : {}), code, why, fix })),
    hidden: Math.max(0, sorted.length - MAX_FINDINGS),
    changed: { files: files.length, added, removed, code_files: files.filter((file) => file.kind === "code").length, test_files: files.filter((file) => file.kind === "test").length },
    ...(split ? { split } : {}),
    run: whatToRun(files, sorted, packages.added.length + packages.bumped.length > 0),
    commit_message: maskShapes(commitMessage(files, task, packages)),
    notes,
    next:
      verdict === "fix_first"
        ? `Fix the ${plural(counts.high, "high finding")} now, then call review_diff again on the new diff. Do not tell the user it is done before that.`
        : verdict === "fix_or_explain"
          ? `Fix the ${plural(counts.medium, "medium finding")}, or tell the user why each one stays. Then do the run list and report what it printed.`
          : "Do the run list and report what it printed. Then say it is done, with the commit message plus one line on why.",
  };

  for (const file of files) for (const path of [file.path, file.oldPath]) for (const { value } of secretsIn(path, false)) if (value) secrets.add(value);
  // A password of a few letters is masked where it is quoted. Masked everywhere, it would garble plain words.
  const known = [...secrets].filter((secret) => secret.length >= 6).sort((a, b) => b.length - a.length);
  const masked = maskAll(output, known);
  // Quoting makes JSON longer than the text, so the size is measured on the reply as it is sent.
  while (JSON.stringify(masked).length > REPLY_LIMIT && masked.findings.length > 1) {
    masked.findings.pop();
    masked.hidden += 1;
  }
  return masked;
}
