import { completionsFor, readmeFor, starterFor, type CliSpec } from "./cli-extras";
import { DesignCliInput, type DesignCliOutput } from "./schemas-cli";

/**
 * design_cli: a spec for a command-line tool, terminal app or prompt wizard,
 * the terminal counterpart of design_page. Deterministic: the same input gives
 * the same spec. With `extras` it also hands over a runnable starter file (node, go, rust,
 * python), shell completions and a README Usage section, all built from the
 * same grammar; the agent fills in the commands and can send what its CLI
 * printed back in `output_sample` to be graded.
 */

const WIDTH = 80;
const ARTICLES = new Set(["a", "an", "the", "my", "all", "your", "new", "to", "of", "for"]);

type Parsed = ReturnType<typeof DesignCliInput.parse>;

interface Command {
  verb: string;
  object: string;
  from: string;
}

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((word) => word && !ARTICLES.has(word))
    .join("-");
}

const PARTICLES = new Set(["back", "in", "out", "up", "down", "off", "over"]);
/** Verbs that only read: `list deploys` reads better as `name deploys`. */
const READ_VERBS = new Set(["list", "show", "get", "view", "see", "display"]);

function singular(word: string): string {
  return word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word;
}

function parseCommands(input: Parsed): Command[] {
  const given = input.commands?.length
    ? input.commands
    : input.kind === "tui"
      ? ["open the dashboard"]
      : ["init a project", "run the job", "show status"];
  const out: Command[] = [];
  for (const line of given) {
    const words = slug(line).split("-").filter(Boolean);
    if (!words.length) continue;
    // "roll back", "log in", "set up": one verb, written as one word (rollback, login, setup).
    const phrasal = words.length > 1 && PARTICLES.has(words[1]!);
    const verb = phrasal ? words[0]! + words[1]! : words[0]!;
    const object = words.slice(phrasal ? 2 : 1, phrasal ? 4 : 3).join("-");
    out.push({ verb, object, from: line });
  }
  return out;
}

/** gh-style `noun verb` once several nouns each take several verbs; git-style flat verbs below that. */
function chooseGrammar(commands: Command[]): { nounFirst: boolean; why: string } {
  const verbsByNoun = new Map<string, Set<string>>();
  for (const c of commands) {
    if (!c.object) continue;
    const noun = singular(c.object);
    verbsByNoun.set(noun, (verbsByNoun.get(noun) ?? new Set()).add(c.verb));
  }
  const groups = [...verbsByNoun].filter(([, verbs]) => verbs.size >= 2);
  if (groups.length >= 2) {
    return {
      nounFirst: true,
      why: `${groups.map(([noun]) => noun).join(" and ")} each take several verbs: group commands by noun (like \`gh pr create\`) so \`--help\` on a noun lists what it can do.`,
    };
  }
  return {
    nounFirst: false,
    why: `${commands.length} command${commands.length === 1 ? "" : "s"} with few shared nouns: a flat list (like \`git push\`, \`git log\`) is shorter to type and fits on one help screen.`,
  };
}

function usagesFor(name: string, commands: Command[], nounFirst: boolean): string[] {
  const first = commands.map((c) => {
    if (nounFirst && c.object) return `${name} ${singular(c.object)} ${c.verb}`;
    if (!nounFirst && c.object && READ_VERBS.has(c.verb)) return `${name} ${c.object}`;
    return `${name} ${c.verb}`;
  });
  // Two commands that collapse to the same word keep their object to stay distinct.
  return first.map((usage, i) =>
    first.indexOf(usage) !== first.lastIndexOf(usage) && commands[i]!.object ? `${name} ${commands[i]!.verb} ${commands[i]!.object}` : usage,
  );
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function accentFor(vibe: string | undefined): { role: string; ansi: string; hex: string } {
  const v = (vibe ?? "").toLowerCase();
  if (/play|fun|bold|loud|warm/.test(v)) return { role: "accent", ansi: "35 (magenta)", hex: "#C678DD" };
  if (/calm|quiet|minimal|precise|clean/.test(v)) return { role: "accent", ansi: "36 (cyan)", hex: "#56B6C2" };
  return { role: "accent", ansi: "34 (blue)", hex: "#61AFEF" };
}

const GLYPHS = [
  { name: "success", unicode: "✓", ascii: "ok" },
  { name: "error", unicode: "✗", ascii: "x" },
  { name: "warning", unicode: "!", ascii: "!" },
  { name: "info", unicode: "›", ascii: ">" },
  { name: "pending", unicode: "○", ascii: "-" },
  { name: "bullet", unicode: "•", ascii: "*" },
  { name: "arrow", unicode: "→", ascii: "->" },
];

const LIBRARIES: Record<Parsed["language"], Record<"args" | "prompt" | "tui" | "color", { pick: string; url: string; why: string }>> = {
  node: {
    args: { pick: "commander", url: "https://github.com/tj/commander.js", why: "Subcommands, generated help and typed options with no build step" },
    prompt: { pick: "@clack/prompts", url: "https://github.com/bombshell-dev/clack", why: "Prompts, spinners and cancel handling that look finished out of the box" },
    tui: { pick: "ink", url: "https://github.com/vadimdemedes/ink", why: "React components rendered to the terminal, with layout and input hooks" },
    color: { pick: "picocolors", url: "https://github.com/alexeyraspopov/picocolors", why: "Tiny, and honours NO_COLOR and FORCE_COLOR" },
  },
  python: {
    args: { pick: "typer", url: "https://github.com/fastapi/typer", why: "Commands and flags from type hints, help generated" },
    prompt: { pick: "questionary", url: "https://github.com/tmbo/questionary", why: "Select, confirm and text prompts with validation" },
    tui: { pick: "textual", url: "https://github.com/Textualize/textual", why: "Full-screen apps with widgets, CSS layout and mouse support" },
    color: { pick: "rich", url: "https://github.com/Textualize/rich", why: "Colour, tables, progress bars; turns itself off when piped" },
  },
  go: {
    args: { pick: "cobra", url: "https://github.com/spf13/cobra", why: "The noun/verb command tree gh and kubectl use, with completions" },
    prompt: { pick: "huh", url: "https://github.com/charmbracelet/huh", why: "Forms and prompts that run standalone or inside Bubble Tea" },
    tui: { pick: "bubbletea", url: "https://github.com/charmbracelet/bubbletea", why: "Elm-style model/update/view for full-screen apps" },
    color: { pick: "lipgloss", url: "https://github.com/charmbracelet/lipgloss", why: "Styles and layout that adapt to the terminal's colour profile" },
  },
  rust: {
    args: { pick: "clap", url: "https://github.com/clap-rs/clap", why: "Derive-based commands, help and shell completions" },
    prompt: { pick: "inquire", url: "https://github.com/mikaelmello/inquire", why: "Select, confirm and text prompts with validation" },
    tui: { pick: "ratatui", url: "https://github.com/ratatui/ratatui", why: "Immediate-mode widgets and layout for full-screen apps" },
    color: { pick: "owo-colors", url: "https://github.com/owo-colors/owo-colors", why: "Zero-allocation colour with NO_COLOR support via its feature flag" },
  },
};

const GATES: DesignCliOutput["gates"] = [
  { id: "help", rule: "`--help` and `-h` print usage, commands, flags and at least one example, then exit 0", check: "run `<name> --help; echo $?`" },
  { id: "version", rule: "`--version` prints the version alone on one line", check: "run `<name> --version`" },
  { id: "width", rule: "No line of help, errors or normal output passes 80 columns", check: "pipe output through `awk 'length > 80'`: nothing prints" },
  { id: "no_color", rule: "No colour codes when NO_COLOR is set, when stdout is not a terminal, or with --no-color", check: "`NO_COLOR=1 <name> --help | cat -v` shows no ^[[ sequences" },
  { id: "streams", rule: "Results go to stdout; progress, warnings and errors go to stderr", check: "`<name> <cmd> 2>/dev/null` shows only the result" },
  { id: "json", rule: "Commands that print data take --json and then print only valid JSON", check: "`<name> <cmd> --json | jq .` succeeds" },
  { id: "errors", rule: "Every error says what failed, why, and the exact command or step that fixes it; no stack trace without --debug", check: "trigger a known failure and read it" },
  { id: "exit_codes", rule: "0 on success, 1 on failure, 2 on bad usage, 130 on Ctrl-C", check: "`echo $?` after each case" },
  { id: "non_interactive", rule: "With no terminal (CI, pipes) it never waits on a prompt: it uses flags or fails with the flag to pass", check: "`<name> <cmd> < /dev/null` does not hang" },
  { id: "destructive", rule: "Anything that deletes or spends asks first, and --yes skips the question; --dry-run shows what would happen", check: "run the destructive command without --yes in a terminal" },
  { id: "speed", rule: "`--help` returns in under 200 ms; anything over 1 s shows progress on stderr", check: "`time <name> --help`" },
  { id: "ctrl_c", rule: "Ctrl-C stops cleanly, restores the cursor and the screen, and exits 130", check: "press Ctrl-C mid-run and check the terminal still echoes" },
];

function pad(text: string, width: number): string {
  return text.length >= width ? `${text} ` : text + " ".repeat(width - text.length);
}

function wrap(text: string, width: number, indent = ""): string[] {
  const lines: string[] = [];
  let line = indent;
  for (const word of text.split(/\s+/)) {
    if (line.trim() && line.length + word.length + 1 > width) {
      lines.push(line.trimEnd());
      line = indent;
    }
    line += (line.trim() ? " " : "") + word;
  }
  if (line.trim()) lines.push(line.trimEnd());
  return lines;
}

function helpScreen(input: Parsed, grammar: DesignCliOutput["grammar"]): string {
  const name = input.name;
  const col = Math.min(28, Math.max(...grammar.commands.map((c) => c.usage.length - name.length), 12) + 3);
  const lines = [
    ...wrap(capital(input.purpose.replace(/\.$/, "")) + ".", WIDTH),
    "",
    "Usage:",
    `  ${name} <command> [flags]`,
    "",
    "Commands:",
    ...grammar.commands.map((c) => `  ${pad(c.usage.slice(name.length + 1), col)}${c.summary}`.slice(0, WIDTH)),
    "",
    "Flags:",
    ...grammar.global_flags.slice(0, 6).map((f) => `  ${pad(f.flag, col)}${f.does}`.slice(0, WIDTH)),
    "",
    "Examples:",
    `  ${grammar.commands[0]?.usage ?? `${name} --help`}`,
    ...(grammar.commands[1] ? [`  ${grammar.commands[1].usage} --json`] : []),
    "",
    `Run '${name} <command> --help' for details on one command.`,
  ];
  return lines.join("\n");
}

function previews(input: Parsed, grammar: DesignCliOutput["grammar"], parsed: Command[]): DesignCliOutput["previews"] {
  const name = input.name;
  const at = Math.max(0, parsed.findIndex((c) => !/^(init|setup|new|create)$/.test(c.verb)));
  const first = parsed[at];
  const action = grammar.commands[at]?.usage ?? `${name} run`;
  const list: DesignCliOutput["previews"] = [
    { title: "Help", when: `${name} --help`, text: helpScreen(input, grammar) },
    {
      title: "Success",
      when: action,
      text: [`✓ Done in 1.2s`, ``, `  → Next: ${grammar.commands[1]?.usage ?? `${name} --help`}`].join("\n"),
    },
    {
      title: "Error",
      when: `${action} (when it fails)`,
      text: [
        `✗ Could not ${first?.verb ?? "run"}${first?.object ? ` the ${first.object.replace(/-/g, " ")}` : ""}: no config found in this folder.`,
        ``,
        `  Why: ${name} looks for ${name}.config.json in the current folder.`,
        `  Fix: run '${name} init' here, or pass --config <path>.`,
      ].join("\n"),
    },
    {
      title: "Progress",
      when: "work over 1 second (stderr only)",
      text: ["⠋ Uploading 3 of 12 files", "", "✓ Built   0.8s", "✓ Tested  2.1s", "○ Deploy  waiting"].join("\n"),
    },
    {
      title: "Table",
      when: `listing data (and --json for scripts)`,
      text: ["NAME        STATUS    UPDATED", "api         ✓ live    2 min ago", "worker      ! slow    1 hour ago", "web         ✗ failed  3 hours ago"].join("\n"),
    },
  ];
  if (input.kind === "prompt" || input.audience === "new") {
    list.push({
      title: "Prompt",
      when: "asking a question (only when stdin is a terminal)",
      text: [
        `◆ Project name`,
        `│ my-app`,
        `│`,
        `◆ Pick a template  (↑/↓ to move, enter to pick)`,
        `│ ● Starter`,
        `│ ○ Blank`,
        `└ Or skip the questions: ${name} init my-app --template starter`,
      ].join("\n"),
    });
  }
  if (input.kind === "tui") {
    list.push({
      title: "Screen",
      when: `${name} (full screen)`,
      text: [
        `┌ ${name} ─────────────────────────────────────────────────── ? help ┐`,
        `│ › api        live      │ api                                       │`,
        `│   worker     slow      │ Status   live                             │`,
        `│   web        failed    │ Updated  2 min ago                        │`,
        `│                        │                                           │`,
        `└ ↑↓ move · enter open · / filter · q quit ──────────────────────────┘`,
      ].join("\n"),
    });
  }
  return list;
}

function review(sample: string): NonNullable<DesignCliOutput["review"]> {
  const plain = sample.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "");
  const lines = plain.split("\n");
  const results: NonNullable<DesignCliOutput["review"]>["results"] = [];
  const add = (id: string, pass: boolean, detail: string, fix: string) => results.push({ id, pass, detail, fix: pass ? null : fix });

  const wide = lines.map((line, i) => ({ n: i + 1, len: [...line].length })).filter((l) => l.len > WIDTH);
  add(
    "width",
    wide.length === 0,
    wide.length ? `${wide.length} line(s) over ${WIDTH} columns, e.g. line ${wide[0]!.n} (${wide[0]!.len})` : `Every line fits in ${WIDTH} columns`,
    `Wrap help and messages at ${WIDTH} columns; truncate table cells with … instead of letting rows wrap`,
  );

  const looksLikeHelp = /\busage\b|--help|^commands:/im.test(plain);
  if (looksLikeHelp) {
    add("help_usage", /^\s*usage:?/im.test(plain), "Help needs a Usage line", "Start help with 'Usage:' and the command shape, e.g. `name <command> [flags]`");
    add("help_examples", /^\s*examples?:?/im.test(plain), "Help needs an Examples section", "End help with 2–3 real commands people can copy");
  }

  // A line that opens as an error, not a status cell like "web  ✗ failed" in a table.
  const errorLine = lines.find((line) => /^\s*(✗|×|x |error\b|fatal\b|failed\b|could not|cannot|can't)/i.test(line));
  if (errorLine) {
    const hasFix = /\b(fix|try|run|hint|to solve|pass --|use --)\b|→/i.test(plain);
    add(
      "error_fix",
      hasFix,
      hasFix ? "The error says how to fix it" : `"${errorLine.trim().slice(0, 60)}" says what failed but not how to fix it`,
      "Add a line with the exact command or step that fixes it, e.g. `Fix: run 'name init' here`",
    );
  }

  const trace = /^\s+at .+\(.+:\d+:\d+\)$|Traceback \(most recent call last\)|^goroutine \d+ \[|panicked at/m.test(plain);
  add("no_stack_trace", !trace, trace ? "A stack trace reaches the user" : "No stack trace", "Catch the error, print the one-line cause and fix, and show the trace only with --debug");

  const tabs = lines.filter((line) => line.includes("\t")).length;
  add("no_tabs", tabs === 0, tabs ? `${tabs} line(s) aligned with tabs` : "Aligned with spaces", "Align columns with spaces: tab stops differ between terminals");

  const trailing = lines.filter((line) => / +$/.test(line)).length;
  add("no_trailing_space", trailing === 0, trailing ? `${trailing} line(s) end in spaces` : "No trailing spaces", "Trim trailing spaces; they show up as junk when output is copied or diffed");

  const shouting = lines.filter((line) => {
    const words = line.trim().split(/\s+/).filter((w) => /[A-Z]{2,}/.test(w) && w === w.toUpperCase());
    return words.length >= 4;
  }).length;
  add("no_shouting", shouting === 0, shouting ? `${shouting} line(s) in capitals` : "No lines in capitals", "Write messages in sentence case; use colour or a glyph for emphasis, not capitals");

  return { passes: results.every((r) => r.pass), results };
}

export function designCli(raw: DesignCliInput): DesignCliOutput {
  const input = DesignCliInput.parse(raw);
  const commands = parseCommands(input);
  const { nounFirst, why } = chooseGrammar(commands);
  const usages = usagesFor(input.name, commands, nounFirst);
  const ops = input.audience === "ops";
  const newcomer = input.audience === "new";

  const global_flags = [
    { flag: "-h, --help", does: "Show help for any command" },
    { flag: "--version", does: "Print the version" },
    { flag: "--json", does: "Print machine-readable JSON only" },
    { flag: "-q, --quiet", does: "Print only results and errors" },
    { flag: "--no-color", does: "Turn colour off (NO_COLOR works too)" },
    { flag: "-y, --yes", does: "Skip confirmations (for scripts and CI)" },
    { flag: "--dry-run", does: "Show what would change, change nothing" },
    { flag: "--debug", does: "Show stack traces and timings" },
  ];
  if (ops) global_flags.unshift(global_flags.splice(2, 1)[0]!);

  const grammar: DesignCliOutput["grammar"] = {
    pattern: nounFirst ? `${input.name} <noun> <verb> [args] [flags]` : `${input.name} <command> [args] [flags]`,
    why,
    commands: commands.map((c, i) => ({
      usage: usages[i]!,
      summary: capital(c.from.replace(/\.$/, "")).slice(0, 44),
      from: c.from,
    })),
    global_flags,
    exit_codes: [
      { code: 0, means: "Success" },
      { code: 1, means: "The command ran and failed" },
      { code: 2, means: "Bad usage: unknown command, flag or argument" },
      { code: 130, means: "Stopped with Ctrl-C" },
    ],
  };

  const accent = accentFor(input.vibe);
  const color: DesignCliOutput["color"] = {
    roles: [
      { role: "success", ansi: "32 (green)", hex: "#98C379", use: "The ✓ glyph and the word that says it worked; never whole paragraphs" },
      { role: "error", ansi: "31 (red)", hex: "#E06C75", use: "The ✗ glyph and the first line of an error; the fix line stays default" },
      { role: "warning", ansi: "33 (yellow)", hex: "#E5C07B", use: "Things that worked but need attention" },
      { ...accent, use: "Command names, links and the one thing to look at" },
      { role: "dim", ansi: "2 (dim) or 90 (bright black)", hex: "#7F848E", use: "Timings, paths, hints and secondary columns" },
      { role: "bold", ansi: "1 (bold)", hex: "", use: "Headings in help and the key value in a result" },
    ],
    rules: [
      "Use the 16 ANSI colours, not fixed hex, so the user's theme decides the shade; hex is for truecolor-only extras.",
      "Colour is never the only signal: every coloured state also has a glyph or a word (✓ live, ✗ failed).",
      "Turn colour off when NO_COLOR is set, when stdout is not a TTY, or with --no-color; turn it on with FORCE_COLOR.",
      "At most two accent uses per screen; default-colour text is the norm.",
      "Never set a background colour or assume a dark terminal.",
    ],
  };

  const voice = [
    "Sentence case, present tense, no exclamation marks.",
    "Say what happened, then what to do next: '✓ Deployed api → https://… ' then 'Next: …'.",
    "Errors: what failed, why, and the fix, each on its own line. Never blame the user.",
    newcomer
      ? "Explain the first run: one short line on what each step does, and print the next command to type."
      : ops
        ? "Terse: one line per result, no tips, no spinners in CI."
        : "Tips only on the first run or after an error, never on every run.",
    "Name things the way the user does: the same noun in help, output, errors and docs.",
  ];

  const layout = [
    `Wrap everything at ${WIDTH} columns; read the terminal width and narrow tables before you wrap rows.`,
    "Indent detail lines by 2 spaces under the line they belong to.",
    "One blank line between blocks; never two.",
    "Tables: left-align text, right-align numbers, capital headers, two spaces between columns, … for cut cells.",
    "Spinners and progress go to stderr and only when stderr is a TTY; replace each spinner with a ✓ or ✗ line when it ends.",
    input.kind === "tui"
      ? "Full screen: a header with the app name and '? help', a footer with the keys for this view, and q or Esc to go back. Restore the screen on exit."
      : "Print results as they come; never clear the screen in a cli or prompt tool.",
  ];

  const lib = LIBRARIES[input.language];
  const libraries = [
    { need: "Commands and flags", ...lib.args },
    { need: "Colour", ...lib.color },
    ...(input.kind === "prompt" || newcomer ? [{ need: "Prompts", ...lib.prompt }] : []),
    ...(input.kind === "tui" ? [{ need: "Full-screen app", ...lib.tui }] : []),
  ];

  const spec: CliSpec = {
    name: input.name,
    purpose: input.purpose,
    help: helpScreen(input, grammar),
    commands: grammar.commands.map((c) => ({ path: c.usage.split(" ").slice(1), summary: c.summary })),
    flags: global_flags,
    exitCodes: grammar.exit_codes,
  };
  const extras = new Set(input.extras);

  return {
    name: input.name,
    kind: input.kind,
    grammar,
    color,
    glyphs: GLYPHS,
    spinner: { frames: ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"], interval_ms: 80, ascii_frames: ["-", "\\", "|", "/"] },
    voice,
    layout,
    previews: previews(input, grammar, commands),
    libraries,
    gates: GATES.map((g) => ({ ...g, check: g.check.replace(/<name>/g, input.name) })),
    review: input.output_sample ? review(input.output_sample) : null,
    ...(extras.has("starter") ? { starter: starterFor(spec, input.language) } : {}),
    ...(extras.has("completions") ? { completions: completionsFor(spec) } : {}),
    ...(extras.has("readme") ? { readme: readmeFor(spec) } : {}),
    next: input.output_sample
      ? "Apply each failing review fix, run the command again and send its output back in output_sample until review.passes is true."
      : extras.has("starter") && starterFor(spec, input.language)
        ? "Save starter.code as starter.file and run it: help, flags, colour and exit codes already work. Fill in each handler, add the completions, then run each gate's check and send real output back in output_sample to be graded."
        : "Build the commands in grammar with the libraries listed, match the previews, then run each gate's check and send real output back in output_sample to be graded.",
  };
}
