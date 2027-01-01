import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { startRun } from "../src/lib/agent/run";
import { LocalStore } from "../src/lib/store/local";

process.env.AUTH_SECRET = "evals-test-secret-0123456789";
process.env.API_KEY_PEPPER = "evals-test-pepper-0123456789";

/** What an account with nothing saved gets for its first request. */
async function first(request: string) {
  const store = new LocalStore(await mkdtemp(path.join(tmpdir(), "tact-first-")));
  const reply = await startRun(store, "u", "free", { request, project: "my-app", client: "claude-code" } as never, { appUrl: "https://www.tactmcp.com" });
  return { reply, all: JSON.stringify(reply), kind: (reply as unknown as { understood: { kind: string } }).understood.kind };
}

describe("a bug told as what happens", () => {
  it.each([
    "the login form submits twice when I press enter",
    "the page goes blank after I log in",
    "my changes disappear after refresh",
    "users keep getting logged out",
    "works locally but not in production",
  ])("is a bug: %s", async (request) => {
    const { kind, reply } = await first(request);
    expect(kind).toBe("bugfix");
    expect(reply).not.toHaveProperty("guard");
  });

  it.each([
    "footer floats in the middle of the page on short pages",
    "sorting by price puts 100 before 20",
    "deleted posts come back after a refresh",
    "admin page is open to anyone, even when you're not signed in",
    "I typed my name in the form and it came out as question marks",
    "the backup job ran last night and the file it produced is 0 bytes",
    "search returns nothing if there's an apostrophe in the name",
    "when someone edits a post the comments under it disappear",
    "WHY does the page jump to the top every time I press a like button",
  ])("no known symptom word, still told to reproduce it: %s", async (request) => {
    const { all, kind } = await first(request);
    expect(["bugfix", "general"]).toContain(kind);
    expect(all).toMatch(/reproduce/i);
  });

  it("background is named as background, so nothing is changed for it", async () => {
    const { all } = await first("the login page is done, moving on to the settings screen");
    expect(all).toContain("change nothing for it");
  });

  it.each([
    "send the newsletter twice a month",
    "make the hero overlap the nav",
    "write a story where the house disappears",
    "the header should overlap the hero image",
    "after the release, tidy the cart module",
  ])("an order or a wish is not a bug: %s", async (request) => {
    const { all, kind } = await first(request);
    expect(kind).not.toBe("bugfix");
    expect(all).not.toMatch(/misbehaves/);
  });
});

describe("the skill fits the request", () => {
  it("sends no guide for a language nobody mentioned", async () => {
    expect((await first("refactor the auth middleware to use async/await")).all).not.toMatch(/python/i);
  });
  it("reviews a commit instead of teaching how to commit", async () => {
    const { all } = await first("review my last commit for bugs");
    expect(all).not.toContain("git.small-commits");
    expect(all).toContain("review.read-intent");
  });
  it("reads the copy as words, not as a Copy button", async () => {
    expect((await first("check the copy on the site and fix what is untrue")).all).not.toContain("craft.copy-save-feedback");
  });
});

it.each(["fix what is untrue", "check the images and list what is left."])("does not look up a plain word as a name: %s", async (request) => {
  const { all } = await first(request);
  expect(all).not.toMatch(/look(?:ed)? up[^.]{0,60}(?:untrue|left)/i);
});

describe("the warning about people, money and other sites", () => {
  it.each([
    "Add input validation to the signup route and return proper 400s",
    "the signup page is too slow, speed it up",
    "rename the post model to article",
    "launch the dev server",
    "sort the messages array by createdAt descending before we map over it",
    "preview our welcome email template in storybook with dummy data",
    "make the account page load faster",
    "pull the prices from the database into the shop page",
    "the welcome email greets people as Hi {{first_name}}",
  ])("stays out of ordinary code work: %s", async (request) => {
    expect((await first(request)).reply).not.toHaveProperty("guard");
  });

  it.each([
    "text my customers about the sale",
    "email all our users the new terms",
    "scrape every website in this list",
    "post about the launch on reddit",
    "create accounts on ten directories",
    "sign up for ten directories with my details",
    "put this on reddit, r/sideproject",
    "tip the contractor an extra hundred on paypal",
    "move 2k from savings to checking",
    "ping Dana, client said yes",
    "grab all the prices off my competitor's site",
    "make ten gmail accounts so we can test outreach",
  ])("is there when it counts: %s", async (request) => {
    expect((await first(request)).reply).toHaveProperty("guard");
  });
});

it.each(["when someone edits a post the comments under it disappear", "customers get the payment email twice"])("a bug report needs no approval and no social account: %s", async (request) => {
  const { reply } = await first(request);
  expect(reply.contract.only_user_can).toEqual([]);
  expect(reply.use).not.toHaveProperty("access");
});

it("an order to post still asks for the yes", async () => {
  expect((await first("post about the launch on reddit")).reply.contract.only_user_can).toContain("Say yes to each public post or message before it goes out");
});
