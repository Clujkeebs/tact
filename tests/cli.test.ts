import { spawn } from "node:child_process";
import { createServer, type Server } from "node:http";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

let server: Server | undefined;
let baseUrl = "";
const seen: { authorization?: string; body?: string } = {};

beforeAll(async () => {
  server = createServer((request, response) => {
    const json = (status: number, body: unknown) => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(body));
    };

    if (request.method === "GET" && request.url === "/api/v1") {
      json(200, {
        ok: true,
        tools: [
          { name: "pick_fonts", title: "Google Fonts pairings" },
          { name: "pick_colors", title: "Accessible colour palettes" },
        ],
      });
      return;
    }

    if (request.method === "POST" && request.url === "/api/v1/pick_fonts") {
      let body = "";
      request.on("data", (chunk: Buffer) => {
        body += chunk.toString();
      });
      request.on("end", () => {
        seen.authorization = request.headers.authorization;
        seen.body = body;
        if (!request.headers.authorization) {
          json(401, { ok: false, error: { code: "missing_api_key", message: "Missing API key." } });
          return;
        }
        json(200, {
          ok: true,
          tool: "pick_fonts",
          version: "1.0.0",
          data: { pairings: [] },
          meta: { cached: false },
        });
      });
      return;
    }

    json(404, { ok: false, error: { code: "not_found", message: "Not found." } });
  });

  const active = server;
  if (!active) throw new Error("test server was not created");
  await new Promise<void>((resolve) => {
    active.listen(0, "127.0.0.1", resolve);
  });
  const address = active.address();
  if (!address || typeof address === "string") throw new Error("test server did not bind a port");
  baseUrl = `http://127.0.0.1:${(address as AddressInfo).port}`;
});

afterAll(async () => {
  if (!server) return;
  await new Promise<void>((resolve, reject) => {
    server?.close((error) => (error ? reject(error) : resolve()));
  });
});

beforeEach(() => {
  seen.authorization = undefined;
  seen.body = undefined;
});

interface CliResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

/** Spawn asynchronously: spawnSync would block the in-process fake server. */
function runCli(args: string[], env: Record<string, string> = {}, direct = false): Promise<CliResult> {
  return new Promise((resolve) => {
    const child = direct
      ? spawn(join(ROOT, "bin/taste.mjs"), args, {
          cwd: ROOT,
          env: { ...process.env, TASTE_BASE_URL: baseUrl, TASTE_API_KEY: "", ...env },
        })
      : spawn(process.execPath, ["bin/taste.mjs", ...args], {
          cwd: ROOT,
          env: { ...process.env, TASTE_BASE_URL: baseUrl, TASTE_API_KEY: "", ...env },
        });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    const timer = setTimeout(() => child.kill("SIGKILL"), 15_000);
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ status: code, stdout, stderr });
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ status: null, stdout, stderr: `${stderr}${error.message}` });
    });
  });
}

function jsonBody(result: CliResult): Record<string, unknown> {
  return JSON.parse(result.stdout) as Record<string, unknown>;
}

describe("taste CLI", () => {
  it("lists the catalogue without an API key", async () => {
    const result = await runCli(["tools"]);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain("pick_fonts");
    expect(result.stdout).toContain("Google Fonts pairings");
  });

  it("prints the raw catalogue with --json", async () => {
    const result = await runCli(["tools", "--json"]);

    expect(result.status).toBe(0);
    const body = jsonBody(result);
    expect(Array.isArray(body.tools)).toBe(true);
    expect((body.tools as unknown[]).length).toBe(2);
  });

  it("calls a tool with a bearer key and the parsed input", async () => {
    const result = await runCli(["call", "pick_fonts", "--input", '{"vibe":"technical, editorial"}'], {
      TASTE_API_KEY: "tsk_test_key",
    });

    expect(result.status).toBe(0);
    expect(seen.authorization).toBe("Bearer tsk_test_key");
    expect(JSON.parse(seen.body ?? "{}")).toEqual({ vibe: "technical, editorial" });
    expect(jsonBody(result).ok).toBe(true);
  });

  it("reads the request body from --input-file", async () => {
    const directory = mkdtempSync(join(tmpdir(), "taste-cli-"));
    const file = join(directory, "input.json");
    writeFileSync(file, JSON.stringify({ industry: "fintech" }));
    try {
      const result = await runCli(["call", "pick_fonts", "--input-file", file], { TASTE_API_KEY: "tsk_test_key" });

      expect(result.status).toBe(0);
      expect(JSON.parse(seen.body ?? "{}")).toEqual({ industry: "fintech" });
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("refuses to call without a key", async () => {
    const result = await runCli(["call", "pick_fonts", "--input", "{}"]);

    expect(result.status).toBe(2);
    expect(result.stderr).toContain("TASTE_API_KEY");
  });

  it("rejects invalid JSON before making a request", async () => {
    const result = await runCli(["call", "pick_fonts", "--input", "{not json"], { TASTE_API_KEY: "tsk_test_key" });

    expect(result.status).toBe(2);
    expect(result.stderr).toContain("not valid JSON");
    expect(seen.body).toBeUndefined();
  });

  it("rejects both --input and --input-file", async () => {
    const result = await runCli(["call", "pick_fonts", "--input", "{}", "--input-file", "x.json"], {
      TASTE_API_KEY: "tsk_test_key",
    });

    expect(result.status).toBe(2);
    expect(result.stderr).toContain("only one");
  });

  it("rejects an unknown command and unknown option", async () => {
    expect((await runCli(["deploy"])).status).toBe(2);
    expect((await runCli(["tools", "--nope"])).status).toBe(2);
  });

  it("is executable through its shebang", async () => {
    const result = await runCli(["--version"], {}, true);

    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toMatch(/^\d+\.\d+\.\d+/);
  });

  it("documents itself with --help and --version", async () => {
    const help = await runCli(["--help"]);
    expect(help.status).toBe(0);
    expect(help.stdout).toContain("Usage:");

    const version = await runCli(["--version"]);
    expect(version.status).toBe(0);
    expect(version.stdout.trim()).toMatch(/^\d+\.\d+\.\d+/);
  });

  it("returns 1 for an unknown tool response", async () => {
    const result = await runCli(["call", "nope", "--input", "{}"], { TASTE_API_KEY: "tsk_test_key" });

    expect(result.status).toBe(1);
    expect(result.stdout).toContain("not_found");
  });
});
