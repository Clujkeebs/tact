import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { heardFact, readHeard, soundGap, taughtWords } from "@/lib/agent/heard-words";
import { readMemories, remember } from "@/lib/agent/memory";
import { finishRun, startRun } from "@/lib/agent/run";
import { LocalStore } from "@/lib/store/local";

const pair = (heard: string, meant: string) => ({ heard, meant });

describe("learning a misheard word from the user's own words", () => {
  it.each([
    ["when I say tagged I mean Tact", pair("tagged", "Tact")],
    ["voice typing writes tagged instead of Tact", pair("tagged", "Tact")],
    ["it keeps writing clues keeps when I say Cluj Keebs", pair("clues keeps", "Cluj Keebs")],
    ["dictation hears Kestrel as castrol", pair("castrol", "Kestrel")],
    ["I said Tact not tagged fix the page", pair("tagged", "Tact")],
    ["no, not tagged, I meant Tact", pair("tagged", "Tact")],
    ["it's Kiosk, not key osk", pair("key osk", "Kiosk")],
    ['"super bass" should be "Supabase"', pair("super bass", "Supabase")],
  ])("%s", (message, expected) => {
    expect(taughtWords(message)).toEqual([expected]);
  });
  it("knows the account's own names in lower case", () => {
    expect(taughtWords("i said tact not tagged")).toEqual([]);
    expect(taughtWords("i said tact not tagged", ["tact"])).toEqual([pair("tagged", "tact")]);
  });
  it.each([
    "when I say ship I mean deploy to production",
    "I said Tuesday not Thursday",
    "I meant the blue one not the green one",
    "I meant Mark not Mike",
    "it's fifteen, not fifty",
    "i said cart not card",
    "voice typing writes now instead of not",
    "it's a bug, not a feature",
    "I meant import, not export",
    "change the header to a hero",
    "turn the list into a table",
  ])("learns nothing from: %s", (message) => {
    expect(taughtWords(message)).toEqual([]);
  });
  it("saves no word it is unsure of", () => {
    expect(taughtWords('The Zoom transcript of Priya\'s talk wrote "cash" every time she said "cache"')).toEqual([]);
    expect(taughtWords("its Siobhan. not shavon. my phone always does this")).not.toContainEqual(pair("shavon. my", "Siobhan"));
  });
  it("tells alike from unlike", () => {
    expect(soundGap("tagged", "Tact")).toBe(0);
    expect(soundGap("ship", "deploy")).toBeGreaterThan(0.34);
  });
});

describe("reading a request with the words put right", () => {
  const taught = [pair("tagged", "Tact"), pair("clues keeps", "Cluj Keebs")];
  it.each([
    ["improve tagged with better tests", "improve tagged with better tests"],
    ["make tagged better and post about clues keeps", "make Tact better and post about Cluj Keebs"],
    ["show photos where people are tagged with a name", "show photos where people are tagged with a name"],
    ['rename the label "tagged" on the page', 'rename the label "tagged" on the page'],
    ["fix src/tagged/index.ts in tagged", "fix src/tagged/index.ts in Tact"],
    ["set up cloud code with super base", "set up Claude Code with Supabase"],
    ["use Google Cloud Code for this", "use Google Cloud Code for this"],
    ["return a jason file", "return a JSON file"],
    ["email Jason about lunch", "email Jason about lunch"],
    ["I said Tact not tagged", "I said Tact not tagged"],
  ])("%s", (request, expected) => {
    expect(readHeard(request, taught).text).toBe(expected);
  });
});

describe("start and finish", () => {
  const dirs: string[] = [];
  const options = { appUrl: "https://tact.dev", now: new Date("2026-12-23T00:00:00.000Z") };
  const account = async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "tact-heard-"));
    dirs.push(dir);
    return new LocalStore(dir);
  };
  beforeAll(() => {
    process.env.AUTH_SECRET = "heard-test-secret-0123456789";
    process.env.API_KEY_PEPPER = "heard-test-pepper-0123456789";
  });
  afterAll(async () => {
    await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
  });
  const facts = async (store: LocalStore) => (await readMemories(store, "u")).map((memory) => memory.text).filter((text) => text.startsWith("Voice typing:"));

  it("learns in one chat, by voice, and reads the next request right in every project", async () => {
    const store = await account();
    const first = await startRun(store, "u", "pro", { request: "no I said Kiosk not key osk", origin: "voice", project: "one" }, options);
    expect(first.saved?.map((entry) => entry.text)).toContain(heardFact(pair("key osk", "Kiosk")));
    const next = await startRun(store, "u", "pro", { request: "add a refund button to key osk", project: "two", client: "cursor" }, options);
    expect(next.contract.real_goal).toContain("Kiosk");
    expect(next.contract.assumptions.join(" ")).toContain('"key osk" as "Kiosk"');
  });
  it("learns from a correction reported at finish", async () => {
    const store = await account();
    const run = await startRun(store, "u", "pro", { request: "fix the header on castrol" }, options);
    await finishRun(store, "u", "pro", { run: run.run, outcome: "partial", summary: "Wrong project", user_feedback: ["I said Kestrel, not castrol"], feedback_origin: "voice" }, options);
    expect(await facts(store)).toEqual([heardFact(pair("castrol", "Kestrel"))]);
  });
  it("takes the pair the agent read, and only with a name the user said", async () => {
    const store = await account();
    await startRun(store, "u", "pro", { request: "no not shove on, her name is Siobhan", origin: "voice", heard_words: [{ heard: "shove on", meant: "Siobhan" }] }, options);
    await startRun(store, "u", "pro", { request: "fix the footer links", heard_words: [{ heard: "footer", meant: "Invented" }] }, options);
    expect(await facts(store)).toEqual([heardFact(pair("shove on", "Siobhan"))]);
    const next = await startRun(store, "u", "pro", { request: "send shove on the notes from today" }, options);
    expect(next.contract.real_goal).toContain("Siobhan");
  });
  it("leaves an everyday word alone and tells the agent what it may be", async () => {
    const store = await account();
    await remember(store, "u", "pro", { kind: "fact", text: heardFact(pair("need", "Knead")) }, { source: "user", now: options.now });
    const run = await startRun(store, "u", "pro", { request: "i need a flyer for need" }, options);
    expect(run.contract.real_goal.toLowerCase()).toContain("i need a flyer");
    expect(run.contract.assumptions.join(" ")).toContain('"need" may be "Knead"');
  });
  it("keeps several words apart, and the newest meaning of one", async () => {
    const store = await account();
    for (const text of [pair("tagged", "Tact"), pair("castrol", "Kestrel"), pair("tagged", "Tacked")]) await remember(store, "u", "pro", { kind: "fact", text: heardFact(text) }, { source: "user", now: options.now });
    expect((await facts(store)).sort()).toEqual([heardFact(pair("castrol", "Kestrel")), heardFact(pair("tagged", "Tacked"))]);
  });
  it("does not learn when the words are for this task only or may not be the user's", async () => {
    const store = await account();
    await startRun(store, "u", "pro", { request: "I said Kiosk not key osk", duration: "task" }, options);
    await startRun(store, "u", "pro", { request: "I said Kiosk not key osk", origin: "uncertain" }, options).catch(() => undefined);
    expect(await facts(store)).toEqual([]);
  });
});
