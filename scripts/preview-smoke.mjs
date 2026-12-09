/**
 * Prove the live preview is usable, not merely answering.
 *
 *   npm run live:smoke                                  # against the origin in .logs/public-url.txt
 *   npm run live:smoke -- --url https://…                # against any preview origin
 *   npm run live:smoke -- --env-file .env.live.local
 *
 * It performs the real funnel over HTTPS with no browser: access-code sign-in,
 * the signed-in dashboard, an API key (create, or rotate when one exists), one
 * REST call and the MCP handshake plus a tool call. `npm run live` runs it after
 * its deployed-origin gate, so "Live preview ready" means a person can sign in
 * and an agent can call the API — not just that the host answers.
 *
 * The access code is read from the env file and the API key from the response;
 * neither is ever printed. The REST and MCP inputs are fixed, so after the first
 * run they are cache hits and the smoke does not consume the account's quota.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

import { parseEnvFile } from "./preflight-cli.mjs";

const PUBLIC_URL_FILE = ".logs/public-url.txt";
const DEFAULT_ENV_FILE = ".env.live.local";
const SMOKE_EMAIL = "preview-smoke@tact.local";
const REQUEST_TIMEOUT_MS = 30_000;
const delay = (ms) => new Promise((done) => setTimeout(done, ms));

/** A fixed brief so the call is a cache hit after the first smoke run. */
const SMOKE_BRIEF = {
  vibe: "preview smoke, editorial",
  industry: "developer tools",
  use_case: "landing",
  count: 1,
};

export function parseSmokeArgs(argv) {
  const args = { help: false, url: undefined, envFile: DEFAULT_ENV_FILE };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      args.help = true;
    } else if (arg === "--url" || arg === "--env-file") {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) throw new Error(`Missing value for ${arg}.`);
      if (arg === "--url") args.url = value;
      else args.envFile = value;
      index += 1;
    } else if (arg.startsWith("--url=")) {
      args.url = arg.slice("--url=".length);
    } else if (arg.startsWith("--env-file=")) {
      args.envFile = arg.slice("--env-file=".length);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  if (args.url !== undefined) {
    let parsed;
    try {
      parsed = new URL(args.url);
    } catch {
      throw new Error(`--url is not a valid URL: ${args.url}`);
    }
    if (parsed.protocol !== "https:") throw new Error("--url must be an https origin.");
    args.url = parsed.origin;
  }
  return args;
}

function printUsage() {
  console.log(`Tact live-preview smoke

Usage:
  npm run live:smoke                       verify the origin in ${PUBLIC_URL_FILE}
  npm run live:smoke -- --url https://…     verify a specific preview origin
  npm run live:smoke -- --env-file .env.live.local

Signs in with the access code, loads the dashboard, creates or rotates an API key,
calls REST pick_fonts and the MCP endpoint. Prints check names and counts only:
never the access code, the API key or a session cookie.`);
}

async function request(url, init = {}) {
  return fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS), redirect: "manual" });
}

async function readJson(response) {
  return response.json().catch(() => null);
}

function cookiesFrom(response) {
  const raw = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  return raw.map((entry) => entry.split(";")[0]).filter((pair) => pair.includes("="));
}

function fail(message) {
  throw new Error(message);
}

/**
 * Run the funnel against one origin. Throws on the first broken step so the
 * caller can name it; never includes a secret in the message.
 */
export async function runSmoke({ origin, accessCode, email = SMOKE_EMAIL }) {
  if (!accessCode || accessCode.length < 16) {
    fail("The access code is missing or shorter than 16 characters.");
  }
  const base = origin.replace(/\/$/, "");

  const signIn = () =>
    request(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ email, code: accessCode }),
    });
  let login = await signIn();
  if (login.status === 429) {
    // One sign-in per reconnect can trip the per-IP cap after a flap. Wait the
    // advertised window instead of reporting a working preview as broken.
    const advertised = Number(login.headers.get("retry-after") ?? "10");
    const waitSeconds = Number.isFinite(advertised) && advertised > 0 ? Math.min(advertised, 20) : 10;
    await delay(waitSeconds * 1000);
    login = await signIn();
  }
  const loginBody = await readJson(login);
  const session = cookiesFrom(login);
  if (login.status !== 200 || loginBody?.step !== "done" || session.length === 0) {
    fail(`Access-code sign-in failed: HTTP ${login.status}${loginBody?.error?.code ? ` (${loginBody.error.code})` : ""}.`);
  }

  const dashboard = await request(`${base}/dashboard`, { headers: { cookie: session.join("; ") } });
  const dashboardHtml = await dashboard.text();
  if (dashboard.status !== 200 || !dashboardHtml.includes(email)) {
    fail(`The signed-in dashboard did not render for the smoke account: HTTP ${dashboard.status}.`);
  }

  const keyHeaders = {
    "content-type": "application/json",
    accept: "application/json",
    cookie: session.join("; "),
  };
  let keyCall = await request(`${base}/api/keys`, { method: "POST", headers: keyHeaders, body: "{}" });
  let keyBody = await readJson(keyCall);
  let keyAction = "created";
  if (keyCall.status === 409) {
    keyCall = await request(`${base}/api/keys/rotate`, { method: "POST", headers: keyHeaders, body: "{}" });
    keyBody = await readJson(keyCall);
    keyAction = "rotated";
  }
  if (keyCall.status !== 200 || typeof keyBody?.key?.plain !== "string") {
    fail(`API key ${keyAction === "created" ? "creation" : "rotation"} failed: HTTP ${keyCall.status}.`);
  }
  const key = keyBody.key.plain;

  const rest = await request(`${base}/api/v1/pick_fonts`, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(SMOKE_BRIEF),
  });
  const restBody = await readJson(rest);
  const pairs = Array.isArray(restBody?.data?.pairs) ? restBody.data.pairs.length : 0;
  if (rest.status !== 200 || restBody?.ok !== true || pairs !== 1) {
    fail(`REST pick_fonts failed: HTTP ${rest.status}${restBody?.error?.code ? ` (${restBody.error.code})` : ""}.`);
  }

  const catalogueResponse = await request(`${base}/api/v1`, { headers: { accept: "application/json" } });
  const catalogue = await readJson(catalogueResponse);
  const catalogueNames = Array.isArray(catalogue?.tools)
    ? catalogue.tools.map((tool) => tool?.name).filter((name) => typeof name === "string").sort()
    : [];
  if (catalogueResponse.status !== 200 || catalogueNames.length === 0) {
    fail(`The public catalogue failed: HTTP ${catalogueResponse.status}.`);
  }

  const transport = new StreamableHTTPClientTransport(new URL(`${base}/api/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${key}` } },
  });
  const client = new Client({ name: "tact-preview-smoke", version: "1.0.0" });
  let mcpNames;
  let mcpCallOk;
  try {
    await client.connect(transport);
    const listed = await client.listTools();
    mcpNames = listed.tools.map((tool) => tool.name).sort();
    const called = await client.callTool({ name: "pick_colors", arguments: { scheme: "dark", count: 1 } });
    mcpCallOk = called.isError !== true;
  } finally {
    await client.close().catch(() => {});
  }
  if (mcpNames.join(",") !== catalogueNames.join(",")) {
    fail(`MCP lists ${mcpNames.length} tools that do not match the ${catalogueNames.length}-tool catalogue.`);
  }
  if (!mcpCallOk) fail("The MCP pick_colors call returned an error.");

  return {
    origin: base,
    checks: ["sign-in", "dashboard", "api-key", "rest", "mcp"],
    keyAction,
    tools: mcpNames.length,
    summary: `sign-in, dashboard, ${keyAction} key, REST pick_fonts (200, 1 pair) and MCP ${mcpNames.length} tools verified`,
  };
}

export async function main(argv = process.argv.slice(2)) {
  let args;
  try {
    args = parseSmokeArgs(argv);
  } catch (error) {
    console.error(`live:smoke: ${error instanceof Error ? error.message : String(error)}\n`);
    printUsage();
    return 2;
  }
  if (args.help) {
    printUsage();
    return 0;
  }

  let values;
  try {
    values = parseEnvFile(readFileSync(resolve(args.envFile), "utf8"));
  } catch (error) {
    console.error(`live:smoke: cannot read ${args.envFile}: ${error instanceof Error ? error.message : String(error)}`);
    return 2;
  }

  let origin = args.url;
  if (!origin) {
    if (!existsSync(PUBLIC_URL_FILE)) {
      console.error(`live:smoke: ${PUBLIC_URL_FILE} does not exist; pass --url https://…`);
      return 2;
    }
    origin = readFileSync(PUBLIC_URL_FILE, "utf8").trim();
  }

  try {
    const result = await runSmoke({ origin, accessCode: values.TACT_ACCESS_CODE ?? "" });
    console.log(JSON.stringify({ ok: true, ...result }, null, 2));
    return 0;
  } catch (error) {
    console.error(`live:smoke: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (invokedDirectly) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      console.error(`live:smoke: ${error instanceof Error ? (error.stack ?? error.message) : error}`);
      process.exitCode = 2;
    },
  );
}
