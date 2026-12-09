/**
 * End-to-end smoke test against a running server.
 *   node scripts/smoke.mjs [baseUrl]
 *
 * Exercises the same paths a real user and a real MCP client take. It creates
 * one dev user and one API key in the local store, so only run it against a
 * development instance.
 */

const BASE = (process.argv[2] ?? process.env.SMOKE_BASE ?? "http://localhost:3001").replace(/\/$/, "");
let passed = 0;
const failures = [];

function check(name, condition, detail = "") {
  if (condition) {
    passed += 1;
    console.log(`  ✓ ${name}`);
  } else {
    failures.push(`${name}${detail ? ` — ${detail}` : ""}`);
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

async function request(path, { method = "GET", body, headers = {}, cookie } = {}) {
  const init = { method, headers: { ...headers }, redirect: "manual" };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers["content-type"] = "application/json";
  }
  if (cookie) init.headers.cookie = cookie;
  const response = await fetch(`${BASE}${path}`, init);
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null; // HTML error page or empty body; the caller checks the status.
  }
  return { response, text, json };
}

function sessionCookie(response) {
  const raw =
    typeof response.headers.getSetCookie === "function"
      ? response.headers.getSetCookie().join("; ")
      : response.headers.get("set-cookie") ?? "";
  const match = raw.match(/tact_session=[^;]+/);
  return match ? match[0] : null;
}

function parseMcp(text, contentType) {
  if (contentType.includes("text/event-stream")) {
    const data = text
      .split("\n")
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim())
      .filter(Boolean)
      .pop();
    return data ? JSON.parse(data) : null;
  }
  return JSON.parse(text);
}

async function mcp(key, payload) {
  const response = await fetch(`${BASE}/api/mcp`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    },
    body: JSON.stringify(payload),
  });
  const text = await response.text();
  return { status: response.status, text, body: parseMcp(text, response.headers.get("content-type") ?? "") };
}

const GOOD_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Acme — ship landing pages this afternoon</title>
<meta name="description" content="Acme gives product teams production-ready sections, analytics and experiments so a landing page ships in an afternoon, not a quarter.">
<link rel="canonical" href="https://acme.test/">
<meta property="og:title" content="Acme">
<meta property="og:image" content="https://acme.test/og.png">
</head><body><header><nav><a href="/">Acme</a><a href="/pricing">Pricing</a></nav></header>
<main><h1>Ship a page that converts this afternoon</h1>
<p>Acme gives you production-ready sections, analytics and experiments without a redesign project. Teams launch in hours and see which headline wins by Friday.</p>
<a href="/signup">Start free — no card required</a>
<h2>Why teams switch</h2><p>Used by 1,200 teams. SOC 2 compliant. 30-day money-back guarantee.</p>
<blockquote>“We shipped in a day and doubled signups.” — Dana, Acme customer</blockquote>
<h2>Pricing</h2><p>Starts at $19 a month.</p>
<form><label>Email <input type="email" name="email"></label><button>Get started</button></form>
<img src="/shot.png" alt="Acme dashboard showing conversion rate" width="1200" height="800" loading="lazy">
</main><footer><a href="/contact">Contact</a><a href="/privacy">Privacy</a></footer></body></html>`;

// Unique per run so calls are cache misses and the quota assertion is exact.
const RUN = Date.now().toString(36);

console.log(`\nTact smoke test → ${BASE}\n`);

/* 1. pages ----------------------------------------------------------------- */
console.log("Pages");
for (const path of ["/", "/pricing", "/docs", "/login"]) {
  const { response, text } = await request(path);
  check(`GET ${path} → 200 html`, response.status === 200 && text.includes("<html"), `status ${response.status}`);
}

/* 2. public API ------------------------------------------------------------ */
console.log("\nPublic API");
const health = await request("/api/health");
check("health ok", health.json?.ok === true, health.text.slice(0, 120));
check("health reports a storage adapter", ["local", "supabase", "postgres"].includes(health.json?.storage));

const catalogue = await request("/api/v1");
check("catalogue lists all ten tools", (catalogue.json?.tools ?? []).length === 10);

const demo = await request("/api/demo/pick_fonts", {
  method: "POST",
  body: { vibe: "technical, editorial", industry: "developer tools", use_case: "landing", count: 1 },
});
check("demo call returns a pair", demo.json?.ok === true && demo.json?.data?.pairs?.length === 1, demo.text.slice(0, 160));

/* 3. auth + key ------------------------------------------------------------ */
console.log("\nAuth and keys");
const login = await request("/api/auth/login", {
  method: "POST",
  body: { email: `smoke-${Date.now()}@tact.test` },
  headers: { origin: BASE },
});
check("dev login succeeds", login.json?.ok === true && login.json?.mode === "dev", login.text.slice(0, 160));
const cookie = sessionCookie(login.response);
check("login sets a signed session cookie", Boolean(cookie));

const keyResponse = await request("/api/keys", { method: "POST", cookie, headers: { origin: BASE } });
const key = keyResponse.json?.key?.plain;
check("key creation returns a tct_live_ secret once", typeof key === "string" && key.startsWith("tct_live_"), keyResponse.text.slice(0, 120));
check("key response includes a masked form", keyResponse.json?.key?.masked?.includes("••••"));

const secondKey = await request("/api/keys", { method: "POST", cookie, headers: { origin: BASE } });
check("second create is refused with key_exists", secondKey.response.status === 409 && secondKey.json?.error?.code === "key_exists");

/* 4. tools ---------------------------------------------------------------- */
console.log("\nTools over REST");
const calls = [
  ["pick_fonts", { vibe: `technical, editorial, confident ${RUN}`, industry: "developer tools", use_case: "landing", count: 2 }],
  ["pick_colors", { brand: `Tact ${RUN}`, mood: "technical, bold", industry: "developer tools", scheme: "dark", count: 2 }],
  ["optimize_copy", { kind: "headline", product: `Tact ${RUN}, an API that gives agents design taste`, audience: "developers", benefit: "a page that looks designed", count: 3 }],
  ["choose_images", { niche: `developer tools ${RUN}`, section: "hero", orientation: "landscape", count: 2 }],
  ["audit_page", { html: GOOD_HTML.replace("<main>", `<main><!-- ${RUN} -->`), goal: "signup" }],
  ["get_layout_patterns", { page_type: "saas_landing", industry: `developer tools ${RUN}`, style: "technical, minimal", include_markup: true }],
];

const authHeaders = { authorization: `Bearer ${key}` };
for (const [tool, input] of calls) {
  const started = Date.now();
  const result = await request(`/api/v1/${tool}`, { method: "POST", body: input, headers: authHeaders });
  const ok = result.json?.ok === true && result.json?.tool === tool && result.json?.data;
  check(`${tool} → ok`, ok, `${result.response.status} ${result.text.slice(0, 200)}`);
  if (tool === "audit_page" && result.json?.data) {
    check(
      "audit scores the good page ≥ 80",
      result.json.data.scores.overall >= 80,
      `score ${result.json.data.scores.overall}`,
    );
    check("audit returns priorities that exist", result.json.data.priorities.length > 0);
  }
  if (tool === "optimize_copy" && result.json?.data) {
    check("optimize_copy reports no model when Claude is off", result.json.data.model === null);
  }
  if (Date.now() - started > 5000) check(`${tool} latency under 5s`, false, `${Date.now() - started}ms`);
}

const repeat = await request("/api/v1/pick_fonts", {
  method: "POST",
  body: calls[0][1],
  headers: authHeaders,
});
check("repeat call is served from cache", repeat.json?.meta?.cached === true, JSON.stringify(repeat.json?.meta));

const badTool = await request("/api/v1/nope", { method: "POST", body: {}, headers: authHeaders });
check("unknown tool → 404", badTool.response.status === 404);

const noAuth = await request("/api/v1/pick_fonts", { method: "POST", body: calls[0][1] });
check("missing key → 401", noAuth.response.status === 401);

const badInput = await request("/api/v1/pick_fonts", { method: "POST", body: { vibe: "x" }, headers: authHeaders });
check("invalid input → 400 with issues", badInput.response.status === 400 && badInput.json?.error?.code === "invalid_input");

/* 5. account -------------------------------------------------------------- */
console.log("\nAccount snapshot");
const me = await request("/api/v1/me", { headers: authHeaders });
check("me reports the free plan", me.json?.account?.plan === "free", me.text.slice(0, 160));
check(
  "me counts the six billable calls in the quota meter",
  me.json?.usage?.quota?.used === 6,
  `used ${me.json?.usage?.quota?.used}`,
);
check(
  "me reports completed calls separately from quota",
  me.json?.usage?.calls?.basis === "completed" &&
    me.json?.usage?.calls?.summary?.billable === 6 &&
    me.json?.usage?.calls?.summary?.total === 7 &&
    me.json?.usage?.calls?.summary?.cached === 1,
  JSON.stringify(me.json?.usage?.calls?.summary),
);
check(
  "me labels the 14-day call window",
  me.json?.usage?.calls?.days_window === 14 && me.json?.usage?.calls?.days?.length === 14,
  `days ${me.json?.usage?.calls?.days?.length}`,
);
check("me exposes the masked key", me.json?.keys?.[0]?.masked?.startsWith("tct_live_"));

const urlAudit = await request("/api/v1/audit_page", {
  method: "POST",
  body: { url: "https://example.com", goal: "read" },
  headers: authHeaders,
});
check(
  "audit_page fetches a real URL through the SSRF-safe fetcher",
  urlAudit.json?.ok === true && urlAudit.json?.data?.source?.status === 200,
  `${urlAudit.response.status} ${urlAudit.text.slice(0, 200)}`,
);

/* 6. MCP ------------------------------------------------------------------ */
console.log("\nMCP (stateless Streamable HTTP)");
const init = await mcp(key, {
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "tact-smoke", version: "1.0.0" },
  },
});
check("initialize returns a protocol version", init.body?.result?.protocolVersion, JSON.stringify(init.body).slice(0, 200));

const listed = await mcp(key, { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
const toolNames = (listed.body?.result?.tools ?? []).map((tool) => tool.name).sort();
check("tools/list returns all ten tools", toolNames.length === 10, `got ${JSON.stringify(toolNames)}`);
if (listed.body?.error) console.log("    mcp error:", JSON.stringify(listed.body.error));

const called = await mcp(key, {
  jsonrpc: "2.0",
  id: 3,
  method: "tools/call",
  params: { name: "pick_colors", arguments: { mood: "calm, premium", scheme: "both", count: 1 } },
});
const mcpPayload = called.body?.result?.content?.find((block) => block.type === "text")?.text;
let mcpJson = null;
try {
  mcpJson = JSON.parse(mcpPayload ?? "");
} catch {
  mcpJson = null; // The assertion below reports the malformed payload.
}
check("tools/call returns the JSON envelope", mcpJson?.ok === true && mcpJson?.data?.palettes?.length === 1, JSON.stringify(called.body).slice(0, 240));
check("MCP is stateless (no session id)", !called.body?.result?.sessionId);

const unauthorized = await fetch(`${BASE}/api/mcp`, {
  method: "POST",
  headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
  body: JSON.stringify({ jsonrpc: "2.0", id: 4, method: "tools/list", params: {} }),
});
check("MCP without a key → 401", unauthorized.status === 401, `status ${unauthorized.status}`);

/* summary ----------------------------------------------------------------- */
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
  console.log("\nFailures:");
  for (const failure of failures) console.log(`  - ${failure}`);
  process.exit(1);
}
