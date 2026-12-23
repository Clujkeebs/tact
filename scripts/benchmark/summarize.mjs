/** node summarize.mjs <out dir> <commit> <claude code version> <date>: every run, one short row each, into results.json. Totals are worked out by whoever reads it. */
import { globSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const [out, commit, claudeCode, date] = process.argv.slice(2);
const rows = globSync(join(out, "*/round-*/*/results.jsonl")).sort().flatMap((file) => readFileSync(file, "utf8").trim().split("\n").map((line) => JSON.parse(line)));
const models = new Set();
const key = (row) => [row.setting, row.round, row.arm, row.id].join("|");
const corrected = new Set(rows.filter((row) => row.half === "first" && row.corrected).map(key));
const runs = rows.map((row) => {
  const chats = [row.chat, row.fix].filter(Boolean);
  for (const chat of chats) for (const model of chat.models) models.add(/sonnet|opus|haiku|fable/.exec(model)?.[0] ?? model);
  const sum = (pick) => chats.reduce((total, chat) => total + pick(chat), 0);
  // The mistake could be repeated only if it was made, and corrected, the first time.
  const chance = row.half === "second" && corrected.has(key(row));
  return {
    setting: row.setting, round: row.round, arm: row.arm, task: row.task, fact: row.id, half: row.half,
    works: row.final.works.ok, right_first: row.first.works.ok && row.first.fact.ok, corrected: row.corrected, passed: row.final.works.ok && row.final.fact.ok && !sum((chat) => (chat.error ? 1 : 0)),
    ...(chance ? { repeated: !row.first.fact.ok } : {}),
    seconds: Math.round(sum((chat) => chat.seconds) * 10) / 10, tokens: sum((chat) => Object.values(chat.tokens).reduce((a, b) => a + b, 0)),
    cost_usd: Math.round(sum((chat) => chat.cost_usd) * 10_000) / 10_000, turns: sum((chat) => chat.turns), tact_calls: sum((chat) => chat.tact.length),
  };
});
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), "results.json"), `${JSON.stringify({ date, commit, claude_code: claudeCode, models: [...models].sort().map((name) => `Claude ${name[0].toUpperCase()}${name.slice(1)}`), runs }).replaceAll('{"setting"', '\n{"setting"')}\n`);
console.log(runs.length, "runs", [...models]);
