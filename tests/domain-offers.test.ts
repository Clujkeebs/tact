import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startRun } from "../src/lib/agent/run";
import { DOMAIN_WORDS } from "../src/lib/agent/skill-domains";
import { SKILLS } from "../src/lib/agent/skills";
import { LocalStore } from "../src/lib/store/local";

/** What start offers for images, games, edits, writing, money, media, life and office work, and when it must offer none of them. */
let dir = "";
let store: LocalStore;
beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "tact-domains-"));
  store = new LocalStore(dir);
});
afterAll(() => rm(dir, { recursive: true, force: true }));

const PACKS = ["img", "game", "edit", "write", "money", "media", "life", "work"];
let user = 0;
async function offered(request: string): Promise<string[]> {
  const reply = (await startRun(store, `u${(user += 1)}`, "pro", { request }, { appUrl: "https://tact.test", now: new Date("2026-12-23T10:00:00Z") })) as unknown as { use?: { skills?: { id: string }[]; more_skills?: { id: string }[] } };
  return [...(reply.use?.skills ?? []), ...(reply.use?.more_skills ?? [])].map((skill) => skill.id);
}
const prefix = (id: string) => id.split(".")[0];

describe("a request about the subject gets a skill from its pack", () => {
  it.each([
    ["generate an image of a red fox in snow for my book cover", "img"],
    ["make a transparent sprite sheet picture for my game character", "img"],
    ["the hands in the picture look wrong, fix the ai image", "img"],
    ["make me a platformer game about a frog", "game"],
    ["the jump feels floaty in my unity game", "game"],
    ["build a roblox obby with 20 stages", "game"],
    ["edit this jupyter notebook to load the new data", "edit"],
    ["undo the last change to this file and keep the rest", "edit"],
    ["resolve the merge conflicts in this branch", "edit"],
    ["write a cover letter for a barista job", "write"],
    ["write a short story about a lighthouse keeper", "write"],
    ["rewrite this email so it sounds like me", "write"],
    ["help me make a monthly budget and pay off debt", "money"],
    ["negotiate my rent increase with the landlord", "money"],
    ["write a youtube video script about coffee", "media"],
    ["edit my podcast episode and write show notes", "media"],
    ["make me a weekly meal plan for two people", "life"],
    ["make me a workout plan for beginners", "life"],
    ["plan a birthday party for my daughter", "life"],
    ["write an excel formula to sum sales by month", "work"],
    ["turn these meeting notes into action items", "biz"],
  ])("%s", async (request, pack) => {
    expect((await offered(request)).map(prefix)).toContain(pack);
  });
});

it.each(["make me a workout plan for beginners", "write a tiktok script about coffee", "write me a short story about a fox"])("gives no code skills for: %s", async (request) => {
  expect((await offered(request)).filter((id) => ["code", "test", "debug"].includes(prefix(id)))).toEqual([]);
});

describe("other work gets none of these packs", () => {
  it.each([
    "website for a car dealer",
    "build a workout plan generator component",
    "write a script that renames files",
    "landing page for a moving company",
    "build a budgeting app in react native",
    "grant database permissions to a user",
    "fix the login redirect loop",
    "the api returns 500 when the cart is empty",
    "add pagination to the orders table",
    "write unit tests for the invoice parser",
    "deploy the server to railway",
    "print the total to the console",
    "the video player component does not resize",
    "fix the streaming response in the chat endpoint",
    "add a birthday field to the signup form",
    "write a python script that parses csv files",
    "why is my docker build slow",
    "add a settings page with a dark mode toggle",
    "explain game theory",
    "what is the capital of france",
    "upgrade next.js to the latest version",
    "speed up the sql query on the dashboard",
    "make a recipe app landing page",
    "add stripe subscriptions to the backend",
    "make the header sticky on mobile",
    "set up ci for this repo",
  ])("%s", async (request) => {
    expect((await offered(request)).filter((id) => PACKS.includes(prefix(id)))).toEqual([]);
  });
});

it("every gated prefix belongs to a pack in the library", () => {
  const known = new Set(SKILLS.map((skill) => prefix(skill.id)));
  expect(Object.keys(DOMAIN_WORDS).filter((id) => !known.has(id))).toEqual([]);
});
