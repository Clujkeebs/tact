import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

const HEALTHY_DB = {
  NODE_ENV: "production",
  AUTH_SECRET: "a-production-session-secret-with-length",
  API_KEY_PEPPER: "a-production-key-pepper-with-length",
  NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "public-anon-key",
  SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
  NEXT_PUBLIC_APP_URL: "https://tact.example",
} as const;

function setEnv(values: Partial<Record<(typeof MANAGED_ENV)[number], string | undefined>>) {
  const env = process.env as Record<string, string | undefined>;
  for (const key of MANAGED_ENV) {
    const value = key in values ? values[key] : undefined;
    if (value === undefined) delete env[key];
    else env[key] = value;
  }
}

async function health(env: Partial<Record<(typeof MANAGED_ENV)[number], string | undefined>>) {
  setEnv(env);
  vi.resetModules();
  const { GET } = await import("../src/app/api/health/route");
  const response = await GET();
  return { response, body: await response.json() };
}

const originalFetch = globalThis.fetch;
const jsonHeaders = { "content-type": "application/json" };

function healthySupabaseResponse(url: string, init?: RequestInit): Response {
  const headers = new Headers(init?.headers);
  const key = headers.get("apikey") ?? "";

  if (url.includes("/auth/v1/health")) {
    return new Response("ok", {
      status:
        key === "public-anon-key" || key === "service-role-key" || key.startsWith("sb_publishable_")
          ? 200
          : 401,
      headers: jsonHeaders,
    });
  }
  if (url.includes("/auth/v1/admin/users")) {
    return new Response("[]", {
      status: key === "service-role-key" ? 200 : 401,
      headers: jsonHeaders,
    });
  }
  return new Response("[]", { status: 200, headers: jsonHeaders });
}

type SupabaseHandler = (url: string, init?: RequestInit) => Response;

function stubSupabase(handler: SupabaseHandler = healthySupabaseResponse) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (!url.includes("supabase.co")) return originalFetch(input, init);
      return handler(url, init);
    }),
  );
}

beforeEach(() => {
  stubSupabase();
});

afterEach(() => {
  setEnv(ORIGINAL_ENV);
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("health configuration probe", () => {
  it("stays green for a complete production configuration", async () => {
    const { response, body } = await health(HEALTHY_DB);

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      ok: true,
      storage: "supabase",
      auth: "supabase",
      app_url: "https://tact.example",
      features: { stripe: false, github_branch_configured: false },
    });
    expect(body.warnings).toBeUndefined();
  });

  it("fails in production without a database", async () => {
    const { response, body } = await health({
      NODE_ENV: "production",
      AUTH_SECRET: "a-production-session-secret-with-length",
      NEXT_PUBLIC_APP_URL: "https://tact.example",
    });

    expect(response.status).toBe(503);
    expect(body.ok).toBe(false);
    expect(body.warnings.join(" ")).toContain("No database configured");
  });

  it("fails when Supabase is configured but the session secret is missing", async () => {
    const { response, body } = await health({
      ...HEALTHY_DB,
      AUTH_SECRET: undefined,
    });

    expect(response.status).toBe(503);
    expect(body.ok).toBe(false);
    expect(body.warnings.join(" ")).toContain("AUTH_SECRET is missing");
  });

  it("fails when Supabase auth has no anon key", async () => {
    const { response, body } = await health({
      ...HEALTHY_DB,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: undefined,
    });

    expect(response.status).toBe(503);
    expect(body.ok).toBe(false);
    expect(body.warnings.join(" ")).toContain("NEXT_PUBLIC_SUPABASE_ANON_KEY is missing");
  });

  it("accepts a valid publishable key without sending it as a bearer token", async () => {
    const seenHeaders: Headers[] = [];
    stubSupabase((url, init) => {
      if (url.includes("/auth/v1/health")) seenHeaders.push(new Headers(init?.headers));
      return healthySupabaseResponse(url, init);
    });

    const { response } = await health({
      ...HEALTHY_DB,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_test_key",
    });

    expect(response.status).toBe(200);
    const healthHeaders = seenHeaders[0];
    expect(healthHeaders?.get("apikey")).toBe("sb_publishable_test_key");
    expect(healthHeaders?.get("authorization")).toBeNull();
  });

  it("fails when the anon key is invalid", async () => {
    const { response, body } = await health({
      ...HEALTHY_DB,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "bad-anon-key",
    });

    expect(response.status).toBe(503);
    expect(body.ok).toBe(false);
    expect(body.warnings.join(" ")).toContain("NEXT_PUBLIC_SUPABASE_ANON_KEY is invalid");
  });

  it("fails when the anon slot contains a service-role key", async () => {
    const { response, body } = await health({
      ...HEALTHY_DB,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "service-role-key",
    });

    expect(response.status).toBe(503);
    expect(body.ok).toBe(false);
    expect(body.warnings.join(" ")).toContain("has service-role access");
  });

  it("fails when the service slot does not have service-role access", async () => {
    const { response, body } = await health({
      ...HEALTHY_DB,
      SUPABASE_SERVICE_ROLE_KEY: "bad-service-key",
    });

    expect(response.status).toBe(503);
    expect(body.ok).toBe(false);
    expect(body.warnings.join(" ")).toContain("does not have service-role access");
  });

  it("refuses dev auth in production", async () => {
    const { response, body } = await health({
      NODE_ENV: "production",
      AUTH_SECRET: "a-production-session-secret-with-length",
      ALLOW_DEV_AUTH: "true",
      ALLOW_LOCAL_STORE: "true",
      NEXT_PUBLIC_APP_URL: "https://tact.example",
    });

    expect(response.status).toBe(503);
    expect(body.ok).toBe(false);
    expect(body.warnings.join(" ")).toContain("ALLOW_DEV_AUTH is enabled in production");
  });

  it("fails when the database probe cannot reach the users table", async () => {
    stubSupabase((url, init) => {
      if (url.includes("/rest/v1/users?select=id&limit=0")) {
        return new Response("database down", { status: 503 });
      }
      return healthySupabaseResponse(url, init);
    });

    const { response, body } = await health(HEALTHY_DB);

    expect(response.status).toBe(503);
    expect(body.ok).toBe(false);
    expect(body.warnings.join(" ")).toContain("Database probe failed");
    expect(body.features.demo).toBe(false);
  });

  it("names a missing migration when a required table is absent", async () => {
    stubSupabase((url, init) => {
      if (url.includes("/rest/v1/stripe_events")) {
        return new Response("not found", { status: 404 });
      }
      return healthySupabaseResponse(url, init);
    });

    const { response, body } = await health(HEALTHY_DB);

    expect(response.status).toBe(503);
    expect(body.ok).toBe(false);
    expect(body.warnings.join(" ")).toContain("stripe_events");
    expect(body.warnings.join(" ")).toContain("0002_stripe_events.sql");
  });

  it("names a missing checkout-lock RPC", async () => {
    stubSupabase((url, init) => {
      if (url.includes("/rest/v1/rpc/claim_checkout_lock")) {
        return new Response("not found", { status: 404 });
      }
      return healthySupabaseResponse(url, init);
    });

    const { response, body } = await health(HEALTHY_DB);

    expect(response.status).toBe(503);
    expect(body.ok).toBe(false);
    expect(body.warnings.join(" ")).toContain("claim_checkout_lock");
    expect(body.warnings.join(" ")).toContain("0003_checkout_locks.sql");
  });

  it("names a missing column from a later migration", async () => {
    stubSupabase((url, init) => {
      if (url.includes("users?select=analytics_consent")) {
        return new Response("column missing", { status: 400 });
      }
      return healthySupabaseResponse(url, init);
    });

    const { response, body } = await health(HEALTHY_DB);

    expect(response.status).toBe(503);
    expect(body.ok).toBe(false);
    expect(body.warnings.join(" ")).toContain("users.analytics_consent");
    expect(body.warnings.join(" ")).toContain("0005_analytics.sql");
  });

  it("refuses a partially configured Stripe account", async () => {
    const { response, body } = await health({
      ...HEALTHY_DB,
      STRIPE_SECRET_KEY: "sk_test_only_secret",
    });

    expect(response.status).toBe(503);
    expect(body.ok).toBe(false);
    expect(body.features.stripe).toBe(false);
    expect(body.warnings.join(" ")).toContain("Stripe is partially configured");
    expect(body.warnings.join(" ")).toContain("STRIPE_WEBHOOK_SECRET");
  });

  it("reports a complete Stripe configuration as ready", async () => {
    const { response, body } = await health({
      ...HEALTHY_DB,
      STRIPE_SECRET_KEY: "sk_test_complete",
      STRIPE_WEBHOOK_SECRET: "whsec_test_complete",
      STRIPE_PRICE_PRO: "price_pro_test",
      STRIPE_PRICE_BUILDER: "price_builder_test",
    });

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.features.stripe).toBe(true);
    expect(body.warnings).toBeUndefined();
  });

  it("is green in local development without external services", async () => {
    const { response, body } = await health({
      NODE_ENV: "development",
      NEXT_PUBLIC_APP_URL: "http://localhost:3001",
    });

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ ok: true, storage: "local", local_store_allowed: true, auth: "dev" });
    expect(body.warnings).toBeUndefined();
  });

  it("stays green for a private access-code deployment on a persistent local store", async () => {
    const { response, body } = await health({
      NODE_ENV: "production",
      AUTH_SECRET: "a-production-session-secret-with-length",
      API_KEY_PEPPER: "a-production-key-pepper-with-length",
      TACT_ACCESS_CODE: "a-private-preview-code-with-entropy",
      ALLOW_LOCAL_STORE: "true",
      NEXT_PUBLIC_APP_URL: "https://tact.example",
    });

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      ok: true,
      storage: "local",
      local_store_allowed: true,
      auth: "access",
      app_url: "https://tact.example",
    });
    expect(body.warnings).toBeUndefined();
  });

  it("refuses a too-short private access code", async () => {
    const { response, body } = await health({
      NODE_ENV: "production",
      AUTH_SECRET: "a-production-session-secret-with-length",
      TACT_ACCESS_CODE: "too-short",
      ALLOW_LOCAL_STORE: "true",
      NEXT_PUBLIC_APP_URL: "https://tact.example",
    });

    expect(response.status).toBe(503);
    expect(body.ok).toBe(false);
    expect(body.warnings.join(" ")).toContain("TACT_ACCESS_CODE is shorter than 16 characters");
  });
});

describe("status readiness", () => {
  it("does not call a dev server production-ready just because health is ok", async () => {
    const { assessReadiness } = await import("../src/lib/status-readiness");
    const readiness = assessReadiness({
      ok: true,
      storage: "local",
      local_store_allowed: true,
      auth: "dev",
      app_url: "https://preview.example",
    });
    expect(readiness.operational).toBe(false);
    expect(readiness.databaseReady).toBe(false);
    expect(readiness.originReady).toBe(true);
  });

  it("accepts Supabase or the documented persistent local store, and nothing less", async () => {
    const { assessReadiness } = await import("../src/lib/status-readiness");
    const base = {
      ok: true,
      storage: "supabase",
      auth: "supabase",
      app_url: "https://tact.example",
    };
    expect(assessReadiness(base).operational).toBe(true);
    expect(assessReadiness({ ...base, storage: "local", local_store_allowed: true }).operational).toBe(true);
    expect(assessReadiness({ ...base, storage: "local" }).databaseReady).toBe(false);
    const persistent = { ...base, storage: "local", local_store_allowed: true, ok: false };
    expect(assessReadiness(persistent).databaseReady).toBe(true);
    expect(assessReadiness(persistent).operational).toBe(false);
    expect(assessReadiness({ ...base, ok: false }).operational).toBe(false);
    expect(assessReadiness({ ...base, auth: "dev" }).operational).toBe(false);
    // Access-code mode is a working private preview, not production email auth.
    const accessPreview = assessReadiness({
      ...base,
      storage: "local",
      local_store_allowed: true,
      auth: "access",
    });
    expect(accessPreview.operational).toBe(false);
    expect(accessPreview.authReady).toBe(false);
    expect(accessPreview.databaseReady).toBe(false);
    expect(assessReadiness({ ...base, app_url: "http://tact.example" }).operational).toBe(false);
  });

  it("rejects lookalike origins and malformed warnings instead of crashing", async () => {
    const { assessReadiness, cleanWarnings, hasHttpsOrigin } = await import("../src/lib/status-readiness");
    expect(hasHttpsOrigin("not a url")).toBe(false);
    expect(hasHttpsOrigin("http://127.0.0.1:3001")).toBe(false);
    expect(hasHttpsOrigin("https://localhost:3001")).toBe(false);
    expect(cleanWarnings("one warning")).toEqual([]);
    expect(cleanWarnings([1, "real warning", "  "])).toEqual(["real warning"]);
    expect(assessReadiness({ warnings: { not: "an array" } }).warnings).toEqual([]);
  });
});
