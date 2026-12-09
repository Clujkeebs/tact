/**
 * Process plumbing for the supervised live preview.
 *
 * One owner for every child this command starts: `startTunnel`, `startServer` and
 * `runBuild` register their process here, and `stopAll` is what a signal or a
 * failed attempt calls. Nothing outside this module has to remember which
 * children are still running, which is what keeps a Ctrl+C during a rebuild from
 * leaving a tunnel or a `next start` behind.
 */
import { spawn } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

export const LOG_DIR = ".logs";
export const TUNNEL_LOG = `${LOG_DIR}/pinggy-live.log`;
export const BUILD_LOG = `${LOG_DIR}/live-build.log`;
export const SERVER_LOG = `${LOG_DIR}/live-server.log`;

const TUNNEL_HOST = "a.pinggy.io";
const TUNNEL_DOMAIN = "free.pinggy.net";

const delay = (ms) => new Promise((done) => setTimeout(done, ms));
const describe = (error) => (error instanceof Error ? error.message : String(error));

const owned = new Set();
const stopping = new Map();

/** The public URL Pinggy announces; its `run.pinggy-free.link` alias is not canonical. */
export function parseTunnelUrl(output, domain = TUNNEL_DOMAIN) {
  if (typeof output !== "string") return null;
  const escaped = domain.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = output.match(new RegExp(`https://[a-z0-9][a-z0-9.-]*\\.${escaped}`));
  return match ? match[0] : null;
}

function track(child) {
  owned.add(child);
  const forget = () => owned.delete(child);
  child.once("exit", forget);
  child.once("error", forget);
  return child;
}

function pipeLog(child, path, label) {
  mkdirSync(LOG_DIR, { recursive: true });
  const stream = createWriteStream(path, { flags: "a" });
  // A full disk must not take the preview down, but it must not be silent either.
  stream.on("error", (error) => console.error(`live: cannot write ${path}: ${describe(error)}`));
  stream.write(`\n--- ${label} ${new Date().toISOString()} ---\n`);
  // Two sources share one destination, so close it once when the child exits
  // rather than letting `pipe` end it as soon as the first stream finishes.
  child.stdout?.on("data", (chunk) => stream.write(chunk));
  child.stderr?.on("data", (chunk) => stream.write(chunk));
  // `close` fires after both stdio streams are drained, so the tail of a build
  // log cannot be cut off when the process exits.
  child.once("close", () => stream.end());
  child.once("error", () => stream.end());
  return stream;
}

export function startTunnel(port) {
  mkdirSync(LOG_DIR, { recursive: true });
  // Trust the host key on first use and pin it from then on: the tunnel carries
  // session cookies and API keys, so an impersonated relay must not be accepted.
  // A rotated key is a deliberate operator decision (`rm .logs/known_hosts`).
  const knownHosts = resolve(LOG_DIR, "known_hosts");
  const child = spawn(
    "ssh",
    [
      "-p",
      "443",
      "-o",
      "StrictHostKeyChecking=accept-new",
      "-o",
      `UserKnownHostsFile=${knownHosts}`,
      "-o",
      "ServerAliveInterval=20",
      "-o",
      "ServerAliveCountMax=3",
      "-o",
      "ExitOnForwardFailure=yes",
      `-R0:localhost:${port}`,
      TUNNEL_HOST,
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  pipeLog(child, TUNNEL_LOG, `tunnel for port ${port}`);
  return track(child);
}

/** Resolve with the announced origin, or reject when the tunnel dies first. */
export function tunnelUrl(child, timeoutMs) {
  return new Promise((resolveUrl, rejectUrl) => {
    let buffer = "";
    const finish = (callback, value) => {
      clearTimeout(timer);
      child.stdout?.removeListener("data", onData);
      child.stderr?.removeListener("data", onData);
      child.removeListener("exit", onExit);
      callback(value);
    };
    const onData = (chunk) => {
      buffer += chunk.toString();
      const url = parseTunnelUrl(buffer);
      if (url) finish(resolveUrl, url);
    };
    const onExit = (code) => {
      finish(rejectUrl, new Error(`The tunnel exited (${code}) before announcing a URL; see ${TUNNEL_LOG}.`));
    };
    const timer = setTimeout(() => {
      finish(rejectUrl, new Error(`No tunnel URL within ${Math.round(timeoutMs / 1000)}s; see ${TUNNEL_LOG}.`));
    }, timeoutMs);
    child.stdout?.on("data", onData);
    child.stderr?.on("data", onData);
    child.once("exit", onExit);
  });
}

/**
 * The Next CLI, run through this Node binary. Spawning the CLI directly for both
 * build and serve means one process per job: signalling npm would leave the real
 * build running underneath and a restart could build on top of it.
 */
function nextBin() {
  const bin = resolve("node_modules/next/dist/bin/next");
  if (!existsSync(bin)) throw new Error("node_modules/next is missing; run npm ci first.");
  return bin;
}

export function startServer(port) {
  const child = spawn(process.execPath, [nextBin(), "start", "-p", String(port), "-H", "0.0.0.0"], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  pipeLog(child, SERVER_LOG, `next start on port ${port}`);
  return track(child);
}

/** Build for one origin; the caller decides whether a failure is fatal. */
export function runBuild(origin) {
  return new Promise((resolveBuild, rejectBuild) => {
    const child = spawn(process.execPath, [nextBin(), "build"], {
      env: { ...process.env, NEXT_PUBLIC_APP_URL: origin, APP_URL: origin },
      stdio: ["ignore", "pipe", "pipe"],
    });
    pipeLog(child, BUILD_LOG, `next build for ${origin}`);
    child.once("error", rejectBuild);
    child.once("exit", (code) => {
      if (code === 0) resolveBuild();
      else rejectBuild(new Error(`next build exited ${code}; see ${BUILD_LOG}.`));
    });
    track(child);
  });
}

export function stop(child) {
  if (!child) return Promise.resolve();
  const inFlight = stopping.get(child);
  if (inFlight) return inFlight;

  const finished = () => child.exitCode !== null || child.signalCode !== null;
  const promise = (async () => {
    if (finished()) return;
    // Subscribe before the state can change, so a child that exits right now
    // still resolves instead of making every stop wait out the timeout.
    const exited = new Promise((done) => {
      if (finished()) done();
      else child.once("exit", done);
    });
    child.kill("SIGTERM");
    const force = setTimeout(() => child.kill("SIGKILL"), 5000);
    // A process that failed to spawn emits `error` and never `exit`, so never wait forever.
    await Promise.race([exited, delay(8000)]);
    clearTimeout(force);
  })().finally(() => {
    owned.delete(child);
    stopping.delete(child);
  });
  stopping.set(child, promise);
  return promise;
}

/** Stop everything this command still owns. Safe to call more than once. */
export async function stopAll() {
  await Promise.all([...owned].map((child) => stop(child)));
}

/** Poll the server's own health endpoint until it answers, or it exits. */
export async function waitForHealth(url, timeoutMs, child) {
  const deadline = Date.now() + timeoutMs;
  let last = "no response";
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`The server exited (${child.exitCode ?? child.signalCode}) before answering; see ${SERVER_LOG}.`);
    }
    try {
      const response = await fetch(`${url}/api/health`, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) return await response.json();
      last = `HTTP ${response.status}`;
    } catch (error) {
      last = describe(error);
    }
    await delay(1000);
  }
  throw new Error(`The server did not answer ${url}/api/health within ${Math.round(timeoutMs / 1000)}s (${last}).`);
}
