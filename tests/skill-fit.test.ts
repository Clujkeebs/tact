import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { remember } from "@/lib/agent/memory";
import { startRun } from "@/lib/agent/run";
import { isAwayFromCode, isScreenWork, withoutLimits } from "@/lib/agent/skill-fit";
import { LocalStore } from "@/lib/store/local";

const dirs: string[] = [];
async function offered(request: string, project?: string): Promise<string[]> {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-fit-"));
  dirs.push(dir);
  const run = await startRun(new LocalStore(dir), "u", "pro", { request, ...(project ? { project } : {}) }, { appUrl: "https://tact.dev", now: new Date("2026-12-23T00:00:00.000Z") });
  return [...run.use.skills, ...run.use.more_skills].map((skill) => skill.id);
}

beforeAll(() => {
  process.env.AUTH_SECRET = "fit-test-secret-0123456789";
  process.env.API_KEY_PEPPER = "fit-test-pepper-0123456789";
});
afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("a skill that only shares words with the request is not sent", () => {
  it.each([
    ["Send Sam a message saying the demo moved to Friday", "git.message"],
    ["Check every step of the 6-part brief against the live site and the code, fix what is missing, and say what is proven and what waits on the owner.", "web.owner-photo-brief"],
    ["our snowflake bill doubled in october, find out why", "money.utility-bill-spike"],
    ["never email customers, partners or press without my ok. draft the outage notice", "auth.account-linking"],
    ["the endpoint must return within 200ms at p95", "api.rest-resources"],
    ["the images load twice, or sometimes not at all", "ui.button-states"],
    ["https://www.tactmcp.com/references/asme", "site.redirect-loop"],
    ["write an email to the caterer, we need vegetarian for 15 and one gluten free", "write.tone-shift"],
  ])("%s: not %s", async (request, wrong) => {
    expect(await offered(request)).not.toContain(wrong);
  });
});

describe("a skill about the request is still sent", () => {
  it.each([
    ["write a commit message for this", "git.message"],
    ["turn these meeting notes into action items", "biz.meeting-actions"],
    ["content plan for my blog", "blog.content-calendar"],
    ["improve my cv for a teaching job", "write.resume-bullets"],
    ["write alt text for all product photos, max 125 characters", "a11y.alt-text"],
    ["translate this letter to polish for my gran, keep the dates and names as they are", "write.translate-text"],
  ])("%s: %s", async (request, right) => {
    expect(await offered(request)).toContain(right);
  });
});

describe("what the user rules out is not what the request is about", () => {
  it.each([
    ["review the code, not the tests", "tests", "code"],
    ["leave the footer alone and redo the nav", "footer", "nav"],
    ["add a size guide but no popups, modals or new apps", "modals", "size guide"],
    ["Crop the team photos, no hats, no sunglasses, or busy walls", "walls", "photos"],
    ["do not touch auth, add the export button", "auth", "export button"],
  ])("%s", (request, out, kept) => {
    expect(withoutLimits(request)).not.toContain(out);
    expect(withoutLimits(request)).toContain(kept);
  });
  it.each(["users say they never get the password reset email", "no idea why the images load twice", "no one can log in since the update"])("a fault is not a limit: %s", (request) => {
    expect(withoutLimits(request)).toBe(request);
  });
});

describe("a saved number does not attach on one everyday word", () => {
  const withNumber = async (name: string, request: string) => {
    const dir = await mkdtemp(path.join(tmpdir(), "tact-number-"));
    dirs.push(dir);
    const store = new LocalStore(dir);
    const now = new Date("2026-12-23T00:00:00.000Z");
    await remember(store, "u", "pro", { kind: "fact", scope: "shop", text: `Key number: ${name} = 7` }, { now });
    const run = await startRun(store, "u", "pro", { request, project: "shop" }, { appUrl: "https://tact.dev", now });
    return run.contract.success_metric ?? "";
  };
  it.each([
    "Check every step of the brief against the live site and say what is proven",
    "Improve the message a new user sees after signing in",
  ])("%s", async (request) => {
    expect(await withNumber("misreads of the user's message, live", request)).not.toContain("misreads");
  });
  it("still attaches when the request is about it", async () => {
    expect(await withNumber("message misreads, live", "Improve how we handle message misreads")).toContain("misreads");
  });
});

describe("design skills come with design work only", () => {
  const DESIGN = ["conversion.audit-loop", "design.visual-hierarchy", "design.contrast-pass"];
  it.each([
    "Check every step of the 6-part brief against the live site and the code, fix what is missing, and say what is proven",
    "speed up the test suite",
    "improve my relationship with my teenage daughter",
    "improve my sales pitch",
    "no new tables, columns or indexes without my signoff, speed up the orders query",
  ])("none for: %s", async (request) => {
    const ids = await offered(request);
    for (const id of DESIGN) expect(ids).not.toContain(id);
  });
  it.each(["improve our pricing page", "make my website look better", "the checkout screen is cluttered, clean it up"])("still for: %s", (request) => {
    expect(isScreenWork(request)).toBe(true);
  });
  it("leaves out the skill for the part the user ruled out", async () => {
    const ids = await offered("review the code, not the tests");
    expect(ids).toContain("review.correctness");
    expect(ids).not.toContain("review.tests-in-diff");
  });
  it("sends nothing to pad a short list", async () => {
    expect(await offered("improve my sales pitch")).not.toContain("pay.stripe-tax");
  });
});

describe("a project in hand does not turn everything into code", () => {
  it.each(["improve my sales pitch", "improve my cover letter", "make my speech better"])("%s", async (request) => {
    expect(await offered(request, "shop")).not.toContain("code.read-first");
  });
  it.each(["speed up the import job", "improve the search results"])("still code: %s", async (request) => {
    expect(await offered(request, "shop")).toContain("code.read-first");
  });
  it.each(["improve the invoice email template", "improve our recipe parser", "the newsletter page needs work", "the sleep score is always 0 for new users"])("not writing: %s", (request) => {
    expect(isAwayFromCode(request)).toBe(false);
  });
});
