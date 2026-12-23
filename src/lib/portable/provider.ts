import { z } from "zod";
import { MAX_BYTES, READ_IDS, READS, type Output, type ReadId, type Step } from "./catalogue";

// Only a dedicated, reviewed no-scope GitHub OAuth configuration is eligible.
// Never pass a provider session, connection id, headers or credentials to MCP.
const id = z.string().regex(/^[A-Za-z0-9_-]{3,128}$/);
const github = z.literal("github");
export function configured() {
  return !!process.env.COMPOSIO_API_KEY?.trim() && /^ac_[A-Za-z0-9_-]{1,96}$/.test(process.env.COMPOSIO_PUBLIC_GITHUB_CONFIG ?? "");
}

async function api(path: string, body?: object, remove = false, cap = MAX_BYTES): Promise<unknown> {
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
    if (bytes > cap) { await reader.cancel(); throw Error("too large"); }
    chunks.push(part.value);
  }
  return parse(Buffer.concat(chunks).toString("utf8"));
}

/**
 * JSON.parse keeps the last of two equal keys. One answer could then show a
 * check one value and carry another, for example a scope header written twice.
 * An answer that repeats a key inside one object is refused.
 */
function parse(text: string): unknown {
  const value: unknown = JSON.parse(text);
  // The text is valid JSON from here on. Walk it once: a set of names per open object, nothing per open list.
  const open: (Set<string> | undefined)[] = [];
  let key = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      const start = i++;
      while (text[i] !== '"') i += text[i] === "\\" ? 2 : 1;
      if (!key) continue;
      // Compared after decoding, so an escaped letter does not make a second name.
      const name: string = JSON.parse(text.slice(start, i + 1));
      const names = open.at(-1)!;
      if (names.has(name)) throw Error("repeated key");
      names.add(name);
      key = false;
    } else if (char === "{") { open.push(new Set()); key = true; }
    else if (char === "[") { open.push(undefined); key = false; }
    else if (char === "}" || char === "]") { open.pop(); key = false; }
    else if (char === ",") key = !!open.at(-1);
  }
  return value;
}

const sessions = "tool_router/session";
async function session(user: string, account?: string) {
  const data = await api(sessions, {
    user_id: user, instant: false, toolkits: { enable: ["github"] },
    auth_configs: { github: process.env.COMPOSIO_PUBLIC_GITHUB_CONFIG },
    ...(account ? { connected_accounts: { github: [id.parse(account)] } } : {}),
    manage_connections: { enable: !account }, workbench: { enable: false }, proxy_execute: { enable: !!account },
  });
  const path = sessions + "/" + z.object({ session_id: id }).parse(data).session_id;
  // A session that answers for another user or without Instant off is closed, never used.
  if (!z.object({ config: z.object({ user_id: z.literal(user), instant: z.literal(false) }) }).safeParse(data).success) {
    await closeSession(path).catch(() => undefined);
    throw Error("session");
  }
  return path;
}

export async function invite(user: string) {
  const path = await session(user);
  let account: string | undefined;
  try {
    const link = z.object({ connected_account_id: id, redirect_url: z.string() }).parse(await api(path + "/link", { toolkit: "github" }));
    // Known from here on, so the refusals below can delete it again.
    account = link.connected_account_id;
    const url = new URL(link.redirect_url);
    if (!account.startsWith("ca_") || link.redirect_url.length > 2048 || url.origin !== "https://connect.composio.dev" || url.username || url.password) throw Error("link");
    return { account, url: url.href, path };
  } catch (error) {
    // No link is handed out, so its session is closed and a pending account that came with it is deleted.
    await closeSession(path).catch(() => undefined);
    if (account) await unlink(account).catch(() => undefined);
    throw error;
  }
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

const sent = z.record(z.string(), z.string());
const check = z.object({ status: z.literal(200), result_type: z.literal("completed"), headers: sent });
const answer = z.object({ status: z.number().int(), result_type: z.literal("completed"), headers: sent, data: z.unknown() });
// GitHub's public-only OAuth scope is the empty string. Missing is not empty.
function checkScope(headers: Record<string, string>) {
  const scope = Object.entries(headers).filter(([key]) => key.toLowerCase() === "x-oauth-scopes");
  if (scope.length !== 1 || scope[0][1] !== "") throw Error("unverified scope");
}

/**
 * Runs one catalogue read for the saved repository and branch. A fresh session
 * pins the connected account. The grant must show the empty scope before the
 * read and on every answer. Every call is a GET with the catalogue's own path
 * and fixed query. The session is closed whatever happens.
 */
export async function runRead(user: string, account: string, repo: string, branch: string, read: ReadId): Promise<Output> {
  // The id list is the allowlist. Anything else stops here, before a session exists.
  if (!READ_IDS.includes(read)) throw Error("unknown read");
  const spec = READS[read];
  const path = await session(user, account);
  try {
    checkScope(check.parse(await api(path + "/proxy_execute", {
      toolkit_slug: "github", endpoint: "/rate_limit", method: "GET",
    })).headers);
    const get = async (step: Step) => {
      const query = Object.entries(step.query ?? {}).map(([name, value]) => ({ name, value, type: "query" }));
      const result = answer.parse(await api(path + "/proxy_execute", {
        toolkit_slug: "github", endpoint: step.path(repo, branch), method: "GET", ...(query.length ? { parameters: query } : {}),
      }, false, step.maxBytes));
      checkScope(result.headers);
      return result;
    };
    const body = (step: Step, result: { status: number; data?: unknown }) => {
      if (result.status !== 200) throw Error("unavailable");
      return step.schema(repo, branch).parse(result.data);
    };
    const first = await get(spec);
    if (first.status === 404 && spec.none) {
      // Nothing there is only an answer while the saved branch still reads as public.
      body(READS.public_head, await get(READS.public_head));
      return { ...spec.none };
    }
    return spec.map(body(spec, first), spec.also && body(spec.also, await get(spec.also)));
  } finally {
    await closeSession(path);
  }
}

export async function publicHead(user: string, account: string, repo: string, branch: string) {
  return z.string().regex(/^[0-9a-f]{40}$/).parse((await runRead(user, account, repo, branch, "public_head")).sha);
}
