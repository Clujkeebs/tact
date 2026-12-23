import { expect, test } from "@playwright/test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

test("stable lean discovery survives reconnect and exposes the full input catalogue", async ({ page, baseURL }) => {
  test.setTimeout(90000);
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
  async function connect(path: string) {
    const client = new Client({ name: "catalogue-fixture", version: "1.0.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL(path, baseURL), {
      requestInit: { headers: { Authorization: "Bearer " + key.plain } },
    }));
    return client;
  }
  async function list(path: string) {
    const client = await connect(path);
    try { return (await client.listTools()).tools; } finally { await client.close(); }
  }
  const full = await list("/mcp");
  expect(full).toHaveLength(56);
  const legacy = await list("/mcp?tools=lean");
  expect(legacy.map(t => t.name).sort()).toEqual(["finish", "remember", "save_skill", "setup", "start", "use"]);
  const lean = await connect("/mcp/lean");
  try {
    expect((await lean.listTools()).tools).toEqual(legacy);
    for (const tool of full) {
      const response = await lean.callTool({ name: "use", arguments: { tool: tool.name, help: true } });
      const [block] = response.content as { text: string }[];
      expect(JSON.parse(block.text).input_schema, tool.name).toEqual(tool.inputSchema);
    }
  } finally { await lean.close(); }
  expect(await list("/mcp/lean")).toEqual(legacy);
  expect(await list("/mcp/lean?tools=full")).toEqual(legacy);
});
