/**
 * The page audit demo opens on a real result, not on copy.
 *
 * Northwind is a made-up invoicing app. This script holds two versions of its
 * landing page and puts both through the code an agent calls:
 *
 *   1. `before`: `audit_page` on the weak page, then the reprompt step. That
 *      step names the findings to fix first; it is what Tact tells the agent.
 *   2. `after`: `audit_page` on the page after two fix rounds, the listed
 *      findings first and the smaller ones second, then the reprompt step
 *      again, which is what the agent is told next.
 *   3. `verify`: `verify_fix` on the pair, which says which findings cleared.
 *
 * The fixed page invents no customer count and no testimonial, so the
 * findings that ask for proof stay open. `notes` says so beside the trust fix.
 *
 * The result is written to src/data/demo-audit.generated.json with the fields
 * the page shows. Nothing in it is random and no clock is read, so unchanged
 * code produces an unchanged file. `tests/demo-saved.test.ts` runs the same
 * builder and fails on any drift.
 *
 * Run `npx tsx scripts/demo-audit.ts` after changing the audit, verify_fix,
 * the reprompt step or the pages below.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { DEMO_AUDIT_GOAL, DEMO_BUSINESS, demoAuditRequest } from "../src/lib/demo-tools";
import { buildReprompt } from "../src/lib/prompts/reprompt";
import { TOOLS } from "../src/lib/tools";
import { AUDIT_RULE_COUNT } from "../src/lib/tools/audit-page";
import type { AuditPageOutput, VerifyFixOutput } from "../src/lib/tools/schemas";
import type { z } from "zod";

type Audit = z.infer<typeof AuditPageOutput>;
type Verify = z.infer<typeof VerifyFixOutput>;

const CONTEXT = { appUrl: "https://www.tactmcp.com", now: new Date("2026-12-01T00:00:00.000Z"), allowLlm: false };

/** One stylesheet for both pages, so the only differences are the ones the audit measures. */
const STYLE = `<style>
*{box-sizing:border-box}
body{margin:0;font:17px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1c1917;background:#fff}
.wrap{max-width:620px;margin:0 auto;padding:20px 24px 40px}
nav{display:flex;justify-content:space-between;align-items:center;font-size:15px}
nav a{color:#44403c;text-decoration:none}
.brand{font-weight:700;color:#1c1917}
h1,.big{font-size:32px;line-height:1.15;font-weight:700;margin:34px 0 12px}
h2{font-size:20px;line-height:1.3;margin:26px 0 6px}
p{margin:0 0 12px}
.lead{font-size:18px;color:#44403c}
form{margin:20px 0 24px}
label{display:block;font-size:14px;font-weight:600;margin-bottom:6px}
.row{display:flex;gap:8px}
input{flex:1;min-width:0;font:inherit;padding:10px 12px;border:1px solid #a8a29e;border-radius:8px}
button,.button{display:inline-block;font:inherit;font-weight:600;color:#fff;background:#1d4ed8;border:0;border-radius:8px;padding:10px 18px;text-decoration:none}
a{color:#1d4ed8}
footer{display:flex;gap:16px;margin-top:40px;padding-top:16px;border-top:1px solid #e7e5e4;font-size:14px;color:#57534e}
footer a{color:#57534e}
</style>`;

/**
 * The page as a hurried first draft leaves it: a greeting where the promise
 * should be, a heading that is only large text, links that say nothing and no
 * way to sign up.
 */
export const WEAK_PAGE = `<!doctype html>
<html>
<head>
<title>Home</title>
${STYLE}
</head>
<body>
<div class="wrap">
<div class="brand">Northwind</div>
<div class="big">Welcome to our website</div>
<p>We make software for invoices. It has many features and works for all kinds of businesses.</p>
<p>Have a look around to find out more about what we do.</p>
<p><a href="/features">Click here</a> <a href="/about">Learn more</a> <a href="/blog">Read more</a></p>
<footer>Northwind</footer>
</div>
</body>
</html>`;

/**
 * The same page after two fix rounds. The first did what the first prompt
 * lists: a real H1 with one promise, the viewport tag, a named action in the
 * header, beside the promise and at the end, a one-field form, and links to
 * the policies. The second worked through the smaller findings: the leftover
 * line and the three links that name nothing are gone, the offer is explained,
 * and the title, description, language and a way to reach a person are there.
 */
export const FIXED_PAGE = `<!doctype html>
<html lang="en">
<head>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Northwind: send the invoice the moment the job is done</title>
<meta name="description" content="Northwind drafts the invoice when you finish a job. Check it on your phone, send it before you leave and see who still owes you.">
<meta property="og:title" content="Send the invoice the moment the job is done">
<meta property="og:description" content="Northwind drafts the invoice when you finish a job. You check it and send it.">
${STYLE}
</head>
<body>
<div class="wrap">
<header><nav><a class="brand" href="/">Northwind</a> <a href="/signup">Create account</a></nav></header>
<main>
<h1>Send the invoice the moment the job is done</h1>
<p class="lead">Northwind drafts the invoice when you finish a job. Check it, send it and get back to work.</p>
<form action="/signup" method="post">
<label for="email">Work email</label>
<div class="row"><input id="email" name="email" type="email" autocomplete="email" required> <button type="submit">Create account</button></div>
</form>
<p>Free for your first three invoices. No card needed.</p>
<h2>How it works</h2>
<p>Mark the job as done on your phone. Northwind fills in the customer, the hours and the materials you logged, and adds the tax for your country. You read it once, change what you like and press send. Your customer gets a link they can pay from.</p>
<h2>Who it is for</h2>
<p>Plumbers, electricians, gardeners and anyone else who finishes the work first and does the paperwork at night. If you send fewer than five invoices a year, a template will do.</p>
<h2>When a customer pays late</h2>
<p>Northwind shows what is overdue and drafts a polite reminder. Nothing goes out until you press send.</p>
<p><a class="button" href="/signup">Create account</a></p>
</main>
<footer><a href="/privacy">Privacy policy</a> <a href="/terms">Terms of service</a> <a href="/contact">Contact us</a></footer>
</div>
</body>
</html>`;

const CATEGORIES = ["hierarchy", "cta", "trust", "clarity", "mobile", "speed"] as const;

export interface DemoFinding {
  id: string;
  severity: string;
  title: string;
  evidence: string;
  fix: string;
}

/** The reprompt step's answer, without the prompt text: what to fix first, how each fix is checked and when to stop. */
export interface DemoReprompt {
  status: string;
  summary: string;
  focus: { finding_id: string; title: string; severity: string; fix: string; acceptance: string }[];
  stop_rule: string;
}

export interface DemoAuditSide {
  /** What this version of the page is, in a few words. */
  label: string;
  /** What a visitor sees on it, for the caption under the preview and for people who cannot see the preview. */
  caption: string;
  /** The page that was graded, as it was sent. */
  html: string;
  grade: string;
  scores: Record<"overall" | (typeof CATEGORIES)[number], number>;
  /** Every finding, most important first. */
  findings: DemoFinding[];
  /** How many of the audit's checks do not apply to this kind of page. */
  skipped: number;
  reprompt: DemoReprompt;
}

export interface DemoAudit {
  business: string;
  goal: string;
  /** How many checks the audit has. */
  rules: number;
  before: DemoAuditSide;
  after: DemoAuditSide;
  /** What verify_fix says about the pair: the verdict, and each finding's id by what happened to it. */
  verify: { verdict: string; resolved: string[]; persisting: string[]; introduced: string[] };
  /** What a fix did not cover, by finding id, where a tick alone would say too much. */
  notes: Record<string, string>;
  /** The prompt the agent is handed after the second grade, word for word, for the copy button. */
  next_prompt: string;
}

async function run<T>(tool: "audit_page" | "verify_fix", input: Record<string, unknown>): Promise<T> {
  const definition = TOOLS[tool];
  const result = await definition.run(definition.inputSchema.parse(input), CONTEXT);
  return definition.outputSchema.parse(result.output) as T;
}

function shown(page: { label: string; caption: string; html: string }, audit: Audit): DemoAuditSide {
  const reprompt = buildReprompt({ result: audit });
  return {
    ...page,
    grade: audit.grade,
    scores: audit.scores,
    findings: audit.findings.map(({ id, severity, title, evidence, fix }) => ({ id, severity, title, evidence, fix })),
    skipped: audit.page.skipped.length,
    reprompt: { status: reprompt.status, summary: reprompt.summary, focus: reprompt.focus, stop_rule: reprompt.stop_rule },
  };
}

export async function buildDemoAudit(): Promise<DemoAudit> {
  const before = await run<Audit>("audit_page", demoAuditRequest({ html: WEAK_PAGE }));
  const after = await run<Audit>("audit_page", demoAuditRequest({ html: FIXED_PAGE }));
  const verify = await run<Verify>("verify_fix", { before_html: WEAK_PAGE, after_html: FIXED_PAGE, goal: DEMO_AUDIT_GOAL });
  const ids = (list: { id: string }[]) => list.map((finding) => finding.id);
  return {
    business: DEMO_BUSINESS,
    goal: DEMO_AUDIT_GOAL,
    rules: AUDIT_RULE_COUNT,
    before: shown(
      {
        label: "First draft",
        caption: "A greeting where the promise should be, three links that name nothing and no way to sign up.",
        html: WEAK_PAGE,
      },
      before,
    ),
    after: shown(
      {
        label: "After two fix rounds",
        caption: "One promise in an H1, a sign-up form with one field, a button that names the action, and what it does, who it is for and where to ask.",
        html: FIXED_PAGE,
      },
      after,
    ),
    verify: {
      verdict: verify.comparison.verdict,
      resolved: ids(verify.resolved),
      persisting: ids(verify.persisting),
      introduced: ids(verify.introduced),
    },
    notes: { "trust-none": "policy links added, no customer proof yet" },
    next_prompt: buildReprompt({ result: after }).prompt,
  };
}

export const DEMO_AUDIT_FILE = "src/data/demo-audit.generated.json";

async function main() {
  const demo = await buildDemoAudit();
  const file = path.join(process.cwd(), DEMO_AUDIT_FILE);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(demo, null, 2)}\n`, "utf8");
  console.log(`Wrote ${DEMO_AUDIT_FILE}`);
  for (const [name, side] of [["before", demo.before], ["after", demo.after]] as const) {
    console.log(`  ${name}: grade ${side.grade}, ${side.scores.overall}/100, ${side.findings.length} findings, next prompt ${side.reprompt.status}`);
  }
  console.log(
    `  verify_fix: ${demo.verify.verdict}, ${demo.verify.resolved.length} resolved, ${demo.verify.persisting.length} persisting, ${demo.verify.introduced.length} new`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
