/**
 * Template quality gate. Renders every catalogue template, audits it with
 * audit_page against its page kind's goal, and writes the published index:
 * only grades A and B ship, and only pages that have every part their kind needs
 * (`completeness`). Layout in a real browser is checked by
 * `templates-render-check.ts`. `--check` fails if the committed index is stale.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { allTemplateRefs, auditGoal, auditKind, buildTemplate } from "../src/lib/templates/catalog";
import { missingParts } from "../src/lib/templates/completeness";
import { renderPage } from "../src/lib/templates/render";
import { auditPage } from "../src/lib/tools/audit-page";

async function main() {
  const entries: { slug: string; grade: string; score: number }[] = [];
  let rejected = 0;
  for (const ref of allTemplateRefs()) {
    const html = renderPage(buildTemplate(ref));
    const missing = missingParts(ref.kind, html);
    if (missing.length) {
      rejected += 1;
      console.error(`${ref.slug} is missing ${missing.join(", ")}`);
      continue;
    }
    const result = await auditPage({ html, goal: auditGoal(ref.kind), kind: auditKind(ref.kind) });
    if (result.grade === "A" || result.grade === "B") {
      entries.push({ slug: ref.slug, grade: result.grade, score: Math.round(result.scores.overall) });
    } else {
      rejected += 1;
    }
  }
  const json = `${JSON.stringify({ gate: "audit_page grade A or B, and every part its page kind needs", published: entries.length, rejected, templates: entries })}\n`;
  const file = join(process.cwd(), "src/data/templates.generated.json");
  if (process.argv.includes("--check")) {
    if (readFileSync(file, "utf8") !== json) {
      console.error("templates.generated.json is stale. Run: npm run templates:index");
      process.exit(1);
    }
    console.log(`Template index is current: ${entries.length} published, ${rejected} rejected.`);
    return;
  }
  writeFileSync(file, json);
  console.log(`wrote src/data/templates.generated.json: ${entries.length} published, ${rejected} rejected by the gate.`);
}

void main();
