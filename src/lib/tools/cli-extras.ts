/**
 * design_cli extras: the files a designed CLI needs on day one, built from the
 * same grammar so help, completions and docs never disagree.
 *
 * - starter: one runnable file with no dependencies (Node 18+ or Python 3.8+)
 *   that already does --help, --version, --json, NO_COLOR, exit codes and
 *   "did you mean" for typos. Each command is a stub that says it is not built.
 * - completions: tab completion for bash, zsh and fish.
 * - readme: a Usage section for the README.
 *
 * User text (name, purpose, summaries) only ever enters generated code as an
 * escaped string literal, never as code or a comment.
 */

export interface CliCommand {
  /** Words after the program name, e.g. ["project", "create"] or ["deploy"]. */
  path: string[];
  summary: string;
}

export interface CliFlag {
  flag: string;
  does: string;
}

export interface CliSpec {
  name: string;
  purpose: string;
  help: string;
  commands: CliCommand[];
  flags: CliFlag[];
  exitCodes: { code: number; means: string }[];
}

export const STARTER_LANGUAGES = ["node", "python", "go", "rust"] as const;
export type StarterLanguage = (typeof STARTER_LANGUAGES)[number];

/** Long and short names from "-q, --quiet". */
function flagNames(flag: string): { long: string; short: string | null } {
  const long = /--([a-z][a-z-]*)/.exec(flag)?.[1] ?? flag.replace(/^-+/, "");
  const short = /(?:^|\s)-([a-zA-Z])\b/.exec(flag)?.[1] ?? null;
  return { long, short };
}

const js = (value: unknown) => JSON.stringify(value);

/** A Rust string literal: control characters become \u{..}, so user text can never end the literal. */
const rs = (value: string) =>
  `"${[...value].map((ch) => {
    if (ch === "\\") return "\\\\";
    if (ch === '"') return '\\"';
    if (ch === "\n") return "\\n";
    const n = ch.codePointAt(0)!;
    return n < 32 || n === 127 ? `\\u{${n.toString(16)}}` : ch;
  }).join("")}"`;

function nodeStarter(spec: CliSpec): string {
  const commands = Object.fromEntries(spec.commands.map((c) => [c.path.join(" "), c.summary]));
  const flags = spec.flags.map((f) => flagNames(f.flag));
  return `#!/usr/bin/env node
// Starter from Tact design_cli. No dependencies: Node 18 or newer.
// Fill in each handler; everything around them (help, flags, colour, exit codes) already follows the spec.

const NAME = ${js(spec.name)};
const VERSION = "0.1.0";
const HELP = ${js(spec.help)};
const COMMANDS = ${js(commands)};
const FLAGS = ${js(flags)};

// One handler per command. Return a value to print it (as JSON with --json); throw Failure for an expected error.
const handlers = Object.fromEntries(
  Object.keys(COMMANDS).map((command) => [
    command,
    () => {
      throw new Failure(\`'\${NAME} \${command}' is not built yet.\`, \`Write it in the handlers object in \${process.argv[1]}.\`);
    },
  ]),
);

class Failure extends Error {
  constructor(message, fix, code = 1) {
    super(message);
    this.fix = fix;
    this.code = code;
  }
}

const options = {};
const words = [];
let unknown = null;
for (const arg of process.argv.slice(2)) {
  if (arg === "--") continue;
  if (!arg.startsWith("-") || arg === "-") {
    words.push(arg);
    continue;
  }
  const flag = arg.startsWith("--") ? FLAGS.find((f) => f.long === arg.slice(2)) : FLAGS.find((f) => f.short === arg.slice(1));
  if (flag) options[flag.long] = true;
  else unknown ??= arg;
}

const color = !options["no-color"] && !process.env.NO_COLOR && (Boolean(process.env.FORCE_COLOR) || process.stdout.isTTY === true);
const paint = (code, text) => (color ? \`\\x1b[\${code}m\${text}\\x1b[0m\` : text);
const ok = (text) => \`\${paint(32, "✓")} \${text}\`;

function fail(error) {
  if (options.json) {
    process.stdout.write(JSON.stringify({ ok: false, error: error.message, fix: error.fix ?? null }) + "\\n");
  } else {
    process.stderr.write(\`\${paint(31, "✗")} \${error.message}\\n\`);
    if (error.fix) process.stderr.write(\`  \${error.fix}\\n\`);
    if (options.debug && error.stack) process.stderr.write(\`\${paint(90, error.stack)}\\n\`);
  }
  process.exit(error.code ?? 1);
}

function closest(word) {
  const distance = (a, b) => {
    const row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      let prev = row[0];
      row[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const next = row[j];
        row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = next;
      }
    }
    return row[b.length];
  };
  const best = Object.keys(COMMANDS)
    .map((command) => [command, distance(word, command)])
    .sort((a, b) => a[1] - b[1])[0];
  return best && best[1] <= Math.max(2, Math.floor(word.length / 3)) ? best[0] : null;
}

process.on("SIGINT", () => process.exit(130));

async function main() {
  if (unknown) throw new Failure(\`Unknown flag '\${unknown}'.\`, \`Run '\${NAME} --help' to see the flags.\`, 2);
  if (options.version) return void process.stdout.write(VERSION + "\\n");
  if (options.help || words.length === 0 || (words[0] === "help" && !COMMANDS.help)) return void process.stdout.write(HELP + "\\n");
  const command = [2, 1].map((n) => words.slice(0, n).join(" ")).find((key) => key in COMMANDS);
  if (!command) {
    const guess = closest(words.slice(0, 2).join(" ")) ?? closest(words[0]);
    throw new Failure(
      \`Unknown command '\${words.join(" ")}'.\`,
      guess ? \`Did you mean '\${NAME} \${guess}'?\` : \`Run '\${NAME} --help' to see the commands.\`,
      2,
    );
  }
  const args = words.slice(command.split(" ").length);
  const result = await handlers[command](args, options);
  if (options.json) process.stdout.write(JSON.stringify({ ok: true, command, result: result ?? null }) + "\\n");
  else if (!options.quiet) process.stdout.write(ok(result ?? COMMANDS[command]) + "\\n");
}

main().catch((error) => fail(error instanceof Failure ? error : new Failure(String(error?.message ?? error), "Run again with --debug to see where it failed.")));
`;
}

function pythonStarter(spec: CliSpec): string {
  const commands = Object.fromEntries(spec.commands.map((c) => [c.path.join(" "), c.summary]));
  const flags = spec.flags.map((f) => flagNames(f.flag));
  return `#!/usr/bin/env python3
# Starter from Tact design_cli. No dependencies: Python 3.8 or newer.
# Fill in each handler; everything around them (help, flags, colour, exit codes) already follows the spec.
import json
import os
import signal
import sys
import traceback

NAME = ${js(spec.name)}
VERSION = "0.1.0"
HELP = ${js(spec.help)}
COMMANDS = ${js(commands)}
FLAGS = ${js(flags).replace(/\bnull\b/g, "None")}


class Failure(Exception):
    def __init__(self, message, fix=None, code=1):
        super().__init__(message)
        self.fix = fix
        self.code = code


def not_built(command):
    def handler(args, options):
        raise Failure(f"'{NAME} {command}' is not built yet.", f"Write it in HANDLERS in {sys.argv[0]}.")
    return handler


# One handler per command. Return a value to print it (as JSON with --json); raise Failure for an expected error.
HANDLERS = {command: not_built(command) for command in COMMANDS}

options = {}
words = []
unknown = None
for arg in sys.argv[1:]:
    if arg == "--":
        continue
    if not arg.startswith("-") or arg == "-":
        words.append(arg)
        continue
    if arg.startswith("--"):
        flag = next((f for f in FLAGS if f["long"] == arg[2:]), None)
    else:
        flag = next((f for f in FLAGS if f["short"] == arg[1:]), None)
    if flag:
        options[flag["long"]] = True
    elif unknown is None:
        unknown = arg

color = not options.get("no-color") and not os.environ.get("NO_COLOR") and (bool(os.environ.get("FORCE_COLOR")) or sys.stdout.isatty())


def paint(code, text):
    return f"\\x1b[{code}m{text}\\x1b[0m" if color else text


def fail(error):
    if options.get("json"):
        print(json.dumps({"ok": False, "error": str(error), "fix": error.fix}))
    else:
        print(f"{paint(31, '✗')} {error}", file=sys.stderr)
        if error.fix:
            print(f"  {error.fix}", file=sys.stderr)
        if options.get("debug"):
            traceback.print_exc()
    sys.exit(error.code)


def closest(word):
    def distance(a, b):
        row = list(range(len(b) + 1))
        for i in range(1, len(a) + 1):
            prev, row[0] = row[0], i
            for j in range(1, len(b) + 1):
                prev, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] != b[j - 1]))
        return row[len(b)]
    ranked = sorted((distance(word, command), command) for command in COMMANDS)
    return ranked[0][1] if ranked and ranked[0][0] <= max(2, len(word) // 3) else None


def main():
    if unknown:
        raise Failure(f"Unknown flag '{unknown}'.", f"Run '{NAME} --help' to see the flags.", 2)
    if options.get("version"):
        print(VERSION)
        return
    if options.get("help") or not words or (words[0] == "help" and "help" not in COMMANDS):
        print(HELP)
        return
    command = next((" ".join(words[:n]) for n in (2, 1) if " ".join(words[:n]) in COMMANDS), None)
    if command is None:
        guess = closest(" ".join(words[:2])) or closest(words[0])
        fix = f"Did you mean '{NAME} {guess}'?" if guess else f"Run '{NAME} --help' to see the commands."
        raise Failure(f"Unknown command '{' '.join(words)}'.", fix, 2)
    args = words[len(command.split(" ")):]
    result = HANDLERS[command](args, options)
    if options.get("json"):
        print(json.dumps({"ok": True, "command": command, "result": result}))
    elif not options.get("quiet"):
        print(f"{paint(32, '✓')} {result if result is not None else COMMANDS[command]}")


if __name__ == "__main__":
    signal.signal(signal.SIGINT, lambda *_: sys.exit(130))
    try:
        main()
    except Failure as error:
        fail(error)
    except Exception as error:  # an unexpected crash still ends with a fix line, not a bare trace
        fail(Failure(str(error), "Run again with --debug to see where it failed."))
`;
}

function goStarter(spec: CliSpec): string {
  const commands = spec.commands.map((c) => `\t{${js(c.path.join(" "))}, ${js(c.summary)}},`).join("\n");
  const flags = spec.flags.map((f) => flagNames(f.flag)).map((f) => `\t{${js(f.long)}, ${js(f.short ?? "")}},`).join("\n");
  return `// Starter from Tact design_cli. Standard library only: Go 1.18 or newer.
// Fill in each handler; everything around them (help, flags, colour, exit codes) already follows the spec.
package main

import (
	"encoding/json"
	"fmt"
	"os"
	"os/signal"
	"sort"
	"strings"
)

const name = ${js(spec.name)}
const version = "0.1.0"
const help = ${js(spec.help)}

type command struct{ path, summary string }
type flag struct{ long, short string }

var commands = []command{
${commands}
}

var flags = []flag{
${flags}
}

type failure struct {
	message, fix string
	code         int
}

func (f *failure) Error() string { return f.message }

func notBuilt(cmd string) func([]string, map[string]bool) (string, error) {
	return func([]string, map[string]bool) (string, error) {
		return "", &failure{fmt.Sprintf("'%s %s' is not built yet.", name, cmd), "Write it in handlers in " + os.Args[0] + ".", 1}
	}
}

// One handler per command. Return a string to print it (as JSON with --json); return a *failure for an expected error.
var handlers = map[string]func([]string, map[string]bool) (string, error){}

func paint(on bool, code, text string) string {
	if !on {
		return text
	}
	return "\x1b[" + code + "m" + text + "\x1b[0m"
}

func distance(a, b string) int {
	x, y := []rune(a), []rune(b)
	row := make([]int, len(y)+1)
	for j := range row {
		row[j] = j
	}
	for i := 1; i <= len(x); i++ {
		prev := row[0]
		row[0] = i
		for j := 1; j <= len(y); j++ {
			cost := 1
			if x[i-1] == y[j-1] {
				cost = 0
			}
			next := min(row[j]+1, min(row[j-1]+1, prev+cost))
			prev, row[j] = row[j], next
		}
	}
	return row[len(y)]
}

func min(a, b int) int {
	if a < b {
		return a
	}
	return b
}

func closest(word string) string {
	type ranked struct {
		d int
		c string
	}
	var all []ranked
	for _, c := range commands {
		all = append(all, ranked{distance(word, c.path), c.path})
	}
	sort.Slice(all, func(i, j int) bool { return all[i].d < all[j].d })
	limit := len(word) / 3
	if limit < 2 {
		limit = 2
	}
	if len(all) > 0 && all[0].d <= limit {
		return all[0].c
	}
	return ""
}

func main() {
	sig := make(chan os.Signal, 1)
	signal.Notify(sig, os.Interrupt)
	go func() { <-sig; os.Exit(130) }()

	for _, c := range commands {
		handlers[c.path] = notBuilt(c.path)
	}
	options := map[string]bool{}
	var words []string
	unknown := ""
	for _, arg := range os.Args[1:] {
		if arg == "--" {
			continue
		}
		if !strings.HasPrefix(arg, "-") || arg == "-" {
			words = append(words, arg)
			continue
		}
		found := ""
		for _, f := range flags {
			if (strings.HasPrefix(arg, "--") && f.long == arg[2:]) || (!strings.HasPrefix(arg, "--") && f.short != "" && f.short == arg[1:]) {
				found = f.long
			}
		}
		if found != "" {
			options[found] = true
		} else if unknown == "" {
			unknown = arg
		}
	}
	color := !options["no-color"] && os.Getenv("NO_COLOR") == ""
	if color && os.Getenv("FORCE_COLOR") == "" {
		info, err := os.Stdout.Stat()
		color = err == nil && info.Mode()&os.ModeCharDevice != 0
	}

	fail := func(err error) {
		f, ok := err.(*failure)
		if !ok {
			f = &failure{err.Error(), "Run again with --debug to see where it failed.", 1}
		}
		if options["json"] {
			out, _ := json.Marshal(map[string]any{"ok": false, "error": f.message, "fix": f.fix})
			fmt.Println(string(out))
		} else {
			fmt.Fprintln(os.Stderr, paint(color, "31", "✗")+" "+f.message)
			if f.fix != "" {
				fmt.Fprintln(os.Stderr, "  "+f.fix)
			}
		}
		os.Exit(f.code)
	}

	if unknown != "" {
		fail(&failure{fmt.Sprintf("Unknown flag '%s'.", unknown), fmt.Sprintf("Run '%s --help' to see the flags.", name), 2})
	}
	if options["version"] {
		fmt.Println(version)
		return
	}
	known := map[string]string{}
	for _, c := range commands {
		known[c.path] = c.summary
	}
	if options["help"] || len(words) == 0 || (words[0] == "help" && known["help"] == "") {
		fmt.Println(help)
		return
	}
	cmd := ""
	for _, n := range []int{2, 1} {
		if len(words) >= n {
			if _, ok := known[strings.Join(words[:n], " ")]; ok {
				cmd = strings.Join(words[:n], " ")
				break
			}
		}
	}
	if cmd == "" {
		two := strings.Join(words[:min(2, len(words))], " ")
		guess := closest(two)
		if guess == "" {
			guess = closest(words[0])
		}
		fix := fmt.Sprintf("Run '%s --help' to see the commands.", name)
		if guess != "" {
			fix = fmt.Sprintf("Did you mean '%s %s'?", name, guess)
		}
		fail(&failure{fmt.Sprintf("Unknown command '%s'.", strings.Join(words, " ")), fix, 2})
	}
	result, err := handlers[cmd](words[len(strings.Fields(cmd)):], options)
	if err != nil {
		fail(err)
	}
	if options["json"] {
		out, _ := json.Marshal(map[string]any{"ok": true, "command": cmd, "result": result})
		fmt.Println(string(out))
	} else if !options["quiet"] {
		if result == "" {
			result = known[cmd]
		}
		fmt.Println(paint(color, "32", "✓") + " " + result)
	}
}
`;
}

function rustStarter(spec: CliSpec): string {
  const commands = spec.commands.map((c) => `    (${rs(c.path.join(" "))}, ${rs(c.summary)}),`).join("\n");
  const flags = spec.flags.map((f) => flagNames(f.flag)).map((f) => `    (${rs(f.long)}, ${rs(f.short ?? "")}),`).join("\n");
  return `// Starter from Tact design_cli. Standard library only: Rust 1.60 or newer, no Cargo project needed.
// Build and run: rustc -O ${spec.name}.rs && ./${spec.name} --help
// Fill in each handler; everything around them (help, flags, colour, exit codes) already follows the spec.
use std::io::IsTerminal;
use std::process::exit;

const NAME: &str = ${rs(spec.name)};
const VERSION: &str = "0.1.0";
const HELP: &str = ${rs(spec.help)};

const COMMANDS: &[(&str, &str)] = &[
${commands}
];

const FLAGS: &[(&str, &str)] = &[
${flags}
];

struct Failure {
    message: String,
    fix: String,
    code: i32,
}

// One handler per command. Return Ok(text) to print it (as JSON with --json); return Err(Failure) for an expected error.
fn handle(command: &str, _args: &[String], _options: &[String]) -> Result<String, Failure> {
    match command {
        _ => Err(Failure {
            message: format!("'{} {}' is not built yet.", NAME, command),
            fix: format!("Write it in handle() in {}.rs.", NAME),
            code: 1,
        }),
    }
}

fn paint(on: bool, code: &str, text: &str) -> String {
    if on { format!("\\x1b[{}m{}\\x1b[0m", code, text) } else { text.to_string() }
}

fn quote(text: &str) -> String {
    let mut out = String::from("\\"");
    for ch in text.chars() {
        match ch {
            '"' => out.push_str("\\\\\\""),
            '\\\\' => out.push_str("\\\\\\\\"),
            '\\n' => out.push_str("\\\\n"),
            c if (c as u32) < 32 => out.push_str(&format!("\\\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

fn distance(a: &str, b: &str) -> usize {
    let (x, y): (Vec<char>, Vec<char>) = (a.chars().collect(), b.chars().collect());
    let mut row: Vec<usize> = (0..=y.len()).collect();
    for i in 1..=x.len() {
        let mut prev = row[0];
        row[0] = i;
        for j in 1..=y.len() {
            let cost = if x[i - 1] == y[j - 1] { 0 } else { 1 };
            let next = (row[j] + 1).min(row[j - 1] + 1).min(prev + cost);
            prev = row[j];
            row[j] = next;
        }
    }
    row[y.len()]
}

fn closest(word: &str) -> Option<&'static str> {
    let best = COMMANDS.iter().map(|(c, _)| (distance(word, c), *c)).min_by_key(|(d, _)| *d)?;
    if best.0 <= (word.chars().count() / 3).max(2) { Some(best.1) } else { None }
}

fn main() {
    let mut options: Vec<String> = Vec::new();
    let mut words: Vec<String> = Vec::new();
    let mut unknown: Option<String> = None;
    for arg in std::env::args().skip(1) {
        if arg == "--" {
            continue;
        }
        if !arg.starts_with('-') || arg == "-" {
            words.push(arg);
            continue;
        }
        let found = FLAGS.iter().find(|(long, short)| {
            if let Some(rest) = arg.strip_prefix("--") { rest == *long } else { !short.is_empty() && &arg[1..] == *short }
        });
        match found {
            Some((long, _)) => options.push(long.to_string()),
            None => {
                if unknown.is_none() {
                    unknown = Some(arg);
                }
            }
        }
    }
    let has = |o: &str| options.iter().any(|x| x == o);
    let mut color = !has("no-color") && std::env::var_os("NO_COLOR").map_or(true, |v| v.is_empty());
    if color && std::env::var_os("FORCE_COLOR").map_or(true, |v| v.is_empty()) {
        color = std::io::stdout().is_terminal();
    }

    let fail = |f: Failure| -> ! {
        if has("json") {
            println!("{{\\"ok\\":false,\\"error\\":{},\\"fix\\":{}}}", quote(&f.message), quote(&f.fix));
        } else {
            eprintln!("{} {}", paint(color, "31", "✗"), f.message);
            if !f.fix.is_empty() {
                eprintln!("  {}", f.fix);
            }
        }
        exit(f.code)
    };

    if let Some(flag) = unknown {
        fail(Failure { message: format!("Unknown flag '{}'.", flag), fix: format!("Run '{} --help' to see the flags.", NAME), code: 2 });
    }
    if has("version") {
        println!("{}", VERSION);
        return;
    }
    if has("help") || words.is_empty() || (words[0] == "help" && !COMMANDS.iter().any(|(c, _)| *c == "help")) {
        println!("{}", HELP);
        return;
    }
    let known = |c: &str| COMMANDS.iter().find(|(p, _)| *p == c).map(|(_, s)| *s);
    let command = [2usize, 1]
        .iter()
        .filter(|n| words.len() >= **n)
        .map(|n| words[..*n].join(" "))
        .find(|c| known(c).is_some());
    let command = match command {
        Some(c) => c,
        None => {
            let two = words[..words.len().min(2)].join(" ");
            let guess = closest(&two).or_else(|| closest(&words[0]));
            let fix = match guess {
                Some(g) => format!("Did you mean '{} {}'?", NAME, g),
                None => format!("Run '{} --help' to see the commands.", NAME),
            };
            fail(Failure { message: format!("Unknown command '{}'.", words.join(" ")), fix, code: 2 })
        }
    };
    let rest = &words[command.split(' ').count()..];
    match handle(&command, rest, &options) {
        Err(f) => fail(f),
        Ok(result) => {
            if has("json") {
                println!("{{\\"ok\\":true,\\"command\\":{},\\"result\\":{}}}", quote(&command), quote(&result));
            } else if !has("quiet") {
                let text = if result.is_empty() { known(&command).unwrap_or("").to_string() } else { result };
                println!("{} {}", paint(color, "32", "✓"), text);
            }
        }
    }
}
`;
}

export function starterFor(spec: CliSpec, language: string): { language: StarterLanguage; file: string; run: string; code: string } | null {
  if (language === "node") return { language, file: `${spec.name}.mjs`, run: `node ${spec.name}.mjs --help`, code: nodeStarter(spec) };
  if (language === "python") return { language, file: `${spec.name}.py`, run: `python3 ${spec.name}.py --help`, code: pythonStarter(spec) };
  if (language === "go") return { language, file: `${spec.name}.go`, run: `go run ${spec.name}.go --help`, code: goStarter(spec) };
  if (language === "rust") return { language, file: `${spec.name}.rs`, run: `rustc -O ${spec.name}.rs && ./${spec.name} --help`, code: rustStarter(spec) };
  return null;
}

/** Top-level words and, for noun-first grammars, the verbs under each noun. */
function tree(commands: CliCommand[]): { top: { word: string; summary: string }[]; sub: Map<string, { word: string; summary: string }[]> } {
  const top: { word: string; summary: string }[] = [];
  const sub = new Map<string, { word: string; summary: string }[]>();
  for (const c of commands) {
    const [first, second] = c.path;
    if (!first) continue;
    if (second) {
      if (!sub.has(first)) {
        sub.set(first, []);
        top.push({ word: first, summary: `${first} commands` });
      }
      sub.get(first)!.push({ word: second, summary: c.summary });
    } else if (!top.some((t) => t.word === first)) {
      top.push({ word: first, summary: c.summary });
    }
  }
  return { top, sub };
}

const ident = (name: string) => `_${name.replace(/[^a-zA-Z0-9]/g, "_")}`;
const sq = (text: string) => `'${text.replace(/'/g, `'\\''`)}'`;
const fishq = (text: string) => `'${text.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;

export function completionsFor(spec: CliSpec): { bash: string; zsh: string; fish: string; install: string[] } {
  const { top, sub } = tree(spec.commands);
  const flags = spec.flags.map((f) => ({ ...flagNames(f.flag), does: f.does }));
  const flagWords = flags.flatMap((f) => [`--${f.long}`, ...(f.short ? [`-${f.short}`] : [])]).join(" ");
  const fn = ident(spec.name);

  const bash = [
    `# bash completion for ${spec.name}: source this file, or copy it into your bash-completion directory.`,
    `${fn}() {`,
    `  local cur="\${COMP_WORDS[COMP_CWORD]}"`,
    `  if [[ "$cur" == -* ]]; then`,
    `    COMPREPLY=($(compgen -W ${sq(flagWords)} -- "$cur"))`,
    `    return`,
    `  fi`,
    `  if [[ $COMP_CWORD -eq 1 ]]; then`,
    `    COMPREPLY=($(compgen -W ${sq(top.map((t) => t.word).join(" "))} -- "$cur"))`,
    `    return`,
    `  fi`,
    ...(sub.size
      ? [
          `  if [[ $COMP_CWORD -eq 2 ]]; then`,
          `    case "\${COMP_WORDS[1]}" in`,
          ...[...sub].map(([noun, verbs]) => `      ${noun}) COMPREPLY=($(compgen -W ${sq(verbs.map((v) => v.word).join(" "))} -- "$cur")) ;;`),
          `    esac`,
          `  fi`,
        ]
      : []),
    `}`,
    `complete -F ${fn} ${spec.name}`,
    "",
  ].join("\n");

  const describe = (items: { word: string; summary: string }[]) => items.map((i) => sq(`${i.word}:${i.summary}`)).join(" ");
  const zsh = [
    `#compdef ${spec.name}`,
    `# zsh completion for ${spec.name}: save as _${spec.name} in a folder on $fpath, then run compinit.`,
    `${fn}() {`,
    `  local -a commands flags`,
    `  flags=(${flags.map((f) => sq(`--${f.long}[${f.does.replace(/[[\]]/g, "")}]`)).join(" ")})`,
    `  if (( CURRENT == 2 )); then`,
    `    commands=(${describe(top)})`,
    `    _describe 'command' commands`,
    `    _arguments -s $flags`,
    ...(sub.size
      ? [
          `  elif (( CURRENT == 3 )); then`,
          `    case $words[2] in`,
          ...[...sub].map(([noun, verbs]) => `      ${noun}) commands=(${describe(verbs)}); _describe 'command' commands ;;`),
          `    esac`,
          `    _arguments -s $flags`,
        ]
      : []),
    `  else`,
    `    _arguments -s $flags`,
    `  fi`,
    `}`,
    `${fn} "$@"`,
    "",
  ].join("\n");

  const allTop = top.map((t) => t.word).join(" ");
  const fish = [
    `# fish completion for ${spec.name}: save as ~/.config/fish/completions/${spec.name}.fish`,
    `complete -c ${spec.name} -f`,
    ...top.map((t) => `complete -c ${spec.name} -n ${fishq(`not __fish_seen_subcommand_from ${allTop}`)} -a ${t.word} -d ${fishq(t.summary)}`),
    ...[...sub].flatMap(([noun, verbs]) => {
      const all = verbs.map((v) => v.word).join(" ");
      return verbs.map(
        (v) => `complete -c ${spec.name} -n ${fishq(`__fish_seen_subcommand_from ${noun}; and not __fish_seen_subcommand_from ${all}`)} -a ${v.word} -d ${fishq(v.summary)}`,
      );
    }),
    ...flags.map((f) => `complete -c ${spec.name} -l ${f.long}${f.short ? ` -s ${f.short}` : ""} -d ${fishq(f.does)}`),
    "",
  ].join("\n");

  return {
    bash,
    zsh,
    fish,
    install: [
      `bash: ${spec.name} completions are in completions.bash; add 'source /path/to/completions.bash' to ~/.bashrc.`,
      `zsh: save completions.zsh as _${spec.name} in a folder listed in $fpath, then restart the shell.`,
      `fish: save completions.fish as ~/.config/fish/completions/${spec.name}.fish.`,
    ],
  };
}

export function readmeFor(spec: CliSpec): string {
  const cell = (text: string) => text.replace(/\|/g, "\\|");
  return [
    "## Usage",
    "",
    "```",
    spec.help,
    "```",
    "",
    "### Commands",
    "",
    "| Command | What it does |",
    "| --- | --- |",
    ...spec.commands.map((c) => `| \`${spec.name} ${c.path.join(" ")}\` | ${cell(c.summary)} |`),
    "",
    "### Exit codes",
    "",
    "| Code | Means |",
    "| --- | --- |",
    ...spec.exitCodes.map((e) => `| ${e.code} | ${cell(e.means)} |`),
    "",
    "Colour turns off when `NO_COLOR` is set, when output is not a terminal, or with `--no-color`. Add `--json` to any command for output a script can read.",
    "",
  ].join("\n");
}
