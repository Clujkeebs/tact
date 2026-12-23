import { expect, test } from "@playwright/test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

// The dev-only key stays in memory even on a failed run.
test.use({ trace: "off" });

test("stable lean discovery survives reconnect and exposes the full input catalogue", async ({ page, baseURL }) => {
  test.setTimeout(90000);
  expect(new URL(baseURL!).hostname).toBe("127.0.0.1");
  const challenge = await page.request.post("/mcp/lean", { data: {} });
  expect(challenge.status()).toBe(401);
  const metadata = "/.well-known/oauth-protected-resource/mcp/lean";
  expect(challenge.headers()["www-authenticate"]).toContain(baseURL + metadata);
  expect((await (await page.request.get(metadata)).json()).resource).toBe(baseURL + "/mcp/lean");

  await page.goto("/login");
  await page.getByRole("button", { name: "No thanks" }).click();
  await page.locator('input[type="email"]').fill(`lean-${Date.now()}@example.invalid`);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
  // Local fixture only. Use the 120/min tier to inspect all schemas within one minute.
  expect((await page.request.post("/api/dev/plan", { data: { plan: "pro" } })).ok()).toBe(true);
  const { key } = await (await page.request.post("/api/keys", { data: {} })).json();
  const protocols = new Set<string | undefined>();
  async function connect(path: string) {
    const client = new Client({ name: "catalogue-fixture", version: "1.0.0" });
    const transport = new StreamableHTTPClientTransport(new URL(path, baseURL), {
      requestInit: { headers: { Authorization: "Bearer " + key.plain } },
    });
    await client.connect(transport);
    protocols.add(transport.protocolVersion);
    return client;
  }
  async function list(path: string) {
    const client = await connect(path);
    try { return await client.listTools(); } finally { await client.close(); }
  }
  const fullList = await list("/mcp");
  const full = fullList.tools;
  expect(fullList.nextCursor).toBeUndefined();
  expect(full).toHaveLength(56);
  const legacy = (await list("/mcp?tools=lean")).tools;
  expect(legacy.map(t => t.name).sort()).toEqual(["finish", "remember", "save_skill", "setup", "start", "use"]);
  const lean = await connect("/mcp/lean");
  try {
    const shortList = await lean.listTools();
    expect(shortList.tools).toEqual(legacy);
    expect(shortList.nextCursor).toBeUndefined();
    const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value), "utf8");
    async function callUse(args: Record<string, unknown>) {
      const result = await lean.callTool({ name: "use", arguments: args });
      expect(result.isError).toBeFalsy();
      const [block] = result.content as { text: string }[];
      return { body: JSON.parse(block.text), size: bytes(result) };
    }
    const directory = await callUse({});
    expect(Object.values(directory.body.tools).some(group => Object.hasOwn(group as object, "pick_fonts"))).toBe(true);
    const help = await callUse({ tool: "pick_fonts", help: true });
    expect(help.body.input_schema).toEqual(full.find(t => t.name === "pick_fonts")!.inputSchema);
    const input = { vibe: "technical, editorial", industry: "developer tools", count: 1 };
    const invoked = await callUse({ tool: "pick_fonts", input });
    expect(invoked.body.data.pairs).toHaveLength(1);
    expect(invoked.body.data.pairs[0].id).toBe("ibm-plex-mono-sans");
    expect(protocols.size).toBe(1);
    expect([...protocols][0]).toBeTruthy();
    // SDK result JSON only. Never log credentials, raw results or HTTP headers.
    console.log("Discovery benchmark", {
      protocol: [...protocols][0], full: bytes(fullList), lean: bytes(shortList),
      directory: directory.size, inspect: help.size, pair: invoked.body.data.pairs[0].id,
    });
    for (const tool of full) {
      const schema = await callUse({ tool: tool.name, help: true });
      expect(schema.body.input_schema, tool.name).toEqual(tool.inputSchema);
    }
  } finally { await lean.close(); }
  expect((await list("/mcp/lean")).tools).toEqual(legacy);
  expect((await list("/mcp/lean?tools=full")).tools).toEqual(legacy);
});
