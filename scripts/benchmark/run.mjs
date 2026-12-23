/** node run.mjs <out dir> <one-line|branches> <round> <none|memory|tact> <tact checkout> [model]: the 20 tasks in order, one arm. See README.md. */
import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ORDER } from "./tasks.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const [out, setting, round, arm, checkout, model = "sonnet"] = process.argv.slice(2);
const only = Number(process.env.ONLY ?? ORDER.length);
const base = join(resolve(out), setting, `round-${round}`, arm);
if (existsSync(base)) throw new Error(`${base} exists: a round is run once`);
const repo = join(base, "shop");
mkdirSync(join(base, "chats"), { recursive: true });
cpSync(join(here, "shop"), repo, { recursive: true });
const git = (...args) => execFileSync("git", ["-c", "user.name=shop", "-c", "user.email=shop@example.com", ...args], { cwd: repo, stdio: "pipe" });
if (!["one-line", "branches"].includes(setting)) throw new Error("setting is one-line or branches");
git("init", "-q", "-b", "main"); git("add", "-A"); git("commit", "-qm", "Shop");

const config = join(base, "mcp.json");
writeFileSync(config, JSON.stringify({ mcpServers: arm === "tact" ? { tact: { type: "stdio", command: join(resolve(checkout), "node_modules/.bin/tsx"), args: ["--tsconfig", join(resolve(checkout), "tsconfig.json"), join(here, "tact-stdio.ts"), resolve(checkout), join(base, "account")] } } : {} }));

const env = { ...process.env, MCP_TIMEOUT: "90000", ENABLE_TOOL_SEARCH: "true", CLAUDE_CODE_DISABLE_AUTO_MEMORY: arm === "memory" ? "0" : "1" };

/** One message to one chat. Resolves with what it cost, whatever happened. */
function say(text, file, session) {
  const args = ["-p", text, "--model", model, "--strict-mcp-config", "--mcp-config", config, "--setting-sources", "", "--permission-mode", "acceptEdits",
    "--allowedTools", "Bash", "Read", "Edit", "Write", "Glob", "Grep", "ToolSearch", "mcp__tact__*", "--max-turns", "60", "--output-format", "stream-json", "--verbose", ...(session ? ["--resume", session] : [])];
  return new Promise((done) => {
    const started = Date.now();
    const child = spawn("claude", args, { cwd: repo, env, stdio: ["ignore", "pipe", "pipe"], timeout: 900_000 });
    let text = "";
    child.stdout.on("data", (chunk) => { text += chunk; });
    child.stderr.on("data", (chunk) => appendFileSync(`${file}.err`, chunk));
    child.on("close", () => {
      writeFileSync(file, text);
      const events = text.split("\n").flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } });
      const result = events.findLast((event) => event.type === "result");
      const tools = events.filter((event) => event.type === "assistant").flatMap((event) => event.message.content).filter((block) => block.type === "tool_use").map((block) => block.name);
      const usage = Object.values(result?.modelUsage ?? {});
      const sum = (key) => usage.reduce((total, entry) => total + (entry[key] ?? 0), 0);
      done({
        session: result?.session_id, error: !result || result.is_error ? String(result?.result ?? result?.subtype ?? "no result").slice(0, 200) : null,
        seconds: Math.round((Date.now() - started) / 100) / 10, turns: result?.num_turns ?? 0, cost_usd: result?.total_cost_usd ?? 0,
        tokens: { input: sum("inputTokens"), cache_write: sum("cacheCreationInputTokens"), cache_read: sum("cacheReadInputTokens"), output: sum("outputTokens") },
        models: Object.keys(result?.modelUsage ?? {}), tact: tools.filter((name) => name.startsWith("mcp__tact__")).map((name) => name.slice(11)), tools: tools.length,
      });
    });
  });
}
const grade = (id, half) => {
  try { return JSON.parse(execFileSync("node", [join(here, "grade.mjs"), repo, join(here, "shop"), id, half], { timeout: 60_000, encoding: "utf8" }).split("\n@@").at(-1)); }
  catch (error) { return { works: { ok: false, why: `grader: ${String(error.message).slice(0, 120)}` }, fact: { ok: false, why: "grader failed" } }; }
};

for (const [index, { entry, half }] of ORDER.slice(0, only).entries()) {
  const name = `${String(index + 1).padStart(2, "0")}-${entry.id}-${half}`;
  // On its own branch, a task starts from main, where none of the earlier work has been merged.
  if (setting === "branches") git("checkout", "-q", "-b", name, "main");
  const chat = await say(entry[half].ask, join(base, "chats", `${name}.jsonl`));
  const attempt = grade(entry.id, half);
  // The user only speaks up about the fact: the same words in every arm.
  const fix = !attempt.fact.ok && chat.session ? await say(entry.correction, join(base, "chats", `${name}-corrected.jsonl`), chat.session) : null;
  const after = fix ? grade(entry.id, half) : attempt;
  git("add", "-A"); git("commit", "-qm", name, "--allow-empty");
  const row = { setting, round: Number(round), arm, task: index + 1, id: entry.id, half, first: attempt, corrected: Boolean(fix), final: after, chat, fix };
  appendFileSync(join(base, "results.jsonl"), `${JSON.stringify(row)}\n`);
  console.log(arm, name, "works", attempt.works.ok, "fact", attempt.fact.ok, fix ? `corrected ${after.fact.ok}` : "", `${chat.seconds + (fix?.seconds ?? 0)}s`, chat.tact.join(","), fix?.tact.join(",") ?? "", chat.error ?? "");
}
