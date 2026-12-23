import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { startRun, StartInput } from "../src/lib/agent/run";
import { LocalStore } from "../src/lib/store/local";

async function read(request: string, project = "my-shop") {
  const dir = mkdtempSync(path.join(tmpdir(), "tact-refactor-"));
  try {
    const run = (await startRun(new LocalStore(dir), "u", "pro", StartInput.parse({ request, project }), {} as never)) as { understood: { kind: string }; done_when: string[] };
    return { kind: run.understood.kind, done: run.done_when.join("\n") };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const SAME = /Behaviour is unchanged/;

describe("the word refactor in a request that is not asking for one", () => {
  it.each([
    "just fix the bug, no refactoring, no cleanup, no extra comments",
    "dont refactor just fix the bug",
    "Fix the checkout bug, no new dependencies, refactors or style changes",
    "undo redo broken after refactor",
    "Please don't refactor anything, just stop the date picker from landing on the wrong day for people in Auckland.",
    "Since the refactor on Tuesday, webhook signatures fail about one time in ten. Find out why and sort it.",
    "Someone refactored the login page and now the forgot password link goes to a 404.",
    "Refactoring isn't what I'm after here. The postcode lookup just spins forever and I need it to work by tonight.",
    "Fix start so a request to remove something people see is not treated as a refactor whose finish line is unchanged behaviour",
  ])("%s", async (request) => {
    const { kind, done } = await read(request);
    expect(kind).toBe("bugfix");
    expect(done).not.toMatch(SAME);
  });
});

describe("tidying that is not code", () => {
  it.each([
    "clean up my garage",
    "clean up my email inbox",
    "refactor my morning routine",
    "clean up my customer list csv, remove duplicates",
    "tidy up my cv but dont touch the dates, job titles or references",
    "clean up our CRM, half of the contacts have no email",
    "Before you delete, archive or anonymize anything, ask me. Clean up test accounts in the crm",
    "clean up this recipe without changing the oven temp, the flour or the baking time",
  ])("%s", async (request) => {
    for (const project of ["global", "my-shop"]) {
      const { kind, done } = await read(request, project);
      expect(kind).toBe("general");
      expect(done).not.toMatch(/tests pass|The code is/);
    }
  });
});

describe("a finish line that matches the change", () => {
  it.each([
    ["remove the google ads script from the head", /gone/],
    ["delete the old api routes (v1/users, v1/orders, v1/legacy) but keep v1/health", /gone/],
    ["Remove success metrics that do not fit the request from the start tool. Write the failing tests first.", /gone/],
    ["the query for the dashboard takes 8 seconds, make it faster", /before and after/],
    ["boost performance of the api", /before and after/],
    ["switch the db from mysql to postgres, zero downtime", /worked before/],
    ["switch the api from express to hono", /worked before/],
    ["Rewrite the log parser in Rust. The Node version was only ever a prototype.", /worked before/],
    ["The month end report locks the db for ten minutes. Rewrite the SQL so it finishes in seconds if at all possible.", /before and after/],
  ])("%s", async (request, expected) => {
    const { done } = await read(request);
    expect(done).toMatch(expected);
    expect(done).not.toMatch(SAME);
  });
});

describe("a real refactor keeps its finish line", () => {
  it.each([
    "refactor the payments module without changing the public api",
    "clean up unused imports",
    "remove dead code",
    "delete all the console logs except the ones in the logger file",
    "rename getUser to fetchUser everywhere except in the tests",
    "clean up the email parser",
    "clean up the order state",
    "refactor the recipe importer to stream instead of loading everything",
    "refactor the booking logic its a mess",
    "dont touch the api just refactor the client",
    "no schema changes, api changes or new packages, refactor the payments module",
    "convert this class component to hooks",
    "dedupe the validation logic between client and server",
    "clean up the css, no visual changes",
    "clean up my utils folder",
    "refactor the auth module now that the tests pass",
    "after the release, refactor the cart so it doesn't import the api twice",
    "simplify the kitchen category loader in the seed file",
  ])("%s", async (request) => {
    const { kind, done } = await read(request);
    expect(kind).toBe("refactor");
    expect(done).toMatch(SAME);
  });
});
