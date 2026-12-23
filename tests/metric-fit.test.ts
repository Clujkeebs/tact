import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { startRun, StartInput } from "../src/lib/agent/run";
import { LocalStore } from "../src/lib/store/local";

async function metric(request: string, project = "global") {
  const dir = mkdtempSync(path.join(tmpdir(), "tact-metric-"));
  try {
    const run = (await startRun(new LocalStore(dir), "u", "pro", StartInput.parse({ request, project }), {} as never)) as { contract: { success_metric?: string } };
    return run.contract.success_metric ?? "";
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("a number guessed from one word is left out when it cannot measure the request", () => {
  it.each([
    "fix the spelling mistakes across the site but leave the quotes from customers alone",
    "improve my posture",
    "make my resume better",
    "grow my hair faster",
    "improve the pacing of my novel, chapter 2 is slow",
    "break down the cost of a loft conversion",
    "fix the conversion of cents to dollars in formatPrice",
    "we get 200 spam signups a day, add a captcha but not on the mobile app",
    "write a poem about launch day at nasa",
    "launch party ideas for 40 guests",
    "launch the dev server",
    "Make me a slide outline on what a software release train is",
    "Add a slow motion option to the video player, 0.25x and 0.5x",
    "create a dnd campaign set in a sunken city",
    "the campaign model has a circular import",
    "improve our customer service",
    "improve my sales pitch",
    "fix the null error on the car page",
    "the sleep score is always 0 for new users",
  ])("%s", async (request) => expect(await metric(request)).toBe(""));

  it.each(["dont redesign it just fix the spacing", "improve my chess rating app icon copy", "optimize my stock portfolio for dividends"])("in a project: %s", async (request) =>
    expect(await metric(request, "my-shop")).not.toMatch(/repeatable check|one number/));

  it("never gives the placeholder", async () => {
    for (const request of ["improve our onboarding", "optimize the bundle", "improve my tiktok hook", "improve our reviews"]) expect(await metric(request)).not.toMatch(/one number the user cares/);
  });
});

describe("a number that does measure the request stays", () => {
  it.each([
    ["speed up our ci pipeline", /median of 5 runs/],
    ["make the search faster", /median of 5 runs/],
    ["the recipes endpoint is slow", /median of 5 runs|failing case/],
    ["improve my signup rate", /conversion rate|signup rate/],
    ["make the landing page convert better", /conversion/],
    ["get more people to sign up on my site", /conversion/],
    ["launch my course on teachable", /launch-day/],
    ["plan the launch of my furniture brand", /launch-day/],
    ["paid ads for my gym", /signups from each channel/],
    ["improve my sales", /revenue per week/],
    ["improve our support response rate", /^support response rate$/],
    ["improve our retention", /^retention$/],
    ["improve my credit score", /^credit score$/],
    ["my site is slow", /page load time/],
    ["lighthouse score is 54, get it to 90", /^lighthouse score/],
    ["improve page performance on the pricing page", /page load time/],
    ["optimize this query, it takes 9 seconds", /query/],
    ["train a model on my data faster", /median of 5 runs/],
    ["launch my new song", /launch-day/],
    ["Launch week for our hot sauce: posts, emails, the lot. Goal is 500 preorders", /^preorders, target 500$/],
    ["The booking page for our B&B takes forever on phones, speed it up", /page load time/],
    ["improve customer service response time", /response time/],
  ])("%s", async (request, expected) => expect(await metric(request)).toMatch(expected));
});
