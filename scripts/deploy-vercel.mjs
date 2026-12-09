/**
 * One-shot production deploy of Tact to Vercel.
 *
 *   npm run deploy:prod                            deploy the current tree to production
 *   npm run deploy:prod -- --dry-run               every check and every write it would make, but no build
 *   npm run deploy:prod -- --url https://tact.app  pin a custom domain instead of <project>-<team>.vercel.app
 *
 * Why a script: the public origin is baked into prerendered pages, canonicals,
 * the sitemap and robots at build time, so a build that did not see
 * NEXT_PUBLIC_APP_URL ships localhost URLs and the launch gate fails. This owns
 * the whole sequence — token check, project environment audit, origin pinning,
 * cleanup of dead deployments, the Vercel build, readiness, then the same gate
 * `npm run launch:check` runs — and stops at the first thing that would produce
 * a broken deployment instead of paying for a build to find out.
 *
 * The token comes from the environment only (Settings → Project settings →
 * Secrets → VERCEL_TOKEN). It is never passed on a command line, printed or
 * written to disk.
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { describeOrigin, isLocalHost, truncate } from "./preflight-util.mjs";

const API = "https://api.vercel.com";
const DEFAULT_PROJECT = "tact";
const DEFAULT_TEAM_ID = "team_yzML1FMQeTgkhlIAZxUieCRM";
const DEFAULT_TEAM_SLUG = "clujkeebs-projects";
const DEFAULT_TIMEOUT_SECONDS = 900;

/** Baked into the build, so both must point at the deployed origin. */
export const ORIGIN_KEYS = ["NEXT_PUBLIC_APP_URL", "APP_URL"];
export const REQUIRED_KEYS = ["AUTH_SECRET", "API_KEY_PEPPER"];
export const SUPABASE_KEYS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
];
export const POSTGRES_KEYS = ["DATABASE_URL", "POSTGRES_URL"];

const POLL_MS = 5_000;
const ORIGIN_TIMEOUT_MS = 150_000;
const CLI_PACKAGE = process.env.VERCEL_CLI ?? "vercel@latest";

const delay = (ms) => new Promise((done) => setTimeout(done, ms));
const describe = (error) => (error instanceof Error ? error.message : String(error));

/** A failure no retry can fix; `main` reports it and exits non-zero. */
class DeployError extends Error {}

function parseTimeout(value) {
  const seconds = Number(value);
  if (!Number.isInteger(seconds) || seconds < 60 || seconds > 3_600) {
    throw new Error(`--timeout must be whole seconds between 60 and 3600, got ${value}.`);
  }
  return seconds;
}

export function parseDeployArgs(argv, env = {}) {
  const args = {
    project: env.VERCEL_PROJECT ?? DEFAULT_PROJECT,
    teamId: env.VERCEL_TEAM_ID ?? DEFAULT_TEAM_ID,
    teamSlug: env.VERCEL_TEAM_SLUG ?? DEFAULT_TEAM_SLUG,
    url: env.VERCEL_ORIGIN,
    dryRun: false,
    skipCleanup: false,
    help: false,
    timeoutSeconds: DEFAULT_TIMEOUT_SECONDS,
  };
  const strings = { "--url": "url", "--project": "project", "--team": "teamId", "--scope": "teamSlug" };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      args.help = true;
    } else if (arg === "--dry-run") {
      args.dryRun = true;
    } else if (arg === "--skip-cleanup") {
      args.skipCleanup = true;
    } else if (arg === "--timeout" || arg === "--url" || arg === "--project" || arg === "--team" || arg === "--scope") {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) throw new Error(`Missing value for ${arg}.`);
      if (arg === "--timeout") {
        args.timeoutSeconds = parseTimeout(value);
      } else {
        args[strings[arg]] = value;
      }
      index += 1;
    } else if (arg.startsWith("--timeout=") || arg.startsWith("--url=") || arg.startsWith("--project=") || arg.startsWith("--team=") || arg.startsWith("--scope=")) {
      const [flag, value] = arg.split("=");
      if (!value) throw new Error(`Missing value for ${flag}.`);
      if (flag === "--timeout") args.timeoutSeconds = parseTimeout(value);
      else args[strings[flag]] = value;
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  return args;
}

/** The production domain Vercel assigns to a project on the team's default scope. */
export function defaultOrigin(project = DEFAULT_PROJECT, teamSlug = DEFAULT_TEAM_SLUG) {
  return `https://${project}-${teamSlug}.vercel.app`;
}

/** The origin must be what the build bakes in: https, bare, not a LAN address. */
export function originProblems(raw) {
  if (!raw) return ["no origin: pass --url or set VERCEL_ORIGIN."];
  const parsed = describeOrigin(raw);
  let url;
  try {
    url = new URL(raw);
  } catch {
    return [`not a valid URL: ${truncate(raw, 80)}`];
  }
  const problems = [];
  if (url.protocol !== "https:") problems.push(`must be https (found ${url.protocol}//).`);
  if (isLocalHost(url.hostname)) problems.push("points at localhost, so the build would ship a URL nobody can reach.");
  if (url.pathname !== "/" || url.search || url.hash) {
    problems.push(`must be an origin only — found ${raw}.`);
  }
  if (!parsed) problems.push(`not a valid origin: ${truncate(raw, 80)}`);
  return problems;
}

/**
 * Does the project environment satisfy what the app needs at runtime? Names only:
 * values are encrypted on Vercel and are never needed here.
 */
export function envProblems(keys) {
  const present = new Set(keys);
  const problems = [];
  const notes = [];

  for (const key of [...ORIGIN_KEYS, ...REQUIRED_KEYS]) {
    if (!present.has(key)) problems.push(`${key} is not set on the project.`);
  }

  const supabase = SUPABASE_KEYS.filter((key) => present.has(key));
  const postgres = POSTGRES_KEYS.filter((key) => present.has(key));
  if (supabase.length === SUPABASE_KEYS.length) {
    if (postgres.length > 0) notes.push(`${postgres.join(", ")} is also set; the Supabase store wins.`);
  } else if (supabase.length > 0) {
    const missing = SUPABASE_KEYS.filter((key) => !present.has(key));
    problems.push(`Supabase is partially configured — missing ${missing.join(", ")}.`);
  } else if (postgres.length > 0) {
    notes.push(
      `${postgres.join(", ")} is set: plain Postgres with password sign-in; the build applies migrations.`,
    );
  } else {
    problems.push(
      `no database is configured — set DATABASE_URL (Postgres), or ${SUPABASE_KEYS.join(", ")}.`,
    );
  }

  return { problems, notes };
}

/**
 * A deployment worth removing: a failed build, or one this script's predecessor
 * left behind as a probe. A READY deployment is never a candidate — it may still
 * be what production serves.
 */
export function isDeadArtifact(deployment) {
  const state = String(deployment?.readyState ?? deployment?.state ?? "");
  if (state !== "ERROR" && state !== "CANCELED") return false;
  const probe = deployment?.meta?.probe;
  const code = deployment?.errorCode;
  return Boolean(probe) || code === "NEXT_NO_VERSION";
}

/** A source tree that would upload secrets must not be deployed. */
export function ignoreProblems(contents) {
  const lines = String(contents)
    .split(/\r?\n/)
    .map((line) => line.trim());
  const ignoresEnv = lines.includes(".env") || lines.includes(".env.*") || lines.includes(".env*");
  return ignoresEnv
    ? []
    : ["`.vercelignore` does not exclude .env files, so local secrets would be uploaded with the build."];
}

function printUsage() {
  console.log(`Tact production deploy

Usage:
  npm run deploy:prod                             deploy this tree to https://<project>-<team>.vercel.app
  npm run deploy:prod -- --dry-run                run every check, make no writes, build nothing
  npm run deploy:prod -- --url https://tact.app   pin a custom domain (https, origin only)

Options:
  --url <origin>      the production origin baked into the build (default: the automatic Vercel domain)
  --project <name>    Vercel project (default: ${DEFAULT_PROJECT})
  --scope <slug>      Vercel team slug (default: ${DEFAULT_TEAM_SLUG})
  --team <id>         Vercel team id (default: ${DEFAULT_TEAM_ID})
  --timeout <secs>    how long to wait for the build (default: ${DEFAULT_TIMEOUT_SECONDS})
  --skip-cleanup      keep failed deployments instead of removing them
  --dry-run           audit and print the plan; write nothing
  --help              show this message

Requires VERCEL_TOKEN in the environment: Settings → Project settings → Secrets.
The script pins NEXT_PUBLIC_APP_URL and APP_URL to the origin, removes failed
probe deployments, deploys with the Vercel CLI, waits for the build, then runs
\`npm run launch:check\` against the deployed origin.`);
}

function vercelApi(token, teamId, fetchImpl = globalThis.fetch) {
  return async function api(path, init = {}) {
    const url = new URL(`${API}${path}`);
    if (teamId && !url.searchParams.has("teamId")) url.searchParams.set("teamId", teamId);
    const response = await fetchImpl(url, {
      ...init,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        ...(init.headers ?? {}),
      },
      signal: AbortSignal.timeout(60_000),
    });
    const raw = await response.text();
    let body = null;
    try {
      body = raw ? JSON.parse(raw) : null;
    } catch {
      body = null;
    }
    if (!response.ok) {
      const code = body?.error?.code ?? `http_${response.status}`;
      const message = body?.error?.message ?? response.statusText;
      throw new Error(`${init.method ?? "GET"} ${path} → ${response.status} ${code}: ${truncate(message, 200)}`);
    }
    return body;
  };
}

function run(command, commandArgs) {
  return new Promise((done, fail) => {
    const child = spawn(command, commandArgs, { stdio: ["ignore", "inherit", "inherit"], env: process.env });
    child.once("error", fail);
    child.once("exit", (code, signal) => done(code ?? (signal ? 1 : 0)));
  });
}

/** Point both origin variables at the target for production and preview. */
async function pinOrigin({ api, projectId, origin, log, dryRun }) {
  const { envs = [] } = await api(`/v9/projects/${projectId}/env?decrypt=false&limit=100`);
  const actions = [];
  for (const key of ORIGIN_KEYS) {
    for (const target of ["production", "preview"]) {
      const existing = envs.find((entry) => entry.key === key && (entry.target ?? []).includes(target));
      actions.push({ key, target, id: existing?.id });
    }
  }
  for (const action of actions) {
    if (dryRun) {
      log(`would ${action.id ? "update" : "create"} ${action.key} (${action.target}) = ${origin}`);
      continue;
    }
    try {
      if (action.id) {
        await api(`/v9/projects/${projectId}/env/${action.id}`, {
          method: "PATCH",
          body: JSON.stringify({ value: origin }),
        });
      } else {
        await api(`/v10/projects/${projectId}/env`, {
          method: "POST",
          body: JSON.stringify({ key: action.key, value: origin, type: "plain", target: [action.target] }),
        });
      }
      log(`${action.id ? "updated" : "created"} ${action.key} (${action.target}) = ${origin}`);
    } catch (error) {
      // The origin is public and the gate re-checks it on the live deployment;
      // a permission problem here must not block an otherwise sound deploy.
      log(`could not set ${action.key} (${action.target}): ${describe(error)}`);
    }
  }
}

async function cleanupDeadDeployments({ api, projectId, log, dryRun }) {
  const { deployments = [] } = await api(`/v6/deployments?projectId=${projectId}&limit=20`);
  const dead = deployments.filter(isDeadArtifact);
  if (dead.length === 0) {
    log("no failed or probe deployments to remove.");
    return [];
  }
  const removed = [];
  for (const deployment of dead) {
    if (dryRun) {
      log(`would delete ${deployment.uid} (${deployment.readyState}, ${deployment.errorCode ?? "no errorCode"})`);
      removed.push(deployment.uid);
      continue;
    }
    try {
      const result = await api(`/v13/deployments/${deployment.uid}`, { method: "DELETE" });
      log(`deleted ${deployment.uid} (${deployment.readyState}) → ${result?.state ?? "deleted"}`);
      removed.push(deployment.uid);
    } catch (error) {
      log(`could not delete ${deployment.uid}: ${describe(error)}`);
    }
  }
  return removed;
}

async function latestProduction({ api, projectId }) {
  const { deployments = [] } = await api(`/v6/deployments?projectId=${projectId}&target=production&limit=1`);
  return deployments[0];
}

async function waitForBuild({ api, projectId, timeoutSeconds, since, log }) {
  const deadline = Date.now() + timeoutSeconds * 1000;
  let last = "no new deployment yet";
  while (Date.now() < deadline) {
    const deployment = await latestProduction({ api, projectId });
    if (deployment && Number(deployment.created ?? 0) >= since) {
      last = `${deployment.uid} ${deployment.readyState}`;
      if (deployment.readyState === "READY") return deployment;
      if (deployment.readyState === "ERROR" || deployment.readyState === "CANCELED") {
        throw new DeployError(
          `the build ${deployment.readyState.toLowerCase()} (${deployment.errorCode ?? "no error code"}): ` +
            `${truncate(deployment.errorMessage ?? "no message", 300)}\n` +
            `  inspector: ${deployment.inspectorUrl ?? "unavailable"}`,
        );
      }
    }
    log(`build state: ${last}`);
    await delay(POLL_MS);
  }
  throw new DeployError(`the build did not finish within ${timeoutSeconds}s (last state: ${last}).`);
}

async function waitForOrigin(origin, log) {
  const deadline = Date.now() + ORIGIN_TIMEOUT_MS;
  let last = "no response";
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${origin}/api/health`, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(10_000),
      });
      if (response.status === 200) return;
      last = `HTTP ${response.status}`;
    } catch (error) {
      last = describe(error);
    }
    log(`waiting for ${origin}/api/health (${last})…`);
    await delay(POLL_MS);
  }
  throw new DeployError(`${origin}/api/health did not answer 200 (${last}). Is the domain assigned to the deployment?`);
}

export async function main(argv = process.argv.slice(2)) {
  let args;
  try {
    args = parseDeployArgs(argv);
  } catch (error) {
    console.error(`deploy: ${describe(error)}\n`);
    printUsage();
    return 2;
  }
  if (args.help) {
    printUsage();
    return 0;
  }

  const token = (process.env.VERCEL_TOKEN ?? "").trim();
  if (!token) {
    console.error(
      "deploy: VERCEL_TOKEN is not set.\n\n" +
        "Add it under Settings → Project settings → Secrets as VERCEL_TOKEN\n" +
        "(create the token at vercel.com/account/tokens for the clujkeebs-projects team),\n" +
        "then run `npm run deploy:prod` again. The value is read from the environment only.",
    );
    return 2;
  }

  const origin = args.url ?? defaultOrigin(args.project, args.teamSlug);
  const log = (message) => console.log(`[deploy] ${message}`);

  try {
    const originIssue = originProblems(origin);
    if (originIssue.length > 0) throw new DeployError(`the origin cannot be deployed: ${originIssue.join(" ")}`);

    const ignoreFile = resolve(".vercelignore");
    if (existsSync(ignoreFile)) {
      const problem = ignoreProblems(readFileSync(ignoreFile, "utf8"));
      if (problem.length > 0) throw new DeployError(problem.join(" "));
    }

    const api = vercelApi(token, args.teamId);
    const project = await api(`/v9/projects/${encodeURIComponent(args.project)}`);
    if (!project?.id) throw new DeployError(`project ${args.project} did not come back with an id.`);
    log(`project ${project.name ?? args.project} (${project.id}) on ${args.teamSlug}`);

    const { envs = [] } = await api(`/v9/projects/${project.id}/env?decrypt=false&limit=100`);
    const { problems, notes } = envProblems(envs.map((entry) => entry.key));
    for (const note of notes) log(`note: ${note}`);
    if (problems.length > 0) {
      throw new DeployError(
        `the project environment is not deployable:\n- ${problems.join("\n- ")}\n` +
          "Fix these in Vercel → Project → Settings → Environment Variables, then run again.",
      );
    }
    log(`environment complete: ${envs.length} variables, AUTH_SECRET and a database are set.`);

    log(`target origin: ${origin}`);
    await pinOrigin({ api, projectId: project.id, origin, log, dryRun: args.dryRun });

    if (args.skipCleanup) log("skipping deployment cleanup (--skip-cleanup).");
    else await cleanupDeadDeployments({ api, projectId: project.id, log, dryRun: args.dryRun });

    if (args.dryRun) {
      log("dry run: no build, no writes. Remove --dry-run to deploy.");
      return 0;
    }

    log("linking the local directory to the project…");
    const linkCode = await run("npx", ["--yes", CLI_PACKAGE, "link", "--yes", "--project", args.project, "--scope", args.teamSlug]);
    if (linkCode !== 0) throw new DeployError(`vercel link exited ${linkCode}.`);

    log(`starting the production build (up to ${args.timeoutSeconds}s)…`);
    // A deployment created at or after this point is the one this run started.
    const since = Date.now() - 60_000;
    const deployCode = await run("npx", ["--yes", CLI_PACKAGE, "deploy", "--prod", "--yes", "--scope", args.teamSlug]);
    const deployment = await waitForBuild({
      api,
      projectId: project.id,
      timeoutSeconds: args.timeoutSeconds,
      since,
      log,
    });
    if (deployCode !== 0) {
      throw new DeployError(
        `the deployment failed (cli exit ${deployCode}, ${deployment.readyState}, ${deployment.errorCode ?? "no error code"}).\n` +
          `  inspector: ${deployment.inspectorUrl ?? "unavailable"}`,
      );
    }
    log(`deployment ${deployment.uid} is READY: ${deployment.url ?? origin}`);

    await waitForOrigin(origin, log);
    log(`${origin}/api/health answered 200.`);

    log(`running the launch gate against ${origin}…`);
    const gateCode = await run(process.execPath, [resolve("scripts/preflight.mjs"), "--url", origin]);
    if (gateCode !== 0) {
      console.error(
        `\ndeploy: the build is live at ${origin} but the launch gate failed (exit ${gateCode}).\n` +
          "Fix the FAIL lines above; the deployment stays up, so nothing is unreachable.",
      );
      return 1;
    }

    console.log(`\nDeployed to production: ${origin}`);
    console.log(`  deployment: ${deployment.uid}`);
    if (deployment.inspectorUrl) console.log(`  inspector:  ${deployment.inspectorUrl}`);
    console.log("  launch gate: passed");
    return 0;
  } catch (error) {
    console.error(`\ndeploy: ${describe(error)}`);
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
      console.error(`deploy: ${error instanceof Error ? (error.stack ?? error.message) : error}`);
      process.exitCode = 2;
    },
  );
}
