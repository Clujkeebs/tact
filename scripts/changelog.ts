/**
 * Write CHANGELOG.md from src/data/changelog.ts. `--check` exits 1 when the
 * committed file is stale instead of writing it.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { changelogMarkdown } from "../src/data/changelog";

const file = join(process.cwd(), "CHANGELOG.md");
const next = changelogMarkdown();

if (process.argv.includes("--check")) {
  let current = "";
  try {
    current = readFileSync(file, "utf8");
  } catch {
    // Missing counts as stale.
  }
  if (current !== next) {
    console.error("CHANGELOG.md is out of date. Run: npm run changelog");
    process.exit(1);
  }
  console.log("CHANGELOG.md is up to date.");
} else {
  writeFileSync(file, next);
  console.log("wrote CHANGELOG.md");
}
