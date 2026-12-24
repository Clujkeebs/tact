import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { asksOfRun, openAsks, readAsks, recordAsks } from "../src/lib/agent/asks";
import { isProse, readDictation, readSpoken, spokenPrompt } from "../src/lib/agent/dictation";
import { fixVoice, saysCarryOn, splitAsks, standingRules } from "../src/lib/agent/intake";
import { nextStep, startMission } from "../src/lib/agent/mission";
import { finishRun, startRun } from "../src/lib/agent/run";
import { activeMissions } from "../src/lib/agent/slash";
import { ALWAYS_LOAD, INSTRUCTIONS, LEAN_INSTRUCTIONS, LOADED_FIRST, createTactMcpServer } from "../src/lib/mcp/server";
import { LocalStore } from "../src/lib/store/local";

const NOW = new Date("2026-12-22T12:00:00.000Z");
const options = { appUrl: "https://www.tactmcp.com", now: NOW };
const fresh = async () => new LocalStore(await mkdtemp(join(tmpdir(), "tact-first-")));
const THREE = "Fix the login page on mobile. Add a dark mode toggle to settings. Write a post about the new prices.";

async function listed(lean: boolean) {
  const server = createTactMcpServer({ store: await fresh(), userId: "u", apiKeyId: null, plan: "free", appUrl: options.appUrl, lean });
  const client = new Client({ name: "test", version: "1.0.0" });
  const [mine, theirs] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(theirs), client.connect(mine)]);
  return (await client.listTools()).tools;
}

describe("Tact is there from the first message of a chat", () => {
  it("marks the loop and the guide to load up front, and nothing else", async () => {
    const full = await listed(false);
    expect(full.filter((tool) => tool._meta?.["anthropic/alwaysLoad"] === true).map((tool) => tool.name).sort()).toEqual([...LOADED_FIRST].sort());
    // Loaded up front, a description keeps 4,096 characters and the rest is cut.
    for (const tool of full.filter((entry) => LOADED_FIRST.has(entry.name))) expect(tool.description!.length, tool.name).toBeLessThan(4096);
    const lean = await listed(true);
    expect(lean.find((tool) => tool.name === "use")?._meta).toEqual(ALWAYS_LOAD);
    expect(lean.find((tool) => tool.name === "start")?._meta).toEqual(ALWAYS_LOAD);
  });

  it("says to call start first, before anything else in the instructions", () => {
    for (const text of [INSTRUCTIONS, LEAN_INSTRUCTIONS]) expect(text.indexOf("call start before you answer")).toBeLessThan(350);
  });

  it("reads tagged as Tact only where it stands for it", () => {
    expect(fixVoice("use tagged to improve my site").text).toBe("use tact to improve my site");
    expect(fixVoice("improve tagged with tagged").text).toBe("improve tact with tact");
    for (const text of ["show photos with tagged people", "the post is tagged with sale", "tagged users should get an email", "use tagged images"]) expect(fixVoice(text).fixed, text).toBe(false);
  });
});

describe("what the user said is read as theirs, and kept", () => {
  it("does not take a pasted email for the user's own asks", () => {
    const email = `${"Please add the report to the site. Fix the numbers on page two. ".repeat(40)}`;
    expect(isProse(`Subject: Changes\nHi Dana,\n${email}\nKind regards, Lee`)).toBe(false);
  });

  it("drops an ask the user takes back, and only that one", () => {
    const read = readDictation("Add a coupon box to the checkout. Fix the login page on mobile. Write a post about the new prices. Actually forget the coupon box. Also add a dark mode toggle to the settings page.");
    const jobs = (read?.jobs ?? []).join(" | ");
    expect(jobs).toContain("login page");
    expect(jobs).toContain("dark mode");
    expect(jobs).not.toContain("coupon");
  });

  it("does not make a standing rule of a one-off", () => {
    expect(standingRules("For this email only, never mention the price.")).toEqual([]);
    expect(standingRules("From now on, never mention the price in emails.")).toHaveLength(1);
  });

  it("tells something to fix from a way of working when a sentence starts with stop", () => {
    for (const fix of [
      "Stop Tact reminding the owner about things only the agent can do, and add VS Code to the guide",
      "Stop the cart from losing items when the page reloads",
      "stop the header from being cut off on phones",
    ]) expect(standingRules(fix), fix).toEqual([]);
    for (const rule of ["Stop using em dashes in my copy", "Stop the emojis in replies", "stop me from pushing to main", "Stop asking me questions", "Stop and ask if something is unclear"]) expect(standingRules(rule), rule).toHaveLength(1);
    expect(standingRules("Stop using em dashes, and add a README")).toEqual(["Stop using em dashes"]);
  });

  it("keeps every order, not only the ones that open with a common verb", () => {
    expect(splitAsks("Stop the cart from losing items when the page reloads. Add a README to the repo. Ship it.")).toHaveLength(3);
    expect(splitAsks("Fix the header. Redo the about page. Compress the hero image. Translate the menu to Spanish.")).toHaveLength(4);
    const spoken = readSpoken("Stop the cart from losing items when the page reloads, and add a README to the guide on running it locally. Ship it and check it live.");
    expect(spoken?.jobs).toHaveLength(3);
    expect(spokenPrompt(spoken!)).toMatch(/^Goal: do all 3 asks below\./);
    // Limits and facts are not jobs.
    expect(splitAsks("Fix the header. Import is slow on Mondays. Stop using emojis. Add a footer.")).toHaveLength(2);
  });

  it("keeps two asks that differ in what they are about", async () => {
    const store = await fresh();
    await recordAsks(store, "u", { project: "shop", run: "r1", asks: ["Write a post about pricing", "Write a post about security"] }, NOW);
    expect((await readAsks(store, "u")).map((ask) => ask.n)).toEqual([1, 2]);
  });
});

describe("a mission and its run", () => {
  it("does not jump to the end because a proof mentions an earlier failure", () => {
    const opened = startMission({ kind: "feature", goal: "Three things for shop", jobs: ["Fix the login", "Add dark mode", "Write the post"] } as never);
    let token = opened.mission;
    token = nextStep({ mission: token, outcome: "done", note: "Listed the three jobs and their checks", evidence: { proof: "Read the message again: three asks, each with a check named" } }).mission;
    const after = nextStep({ mission: token, outcome: "done", note: "Fixed login", evidence: { proof: "npx vitest run login: 12 passed, 0 failed; 1 failed before the fix" } });
    expect(after.step?.id).toBe("job2");
  });

  it("carries on with the saved asks when the user only says continue, and ends the mission with the run", async () => {
    const store = await fresh();
    const run = await startRun(store, "u", "builder", { request: THREE, project: "shop" }, options);
    expect(saysCarryOn("Coutniue")).toBe(true);
    const again = await startRun(store, "u", "builder", { request: "continue", project: "shop" }, options);
    expect(JSON.stringify(again)).toContain("dark mode");
    const asks = asksOfRun(await readAsks(store, "u"), run.run_id);
    const closed = await finishRun(store, "u", "builder", {
      run: run.run, outcome: "done", summary: "All three are live",
      evidence: { proof: "npx vitest run: exit code 0, 40 passed" },
      asks: asks.map((ask) => ({ id: ask.id, state: "done" as const, proof: `Opened the page for ask ${ask.n}: it showed the change at 390 px and 1440 px` })),
    }, options);
    expect(closed).toMatchObject({ recorded: true, outcome: "done" });
    expect(await openAsks(store, "u", "shop")).toEqual([]);
    expect((await activeMissions(store, "u")).filter((mission) => mission.run === run.run_id)).toEqual([]);
  });
});
