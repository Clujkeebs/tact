import { describe, expect, it } from "vitest";
import {
  formatChecks,
  inspectDeployment,
  inspectEnv,
  parseArgs,
  parseEnvFile,
  summarize,
} from "../scripts/preflight.mjs";

const ORIGIN = "https://tact.app";

const VALID_ENV: Record<string, string> = {
  NEXT_PUBLIC_APP_URL: ORIGIN,
  AUTH_SECRET: "a".repeat(44),
  API_KEY_PEPPER: "b".repeat(44),
  NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiJ9.anon",
  SUPABASE_SERVICE_ROLE_KEY: "eyJhbGciOiJIUzI1NiJ9.service",
};

const SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "DENY",
  "content-security-policy": "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  "strict-transport-security": "max-age=63072000; includeSubDomains",
  // What the home page sends: its hero has a Speak button, so the page may ask for its own microphone.
  "permissions-policy": "camera=(), microphone=(self), geolocation=()",
};

const HEALTH_OK = {
  ok: true,
  name: "tact",
  version: "2026-12-01",
  app_url: ORIGIN,
  storage: "supabase",
  auth: "supabase",
  features: { claude: false, stripe: false, demo: true, mcp: true },
  timestamp: "2026-12-02T00:00:00.000Z",
};

const HOME_HTML = `<!doctype html><html lang="en"><head><link rel="canonical" href="${ORIGIN}/"/></head><body>Tact</body></html>`;

const TERMS_HTML = `<html><body><h1>Terms of service, billing and refunds</h1><p>You can cancel at any time from the customer portal.</p><p>Refunds within 14 days of a charge.</p><a href="mailto:support@tact.test">Email support</a></body></html>`;

const PRIVACY_HTML = `<html><body><h1>Privacy</h1><a href="mailto:privacy@tact.test">Email privacy</a></body></html>`;

const SITEMAP_XML = `<?xml version="1.0" encoding="UTF-8"?><urlset>${Array.from(
  { length: 12 },
  (_, index) => `<url><loc>${ORIGIN}/${index === 0 ? "" : `page-${index}`}</loc></url>`,
).join("")}</urlset>`;

const ROBOTS_TXT = `User-Agent: *
Allow: /
Disallow: /dashboard
Sitemap: ${ORIGIN}/sitemap.xml
`;

const TOOLS = Array.from({ length: 6 }, (_, index) => ({ name: `tool_${index}` }));

const CATALOGUE = {
  ok: true,
  rest: { base: `${ORIGIN}/api/v1` },
  mcp: { endpoint: `${ORIGIN}/api/mcp` },
  tools: TOOLS,
};

const OPENAPI = {
  openapi: "3.1.0",
  info: { title: "Tact API", version: "2026-12-01" },
  servers: [{ url: ORIGIN }],
  paths: Object.fromEntries(TOOLS.map((tool) => [`/api/v1/${tool.name}`, { post: {} }])),
};

const LLMS_TXT = `# Tact

> Design intelligence for agents.

${TOOLS.map((tool) => `- **${tool.name}** — test tool`).join("\n")}

- MCP: ${ORIGIN}/api/mcp
- OpenAPI: ${ORIGIN}/openapi.json
`;

type Handler = (url: URL, init: RequestInit) => Response;
type Route = Handler | Response;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function missingKey(): Response {
  return json({ ok: false, error: { code: "missing_api_key", message: "Missing API key." } }, 401);
}

/** A fake origin with the real deployment's public surface. */
function siteFetch(overrides: Record<string, Route> = {}): typeof fetch {
  return async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url,
    );
    const key = `${(init.method ?? "GET").toUpperCase()} ${url.pathname}`;
    const override = overrides[key];
    const resolveRoute = (route: Route) =>
      typeof route === "function" ? (route as Handler)(url, init) : route.clone();
    if (override) return resolveRoute(override);

    switch (key) {
      case "GET /api/health":
        return json(HEALTH_OK);
      case "GET /":
        return new Response(HOME_HTML, { status: 200, headers: { "content-type": "text/html" } });
      case "HEAD /":
        return new Response(null, { status: 200, headers: SECURITY_HEADERS });
      case "GET /robots.txt":
        return new Response(ROBOTS_TXT, { status: 200, headers: { "content-type": "text/plain" } });
      case "GET /sitemap.xml":
        return new Response(SITEMAP_XML, { status: 200, headers: { "content-type": "application/xml" } });
      case "GET /terms":
        return new Response(TERMS_HTML, { status: 200, headers: { "content-type": "text/html" } });
      case "GET /privacy":
        return new Response(PRIVACY_HTML, { status: 200, headers: { "content-type": "text/html" } });
      case "GET /login":
        return new Response("<h2>Sign in</h2>", { status: 200, headers: { "content-type": "text/html" } });
      case "GET /dashboard":
        return new Response(null, { status: 307, headers: { location: "/login?next=/dashboard" } });
      case "GET /api/v1":
        return json(CATALOGUE);
      case "GET /openapi.json":
        return json(OPENAPI);
      case "GET /llms.txt":
        return new Response(LLMS_TXT, { status: 200, headers: { "content-type": "text/plain" } });
      case "POST /api/v1/pick_fonts":
        return missingKey();
      case "POST /api/mcp":
        return missingKey();
      default:
        return new Response("Not found", { status: 404 });
    }
  };
}

function check(result: { checks: { id: string; status: string; detail?: string }[] }, id: string) {
  const found = result.checks.find((entry) => entry.id === id);
  if (!found) throw new Error(`missing check ${id}`);
  return found;
}

describe("launch preflight — production environment", () => {
  it("passes a complete, safe production configuration", () => {
    const result = inspectEnv(VALID_ENV);

    expect(result.ok).toBe(true);
    expect(result.checks.filter((entry) => entry.status === "fail")).toEqual([]);
    expect(result.checks.map((entry) => entry.id)).toEqual([
      "app_url",
      "auth_secret",
      "key_pepper",
      "database",
      "stripe",
      "anthropic",
      "dev_auth",
      "local_store",
    ]);
  });

  it("names every missing production requirement", () => {
    const result = inspectEnv({});

    expect(result.ok).toBe(false);
    for (const id of ["app_url", "auth_secret", "database"]) {
      expect(check(result, id).status).toBe("fail");
    }
    expect(check(result, "database").detail).toContain("NEXT_PUBLIC_SUPABASE_URL");
    expect(check(result, "database").detail).toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(check(result, "key_pepper").status).toBe("warn");
    expect(check(result, "stripe").status).toBe("pass");
  });

  it("rejects an http or localhost origin before it can be baked into a build", () => {
    const insecure = inspectEnv({ ...VALID_ENV, NEXT_PUBLIC_APP_URL: "http://tact.app" });
    expect(insecure.ok).toBe(false);
    expect(check(insecure, "app_url").detail).toContain("must be https");

    const local = inspectEnv({ ...VALID_ENV, NEXT_PUBLIC_APP_URL: "https://localhost:3001" });
    expect(local.ok).toBe(false);
    expect(check(local, "app_url").detail).toContain("localhost");

    const missing = inspectEnv({ ...VALID_ENV, NEXT_PUBLIC_APP_URL: undefined });
    expect(missing.ok).toBe(false);
    expect(check(missing, "app_url").status).toBe("fail");

    const withPath = inspectEnv({ ...VALID_ENV, NEXT_PUBLIC_APP_URL: "https://tact.app/app" });
    expect(withPath.ok).toBe(false);
    expect(check(withPath, "app_url").detail).toContain("origin only");
  });

  it("warns when only the fallback origin is set", () => {
    const result = inspectEnv({
      ...VALID_ENV,
      NEXT_PUBLIC_APP_URL: undefined,
      APP_URL: "https://tact.app",
    });

    expect(result.ok).toBe(true);
    expect(check(result, "app_url").status).toBe("warn");
    expect(check(result, "app_url").detail).toContain("NEXT_PUBLIC_APP_URL");
  });

  it("rejects weak, development or missing session secrets", () => {
    for (const [value, expected] of [
      [undefined, "missing"],
      ["short", "at least 16"],
      ["dev-only-insecure-session-secret-change-me", "development value"],
    ] as const) {
      const result = inspectEnv({ ...VALID_ENV, AUTH_SECRET: value });
      expect(result.ok).toBe(false);
      expect(check(result, "auth_secret").detail).toContain(expected);
    }

    const shortButValid = inspectEnv({ ...VALID_ENV, AUTH_SECRET: "c".repeat(20) });
    expect(shortButValid.ok).toBe(true);
    expect(check(shortButValid, "auth_secret").status).toBe("warn");
  });

  it("warns when the key pepper is shared with the session secret", () => {
    const result = inspectEnv({ ...VALID_ENV, API_KEY_PEPPER: VALID_ENV.AUTH_SECRET });

    expect(result.ok).toBe(true);
    expect(check(result, "key_pepper").status).toBe("warn");
    expect(check(result, "key_pepper").detail).toContain("equals AUTH_SECRET");
  });

  it("rejects a Supabase pair with the keys in the wrong slots", () => {
    const duplicated = inspectEnv({
      ...VALID_ENV,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: VALID_ENV.SUPABASE_SERVICE_ROLE_KEY,
    });
    expect(duplicated.ok).toBe(false);
    expect(check(duplicated, "database").detail).toContain("identical");

    const publishableService = inspectEnv({
      ...VALID_ENV,
      SUPABASE_SERVICE_ROLE_KEY: "sb_publishable_not_a_service_key",
    });
    expect(publishableService.ok).toBe(false);
    expect(check(publishableService, "database").detail).toContain("publishable");
  });

  it("fails a partial Stripe setup because health returns 503 for it", () => {
    const result = inspectEnv({ ...VALID_ENV, STRIPE_SECRET_KEY: "sk_test_only" });

    expect(result.ok).toBe(false);
    expect(check(result, "stripe").status).toBe("fail");
    expect(check(result, "stripe").detail).toContain("STRIPE_WEBHOOK_SECRET");
    expect(check(result, "stripe").detail).toContain("STRIPE_PRICE_PRO");
  });

  it("warns about a live Stripe key while the legal gate is open", () => {
    const result = inspectEnv({
      ...VALID_ENV,
      STRIPE_SECRET_KEY: "sk_live_complete",
      STRIPE_WEBHOOK_SECRET: "whsec_complete",
      STRIPE_PRICE_PRO: "price_pro",
      STRIPE_PRICE_BUILDER: "price_builder",
    });

    expect(result.ok).toBe(true);
    expect(check(result, "stripe").status).toBe("warn");
    expect(check(result, "stripe").detail).toContain("Terms page");
  });

  it("refuses dev auth and a local store in production", () => {
    const result = inspectEnv({ ...VALID_ENV, ALLOW_DEV_AUTH: "true", ALLOW_LOCAL_STORE: "true" });

    expect(result.ok).toBe(false);
    expect(check(result, "dev_auth").status).toBe("fail");
    expect(check(result, "local_store").status).toBe("fail");
  });
});

describe("launch preflight — deployed origin", () => {
  it("passes a healthy deployment and checks the whole public surface", async () => {
    const result = await inspectDeployment({ baseUrl: ORIGIN, fetchImpl: siteFetch() });

    expect(result.checks.filter((entry) => entry.status === "fail")).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.checks.map((entry) => entry.id)).toEqual([
      "health",
      "home",
      "headers",
      "robots",
      "sitemap",
      "login",
      "dashboard",
      "catalog",
      "openapi",
      "llms",
      "rest_auth",
      "mcp_auth",
      "legal",
      "not_found",
    ]);
  });

  it("surfaces the health warnings instead of a bare status", async () => {
    const result = await inspectDeployment({
      baseUrl: ORIGIN,
      fetchImpl: siteFetch({
        "GET /api/health": json(
          {
            ok: false,
            app_url: ORIGIN,
            storage: "local",
            auth: "unconfigured",
            warnings: ["No database configured.", "AUTH_SECRET is missing."],
          },
          503,
        ),
      }),
    });

    expect(result.ok).toBe(false);
    expect(check(result, "health").status).toBe("fail");
    expect(check(result, "health").detail).toContain("503");
    expect(check(result, "health").detail).toContain("No database configured.");
  });

  it("does not accept ok: true when health still reports warnings", async () => {
    const result = await inspectDeployment({
      baseUrl: ORIGIN,
      fetchImpl: siteFetch({
        "GET /api/health": json({ ...HEALTH_OK, warnings: ["Stripe is partially configured; missing STRIPE_PRICE_PRO."] }),
      }),
    });

    expect(result.ok).toBe(false);
    expect(check(result, "health").status).toBe("fail");
    expect(check(result, "health").detail).toContain("Stripe is partially configured");
  });

  it("rejects a health response that is green but pointed at another origin", async () => {
    const result = await inspectDeployment({
      baseUrl: ORIGIN,
      fetchImpl: siteFetch({
        "GET /api/health": json({ ...HEALTH_OK, app_url: "https://preview.vercel.app" }),
      }),
    });

    expect(result.ok).toBe(false);
    expect(check(result, "health").status).toBe("fail");
    expect(check(result, "health").detail).toContain("preview.vercel.app");
  });

  it("catches a build that baked localhost into the HTML", async () => {
    const result = await inspectDeployment({
      baseUrl: ORIGIN,
      fetchImpl: siteFetch({
        "GET /": new Response(
          `<html><head><link rel="canonical" href="http://localhost:3001/"/></head></html>`,
          { status: 200, headers: { "content-type": "text/html" } },
        ),
      }),
    });

    expect(result.ok).toBe(false);
    expect(check(result, "home").status).toBe("fail");
    expect(check(result, "home").detail).toContain("localhost:3001");
  });

  it("rejects a canonical that does not match the origin", async () => {
    const result = await inspectDeployment({
      baseUrl: ORIGIN,
      fetchImpl: siteFetch({
        "GET /": new Response(`<html><head><link rel="canonical" href="https://other.app/"/></head></html>`, {
          status: 200,
          headers: { "content-type": "text/html" },
        }),
      }),
    });

    expect(result.ok).toBe(false);
    expect(check(result, "home").detail).toContain("https://other.app/");
  });

  it("rejects a sitemap that advertises another origin", async () => {
    const result = await inspectDeployment({
      baseUrl: ORIGIN,
      fetchImpl: siteFetch({
        "GET /sitemap.xml": new Response(
          `<?xml version="1.0"?><urlset>${Array.from(
            { length: 11 },
            (_, index) => `<url><loc>${ORIGIN}/page-${index}</loc></url>`,
          ).join("")}<url><loc>https://old.app/pricing</loc></url></urlset>`,
          { status: 200 },
        ),
      }),
    });

    expect(result.ok).toBe(false);
    expect(check(result, "sitemap").status).toBe("fail");
    expect(check(result, "sitemap").detail).toContain("https://old.app/pricing");
  });

  it("rejects a missing security header", async () => {
    const headers = new Headers(SECURITY_HEADERS);
    headers.delete("strict-transport-security");
    const result = await inspectDeployment({
      baseUrl: ORIGIN,
      fetchImpl: siteFetch({ "HEAD /": new Response(null, { status: 200, headers }) }),
    });

    expect(result.ok).toBe(false);
    expect(check(result, "headers").detail).toContain("strict-transport-security");
  });

  it("rejects a dashboard that is served instead of redirecting", async () => {
    const result = await inspectDeployment({
      baseUrl: ORIGIN,
      fetchImpl: siteFetch({
        "GET /dashboard": new Response("<html>dashboard</html>", { status: 200 }),
      }),
    });

    expect(result.ok).toBe(false);
    expect(check(result, "dashboard").detail).toContain("expected a redirect");
  });

  it("rejects an OpenAPI document that points at another server", async () => {
    const result = await inspectDeployment({
      baseUrl: ORIGIN,
      fetchImpl: siteFetch({
        "GET /openapi.json": json({ ...OPENAPI, servers: [{ url: "http://localhost:3001" }] }),
      }),
    });

    expect(result.ok).toBe(false);
    expect(check(result, "openapi").status).toBe("fail");
    expect(check(result, "openapi").detail).toContain("localhost:3001");
  });

  it("rejects an OpenAPI document missing a catalogue tool", async () => {
    const paths: Record<string, unknown> = { ...OPENAPI.paths };
    delete paths["/api/v1/tool_5"];
    paths["/api/v1/not_tool_5"] = { post: {} };
    const result = await inspectDeployment({
      baseUrl: ORIGIN,
      fetchImpl: siteFetch({ "GET /openapi.json": json({ ...OPENAPI, paths }) }),
    });

    expect(result.ok).toBe(false);
    expect(check(result, "openapi").status).toBe("fail");
    expect(check(result, "openapi").detail).toContain("tool_5");
  });

  it("rejects an llms.txt that omits a catalogue tool", async () => {
    const result = await inspectDeployment({
      baseUrl: ORIGIN,
      fetchImpl: siteFetch({
        "GET /llms.txt": new Response(LLMS_TXT.replace("- **tool_5** — test tool\n", ""), { status: 200 }),
      }),
    });

    expect(result.ok).toBe(false);
    expect(check(result, "llms").status).toBe("fail");
    expect(check(result, "llms").detail).toContain("tool_5");
  });

  it("rejects an llms.txt that omits the MCP endpoint", async () => {
    const result = await inspectDeployment({
      baseUrl: ORIGIN,
      fetchImpl: siteFetch({
        "GET /llms.txt": new Response("# Tact\n\nNo links yet.\n", { status: 200 }),
      }),
    });

    expect(result.ok).toBe(false);
    expect(check(result, "llms").status).toBe("fail");
    expect(check(result, "llms").detail).toContain("api/mcp");
  });

  it("rejects a REST route that does not fail closed without a key", async () => {
    const result = await inspectDeployment({
      baseUrl: ORIGIN,
      fetchImpl: siteFetch({ "POST /api/v1/pick_fonts": json({ ok: true }) }),
    });

    expect(result.ok).toBe(false);
    expect(check(result, "rest_auth").status).toBe("fail");
    expect(check(result, "rest_auth").detail).toContain("401");
  });

  it("rejects a published placeholder contact address on the legal pages", async () => {
    const result = await inspectDeployment({
      baseUrl: ORIGIN,
      fetchImpl: siteFetch({
        "GET /terms": new Response(
          `<html><body><p>You can cancel.</p><p>Refunds within 14 days.</p><a href="mailto:support@tact.example">Email</a></body></html>`,
          { status: 200, headers: { "content-type": "text/html" } },
        ),
      }),
    });

    expect(result.ok).toBe(false);
    expect(check(result, "legal").status).toBe("fail");
    expect(check(result, "legal").detail).toContain("tact.example");
  });

  it("rejects a published terms page with no refund wording", async () => {
    const result = await inspectDeployment({
      baseUrl: ORIGIN,
      fetchImpl: siteFetch({
        "GET /terms": new Response(
          `<html><body><p>Terms apply.</p><a href="mailto:support@tact.test">Email</a></body></html>`,
          { status: 200, headers: { "content-type": "text/html" } },
        ),
      }),
    });

    expect(result.ok).toBe(false);
    expect(check(result, "legal").detail).toContain("cancellation or refund");
  });

  it("rejects an MCP endpoint that does not fail closed without a key", async () => {
    const result = await inspectDeployment({
      baseUrl: ORIGIN,
      fetchImpl: siteFetch({ "POST /api/mcp": json({ jsonrpc: "2.0", result: {} }) }),
    });

    expect(result.ok).toBe(false);
    expect(check(result, "mcp_auth").status).toBe("fail");
  });

  it("reports a bad URL instead of throwing", async () => {
    const result = await inspectDeployment({ baseUrl: "not a url", fetchImpl: siteFetch() });

    expect(result.ok).toBe(false);
    expect(result.checks).toHaveLength(1);
    expect(result.checks[0].id).toBe("origin");
  });

  it("turns a network failure into a named check, not a stack trace", async () => {
    const result = await inspectDeployment({
      baseUrl: ORIGIN,
      fetchImpl: async () => {
        throw new Error("getaddrinfo ENOTFOUND tact.app");
      },
    });

    expect(result.ok).toBe(false);
    expect(check(result, "health").detail).toContain("request failed");
    expect(check(result, "health").detail).toContain("ENOTFOUND");
  });
});

describe("launch preflight — reporting and arguments", () => {
  it("formats and summarises checks with named counts", () => {
    const checks = [
      { status: "pass" as const, id: "a", label: "first", detail: "fine" },
      { status: "warn" as const, id: "b", label: "second" },
      { status: "fail" as const, id: "c", label: "third", detail: "broken" },
    ];

    const formatted = formatChecks(checks);
    expect(formatted).toContain("PASS  first — fine");
    expect(formatted).toContain("FAIL  third — broken");
    expect(summarize(checks)).toBe("3 checks: 1 passed, 1 warning, 1 failed");
    expect(summarize([checks[0]])).toBe("1 check: 1 passed");
  });

  it("parses a dotenv file without inventing values", () => {
    const values = parseEnvFile(`# comment
NEXT_PUBLIC_APP_URL=https://tact.app
AUTH_SECRET="quoted value" # trailing note
API_KEY_PEPPER='single quoted'
STRIPE_SECRET_KEY=sk_test_x # inline comment
EMPTY=
`);

    expect(values).toEqual({
      NEXT_PUBLIC_APP_URL: "https://tact.app",
      AUTH_SECRET: "quoted value",
      API_KEY_PEPPER: "single quoted",
      STRIPE_SECRET_KEY: "sk_test_x",
      EMPTY: "",
    });
  });

  it("parses both --url forms and rejects unknown options", () => {
    expect(parseArgs(["--url", "https://tact.app"])).toMatchObject({ url: "https://tact.app" });
    expect(parseArgs(["--url=https://tact.app", "--json"])).toMatchObject({
      url: "https://tact.app",
      json: true,
    });
    expect(parseArgs(["--env-file", ".env.local"])).toMatchObject({ envFile: ".env.local" });
    expect(() => parseArgs(["--url"])).toThrow("Missing value");
    expect(() => parseArgs(["--nope"])).toThrow("Unknown option");
  });
});

describe("launch preflight — plain Postgres with password sign-in", () => {
  const POSTGRES_ENV: Record<string, string> = {
    NEXT_PUBLIC_APP_URL: ORIGIN,
    AUTH_SECRET: "a".repeat(44),
    API_KEY_PEPPER: "b".repeat(44),
    DATABASE_URL: "postgres://user:secret-password@ep-x-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require",
  };

  it("accepts a Postgres database without reporting its password", () => {
    const result = inspectEnv(POSTGRES_ENV);
    expect(result.ok).toBe(true);
    expect(check(result, "database").status).toBe("pass");
    expect(check(result, "database").detail).toContain("ep-x-pooler.us-east-1.aws.neon.tech");
    expect(formatChecks(result.checks)).not.toContain("secret-password");
  });

  it("rejects a non-Postgres or local database URL", () => {
    expect(check(inspectEnv({ ...POSTGRES_ENV, DATABASE_URL: "mysql://db.example.com/x" }), "database").status).toBe(
      "fail",
    );
    expect(
      check(inspectEnv({ ...POSTGRES_ENV, DATABASE_URL: "postgres://u:p@localhost:5432/x" }), "database").status,
    ).toBe("fail");
  });

  it("does not let a half-configured Supabase hide behind DATABASE_URL", () => {
    const result = inspectEnv({ ...POSTGRES_ENV, NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co" });
    expect(check(result, "database").status).toBe("fail");
    expect(check(result, "database").detail).toContain("SUPABASE_SERVICE_ROLE_KEY");
  });

  it("passes the deployed gate for storage postgres with password auth, and only that pair", async () => {
    const launched = await inspectDeployment({
      baseUrl: ORIGIN,
      fetchImpl: siteFetch({ "GET /api/health": json({ ...HEALTH_OK, storage: "postgres", auth: "password" }) }),
    });
    expect(check(launched, "health").status).toBe("pass");
    expect(check(launched, "health").detail).toContain("storage postgres, auth password");

    const preview = await inspectDeployment({
      baseUrl: ORIGIN,
      fetchImpl: siteFetch({ "GET /api/health": json({ ...HEALTH_OK, storage: "postgres", auth: "access" }) }),
    });
    expect(check(preview, "health").status).toBe("fail");
    expect(check(preview, "health").detail).toContain('auth is "access"');
  });
});
