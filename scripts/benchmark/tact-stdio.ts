// Serves one checkout's MCP server over stdio with a local account that starts empty.
import { createRequire } from "node:module";
const [root, dir] = process.argv.slice(2);
console.log = console.error;
process.env.AUTH_SECRET = "benchmark-local-secret-0123456789";
process.env.API_KEY_PEPPER = "benchmark-local-pepper-0123456789";
void (async () => {
  const resolve = createRequire(`${root}/package.json`);
  const { StdioServerTransport } = await import(resolve.resolve("@modelcontextprotocol/sdk/server/stdio.js"));
  const { createTactMcpServer } = await import(`${root}/src/lib/mcp/server.ts`);
  const { LocalStore } = await import(`${root}/src/lib/store/local.ts`);
  const store = new LocalStore(dir);
  const user = await store.upsertUser({ email: "benchmark@example.com" });
  await createTactMcpServer({ store, userId: user.id, apiKeyId: null, plan: "pro", appUrl: "https://www.tactmcp.com" }).connect(new StdioServerTransport());
})();
