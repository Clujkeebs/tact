import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { beforeAll, describe, expect, it } from "vitest";
import { Acceptance, Intent } from "../src/lib/agent/readiness";
import { SolanaReview } from "../src/lib/agent/solana-review";
import { createTactMcpServer } from "../src/lib/mcp/server";
import { ACCEPTANCE_FIELD, DELIVERY_FIELD, SOLANA_FIELD } from "../src/lib/mcp/short-field";
import { LocalStore } from "../src/lib/store/local";

let client: Client;
beforeAll(async () => {
  const store = new LocalStore(await mkdtemp(join(tmpdir(), "tact-short-")));
  const user = await store.upsertUser({ email: "short@example.com" });
  const [near, far] = InMemoryTransport.createLinkedPair();
  await createTactMcpServer({ store, userId: user.id, apiKeyId: null, plan: "builder", appUrl: "https://www.tactmcp.com" } as never).connect(far);
  client = new Client({ name: "test", version: "1" });
  await client.connect(near);
});
const call = async (name: string, args: Record<string, unknown>) => {
  const reply = await client.callTool({ name, arguments: args });
  const text = (reply.content as { text: string }[])[0].text;
  return { failed: reply.isError === true, text, body: reply.isError ? null : JSON.parse(text) };
};
const intent = { artifact: "report", audience: "the team", entry: "shared link", environment: "delivered", asset: "none", integration: "none" };

describe("what every client pays for on every message", () => {
  it("keeps the loop's definitions under 18,500 characters", async () => {
    const { tools } = await client.listTools();
    const always = tools.filter((tool) => (tool._meta as Record<string, unknown> | undefined)?.["anthropic/alwaysLoad"]);
    expect(always.map((tool) => tool.name)).toContain("start");
    expect(always.reduce((sum, tool) => sum + JSON.stringify({ name: tool.name, description: tool.description, input_schema: tool.inputSchema }).length, 0)).toBeLessThan(18_500);
  });

  it("names every field of the shapes it shortens", () => {
    const names = (schema: unknown): string[] => JSON.stringify(schema).match(/"properties":\{.*?/g) ? keysOf(schema) : [];
    const keysOf = (node: unknown): string[] =>
      node && typeof node === "object"
        ? Object.entries(node).flatMap(([key, value]) => (key === "properties" ? [...Object.keys(value as object), ...Object.values(value as object).flatMap(keysOf)] : keysOf(value)))
        : [];
    for (const [schema, text] of [[Intent, DELIVERY_FIELD], [Acceptance, ACCEPTANCE_FIELD], [SolanaReview, SOLANA_FIELD]] as const)
      for (const name of names(schema.toJSONSchema({ io: "input" }))) expect(text, name).toContain(name);
  });
});

describe("a shortened field still works in full", () => {
  it("takes a delivery at start and its acceptance at finish", async () => {
    const run = (await call("start", { request: "Build a one-page report on October sales", project: "demo", delivery: intent })).body;
    expect(run.delivery).toMatchObject({ artifact: "report", audience: "the team" });
    const seen = (observed: string) => ({ passed: true, observed });
    const done = (await call("finish", {
      run: run.run, outcome: "done", summary: "Report delivered",
      evidence: { proof: "opened the link: the report loads", acceptance: { artifact: "report", audience: "the team", entry: "shared link", environment: "delivered", asset: "none", revision: run.run_id, entry_result: seen("the link opens the report"), functional_result: seen("all four tables add up") } },
    })).body;
    expect(done.recorded).toBe(true);
  });

  it("refuses a wrong value and says which field", async () => {
    const wrong = await call("start", { request: "Build a one-page report", delivery: { ...intent, artifact: "poem" } });
    expect(wrong.failed).toBe(true);
    expect(wrong.text).toContain("artifact");
    expect((await call("start", { request: "Explain this token", solana: { type: "token", network: "moon" } })).failed).toBe(true);
  });
});

describe("a helper field in the wrong shape", () => {
  const request = "do me a shopping list for the bbq. drinks are covered";
  it.each([
    ["a list", ["drinks"]],
    ["a list sent as text", '["drinks"]'],
    ["one thing sent as text", "drinks"],
  ])("reads ruled_out sent as %s", async (_, ruled_out) => {
    const reply = await call("start", { request, ruled_out });
    expect(reply.failed, reply.text.slice(0, 300)).toBe(false);
    expect(reply.body.contract.constraints).toContain("Ruled out by the user: drinks");
  });
  it.each([[{ ruled_out: 7 }], [{ ruled_out: [null, {}, 3] }], [{ ruled_out: "[broken" }], [{ heard_words: "x" }], [{ heard_words: '[{"heard":"super base"}]' }], [{ ruled_out: Array(40).fill("x".repeat(500)) }]])("never refuses the task over %j", async (extra) => {
    expect((await call("start", { request, ...extra })).failed).toBe(false);
  });
});
