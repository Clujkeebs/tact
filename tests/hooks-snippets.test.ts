import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, describe, expect, it } from "vitest";
import { CLAUDE_CODE_HOOKS } from "../src/lib/agent/memory";
import { createTactMcpServer } from "../src/lib/mcp/server";
import { LocalStore } from "../src/lib/store/local";

/**
 * The two places a Claude Code hook comes from: the snippet export_rules hands
 * an agent to paste into .claude/settings.json, and the hooks file the Claude
 * plugin ships. Both are read as Claude Code reads them: JSON, two events, and
 * commands a shell runs as they are. A quote, dollar sign or backtick in a
 * command would end the echo early or be expanded, so none may appear.
 */

type Hook = { type: string; command: string };
type Entry = { matcher?: string; hooks: Hook[] };
type HooksFile = { hooks: Record<string, Entry[]> };

const dirs: string[] = [];

afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

/** The snippet as an agent receives it from export_rules, over MCP, on either tool list. */
async function exportedSnippet(lean: boolean): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-hooks-"));
  dirs.push(dir);
  const store = new LocalStore(dir);
  const userId = (await store.upsertUser({ email: `hooks-${Math.random()}@example.com` })).id;
  const server = createTactMcpServer({ store, userId, apiKeyId: null, plan: "free", appUrl: "https://tact.dev", lean });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "tact-hooks", version: "1.0.0" });
  await client.connect(clientTransport);
  try {
    const result = lean
      ? await client.callTool({ name: "use", arguments: { tool: "export_rules", input: { client: "claude-code" } } })
      : await client.callTool({ name: "export_rules", arguments: { client: "claude-code" } });
    expect(result.isError).not.toBe(true);
    const text = (result.content as { type: string; text?: string }[]).find((block) => block.type === "text")?.text ?? "";
    const body = JSON.parse(text) as { hooks?: { content: string } };
    expect(body.hooks?.content).toBeTypeOf("string");
    return body.hooks!.content;
  } finally {
    await client.close();
    await server.close();
  }
}

function expectRunnableHooks(raw: string, label: string): HooksFile {
  const file = JSON.parse(raw) as HooksFile;
  expect(Object.keys(file.hooks), label).toEqual(["UserPromptSubmit", "SessionStart"]);
  expect(file.hooks.SessionStart[0]?.matcher, label).toBe("startup|resume|compact");
  for (const [event, entries] of Object.entries(file.hooks)) {
    expect(entries.length, `${label} ${event}`).toBeGreaterThan(0);
    for (const entry of entries) {
      expect(entry.hooks.length, `${label} ${event}`).toBeGreaterThan(0);
      for (const hook of entry.hooks) {
        expect(hook.type, `${label} ${event}`).toBe("command");
        // One echo of one double-quoted sentence. Inside it: no quote of either kind, no $, no backtick, no backslash.
        expect(hook.command, `${label} ${event}`).toMatch(/^echo "[^"]{40,}"$/);
        expect(hook.command, `${label} ${event}`).not.toMatch(/['$`\\\n]/);
      }
    }
  }
  return file;
}

describe("Claude Code hooks", () => {
  it("export_rules gives valid JSON with both events and shell-safe commands, on both tool lists", async () => {
    const full = await exportedSnippet(false);
    const lean = await exportedSnippet(true);
    expect(lean).toBe(full);
    expect(expectRunnableHooks(full, "export_rules")).toEqual(CLAUDE_CODE_HOOKS);
  });

  it("the plugin's hooks file is valid JSON with both events and shell-safe commands", async () => {
    const raw = await readFile(path.join(process.cwd(), "claude-plugin", "hooks", "hooks.json"), "utf8");
    const file = expectRunnableHooks(raw, "plugin");
    // Both hooks name the plugin's own start and finish tools.
    for (const event of ["UserPromptSubmit", "SessionStart"]) {
      const command = file.hooks[event][0].hooks[0].command;
      expect(command, event).toContain("mcp__plugin_tact_tact__start");
      expect(command, event).toContain("mcp__plugin_tact_tact__finish");
    }
  });
});
