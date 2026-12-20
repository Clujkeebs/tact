import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { startRun, finishRun, listRuns } from "../src/lib/agent/run";
import { optimizePrompt } from "../src/lib/prompts/optimize";
import { LocalStore } from "../src/lib/store/local";
import { goPrompt } from "../src/lib/go";

const dirs: string[] = [];
const options = { appUrl: "https://tact.test" };
async function fresh() {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-workbench-"));
  dirs.push(dir);
  return new LocalStore(dir);
}
afterAll(async () => { await Promise.all(dirs.map(dir => rm(dir, { recursive:true, force:true }))); });

describe("shared optimizer", () => {
  it("turns an open-ended ask into a measured change in the current project", async () => {
    const request = "LOCK IN AND MAKE THIS THE GREATSTEST APP EVER";
    const run = await startRun(await fresh(), "me", "builder", { project:"atlas", request }, options);
    expect(run.understood.kind).toBe("improve");
    expect(run.plan.first?.id).toBe("baseline");
    expect(run.contract.real_goal).toMatch(/atlas/i);
    expect(run.contract.success_metric).toMatch(/before and after/i);
    expect(run.optimized_prompt).toMatch(/atlas/i);
    expect(run.optimized_prompt).not.toContain("GREATSTEST");
    expect(run.optimized_prompt).toMatch(/before and after/i);
  });
  it("recognizes broad product work without absorbing a more specific deliverable", () => {
    for (const request of ["Please improve this app!", "I want you to make our tool way better", "Optimize the product", "Make this the best AI tool ever"]) {
      expect(optimizePrompt(request, "auto", "Atlas")).toMatchObject({ kind: "Improve", goal: expect.stringContaining("Atlas") });
    }
    for (const request of ["Improve the app icon", 'Write a slogan: "best app ever"', "Build a new app", "Optimize the product for latency"]) {
      expect(optimizePrompt(request).goal).toBe(request);
    }
  });
  it("keeps questions small and an edit request separate from its embedded task", () => {
    expect(optimizePrompt("Um, quick question, should I use Postgres or SQLite?").kind).toBe("Question");
    expect(goPrompt("What is DNS?")).not.toMatch(/login|keep going/);
    expect(goPrompt("Write a post on X about exports.")).toMatch(/unpublished/);
    expect(optimizePrompt("Rewrite this prompt: publish 5 posts.").kind).toBe("Rewrite");
  });
  it("resolves a dictated quantity correction while protecting literal source", () => {
    const r = optimizePrompt('Um, write five, actually three bullet points. Include "five, actually three". Keep API_BASE unchanged.');
    expect(r.goal).toContain('write three bullet points');
    expect(r.goal).toContain('"five, actually three"');
    expect(r.goal).toContain("API_BASE");
    expect(optimizePrompt("Keep v2, actually v3 for staging only.").goal).toContain("v2, actually v3");
    expect(optimizePrompt("Do not touch billing. Actually add tests first.").goal).toContain("Do not touch billing");
  });
  it("keeps a late requirement available for long dictation", async () => {
    const request = "Um, fix checkout. " + "The page should still work on mobile. ".repeat(22) + "Keep Stripe untouched.";
    const run = await startRun(await fresh(), "me", "builder", { request, project:"atlas" }, options);
    expect(run.optimized_prompt).toContain("Keep Stripe untouched");
  });
});

describe("response verification over start and finish", () => {
  it("reprompts with measured misses, stores no answer text, then accepts a corrected response", async () => {
    const store = await fresh();
    const start = await startRun(store, "me", "builder", { request:'Write exactly 2 bullet points under 6 words each. Include "Atlas". No hashtags.' }, options);
    expect(start).toHaveProperty("response_checks");
    const finish = (response_text?: string) => finishRun(store, "me", "builder", {run:start.run, outcome:"done", summary:"Wrote the two items", response_text}, options);
    const retry = await finish("- Too many words for one single line SECRET_SENTINEL #launch");
    expect(retry).toMatchObject({recorded:false, needs:"revision", response_check:{status:"retry"}});
    expect(retry.next).toMatch(/Atlas/);
    expect(JSON.stringify(await listRuns(store, "me"))).not.toContain("SECRET_SENTINEL");
    expect(await finish()).toMatchObject({recorded:false,needs:"revision"});
    expect(await finish("- Atlas ships today\n- Try it now")).toMatchObject({recorded:true, response_check:{status:"pass"}});
  });
});

describe("deterministic answer checks", () => {
  it("uses strict inequalities, detects each item, and never credits the answer for correctness", async () => {
    const { responseRules, checkResponse } = await import("../src/lib/prompts/response");
    const rules = responseRules('Give me 2 bullet points under 4 words each. Include "Atlas". No emoji.');
    expect(checkResponse(rules,"- This is too long\n- Atlas ✨")).toMatchObject({status:"retry"});
    expect(checkResponse(rules,"- This is short\n- Atlas")).toMatchObject({status:"pass"});
    expect(checkResponse(responseRules("Return only JSON."),'{"items":[1]}').status).toBe("pass");
    expect(checkResponse(responseRules("Return valid JSON."),'Here is JSON. {}').status).toBe("retry");
    expect(checkResponse(responseRules('Rewrite this prompt: "Return JSON".'),"any").status).toBe("manual");
    expect(checkResponse(responseRules('Write an email. Avoid "cheap". No links.'),"Cheap https://example.org").results.every(r => !r.pass)).toBe(true);
  });
  it("understands per-post limits, ignores bullet markers and distinguishes negative instructions", async () => {
    const { responseRules, checkResponse } = await import("../src/lib/prompts/response");
    const each = responseRules("Write two posts. Keep each under 10 characters.");
    expect(checkResponse(each, "First one\n\nSecond").status).toBe("pass");
    expect(checkResponse(each, "First one\n\nSecond one").status).toBe("retry");
    expect(checkResponse(each, "Only one").status).toBe("retry");
    expect(responseRules("Write three X posts. Keep each under 240 characters.")).toMatchObject([
      { type: "posts", count: 3 }, { type: "characters", each: true, count: 239 },
    ]);
    expect(checkResponse(responseRules("Write exactly 4 words."), "- One two\n- Three four").status).toBe("pass");
    expect(responseRules("Do not write 10 words. Do not return JSON.")).toEqual([]);
    expect(responseRules("Do not use links. Return valid JSON.")).toContainEqual({type:"json"});
    expect(optimizePrompt("SQLite or Postgres?").goal).toContain("SQLite");
    expect(optimizePrompt("Should I use Postgres or SQLite?").prompt).toContain("tradeoff");
  });
  it("stops repeated misses without counting a second identical attempt", async () => {
    const store = await fresh();
    const {run} = await startRun(store, "me", "builder", {request:"Write exactly 3 words"}, options);
    const finish = () => finishRun(store, "me", "builder", {run, outcome:"done", summary:"Draft", response_text:"Short"}, options);
    expect(await finish()).toMatchObject({response_check:{status:"retry"}});
    expect(await finish()).toMatchObject({response_check:{status:"stop"}});
    expect(await finish()).toMatchObject({response_check:{status:"stop", attempt:2}});
  });
  it("limits revisions and allows an honest partial finish", async () => {
    const store = await fresh();
    const {run} = await startRun(store, "me", "builder", { request:"Write exactly 3 words" }, options);
    for (const [status, response_text] of [["retry", "Short"], ["retry", "Too few"], ["stop", "Now far too long"]]) {
      const result = await finishRun(store,"me","builder",{run,outcome:"done",summary:"Draft",response_text}, options);
      expect(result).toMatchObject({recorded:false,response_check:{status}});
    }
    const partial = await finishRun(store,"me","builder",{run,outcome:"partial",summary:"The length limit was missed"},options);
    expect(partial).toMatchObject({recorded:true, outcome:"partial",verified:false});
  });
});
