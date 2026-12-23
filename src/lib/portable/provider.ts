import { z } from "zod";

// Only a dedicated, reviewed no-scope GitHub OAuth configuration is eligible.
// Never pass a provider session, connection id, headers or credentials to MCP.
const id = z.string().regex(/^[A-Za-z0-9_-]{3,128}$/);
const github = z.literal("github");
export function configured() {
  return !!process.env.COMPOSIO_API_KEY?.trim() && /^ac_[A-Za-z0-9_-]{1,96}$/.test(process.env.COMPOSIO_PUBLIC_GITHUB_CONFIG ?? "");
}

async function api(path: string, body?: object, remove = false): Promise<unknown> {
  if (!configured()) throw Error("disabled");
  const res = await fetch("https://backend.composio.dev/api/v3.1/" + path, {
    method: remove ? "DELETE" : "POST", cache: "no-store", redirect: "error",
    headers: { "x-api-key": process.env.COMPOSIO_API_KEY!, "content-type": "application/json" },
    body: body && JSON.stringify(body), signal: AbortSignal.timeout(5000),
  });
  if (remove && (res.ok || res.status === 404)) { await res.body?.cancel(); return; }
  if (!res.ok || !res.body || !res.headers.get("content-type")?.includes("application/json")) {
    await res.body?.cancel();
    throw Error("unavailable");
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  for (;;) {
    const part = await reader.read();
    if (part.done) break;
    bytes += part.value.byteLength;
    if (bytes > 32768) { await reader.cancel(); throw Error("too large"); }
    chunks.push(part.value);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

const sessions = "tool_router/session";
async function session(user: string, account?: string) {
  const data = await api(sessions, {
    user_id: user, instant: false, toolkits: { enable: ["github"] },
    auth_configs: { github: process.env.COMPOSIO_PUBLIC_GITHUB_CONFIG },
    ...(account ? { connected_accounts: { github: [id.parse(account)] } } : {}),
    manage_connections: { enable: !account }, workbench: { enable: false }, proxy_execute: { enable: !!account },
  });
  return sessions + "/" + z.object({ session_id: id, config: z.object({ user_id: z.literal(user), instant: z.literal(false) }) }).parse(data).session_id;
}

export async function invite(user: string) {
  const path = await session(user);
  const link = z.object({ connected_account_id: id.startsWith("ca_"), redirect_url: z.string().max(2048) })
    .parse(await api(path + "/link", { toolkit: "github" }));
  const url = new URL(link.redirect_url);
  if (url.origin !== "https://connect.composio.dev" || url.username || url.password) throw Error("link");
  return { account: link.connected_account_id, url: url.href, path };
}

export async function verify(user: string, uri: string, account: string) {
  z.object({ toolkit_slug: github, connected_account_id: z.literal(account) }).parse(
    await api("connected_accounts/complete_auth", { user_id: user, session_uri: z.string().min(1).max(2048).parse(uri) }));
}

export async function unlink(account: string) {
  await api("connected_accounts/" + id.parse(account), undefined, true);
}

export async function closeSession(path: string) {
  if (path !== sessions + "/" + id.parse(path.split("/").at(-1))) throw Error("session");
  await api(path, undefined, true);
}

export async function publicHead(user: string, account: string, repo: string, branch: string) {
  const path = await session(user, account);
  try {
    const check = z.object({ status: z.literal(200), result_type: z.literal("completed"), headers: z.record(z.string(), z.string()) });
    const checkScope = (headers: Record<string, string>) => {
      const scope = Object.entries(headers).filter(([key]) => key.toLowerCase() === "x-oauth-scopes");
      if (scope.length !== 1 || scope[0][1] !== "") throw Error("unverified scope");
    };
    checkScope(check.parse(await api(path + "/proxy_execute", {
      toolkit_slug: "github", endpoint: "/rate_limit", method: "GET",
    })).headers);
    const ref = "heads/" + branch;
    const response = await api(path + "/proxy_execute", {
      toolkit_slug: "github", endpoint: "/repos/" + repo + "/git/ref/" + ref, method: "GET",
    });
    const { data, headers } = z.object({
      status: z.literal(200), result_type: z.literal("completed"), headers: z.record(z.string(), z.string()),
      data: z.object({ ref: z.literal("refs/" + ref), url: z.literal("https://api.github.com/repos/" + repo + "/git/refs/" + ref),
        object: z.object({ type: z.literal("commit"), sha: z.string().regex(/^[0-9a-f]{40}$/) }) }),
    }).parse(response);
    // GitHub's public-only OAuth scope is the empty string. Missing is not empty.
    checkScope(headers);
    return data.object.sha;
  } finally {
    await closeSession(path);
  }
}
