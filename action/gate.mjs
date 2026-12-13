// Tact design gate: grades a deployed page with audit_page and fails the job
// when the grade is below the threshold. Runs on any GitHub runner with Node 20+.
import { appendFileSync } from "node:fs";

const GRADES = ["F", "D", "C", "B", "A"];

function env(name, fallback = "") {
  return (process.env[name] ?? fallback).trim();
}

function setOutput(name, value) {
  const file = process.env.GITHUB_OUTPUT;
  if (file) appendFileSync(file, `${name}=${String(value).replace(/\n/g, " ")}\n`);
}

function summary(markdown) {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (file) appendFileSync(file, `${markdown}\n`);
  else console.log(markdown);
}

function cell(text) {
  return String(text ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
}

export async function runGate({ url, apiKey, minGrade, baseUrl, fetchImpl = fetch }) {
  if (!url) throw new Error("Input `url` is required: the deployed page to grade.");
  if (!apiKey) throw new Error("Input `api-key` is required. Create one at " + baseUrl + "/dashboard.");
  const threshold = minGrade.toUpperCase();
  if (!GRADES.includes(threshold)) throw new Error(`min-grade must be one of A, B, C, D, F (got "${minGrade}").`);

  const response = await fetchImpl(`${baseUrl.replace(/\/$/, "")}/api/v1/audit_page`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ url }),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.ok) {
    const message = body?.error?.message ?? `HTTP ${response.status}`;
    throw new Error(`Tact audit failed: ${message}`);
  }

  const result = body.data;
  const passed = GRADES.indexOf(result.grade) >= GRADES.indexOf(threshold);
  const top = (result.priorities ?? result.findings ?? []).slice(0, 8);

  const lines = [
    `## ${passed ? "✅" : "❌"} Tact design gate: grade ${result.grade} (${result.scores.overall}/100)`,
    "",
    `Page: ${url} · required: ${threshold} or better`,
    "",
    "| Category | Score |",
    "|---|---|",
    ...Object.entries(result.scores)
      .filter(([key]) => key !== "overall")
      .map(([key, value]) => `| ${cell(key)} | ${cell(value)} |`),
  ];
  if (top.length > 0) {
    lines.push("", "### Fix first", "", "| Issue | Fix |", "|---|---|");
    for (const finding of top) lines.push(`| ${cell(finding.title)} | ${cell(finding.fix)} |`);
  }
  lines.push("", "After fixing, ask your agent to run `verify_fix` against the old and new URL to prove the score moved.");
  summary(lines.join("\n"));

  setOutput("grade", result.grade);
  setOutput("score", result.scores.overall);
  setOutput("passed", passed);
  return { passed, grade: result.grade, score: result.scores.overall };
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  runGate({
    url: env("TACT_URL"),
    apiKey: env("TACT_API_KEY"),
    minGrade: env("TACT_MIN_GRADE", "B"),
    baseUrl: env("TACT_BASE_URL", "https://tact-mcp.up.railway.app"),
  })
    .then(({ passed, grade }) => {
      if (!passed) {
        console.error(`::error::Tact grade ${grade} is below the required grade.`);
        process.exit(1);
      }
    })
    .catch((error) => {
      console.error(`::error::${error.message}`);
      process.exit(1);
    });
}
