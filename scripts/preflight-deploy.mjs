/**
 * Deployed-origin audit: does the live public surface actually work?
 *
 * Split from `preflight.mjs` so each module stays reviewable.
 */
import {
  DEFAULT_TIMEOUT_MS,
  canonicalHref,
  describeOrigin,
  fail,
  isLocalHost,
  pass,
  requestWithTimeout,
  securityHeaderGaps,
  truncate,
  warn,
} from "./preflight-util.mjs";

const MINIMUM_TOOL_COUNT = 6;
const SITEMAP_MINIMUM_URLS = 12;

/**
 * Audit a deployed origin. Every check uses the public surface a launch would
 * rely on; nothing here writes data or needs credentials.
 */
export async function inspectDeployment({
  baseUrl,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  const origin = describeOrigin(baseUrl);
  if (!origin) {
    return {
      ok: false,
      checks: [fail("origin", "Deployment URL", `not a valid URL: ${truncate(baseUrl, 80)}`)],
    };
  }

  const request = (path, init = {}) =>
    requestWithTimeout(
      fetchImpl,
      `${origin}${path}`,
      {
        ...init,
        headers: { "user-agent": "tact-launch-check/1.0", ...(init.headers ?? {}) },
      },
      timeoutMs,
    );

  async function guard(id, label, run) {
    try {
      return await run();
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      return fail(id, label, `request failed: ${truncate(reason)}`);
    }
  }

  const checks = await Promise.all([
    guard("health", "GET /api/health", async () => {
      const response = await request("/api/health", { headers: { accept: "application/json" } });
      const body = await response.json().catch(() => null);
      if (!body || typeof body !== "object") {
        return fail("health", "GET /api/health", `HTTP ${response.status} with a non-JSON body.`);
      }
      const warnings = Array.isArray(body.warnings) ? body.warnings.map(String) : [];
      if (response.status !== 200 || body.ok !== true) {
        const detail = `HTTP ${response.status}${warnings.length > 0 ? ` — ${warnings.join(" ")}` : ""}`;
        return fail("health", "GET /api/health", truncate(detail, 400));
      }
      const reported = describeOrigin(String(body.app_url ?? ""));
      const problems = [];
      if (warnings.length > 0) problems.push(`health reported warnings: ${warnings.join(" ")}`);
      // Launchable pairs: Supabase store with email codes, or plain Postgres
      // with passwords. Access codes and the local store are previews.
      const launchable =
        (body.storage === "supabase" && body.auth === "supabase") ||
        (body.storage === "postgres" && body.auth === "password");
      if (!launchable) problems.push(`storage is "${body.storage}"; auth is "${body.auth}"`);
      if (body.features?.demo === false) problems.push("demo is disabled (database probe failed)");
      if (body.features?.mcp !== true) problems.push("mcp is reported unavailable");
      if (reported !== origin) problems.push(`app_url is ${body.app_url ?? "missing"}, expected ${origin}`);
      if (problems.length > 0) return fail("health", "GET /api/health", problems.join("; "));
      return pass("health", "GET /api/health", `200, storage ${body.storage}, auth ${body.auth}, app_url ${origin}.`);
    }),

    guard("home", "GET / (canonical origin)", async () => {
      const response = await request("/", { headers: { accept: "text/html" } });
      const html = await response.text();
      if (response.status !== 200) {
        return fail("home", "GET / (canonical origin)", `HTTP ${response.status}; expected 200.`);
      }
      if (/(?:localhost|127\.0\.0\.1):3001/.test(html)) {
        return fail(
          "home",
          "GET / (canonical origin)",
          "HTML still contains a localhost:3001 URL — the build ran without NEXT_PUBLIC_APP_URL.",
        );
      }
      const canonical = canonicalHref(html);
      if (!canonical) {
        return fail("home", "GET / (canonical origin)", "no <link rel=\"canonical\"> in the response.");
      }
      if (describeOrigin(canonical) !== origin) {
        return fail("home", "GET / (canonical origin)", `canonical points at ${canonical}, expected ${origin}.`);
      }
      return pass("home", "GET / (canonical origin)", `200, canonical ${canonical}.`);
    }),

    guard("headers", "Security headers on /", async () => {
      const response = await request("/", { method: "HEAD" });
      const gaps = securityHeaderGaps(response.headers);
      if (gaps.length > 0) {
        return fail("headers", "Security headers on /", `missing or weak: ${gaps.join(", ")}.`);
      }
      return pass("headers", "Security headers on /", "HSTS, CSP frame-ancestors, nosniff and friends present.");
    }),

    guard("robots", "GET /robots.txt", async () => {
      const response = await request("/robots.txt");
      const bodyText = await response.text();
      if (response.status !== 200) {
        return fail("robots", "GET /robots.txt", `HTTP ${response.status}; expected 200.`);
      }
      if (!bodyText.includes(`${origin}/sitemap.xml`)) {
        return fail("robots", "GET /robots.txt", `sitemap line does not use ${origin}.`);
      }
      if (!/Disallow:\s*\/dashboard/i.test(bodyText)) {
        return fail("robots", "GET /robots.txt", "does not disallow /dashboard.");
      }
      return pass("robots", "GET /robots.txt", "200, sitemap on the production origin.");
    }),

    guard("sitemap", "GET /sitemap.xml", async () => {
      const response = await request("/sitemap.xml");
      const bodyText = await response.text();
      if (response.status !== 200) {
        return fail("sitemap", "GET /sitemap.xml", `HTTP ${response.status}; expected 200.`);
      }
      const locs = [...bodyText.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
      if (locs.length < SITEMAP_MINIMUM_URLS) {
        return fail(
          "sitemap",
          "GET /sitemap.xml",
          `only ${locs.length} URLs; expected at least ${SITEMAP_MINIMUM_URLS}.`,
        );
      }
      const foreign = locs.filter((loc) => !loc.startsWith(`${origin}/`));
      if (foreign.length > 0) {
        return fail("sitemap", "GET /sitemap.xml", `${foreign.length} URLs use another origin (${foreign[0]}).`);
      }
      return pass("sitemap", "GET /sitemap.xml", `200, ${locs.length} URLs, all on ${origin}.`);
    }),

    guard("login", "GET /login", async () => {
      const response = await request("/login", { headers: { accept: "text/html" } });
      const html = await response.text();
      if (response.status !== 200) {
        return fail("login", "GET /login", `HTTP ${response.status}; expected 200.`);
      }
      if (!/sign in/i.test(html)) {
        return fail("login", "GET /login", "no sign-in form in the response.");
      }
      return pass("login", "GET /login", "200, sign-in form present.");
    }),

    guard("dashboard", "GET /dashboard (signed out)", async () => {
      const response = await request("/dashboard", { redirect: "manual" });
      const location = response.headers.get("location") ?? "";
      const redirected = [301, 302, 303, 307, 308].includes(response.status);
      if (!redirected || !location.includes("/login")) {
        return fail(
          "dashboard",
          "GET /dashboard (signed out)",
          `expected a redirect to /login, got HTTP ${response.status}${location ? ` → ${location}` : ""}.`,
        );
      }
      return pass("dashboard", "GET /dashboard (signed out)", `HTTP ${response.status} → ${location}.`);
    }),

    guard("catalog", "GET /api/v1", async () => {
      const response = await request("/api/v1", { headers: { accept: "application/json" } });
      const body = await response.json().catch(() => null);
      if (response.status !== 200 || !body || body.ok !== true) {
        return fail("catalog", "GET /api/v1", `HTTP ${response.status}; expected 200 with ok: true.`);
      }
      const tools = Array.isArray(body.tools) ? body.tools : [];
      if (tools.length < MINIMUM_TOOL_COUNT) {
        return fail("catalog", "GET /api/v1", `lists ${tools.length} tools; expected at least ${MINIMUM_TOOL_COUNT}.`);
      }
      if (body.rest?.base !== `${origin}/api/v1`) {
        return fail("catalog", "GET /api/v1", `rest.base is ${body.rest?.base ?? "missing"}, expected ${origin}/api/v1.`);
      }
      if (body.mcp?.endpoint !== `${origin}/api/mcp`) {
        return fail("catalog", "GET /api/v1", `mcp.endpoint is ${body.mcp?.endpoint ?? "missing"}.`);
      }
      return pass("catalog", "GET /api/v1", `200, ${tools.length} tools, both endpoints on ${origin}.`);
    }),

    guard("openapi", "GET /openapi.json", async () => {
      const response = await request("/openapi.json", { headers: { accept: "application/json" } });
      const body = await response.json().catch(() => null);
      if (response.status !== 200 || !body || typeof body.openapi !== "string" || !body.openapi.startsWith("3.1")) {
        return fail("openapi", "GET /openapi.json", `HTTP ${response.status}; expected 200 with an OpenAPI 3.1 document.`);
      }
      const paths = body.paths && typeof body.paths === "object" ? Object.keys(body.paths) : [];
      if (paths.length < MINIMUM_TOOL_COUNT) {
        return fail(
          "openapi",
          "GET /openapi.json",
          `documents ${paths.length} tools; expected at least ${MINIMUM_TOOL_COUNT}.`,
        );
      }
      const catalogueResponse = await request("/api/v1", { headers: { accept: "application/json" } });
      const catalogue = await catalogueResponse.json().catch(() => null);
      const names = Array.isArray(catalogue?.tools)
        ? catalogue.tools.map((tool) => tool?.name).filter((name) => typeof name === "string")
        : [];
      if (catalogueResponse.status !== 200 || names.length === 0) {
        return fail("openapi", "GET /openapi.json", "cannot cross-check: GET /api/v1 did not return tools.");
      }
      const missing = names.filter((name) => !paths.includes(`/api/v1/${name}`));
      if (missing.length > 0) {
        return fail("openapi", "GET /openapi.json", `missing catalogue paths for ${missing.join(", ")}.`);
      }
      const server = Array.isArray(body.servers) ? body.servers[0]?.url : undefined;
      if (server !== origin) {
        return fail("openapi", "GET /openapi.json", `servers[0].url is ${server ?? "missing"}, expected ${origin}.`);
      }
      return pass("openapi", "GET /openapi.json", `200, all ${names.length} catalogue paths, server ${origin}.`);
    }),

    guard("llms", "GET /llms.txt", async () => {
      const response = await request("/llms.txt", { headers: { accept: "text/plain" } });
      const bodyText = await response.text();
      if (response.status !== 200) {
        return fail("llms", "GET /llms.txt", `HTTP ${response.status}; expected 200.`);
      }
      const missing = [`${origin}/api/mcp`, `${origin}/openapi.json`].filter(
        (needle) => !bodyText.includes(needle),
      );
      if (!bodyText.startsWith("# Tact")) missing.unshift("the # Tact heading");
      const catalogueResponse = await request("/api/v1", { headers: { accept: "application/json" } });
      const catalogue = await catalogueResponse.json().catch(() => null);
      const names = Array.isArray(catalogue?.tools)
        ? catalogue.tools.map((tool) => tool?.name).filter((name) => typeof name === "string")
        : [];
      if (catalogueResponse.status !== 200 || names.length === 0) {
        return fail("llms", "GET /llms.txt", "cannot cross-check: GET /api/v1 did not return tools.");
      }
      const missingTools = names.filter((name) => !bodyText.includes(`**${name}**`));
      if (missingTools.length > 0) missing.push(missingTools.join(", "));
      if (missing.length > 0) {
        return fail("llms", "GET /llms.txt", `missing ${missing.join(", ")}.`);
      }
      return pass("llms", "GET /llms.txt", `200, ${bodyText.length} bytes, all ${names.length} tools and links on ${origin}.`);
    }),

    guard("rest_auth", "POST /api/v1/pick_fonts (no key)", async () => {
      const response = await request("/api/v1/pick_fonts", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: "{}",
      });
      const body = await response.json().catch(() => null);
      if (response.status !== 401 || body?.error?.code !== "missing_api_key") {
        return fail(
          "rest_auth",
          "POST /api/v1/pick_fonts (no key)",
          `expected 401 missing_api_key, got HTTP ${response.status}${body?.error?.code ? ` (${body.error.code})` : ""}.`,
        );
      }
      return pass("rest_auth", "POST /api/v1/pick_fonts (no key)", "401 missing_api_key.");
    }),

    guard("mcp_auth", "POST /api/mcp (no key)", async () => {
      const response = await request("/api/mcp", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
        body: "{}",
      });
      const body = await response.json().catch(() => null);
      if (response.status !== 401 || body?.error?.code !== "missing_api_key") {
        return fail(
          "mcp_auth",
          "POST /api/mcp (no key)",
          `expected 401 missing_api_key, got HTTP ${response.status}${body?.error?.code ? ` (${body.error.code})` : ""}.`,
        );
      }
      return pass("mcp_auth", "POST /api/mcp (no key)", "401 missing_api_key.");
    }),

    guard("legal", "GET /terms and /privacy", async () => {
      const terms = await request("/terms", { headers: { accept: "text/html" } });
      const termsHtml = await terms.text();
      if (terms.status !== 200) {
        return fail("legal", "GET /terms and /privacy", `GET /terms returned HTTP ${terms.status}; expected 200.`);
      }
      if (!/cancel/i.test(termsHtml) || !/refund/i.test(termsHtml)) {
        return fail(
          "legal",
          "GET /terms and /privacy",
          "the terms page has no cancellation or refund wording; Stripe needs both before live mode.",
        );
      }
      const privacy = await request("/privacy", { headers: { accept: "text/html" } });
      const privacyHtml = await privacy.text();
      if (privacy.status !== 200) {
        return fail("legal", "GET /terms and /privacy", `GET /privacy returned HTTP ${privacy.status}; expected 200.`);
      }
      // A placeholder address is worse than none: it looks compliant and bounces
      // every refund or deletion request.
      const addresses = [...`${termsHtml}${privacyHtml}`.matchAll(/mailto:([^"'\s>?]+)/gi)].map((match) =>
        match[1].toLowerCase(),
      );
      if (addresses.length === 0) {
        return fail("legal", "GET /terms and /privacy", "no mailto: contact address on /terms or /privacy.");
      }
      const placeholder = addresses.find(
        (address) => address.endsWith(".example") || address.includes("@example."),
      );
      if (placeholder) {
        return fail("legal", "GET /terms and /privacy", `placeholder contact address ${placeholder} is published.`);
      }
      return pass(
        "legal",
        "GET /terms and /privacy",
        `terms with cancellation and refunds; contact ${addresses[0]}.`,
      );
    }),

    guard("not_found", "GET /<missing page>", async () => {
      const response = await request(`/launch-check-missing-${Date.now()}`);
      if (response.status !== 404) {
        return fail("not_found", "GET /<missing page>", `HTTP ${response.status}; expected 404.`);
      }
      return pass("not_found", "GET /<missing page>", "404.");
    }),
  ]);

  if (origin.startsWith("http://") && !isLocalHost(new URL(origin).hostname)) {
    checks.unshift(warn("https", "HTTPS", "origin uses http:// — put TLS in front before launch."));
  }

  return {
    ok: checks.every((check) => check.status !== "fail"),
    checks,
  };
}
