import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, expect, it } from "vitest";
import { createTactMcpServer } from "../src/lib/mcp/server";
import { LocalStore } from "../src/lib/store/local";

/** The check described in /blog/share-memory-between-claude-code-codex-cursor: two clients, one account, no model. */
const dirs: string[] = [];
afterAll(() => Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true }))));

async function client(store: LocalStore, userId: string, name: string) {
  const server = createTactMcpServer({ store, userId, apiKeyId: null, plan: "free", appUrl: "https://tact.test" });
  const [near, far] = InMemoryTransport.createLinkedPair();
  await server.connect(far);
  const mcp = new Client({ name, version: "1.0.0" });
  await mcp.connect(near);
  return async (tool: string, args: Record<string, unknown>) => {
    const result = await mcp.callTool({ name: tool, arguments: args });
    const text = (result.content as { text?: string }[])[0]?.text ?? "";
    expect(result.isError, text).not.toBe(true);
    return text;
  };
}

const FIRST = { request: "Write the email that tells a customer their order has shipped", project: "shop" };
const SECOND = { request: "Write the email that tells a customer how much we refunded", project: "shop" };
const CORRECTION = "Every customer email ends with the line: Reply to this email and a person will answer.";

it("hands a correction made through one client to the next client, and to nobody else", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-two-clients-"));
  dirs.push(dir);
  const store = new LocalStore(dir);
  const owner = await store.upsertUser({ email: "owner@example.com" });
  const stranger = await store.upsertUser({ email: "stranger@example.com" });
  const claude = await client(store, owner.id, "claude-code");
  const codex = await client(store, owner.id, "codex");
  const other = await client(store, stranger.id, "cursor");

  expect(await codex("start", SECOND)).not.toContain("a person will answer");
  const run = JSON.parse(await claude("start", { ...FIRST, client: "claude-code" })).run as unknown;
  const id = typeof run === "string" ? run : JSON.stringify(run);
  await claude("finish", { run: id, outcome: "done", summary: "Shipped email written", evidence: { proof: "node test: 1 passed", tests: "passed" }, user_feedback: [CORRECTION] });
  expect(await codex("start", { ...SECOND, client: "codex" })).toContain("a person will answer");
  expect(await other("start", { ...SECOND, client: "cursor" })).not.toContain("a person will answer");
});
