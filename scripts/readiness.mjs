#!/usr/bin/env node
/**
 * Open-source launch readiness: the problems a visitor to the GitHub repo would hit before trying
 * or paying for Tact. Prints each check and exits 1 when any fails, so the count is repeatable.
 *
 *   node scripts/readiness.mjs          # human output
 *   node scripts/readiness.mjs --json   # { failed, total, checks }
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(new URL("..", import.meta.url).pathname);
const read = (p) => (existsSync(resolve(root, p)) ? readFileSync(resolve(root, p), "utf8") : "");
const readme = read("README.md");
const top = readme.split("\n").slice(0, 60).join("\n");
const pkg = JSON.parse(read("package.json") || "{}");
const pricing = read("src/app/pricing/page.tsx");

const checks = [
  ["A LICENSE file exists", existsSync(resolve(root, "LICENSE")) || existsSync(resolve(root, "LICENSE.md"))],
  ["package.json names the licence", typeof pkg.license === "string" && pkg.license.length > 0],
  ["README does not say the public code is proprietary", !/Proprietary\. All rights reserved/i.test(readme)],
  ["README's first screen says what is free and what is paid", /self-host/i.test(top) && /free/i.test(top) && /hosted/i.test(top)],
  ["README's first screen has a way to try it with no account", /git clone|npx /i.test(top)],
  ["README is a front page, not an ops log (under 250 lines)", readme.split("\n").length < 250],
  ["README carries no internal ops notes (launch status, ads, dogfooding)", !/^## (Launch status|Growth and paid acquisition|Dogfooding)/m.test(readme)],
  ["SELF_HOSTING.md explains running your own copy end to end", /claude mcp add/.test(read("SELF_HOSTING.md")) && /DATABASE_URL/.test(read("SELF_HOSTING.md"))],
  ["CONTRIBUTING.md exists", read("CONTRIBUTING.md").length > 200],
  ["SECURITY.md says how to report a vulnerability", /report/i.test(read("SECURITY.md"))],
  ["Pricing page offers self-hosting next to the paid plans", /self-host/i.test(pricing)],
  ["An activation report measures signups that reach a first call", existsSync(resolve(root, "scripts/activation-report.mjs"))],
];

const failed = checks.filter(([, ok]) => !ok);
if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ failed: failed.length, total: checks.length, checks: checks.map(([name, ok]) => ({ name, ok })) }));
} else {
  for (const [name, ok] of checks) console.log(`${ok ? "pass" : "FAIL"}  ${name}`);
  console.log(`\n${failed.length} of ${checks.length} readiness problems`);
}
process.exit(failed.length ? 1 : 0);
