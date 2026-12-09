/**
 * Keep a public HTTPS preview of Tact alive on this machine.
 *
 *   npm run live                   # tunnel → build for its origin → serve → verify → smoke, then supervise
 *   npm run live -- --port 3002
 *   npm run live -- --env-file .env.live.local
 *
 * Why this exists: the public origin is baked into prerendered pages, canonicals,
 * the sitemap and robots at build time, and an anonymous Pinggy session lasts 60
 * minutes and gets a new hostname each time. A preview started by hand therefore
 * dies after the first hour, or keeps serving a canonical that no longer exists.
 * This command owns the whole sequence and repeats it whenever the tunnel drops.
 *
 * It is the private access-code preview — the JSON store on this host's disk and
 * a shared sign-in code — not a production deployment. For production, set the
 * Supabase credentials and deploy to a Node host (LAUNCH_CHECKLIST.md). The
 * access code is written to `.logs/live-access.txt` (mode 600) and never printed.
 */
import { chmodSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { parseEnvFile } from "./preflight-cli.mjs";
import { inspectDeployment } from "./preflight-deploy.mjs";
import {
  LOG_DIR,
  runBuild,
  startServer,
  startTunnel,
  stopAll,
  tunnelUrl,
  waitForHealth,
} from "./preview-processes.mjs";
import { runSmoke } from "./preview-smoke.mjs";

const DEFAULT_ENV_FILE = ".env.live.local";
const DEFAULT_PORT = 3001;
const ACCESS_FILE = `${LOG_DIR}/live-access.txt`;
const PUBLIC_URL_FILE = `${LOG_DIR}/public-url.txt`;
const LOCK_FILE = `${LOG_DIR}/live.pid`;
const MANAGED_KEYS = ["NEXT_PUBLIC_APP_URL", "APP_URL"];
const POLL_MS = 15_000;
const MAX_FAILED_PROBES = 3;
const MAX_FAILED_ATTEMPTS = 3;
const TUNNEL_TIMEOUT_MS = 45_000;
const SERVER_TIMEOUT_MS = 120_000;

const delay = (ms) => new Promise((done) => setTimeout(done, ms));
const describe = (error) => (error instanceof Error ? error.message : String(error));

/** An error no retry can fix: a busy port or a broken build. */
class FatalError extends Error {}

function fatal(message) {
  return new FatalError(message);
}

export function parseLiveArgs(argv) {
  const args = { help: false, port: DEFAULT_PORT, envFile: DEFAULT_ENV_FILE };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      args.help = true;
    } else if (arg === "--port" || arg === "--env-file") {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) throw new Error(`Missing value for ${arg}.`);
      if (arg === "--port") args.port = Number(value);
      else args.envFile = value;
      index += 1;
    } else if (arg.startsWith("--port=")) {
      args.port = Number(arg.slice("--port=".length));
    } else if (arg.startsWith("--env-file=")) {
      args.envFile = arg.slice("--env-file=".length);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  if (!Number.isInteger(args.port) || args.port < 1 || args.port > 65535) {
    throw new Error(`--port must be a port number, got ${args.port}.`);
  }
  return args;
}

/**
 * Point the managed URL keys at the tunnel. Everything else — secrets, comments
 * and ordering — is left byte for byte, so a live rewrite cannot drop a value.
 */
export function setEnvOrigin(contents, origin) {
  const seen = new Set();
  const body = String(contents)
    .split(/\r?\n/)
    .map((line) => {
      const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/);
      if (!match || !MANAGED_KEYS.includes(match[1])) return line;
      seen.add(match[1]);
      return `${match[1]}=${origin}`;
    })
    .join("\n")
    .replace(/\n+$/, "");
  const missing = MANAGED_KEYS.filter((key) => !seen.has(key)).map((key) => `${key}=${origin}`);
  return `${[body, ...missing].filter((line) => line.length > 0).join("\n")}\n`;
}

/** Refuse a configuration that would serve a broken or unprotected preview. */
export function previewEnvProblems(env) {
  const problems = [];
  const secret = (env.AUTH_SECRET ?? "").trim();
  if (secret.length < 16) problems.push("AUTH_SECRET must be at least 16 characters (openssl rand -base64 32).");
  const code = (env.TACT_ACCESS_CODE ?? "").trim();
  if (code.length < 16) problems.push("TACT_ACCESS_CODE must be at least 16 characters; without it sign-in is unconfigured.");
  if (env.ALLOW_LOCAL_STORE !== "true") {
    problems.push("ALLOW_LOCAL_STORE=true is required: this preview stores data on the host's disk.");
  }
  if ((env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim()) {
    problems.push("Supabase is configured; deploy to a Node host instead of running the access-code preview.");
  }
  return problems;
}

/**
 * The /api/health contract a private access-code preview must report. This is
 * asserted against the running server before anything is announced, so a preview
 * pointed at Supabase or with the public demo disabled cannot pass as healthy.
 */
export function isPreviewHealth(body, origin) {
  return Boolean(body) &&
    body.ok === true &&
    body.storage === "local" &&
    body.auth === "access" &&
    body.local_store_allowed === true &&
    body.app_url === origin &&
    body.features?.demo === true &&
    body.features?.mcp === true;
}

function printUsage() {
  console.log(`Tact live preview

Usage:
  npm run live                       start the tunnel, build for its origin, serve, verify, supervise
  npm run live -- --port 3002        serve and tunnel a different port
  npm run live -- --env-file .env.live.local

What it needs in the env file: AUTH_SECRET, TACT_ACCESS_CODE (16+ characters) and
ALLOW_LOCAL_STORE=true. It never prints the access code; it is written to
${ACCESS_FILE} (mode 600) once the origin passes every check. Ctrl+C stops the
preview and takes the URL offline.`);
}

async function portIsServing(port) {
  try {
    await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(1500) });
    return true;
  } catch {
    return false;
  }
}

async function ensurePortFree(port) {
  if (await portIsServing(port)) {
    throw fatal(
      `Port ${port} is already serving a server. Stop it first (an earlier preview, or npm run dev) and run again.`,
    );
  }
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** One supervisor at a time: two would race the port check and both write .next. */
function acquireLock() {
  mkdirSync(LOG_DIR, { recursive: true });
  try {
    const existing = Number(readFileSync(LOCK_FILE, "utf8").trim());
    if (Number.isInteger(existing) && existing > 0 && isAlive(existing)) {
      throw fatal(`Another live preview is already running (pid ${existing}). Stop it first.`);
    }
  } catch (error) {
    if (error instanceof FatalError) throw error;
    // No lock file yet, or it is unreadable: this run takes ownership.
  }
  writeFileSync(LOCK_FILE, `${process.pid}\n`);
}

function releaseLock() {
  try {
    if (Number(readFileSync(LOCK_FILE, "utf8").trim()) === process.pid) rmSync(LOCK_FILE, { force: true });
  } catch {
    // Nothing to release.
  }
}

/**
 * An announced origin lives only while it is verified. A dead URL left behind is
 * worse than none, because the docs and `npm run live:smoke` trust this file.
 */
function clearAnnouncedOrigin() {
  rmSync(PUBLIC_URL_FILE, { force: true });
  rmSync(ACCESS_FILE, { force: true });
}

function writeAccessFiles(origin, accessCode) {
  mkdirSync(LOG_DIR, { recursive: true });
  writeFileSync(PUBLIC_URL_FILE, `${origin}\n`);
  writeFileSync(
    ACCESS_FILE,
    `Live preview: ${origin}\nSign in: ${origin}/login\nAccess code: ${accessCode}\n`,
    { mode: 0o600 },
  );
  chmodSync(ACCESS_FILE, 0o600);
}

/**
 * The deployed-origin gate. `health` is excluded here only because
 * `isPreviewHealth` asserts it directly and more strictly than the production
 * check can; every other check must pass unchanged.
 */
async function verifyPreview(origin) {
  const { checks } = await inspectDeployment({ baseUrl: origin });
  const problems = [];
  for (const check of checks) {
    if (check.id === "health") continue;
    if (check.status === "fail") problems.push(`${check.label} — ${check.detail ?? "failed"}`);
  }
  return problems;
}

function describeHealth(health) {
  return JSON.stringify({
    ok: health?.ok,
    storage: health?.storage,
    auth: health?.auth,
    local_store_allowed: health?.local_store_allowed,
    app_url: health?.app_url,
    features: health?.features,
    warnings: health?.warnings,
  });
}

async function establish({ port, envFile, values, log }) {
  await ensurePortFree(port);
  clearAnnouncedOrigin();

  log("Opening the tunnel…");
  const tunnel = startTunnel(port);
  const origin = await tunnelUrl(tunnel, TUNNEL_TIMEOUT_MS);
  log(`Tunnel origin: ${origin}`);

  const path = resolve(envFile);
  const before = readFileSync(path, "utf8");
  const after = setEnvOrigin(before, origin);
  const originChanged = before !== after;
  if (originChanged) writeFileSync(path, after);
  process.env.NEXT_PUBLIC_APP_URL = origin;
  process.env.APP_URL = origin;

  log(originChanged ? "Origin changed; building for it…" : "Building for the preview origin…");
  try {
    await runBuild(origin);
  } catch (error) {
    throw fatal(describe(error));
  }

  log(`Starting the production server on port ${port}…`);
  const server = startServer(port);
  const health = await waitForHealth(`http://127.0.0.1:${port}`, SERVER_TIMEOUT_MS, server);
  if (!isPreviewHealth(health, origin)) {
    throw new Error(`The server is up but /api/health is not the preview contract: ${describeHealth(health)}`);
  }

  const problems = await verifyPreview(origin);
  if (problems.length > 0) {
    throw new Error(`The public origin failed verification:\n- ${problems.join("\n- ")}`);
  }

  const smoke = await runSmoke({ origin, accessCode: values.TACT_ACCESS_CODE });
  log(`Smoke passed: ${smoke.summary}`);

  writeAccessFiles(origin, values.TACT_ACCESS_CODE);
  return { origin, tunnel, server };
}

/** Watch the session until the tunnel closes or the public origin stops answering. */
async function supervise(session, log, isStopping) {
  let failedProbes = 0;
  while (!isStopping()) {
    await delay(POLL_MS);
    if (isStopping()) return;
    if (session.tunnel.exitCode !== null || session.tunnel.signalCode !== null) {
      log(`The tunnel closed (${session.tunnel.exitCode ?? session.tunnel.signalCode}); reconnecting…`);
      return;
    }
    try {
      const response = await fetch(`${session.origin}/api/health`, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      failedProbes = 0;
    } catch (error) {
      failedProbes += 1;
      log(`Public probe ${failedProbes}/${MAX_FAILED_PROBES} failed: ${describe(error)}`);
      if (failedProbes >= MAX_FAILED_PROBES) {
        log("The public origin stopped answering; reconnecting…");
        return;
      }
    }
  }
}

export async function main(argv = process.argv.slice(2)) {
  let args;
  try {
    args = parseLiveArgs(argv);
  } catch (error) {
    console.error(`live: ${describe(error)}\n`);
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
    console.error(`live: cannot read ${args.envFile}: ${describe(error)}`);
    console.error("live: write it from .env.example with AUTH_SECRET, TACT_ACCESS_CODE and ALLOW_LOCAL_STORE=true.");
    return 2;
  }
  const problems = previewEnvProblems(values);
  if (problems.length > 0) {
    console.error(`live: ${args.envFile} cannot serve a private preview:`);
    for (const problem of problems) console.error(`- ${problem}`);
    return 2;
  }
  // The env file is the source of truth for the build and server children.
  for (const [key, value] of Object.entries(values)) process.env[key] = value;

  try {
    acquireLock();
  } catch (error) {
    console.error(`live: ${describe(error)}`);
    return 1;
  }
  process.once("exit", releaseLock);

  const log = (message) => console.log(`[${new Date().toISOString()}] ${message}`);
  let stopping = false;
  const shutdown = async () => {
    if (stopping) return;
    stopping = true;
    console.log("\nlive: stopping the preview (the public URL goes offline)…");
    await stopAll();
    clearAnnouncedOrigin();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());

  log(`Private preview on port ${args.port}; Ctrl+C stops it.`);
  let failures = 0;
  while (!stopping) {
    try {
      const session = await establish({ ...args, values, log });
      failures = 0;
      log(`Live preview ready: ${session.origin}`);
      log(`Sign-in link and access code: ${ACCESS_FILE}`);
      await supervise(session, log, () => stopping);
    } catch (error) {
      failures += 1;
      console.error(`live: ${describe(error)}`);
      if (error instanceof FatalError) {
        console.error("live: not retrying a failure a retry cannot fix.");
        return 1;
      }
      if (failures >= MAX_FAILED_ATTEMPTS) {
        console.error(`live: giving up after ${failures} failed attempts.`);
        return 1;
      }
      log(`Retrying in ${failures * 10}s…`);
      await delay(failures * 10_000);
    } finally {
      // Every child this attempt started, on success and on failure alike.
      await stopAll();
      clearAnnouncedOrigin();
    }
  }
  return 0;
}

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (invokedDirectly) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      console.error(`live: ${error instanceof Error ? (error.stack ?? error.message) : error}`);
      process.exitCode = 2;
    },
  );
}
