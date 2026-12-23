import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { recordAsks, settleAsks } from "../src/lib/agent/asks";
import { PROOF_HOW, proofProblem } from "../src/lib/agent/proof";
import { finishRun, startRun } from "../src/lib/agent/run";
import { LocalStore } from "../src/lib/store/local";

const NOW = new Date("2026-12-22T15:00:00.000Z");
const options = { appUrl: "https://tact.dev", now: NOW };
const dirs: string[] = [];
async function fresh() {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-proof-"));
  dirs.push(dir);
  return new LocalStore(dir);
}
beforeAll(() => {
  process.env.AUTH_SECRET = "evals-test-secret-0123456789";
  process.env.API_KEY_PEPPER = "evals-test-pepper-0123456789";
});
afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

/**
 * A proof line closes a step, an ask or a run only when it reads like a check
 * that ran. The same line always gets the same verdict.
 */

const PROOF = [
  "npm test: exit code 0, 0 failed",
  "npx vitest run: 12 files passed",
  "curl -s https://example.com/api/health returned 200",
  "opened /pricing in the browser: the heading reads 'Plans'",
  "tsc --noEmit printed nothing",
  "git diff --stat shows 3 files changed",
  "The user approved the draft in chat",
  "audit_page: grade B, score 86",
  "Sent the test email and it arrived in the inbox",
  "Read the three research notes: each lists its sources",
  "should be fixed: npm test now shows 42 passed",
  "ran the build, no errors",
  "pytest -q: 18 passed in 2.31s",
  "Lighthouse performance went from 61 to 93",
  "curl -I /old-page returned 404 Not Found, as intended",
  "ls dist/index.html: the file exists",
  "0 tests failed out of 214 in npx vitest run",
  "start on the user's own message returned 11 jobs and a mission of 14 steps",
  // Work with no test suite: what was looked at and how it stands is proof.
  "Six drafts are in the shared folder and nothing was scheduled",
  "Both prices come from quotes dated this month and each quote email is linked in the sheet",
  "Opened the delivered course report from the portal and checked the figures",
  "Added the comparison table; the page renders it under the pricing cards",
  "Wrote the post and the user approved the final draft in chat",
  "opened checkout on a 390px viewport: looks good, the pay button is visible",
  "the tests pass",
  "The bug is gone: reloading the page shows the saved cart",
  // Something came back, beside an honest word about what did not run.
  "npm test: 48 passed, 2 skipped tests need Docker",
  "npm test: 42 passed, 0 failed. Could not test Safari on this machine",
  "ls src/old-auth.ts: No such file or directory, so the old module is gone",
  "Second signup with the same card returns 409, so a user cannot start two trials",
  "curl without a token returned 401, so guests cannot run the export",
  'Opened /signup with an unconfirmed account: the banner reads "Email not verified"',
  "Unverified users get 403 from /export",
  "npm test: 3 passed, the cron will run it at 9",
  // What was done, then what was seen.
  "Created the budget sheet, totals reconcile with the bank export",
  "Updated the bio, reloaded the profile, new text in place",
  "Updated the hours on the contact page, reloaded it, new hours visible",
  "Fixed the null check; rerunning the repro no longer crashes",
  "Pushed to main, GitHub Actions run finished successfully",
  "Deleted the duplicate records; a second search finds none",
  "Built the sheet and the totals tie out to the ledger",
  "The fix has been deployed and the page shows the new price",
  'Checked the copy: it reads "You should be 18"',
  "verify_fix: improved",
  "verify_fix verdict: unchanged, no new findings",
  "12 passed",
  // Any language.
  "42件のテスト合格、失敗0件",
  "测试：42 通过，0 失败",
  "Тесты: 42 пройдено, 0 ошибок",
  "Открыл страницу цен: заголовок «Тарифы», 3 плана",
  "테스트 42개 통과, 실패 0개",
  "テスト全件合格",
  "Las 42 pruebas pasan y la página muestra el precio nuevo",
];

const CLAIMS: [string, string][] = [
  ["it works fine now", "claim"],
  ["tested and verified, all good", "claim"],
  ["Everything is working correctly now", "claim"],
  ["I checked and it is fixed", "claim"],
  ["implemented the feature and updated the code", "claim"],
  ["looks good to me", "claim"],
  ["100% done", "claim"],
  ["checked the page and it looks right", "claim"],
  ["The login flow works now", "claim"],
  ["Login works", "claim"],
  ["Checkout looks good on mobile", "claim"],
  ["Updated the pricing page copy and the FAQ", "work_report"],
  ["Refactored the auth middleware to use the new session helper", "work_report"],
  ["Fixed the login bug by adding a null check", "work_report"],
  ["Deployed to production", "work_report"],
  ["Fixed the bug and it is working now", "work_report"],
  ["probably works", "hedged"],
  ["should be fixed, looks good to me", "hedged"],
  ["seems to work in my testing", "hedged"],
  ["I think the bug is gone", "hedged"],
  ["should be passing, I think", "hedged"],
  ["seems to pass now", "hedged"],
  ["no tests found", "did_not_run"],
  ["npm test: command not found", "did_not_run"],
  ["could not run the tests but the change is small", "did_not_run"],
  ["pytest collected 0 items", "did_not_run"],
  ["skipped the tests, the change is trivial", "did_not_run"],
  ["untested, but the diff is two lines", "did_not_run"],
  ["skipped the tests, deleted 2 files", "did_not_run"],
  ["Tests were not run", "did_not_run"],
  ["I haven't run the tests", "did_not_run"],
  ["No verification was done", "did_not_run"],
  ["Verification pending", "did_not_run"],
  ["Will run the tests later", "did_not_run"],
  ['npm test printed "no tests found"', "did_not_run"],
  ["I have fixed the login bug", "work_report"],
  ["The login bug has been fixed", "work_report"],
  ["The launch post has been written", "work_report"],
  ["The task has been completed successfully", "claim"],
  ["Updated the header, the footer and the main nav", "work_report"],
  ["Wrote the post, ready for your review", "work_report"],
  ["Fixed the login bug in 3 files", "work_report"],
  ["everything passes", "claim"],
  ["The endpoint should return 200 now", "hedged"],
  ["npm test should show 42 passed", "hedged"],
  ["I think all 12 tests pass", "hedged"],
  ["done", "empty"],
  ["works", "empty"],
  ["", "empty"],
];

describe("proof that looks like proof", () => {
  it.each(PROOF)("takes a check and its result: %s", (line) => {
    expect(proofProblem(line)).toBeNull();
  });

  it.each(CLAIMS)("refuses %j as %s", (line, flaw) => {
    const problem = proofProblem(line);
    expect(problem?.flaw).toBe(flaw);
    // The refusal is one short sentence. How to fix the line is said once per reply.
    expect(problem?.why.length).toBeLessThan(90);
    expect(`${problem?.why} ${PROOF_HOW}`).not.toMatch(/[\u2013\u2014]/);
    expect(PROOF_HOW).toMatch(/what came back/);
  });

  it("gives the same verdict every time and stays fast on a long line", () => {
    const long = `ran the suite ${"and then again ".repeat(4000)}: 12 passed`;
    const began = performance.now();
    expect(proofProblem(long)).toBeNull();
    expect(proofProblem(long)).toBeNull();
    expect(performance.now() - began).toBeLessThan(200);
  });
});

describe("the same check guards the ledger and finish", () => {
  it("closes an ask on a check and not on a claim, a guess or a list of changes", async () => {
    const store = await fresh();
    const { mine } = await recordAsks(store, "u", { project: "shop", run: "r1", asks: ["Rebuild the pricing page", "Add tests for the cart", "Write a launch post", "Fix the footer links"] }, NOW);
    const result = await settleAsks(store, "u", {
      run: "r1",
      updates: [
        { n: 1, state: "done", proof: "The pricing page works fine now" },
        { n: 2, state: "done", proof: "should be passing, I think" },
        { n: 3, state: "done", proof: "Wrote the launch post and updated the changelog" },
        { n: 4, state: "done", proof: "curl -I /terms and /privacy from the footer: both returned 200" },
      ],
    }, NOW);
    expect(result.settled.map((ask) => ask.id)).toEqual([mine[3].id]);
    expect(result.refused.map((entry) => entry.why)).toEqual([
      expect.stringMatching(/names no check \(it is a claim\)/),
      expect.stringMatching(/names no check \(it is a guess\)/),
      expect.stringMatching(/names no check \(it says what changed, not what was checked\)/),
    ]);
    // A refusal is short: a message of 36 asks must still fit in one reply.
    expect(Math.max(...result.refused.map((entry) => entry.why.length))).toBeLessThan(160);
  });

  it("records a run finished on a claim as not verified and says why once", async () => {
    const store = await fresh();
    const claimed = await startRun(store, "u", "builder", { request: "Fix the double charge on the checkout page", project: "shop" }, options);
    const loose = await finishRun(store, "u", "builder", { run: claimed.run, outcome: "done", summary: "Fixed the double charge", evidence: { proof: "it works fine now" } }, options);
    expect(loose).toMatchObject({ recorded: true, verified: false });
    expect((loose as { proof_not_counted?: string }).proof_not_counted).toMatch(/a claim.*what came back/);
    expect((loose as { next: string }).next).toMatch(/Do not call it verified/);

    const checked = await startRun(store, "u", "builder", { request: "Fix the broken image on the about page", project: "shop" }, options);
    const tight = await finishRun(store, "u", "builder", { run: checked.run, outcome: "done", summary: "Fixed the image path", evidence: { proof: "curl -I /img/team.jpg returned 200" } }, options);
    expect(tight).toMatchObject({ recorded: true, verified: true });
    expect((tight as { proof_not_counted?: string }).proof_not_counted).toBeUndefined();
  });
});
