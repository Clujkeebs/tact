import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { startRun, StartInput } from "../src/lib/agent/run";
import { LocalStore } from "../src/lib/store/local";

async function read(request: string, project = "my-shop") {
  const dir = mkdtempSync(path.join(tmpdir(), "tact-sort-"));
  try {
    const run = (await startRun(new LocalStore(dir), "u", "pro", StartInput.parse({ request, project }), {} as never)) as { understood: { kind: string }; done_when: string[] };
    return { kind: run.understood.kind, done: run.done_when.join("\n") };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("a refactor that never says refactor", () => {
  it.each([
    "OrderService is 1,400 lines now. Split it into pricing, fulfilment and notifications, and keep every public method signature as is.",
    "There are three copies of formatCurrency floating around in web/, can you collapse them into one helper? They all do the same thing.",
    "I can't follow the nested ifs in validateShipment(). Flatten it with early returns, same results for every input.",
    "Could you break up utils.py? It's become a junk drawer and I'd like modules named for what's in them.",
    "swap the magic numbers in the retry logic for named constants",
    "Split checkout.js into smaller files please. Nothing about how checkout works should change.",
    "The css file has loads of rules nothing uses. Strip those out, pages must look the same after.",
    "Rename getStuff and doThing to names that say what they do, and update the callers.",
  ])("%s", async (request) => {
    const { kind, done } = await read(request);
    expect(kind).toBe("refactor");
    expect(done).toMatch(/Behaviour is unchanged/);
  });
});

describe("a fault told without the word bug", () => {
  it.each([
    "The CSV export drops the last row every time. Feels like an off by one.",
    "Customers are being charged twice if they double click Pay. Need this patched today, minimal diff.",
    "The search box returns nothing if you type an apostrophe, e.g. O'Neill.",
    "The apple pay button vanished on iphones after yesterdays update",
    "contact form says thank you but nothing arrives in my inbox, checked spam as well",
    "Order confirmation emails stopped going out on Tuesday and I've had five people ask if their payment went through.",
  ])("%s", async (request) => expect((await read(request)).kind).toBe("bugfix"));
});

describe("removing, moving and speeding up, said in other words", () => {
  it.each([
    ["Get rid of the onboarding tour. Nobody finishes it and people complain.", /gone everywhere/],
    ["Remove PayPal from checkout. Cards and Apple Pay stay.", /gone everywhere/],
    ["Take out the Mailchimp signup popup and the script behind it, I've cancelled the account", /gone everywhere/],
    ["convert this express app to fastify", /worked before/],
    ["Port the admin panel from Vue 2 to React, one screen at a time, starting with Users.", /worked before/],
    ["Swap Redux out for Zustand across the app, I've already done the cart store as an example.", /worked before/],
    ["The dashboard takes 9 seconds to load for our biggest customer. I'd like it under 2.", /before and after/],
    ["pandas script chews through the sales file in 50 min, any way to speed it up? output has to be the same", /before and after/],
  ])("%s", async (request, expected) => expect((await read(request)).done).toMatch(expected));
});

describe("everyday words that look like software work are left alone", () => {
  it.each([
    "split the bill between the three of us, same amount for everyone",
    "break up the chocolate into smaller pieces for the brownies, how small?",
    "remove red wine from a white shirt",
    "get rid of ants in the kitchen",
    "move from Leeds to London, what do I need to do",
    "translate this letter from french to english",
    "why is my useEffect running twice",
    "put it in utils.ts, no actually in helpers.ts",
    "Pull the SQL out of the view layer and put it behind a repository.",
    "delete the feature flag, wait dont delete it, just turn it off",
    "ask me before you edit, remove, or reorder any steps in the onboarding flow",
    "estimate how long it would take to move to graphql, dont write code",
    "translate the vet clinic site into spanish with next-intl",
    "the train takes 2 hours, is there a faster way",
    "take the skin off a butternut squash",
    "switch from coffee to tea without headaches",
  ])("%s", async (request) => {
    const { kind, done } = await read(request, "global");
    expect(["refactor", "bugfix"]).not.toContain(kind);
    expect(done).not.toMatch(/gone everywhere|worked before works|Behaviour is unchanged|both numbers are reported/);
  });
  it("a new thing to build stays a feature", async () => {
    expect((await read("add a button that removes an item from the cart")).kind).toBe("feature");
    expect((await read("add an export button that returns nothing but the visible rows")).kind).toBe("feature");
  });
});

describe("something on a screen that looks broken is a bug", () => {
  it.each([
    "the menu overlaps the logo on mobile, fix that, and make the footer sticky",
    "the modal is cut off on iphone, sort it",
    "the dropdown opens behind the video",
    "the footer floats in the middle of the page on short pages",
    "the date shows as NaN on the orders page, can you fix that and add a test for it",
    "the total shows as undefined in the cart",
  ])("%s", async (request) => {
    expect((await read(request)).kind).toBe("bugfix");
  });

  it.each([
    "make the footer sticky",
    "the header is overlapping the menu on my phone and don't change any code, just tell me why",
    "the logo is cut off on the printed flyer, fix it",
    "my two meetings overlap on the calendar, move one",
    "redesign the pricing page, the cards overflow on mobile",
    "add a modal that shows behind the header when scrolling",
    "improve the pricing page, the cards overlap and it looks dated",
  ])("is not one: %s", async (request) => {
    expect((await read(request)).kind).not.toBe("bugfix");
  });
});
