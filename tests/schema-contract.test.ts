import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { inspectContract } from "../src/lib/db/contract.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CONTRACT_PATH = join(ROOT, "src/lib/db/schema-contract.json");
const REAL_CONTRACT = JSON.parse(readFileSync(CONTRACT_PATH, "utf8")) as Record<string, unknown> & {
  tables: Record<string, unknown>[];
  functions: Record<string, unknown>[];
};

const clone = () => structuredClone(REAL_CONTRACT);

interface MalformedCase {
  name: string;
  expected: string;
  manifest: typeof REAL_CONTRACT;
}

function missingColumns(): typeof REAL_CONTRACT {
  const contract = clone();
  delete contract.tables[0].columns;
  return contract;
}

function nullTable(): typeof REAL_CONTRACT {
  const contract = clone();
  contract.tables[0] = null as unknown as Record<string, unknown>;
  return contract;
}

function nullFunction(): typeof REAL_CONTRACT {
  const contract = clone();
  contract.functions[0] = null as unknown as Record<string, unknown>;
  return contract;
}

function missingRequiredField(): typeof REAL_CONTRACT {
  const contract = clone();
  delete contract.tables[0].migration;
  return contract;
}

function emptyTables(): typeof REAL_CONTRACT {
  const contract = clone();
  contract.tables = [];
  return contract;
}

function emptyFunctions(): typeof REAL_CONTRACT {
  const contract = clone();
  contract.functions = [];
  return contract;
}

function aliasDuplicateFunction(): typeof REAL_CONTRACT {
  const contract = clone();
  const checkout = contract.functions.find(fn => fn.name === "claim_checkout_lock");
  if (!checkout) throw new Error("Missing claim_checkout_lock fixture");
  contract.functions.push({ ...checkout, args: ["uuid", "integer"] });
  return contract;
}

const MALFORMED: MalformedCase[] = [
  {
    name: "table with missing columns",
    expected: "tables[0].columns must be a non-empty array of column names",
    manifest: missingColumns(),
  },
  { name: "null table entry", expected: "tables[0] must be an object", manifest: nullTable() },
  { name: "null function entry", expected: "functions[0] must be an object", manifest: nullFunction() },
  {
    name: "table missing a required field",
    expected: "tables[0].migration is missing",
    manifest: missingRequiredField(),
  },
  { name: "empty tables array", expected: "`tables` must not be empty", manifest: emptyTables() },
  { name: "empty functions array", expected: "`functions` must not be empty", manifest: emptyFunctions() },
  {
    name: "alias-equivalent duplicate function",
    expected: `functions[${REAL_CONTRACT.functions.length}] duplicates claim_checkout_lock(uuid, integer)`,
    manifest: aliasDuplicateFunction(),
  },
];

const MANAGED_ENV = [
  "NODE_ENV",
  "AUTH_SECRET",
  "API_KEY_PEPPER",
  "ALLOW_DEV_AUTH",
  "ALLOW_LOCAL_STORE",
  "TACT_ACCESS_CODE",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "NEXT_PUBLIC_APP_URL",
  "APP_URL",
  "APP_ORIGIN",
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "STRIPE_PRICE_PRO",
  "STRIPE_PRICE_BUILDER",
] as const;

const ORIGINAL_ENV = Object.fromEntries(MANAGED_ENV.map((key) => [key, process.env[key]]));
const PRODUCTION_ENV = {
  NODE_ENV: "production",
  AUTH_SECRET: "a-production-session-secret-with-length",
  API_KEY_PEPPER: "a-production-key-pepper-with-length",
  NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "public-anon-key",
  SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
  NEXT_PUBLIC_APP_URL: "https://tact.example",
} as const;

function setEnv() {
  const env = process.env as Record<string, string | undefined>;
  for (const key of MANAGED_ENV) {
    const value = (PRODUCTION_ENV as Record<string, string | undefined>)[key];
    if (value === undefined) delete env[key];
    else env[key] = value;
  }
}

const jsonHeaders = { "content-type": "application/json" };

function healthySupabase(url: string, init?: RequestInit): Response {
  const key = new Headers(init?.headers).get("apikey") ?? "";
  if (url.includes("/auth/v1/health")) {
    return new Response("ok", { status: 200, headers: jsonHeaders });
  }
  if (url.includes("/auth/v1/admin/users")) {
    return new Response("[]", { status: key === "service-role-key" ? 200 : 401, headers: jsonHeaders });
  }
  return new Response("[]", { status: 200, headers: jsonHeaders });
}

async function healthResponse(manifest: typeof REAL_CONTRACT) {
  setEnv();
  vi.resetModules();
  vi.doMock("../src/lib/db/schema-contract.json", () => ({ default: manifest }));
  const { GET } = await import("../src/app/api/health/route");
  const response = await GET();
  return { response, body: (await response.json()) as { ok: boolean; warnings?: string[] } };
}

function verifierIssues(manifest: typeof REAL_CONTRACT) {
  const dir = mkdtempSync(join(tmpdir(), "tact-contract-"));
  try {
    mkdirSync(join(dir, "scripts"), { recursive: true });
    mkdirSync(join(dir, "src/lib/db"), { recursive: true });
    mkdirSync(join(dir, "supabase/migrations"), { recursive: true });
    copyFileSync(join(ROOT, "scripts/verify-migrations.mjs"), join(dir, "scripts/verify-migrations.mjs"));
    copyFileSync(join(ROOT, "scripts/migrations.mjs"), join(dir, "scripts/migrations.mjs"));
    copyFileSync(join(ROOT, "src/lib/db/contract.mjs"), join(dir, "src/lib/db/contract.mjs"));
    copyFileSync(join(ROOT, "supabase/migrations/0001_init.sql"), join(dir, "supabase/migrations/0001_init.sql"));
    writeFileSync(join(dir, "src/lib/db/schema-contract.json"), JSON.stringify(manifest));
    symlinkSync(join(ROOT, "node_modules"), join(dir, "node_modules"), "dir");

    const result = spawnSync(process.execPath, [join(dir, "scripts/verify-migrations.mjs")], {
      cwd: dir,
      encoding: "utf8",
      timeout: 15_000,
    });
    return result;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

beforeEach(() => {
  setEnv();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (!url.includes("supabase.co")) throw new Error(`unexpected fetch: ${url}`);
      return healthySupabase(url, init);
    }),
  );
});

afterEach(() => {
  const env = process.env as Record<string, string | undefined>;
  for (const key of MANAGED_ENV) {
    const value = ORIGINAL_ENV[key];
    if (value === undefined) delete env[key];
    else env[key] = value;
  }
  vi.doUnmock("../src/lib/db/schema-contract.json");
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("shared schema contract validator", () => {
  it("accepts the real contract", () => {
    expect(inspectContract(REAL_CONTRACT)).toMatchObject({ valid: true, issues: [] });
  });

  it.each(MALFORMED)("rejects $name with a named issue", ({ manifest, expected }) => {
    const inspection = inspectContract(manifest);

    expect(inspection.valid).toBe(false);
    expect(inspection.issues).toContain(expected);
    expect(inspection.issues.every((issue) => typeof issue === "string" && issue.length > 0)).toBe(true);
  });
});

describe("health fails closed on the shared contract issues", () => {
  it.each(MALFORMED)("returns 503 and names the problem for $name", async ({ manifest, expected }) => {
    const { issues } = inspectContract(manifest);
    const { response, body } = await healthResponse(manifest);
    const warnings = body.warnings ?? [];
    const prefix = "Schema contract is invalid: ";
    const suffix = ". Fix src/lib/db/schema-contract.json and run npm run db:verify.";
    const warning = warnings.find((entry) => entry.startsWith(prefix)) ?? "";
    const reported = warning
      .slice(prefix.length, warning.endsWith(suffix) ? -suffix.length : undefined)
      .split("; ");

    expect(response.status).toBe(503);
    expect(body.ok).toBe(false);
    expect(warning).not.toBe("");
    expect(reported).toContain(expected);
    expect(reported).toEqual(issues);
  });
});

describe("db:verify rejects with the same issues health reports", () => {
  it.each(MALFORMED)("$name", ({ manifest, expected }) => {
    const { issues } = inspectContract(manifest);
    const result = verifierIssues(manifest);
    const output = `${result.stdout}\n${result.stderr}`;
    const reported = result.stderr
      .split("\n")
      .filter((line) => line.startsWith("- "))
      .map((line) => line.slice(2));

    expect(result.status).toBe(1);
    expect(output).toContain("Schema contract is invalid");
    expect(reported).toContain(expected);
    expect(reported).toEqual(issues);
    expect(output).not.toContain("node:internal");
    expect(output).not.toContain("Node.js v");
  });
});
