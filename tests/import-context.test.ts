import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { importContext, linesOf } from "../src/lib/agent/import-context";
import { readMemories } from "../src/lib/agent/memory";
import { startRun } from "../src/lib/agent/run";
import { LocalStore } from "../src/lib/store/local";

const CLAUDE_MD = `# Project notes

## Rules
- Never use em dashes in copy
- Always run the tests before pushing

## Stack
- Next.js 15 on Railway with Supabase auth

\`\`\`bash
npm run dev
\`\`\`

## Preferences
- Short replies, no recap at the end of a message
- https://example.com
`;

describe("import_context", () => {
  it("turns a rules file into memories of the right kind and skips code", () => {
    expect(linesOf(CLAUDE_MD)).toEqual([
      { text: "Never use em dashes in copy", kind: "rule" },
      { text: "Always run the tests before pushing", kind: "rule" },
      { text: "Next.js 15 on Railway with Supabase auth", kind: "stack" },
      { text: "Short replies, no recap at the end of a message", kind: "preference" },
    ]);
  });

  it("saves them once, and a second upload adds nothing", async () => {
    const store = new LocalStore(mkdtempSync(join(tmpdir(), "import-")));
    const first = await importContext(store, "u", "pro", { text: CLAUDE_MD });
    expect(first).toMatchObject({ read: 4, saved: 4, duplicates: 0, by_kind: { rule: 2, stack: 1, preference: 1 } });
    const again = await importContext(store, "u", "pro", { text: CLAUDE_MD });
    expect(again).toMatchObject({ saved: 0, duplicates: 4 });
    expect((await readMemories(store, "u")).length).toBe(4);
  });

  it("a pro is not walked through the basics, and the level is kept", async () => {
    const store = new LocalStore(mkdtempSync(join(tmpdir(), "pro-")));
    const options = { appUrl: "https://tact.dev", now: new Date("2026-12-16T00:00:00Z") };
    const run = await startRun(store, "u", "pro", { request: "i'm a pro at git, just squash the last three commits", project: "app" }, options);
    expect(run.brief).toMatch(/knows git well: skip the basics/);
    expect(run.brief).not.toMatch(/give exactly one way/);
    const later = await startRun(store, "u", "pro", { request: "how do i rebase with git", project: "app" }, options);
    expect(later.brief).not.toMatch(/give exactly one way/);
  });
});
