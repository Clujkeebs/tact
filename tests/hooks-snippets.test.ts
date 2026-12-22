import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, describe, expect, it } from "vitest";
import { CLAUDE_CODE_HOOKS } from "../src/lib/agent/memory";
import { startRun } from "../src/lib/agent/run";
import { SessionCheckShape, noteStart, sessionCheck, type SessionCheckInput } from "../src/lib/agent/session";
import { createTactMcpServer } from "../src/lib/mcp/server";
import { WORKSPACE_TOOL_NAMES } from "../src/lib/mcp/workspace-catalogue";
import { LocalStore } from "../src/lib/store/local";

/**
 * The two places a Claude Code hook comes from: the snippet export_rules hands
 * an agent to paste into .claude/settings.json, and the hooks file the Claude
 * plugin ships. Both are read as Claude Code reads them: JSON, known events, and
 * commands a shell runs as they are. A quote, dollar sign or backtick in a
 * command would end the echo early or be expanded, so none may appear.
 * The plugin's file also calls one Tact tool, session_check, and what it may
 * send there is held to a list: ids and kinds, never the conversation.
 */

type Hook = { type: string; command: string };
type ToolHook = { type: string; server?: string; tool?: string; input?: Record<string, string>; onFailure?: string; command?: string };
type PluginFile = { hooks: Record<string, { matcher?: string; hooks: ToolHook[] }[]> };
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

  it("the plugin's reminders are shell-safe and name the plugin's own start and finish tools", async () => {
    const file = await pluginHooks();
    expect(Object.keys(file.hooks)).toEqual(["UserPromptSubmit", "SessionStart", "PostToolUse", "Stop", "PreCompact"]);
    expect(file.hooks.SessionStart.map((entry) => entry.matcher)).toEqual(["startup|resume|compact", "compact"]);
    const commands = Object.values(file.hooks).flat().flatMap((entry) => entry.hooks).filter((hook) => hook.type === "command");
    expect(commands).toHaveLength(3);
    for (const hook of commands) {
      expect(hook.command).toMatch(/^echo "[^"]{40,}"$/);
      expect(hook.command).not.toMatch(/['$`\\\n]/);
    }
    for (const event of ["UserPromptSubmit", "SessionStart"]) {
      expect(file.hooks[event][0].hooks[0].command, event).toContain("mcp__plugin_tact_tact__start");
      expect(file.hooks[event][0].hooks[0].command, event).toContain("mcp__plugin_tact_tact__finish");
    }
  });
});

const PLUGIN = path.join(process.cwd(), "claude-plugin");
const pluginHooks = async () => JSON.parse(await readFile(path.join(PLUGIN, "hooks", "hooks.json"), "utf8")) as PluginFile;
const toolHooks = (file: PluginFile) => Object.entries(file.hooks).flatMap(([event, entries]) => entries.flatMap((entry) => entry.hooks.filter((hook) => hook.type !== "command").map((hook) => ({ event, matcher: entry.matcher, hook }))));

/** What Claude Code does with a hook's input: each \${path} is read from the hook's JSON, and an absent one becomes an empty string. */
function filledIn(input: Record<string, string>, payload: Record<string, unknown>): SessionCheckInput {
  const at = (dotted: string) => dotted.split(".").reduce<unknown>((value, part) => (value && typeof value === "object" ? (value as Record<string, unknown>)[part] : undefined), payload);
  return Object.fromEntries(Object.entries(input).map(([name, value]) => [name, value.replace(/\$\{([^}]+)\}/g, (_whole, dotted: string) => String(at(dotted) ?? ""))]));
}

describe("the plugin's hooks call session_check", () => {
  it("on the plugin's own server, with inputs the tool reads, and never block on a failure", async () => {
    const file = await pluginHooks();
    const plugin = JSON.parse(await readFile(path.join(PLUGIN, ".claude-plugin", "plugin.json"), "utf8")) as { name: string };
    const servers = JSON.parse(await readFile(path.join(PLUGIN, ".mcp.json"), "utf8")) as { mcpServers: Record<string, unknown> };
    const hooks = toolHooks(file);
    expect(hooks.map((entry) => [entry.event, entry.hook.input?.event])).toEqual([["SessionStart", "compact"], ["PostToolUse", "start"], ["Stop", "stop"]]);
    for (const { event, hook } of hooks) {
      expect(hook.type, event).toBe("mcp_tool");
      expect(hook.server, event).toBe(`plugin:${plugin.name}:${Object.keys(servers.mcpServers)[0]}`);
      expect(WORKSPACE_TOOL_NAMES, event).toContain(hook.tool);
      expect(Object.keys(hook.input ?? {}).filter((name) => !Object.hasOwn(SessionCheckShape, name)), event).toEqual([]);
      // A Tact that cannot be reached must never keep a session from stopping.
      expect(hook.onFailure, event).toBeUndefined();
    }
  });

  it("sends ids and kinds only: no message, transcript, path or command", async () => {
    const sent = toolHooks(await pluginHooks()).flatMap(({ hook }) => Object.values(hook.input ?? {})).flatMap((value) => [...value.matchAll(/\$\{([^}]+)\}/g)].map((match) => match[1]));
    const allowed = /^(?:session_id|agent_id|stop_hook_active|tool_input\.request|background_tasks\.\d\.type)$/;
    expect(sent.length).toBeGreaterThan(8);
    expect(sent.filter((field) => !allowed.test(field))).toEqual([]);
  });

  it("fires after start under each name the server can have, and after no other tool", async () => {
    const matcher = new RegExp((await pluginHooks()).hooks.PostToolUse[0].matcher ?? "");
    for (const name of ["mcp__plugin_tact_tact__start", "mcp__Tact__start", "mcp__tact__start"]) expect(matcher.test(name), name).toBe(true);
    for (const name of ["mcp__plugin_tact_tact__start_mission", "mcp__plugin_tact_tact__finish", "mcp__other__start", "mcp__contact__start", "Bash"]) expect(matcher.test(name), name).toBe(false);
  });

  it("works end to end as Claude Code fills it in: ties the session, holds the stop once, reloads after a compaction", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "tact-hooks-"));
    dirs.push(dir);
    const store = new LocalStore(dir);
    const now = new Date("2026-12-22T15:00:00.000Z");
    const request = "Write a launch post for the new plan and put the draft in docs/launch-post.md";
    const run = await startRun(store, "u", "builder", { request, project: "shop" }, { appUrl: "https://tact.dev", now });
    await noteStart(store, "u", request, run.run_id, false, now);
    const session_id = "e0532842-f160-4aef-b1ca-54a6bfffc249";
    const input = Object.fromEntries(toolHooks(await pluginHooks()).map(({ event, hook }) => [event, hook.input ?? {}]));
    const call = (event: string, payload: Record<string, unknown>) => sessionCheck(store, "u", filledIn(input[event], { session_id, ...payload }), now);

    expect(await call("PostToolUse", { tool_name: "mcp__plugin_tact_tact__start", tool_input: { request } })).toEqual({});
    const shell = { type: "shell", status: "running", command: "npm run dev" };
    expect(await call("Stop", { stop_hook_active: false, background_tasks: [shell, { type: "workflow" }] })).toEqual({});
    expect(await call("Stop", { stop_hook_active: false, background_tasks: [shell] })).toMatchObject({ decision: "block", reason: expect.stringContaining("Write a launch post") });
    expect(await call("Stop", { stop_hook_active: true, background_tasks: [] })).toEqual({});
    expect(await call("Stop", { stop_hook_active: false, background_tasks: [], agent_id: "ac9d89c0575ef0506" })).toEqual({});
    expect(await call("SessionStart", { source: "compact" })).toMatchObject({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: expect.stringContaining(run.run) } });
  });
});
