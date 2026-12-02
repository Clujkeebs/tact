import type { Metadata } from "next";
import Link from "next/link";
import { zodToJsonSchema } from "zod-to-json-schema";
import { CodeBlock } from "@/components/code-block";
import { InstallTabs } from "@/components/install-tabs";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { appUrl } from "@/lib/env";
import { PLANS, PLAN_ORDER } from "@/lib/plans";
import { TOOL_LIST, TOOL_VERSION, type ToolName } from "@/lib/tools";
import { exampleFor } from "@/lib/tools/examples";
import { buildUpgradeBlock, currentPeriod, nextPeriodStart } from "@/lib/usage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Documentation",
  description:
    "Every Taste tool, its inputs, its outputs and a real example response. REST and MCP, one bearer key.",
};

interface JsonSchemaProperty {
  type?: string;
  description?: string;
  default?: unknown;
  enum?: unknown[];
  anyOf?: { type?: string }[];
}

interface JsonSchema {
  properties?: Record<string, JsonSchemaProperty>;
  required?: string[];
}

/** Keep the docs curl examples short where the real input is a full HTML document. */
const REQUEST_OVERRIDES: Partial<Record<ToolName, unknown>> = {
  audit_page: { url: "https://example.com", goal: "signup" },
};

const EXTRA_NOTES: Partial<Record<ToolName, string[]>> = {
  audit_page: [
    "Provide exactly one of `url` or `html`. Both or neither returns invalid_input.",
    "URLs are fetched server-side with SSRF protection: private, loopback and link-local addresses are refused, redirects are re-checked, bodies are capped at 600KB and requests time out at 8s.",
    "The audit parses markup; it does not render the page. Colour contrast and real layout shift are out of scope by design.",
    "Unlimited on the Builder plan.",
  ],
  optimize_copy: [
    "`benefit` should be a verb phrase (\"ship pages that convert\"); `outcome` should be a noun phrase (\"a page that converts\"). That distinction keeps the generated sentences grammatical.",
    "Claude is used when ANTHROPIC_API_KEY is set. Otherwise the tool composes from 68 curated formulas and says so in `notes`.",
    "The tool never invents proof. Pass real numbers in `proof` or `number`, or the social-proof variants are skipped.",
  ],
  pick_colors: [
    "Pass `base_color` to derive a palette from an existing brand hex; the derived palette is returned first.",
    "Every text pair is measured and, if needed, nudged until it passes WCAG 2.2 AA. `wcag.adjusted` tells you whether anything moved.",
  ],
  pick_fonts: [
    "`exclude` accepts pair ids or family names (for example `[\"Inter\"]`).",
    "The three-pair cap is intentional: agents pick better between two options than five.",
  ],
};

const ERROR_CODES = [
  { code: "invalid_input", status: 400, meaning: "A field failed validation. `issues` lists each path." },
  { code: "missing_api_key", status: 401, meaning: "No bearer token on the request." },
  { code: "invalid_api_key", status: 401, meaning: "Unknown or malformed key." },
  { code: "revoked_api_key", status: 401, meaning: "The key was rotated or revoked." },
  { code: "rate_limited", status: 429, meaning: "Per-minute request ceiling for the plan." },
  { code: "usage_limit_exceeded", status: 429, meaning: "Monthly quota exhausted. Includes the upgrade block." },
  { code: "audit_fetch_failed", status: 400, meaning: "The URL could not be fetched safely (timeout, non-HTML, private host)." },
  { code: "unknown_tool", status: 404, meaning: "No tool with that name." },
  { code: "internal_error", status: 500, meaning: "Our bug. Retry once, then contact support." },
];

function typeLabel(property: JsonSchemaProperty): string {
  if (Array.isArray(property.enum)) return property.enum.map(String).join(" | ");
  if (typeof property.type === "string") return property.type;
  if (Array.isArray(property.anyOf)) {
    return property.anyOf.map((entry) => entry.type ?? "any").join(" | ");
  }
  return "any";
}

function defaultLabel(value: unknown): string {
  if (value === undefined) return "—";
  if (Array.isArray(value)) return value.length === 0 ? "[]" : JSON.stringify(value);
  return JSON.stringify(value);
}

export default async function DocsPage() {
  const base = appUrl();
  const examplePeriod = currentPeriod();
  const exampleUpgrade = buildUpgradeBlock({
    plan: "free",
    used: 50,
    limit: 50,
    period: examplePeriod,
    appUrl: base,
    tool: "pick_fonts",
  });
  const limitExample = {
    ok: false,
    error: {
      code: "usage_limit_exceeded",
      message: exampleUpgrade.message,
      tool: "pick_fonts",
      plan: "free",
      used: 50,
      limit: 50,
      period: examplePeriod,
      resets_at: nextPeriodStart(examplePeriod),
      upgrade: exampleUpgrade,
    },
  };

  const entries = await Promise.all(
    TOOL_LIST.map(async (tool) => {
      let schema: JsonSchema = {};
      try {
        schema = zodToJsonSchema(tool.inputSchema, {
          target: "jsonSchema7",
          $refStrategy: "none",
        }) as JsonSchema;
      } catch {
        schema = {};
      }
      const example = await exampleFor(tool.name);
      return { tool, schema, example };
    }),
  );

  return (
    <>
      <SiteNav />
      <main className="container-page py-12">
        <div className="grid gap-12 lg:grid-cols-[210px_minmax(0,1fr)]">
          {/* Sidebar */}
          <aside className="hidden lg:block">
            <div className="sticky top-24 space-y-6 text-sm">
              <div>
                <p className="eyebrow">Start</p>
                <ul className="mt-3 space-y-1.5 text-muted">
                  <li>
                    <a href="#authentication" className="hover:text-ink">
                      Authentication
                    </a>
                  </li>
                  <li>
                    <a href="#mcp" className="hover:text-ink">
                      MCP setup
                    </a>
                  </li>
                  <li>
                    <a href="#responses" className="hover:text-ink">
                      Response shape
                    </a>
                  </li>
                  <li>
                    <a href="#errors" className="hover:text-ink">
                      Errors
                    </a>
                  </li>
                  <li>
                    <a href="#limits" className="hover:text-ink">
                      Limits &amp; caching
                    </a>
                  </li>
                </ul>
              </div>
              <div>
                <p className="eyebrow">Tools</p>
                <ul className="mt-3 space-y-1.5 font-mono text-[12px] text-muted">
                  {TOOL_LIST.map((tool) => (
                    <li key={tool.name}>
                      <a href={`#${tool.name}`} className="hover:text-accent">
                        {tool.name}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="eyebrow">Reference</p>
                <ul className="mt-3 space-y-1.5 text-muted">
                  <li>
                    <a href="/api/v1" className="hover:text-ink">
                      JSON catalogue
                    </a>
                  </li>
                  <li>
                    <a href="/api/health" className="hover:text-ink">
                      Health
                    </a>
                  </li>
                  <li>
                    <Link href="/pricing" className="hover:text-ink">
                      Pricing
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
          </aside>

          {/* Content */}
          <div className="min-w-0 max-w-3xl">
            <p className="eyebrow">Documentation · v{TOOL_VERSION}</p>
            <h1 className="mt-3 font-heading text-4xl font-semibold tracking-tight sm:text-5xl">
              Six tools, one bearer key.
            </h1>
            <p className="mt-4 text-muted">
              Taste is an HTTP API with an MCP server on top. Every response is JSON, every schema is published, and
              every example below was generated by running the real tool against its own output schema.
            </p>

            {/* Authentication */}
            <section id="authentication" className="mt-14 scroll-mt-24">
              <h2 className="font-heading text-2xl font-semibold tracking-tight">Authentication</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Create a key in the{" "}
                <Link href="/dashboard" className="text-ink link-underline">
                  dashboard
                </Link>
                . Send it as a bearer token on every request. Keys are stored as HMAC-SHA256 digests — we cannot show
                one again, only rotate it.
              </p>
              <div className="mt-4">
                <CodeBlock
                  title="http"
                  code={`Authorization: Bearer tsk_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
X-Api-Key: tsk_live_...   # alternative for clients that cannot set Authorization`}
                />
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted">
                Keys are scoped to one account. Rotation revokes every previous key immediately. Never ship a key in
                client-side code — call the API from your server or your agent runtime.
              </p>
            </section>

            {/* MCP */}
            <section id="mcp" className="mt-14 scroll-mt-24">
              <h2 className="font-heading text-2xl font-semibold tracking-tight">MCP setup</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                The MCP endpoint is <code className="font-mono text-ink">{base}/api/mcp</code>, using Streamable HTTP
                in stateless mode. There is nothing to install or host.
              </p>
              <div className="mt-5">
                <InstallTabs baseUrl={base} />
              </div>
              <p className="mt-4 text-xs leading-relaxed text-muted">
                Tool names match the REST paths. A raw MCP call looks like this:
              </p>
              <div className="mt-3">
                <CodeBlock
                  title="json-rpc"
                  code={`{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "pick_fonts",
    "arguments": { "vibe": "editorial, confident", "industry": "fintech" }
  }
}`}
                />
              </div>
            </section>

            {/* Responses */}
            <section id="responses" className="mt-14 scroll-mt-24">
              <h2 className="font-heading text-2xl font-semibold tracking-tight">Response shape</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Every successful call returns the same envelope. `data` is the tool-specific payload; `meta` is what
                your agent needs to decide whether to keep going.
              </p>
              <div className="mt-4">
                <CodeBlock
                  title="json"
                  code={`{
  "ok": true,
  "tool": "pick_fonts",
  "version": "${TOOL_VERSION}",
  "data": { "...": "tool output" },
  "meta": {
    "cached": false,
    "latency_ms": 12,
    "tokens": 0,
    "model": null,
    "usage": {
      "plan": "free",
      "period": "${examplePeriod}",
      "used": 12,
      "limit": 50,
      "remaining": 38,
      "unlimited": false,
      "resets_at": "${nextPeriodStart(examplePeriod)}"
    },
    "request_id": "…"
  }
}`}
                />
              </div>
            </section>

            {/* Tools */}
            <section className="mt-16">
              <h2 className="font-heading text-2xl font-semibold tracking-tight">Tools</h2>
              <div className="mt-4 overflow-hidden rounded-xl border border-line/40">
                <table className="w-full text-left text-sm">
                  <thead className="bg-surface/60 font-mono text-[10px] uppercase tracking-wide text-muted">
                    <tr>
                      <th scope="col" className="px-3 py-2.5 font-normal">
                        Tool
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-normal">
                        Engine
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-normal">
                        Cache
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map(({ tool }) => (
                      <tr key={tool.name} className="border-t border-line/30">
                        <td className="px-3 py-2.5">
                          <a href={`#${tool.name}`} className="font-mono text-[12px] text-accent hover:underline">
                            {tool.name}
                          </a>
                        </td>
                        <td className="px-3 py-2.5 text-muted">{tool.engine}</td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-muted">
                          {Math.round(tool.cacheTtlSeconds / 86400)}d
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {entries.map(({ tool, schema, example }) => {
              const request = REQUEST_OVERRIDES[tool.name] ?? example.request;
              const required = new Set(schema.required ?? []);
              const properties = Object.entries(schema.properties ?? {});
              return (
                <section key={tool.name} id={tool.name} className="mt-14 scroll-mt-24 border-t border-line/30 pt-10">
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="font-mono text-xl font-medium text-ink">{tool.name}</h2>
                    <span className="rounded-full border border-line/50 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-muted">
                      {tool.engine}
                    </span>
                    <span className="rounded-full border border-line/50 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-muted">
                      cache {Math.round(tool.cacheTtlSeconds / 3600)}h
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-medium text-ink">{tool.title}</p>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{tool.description}</p>

                  <div className="mt-5 grid gap-3">
                    <CodeBlock
                      title={`POST /api/v1/${tool.name}`}
                      code={`curl -s -X POST ${base}/api/v1/${tool.name} \\
  -H "Authorization: Bearer $TASTE_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify(request)}'`}
                    />
                  </div>

                  <h3 className="mt-7 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">Inputs</h3>
                  <div className="mt-2 overflow-x-auto rounded-xl border border-line/40">
                    <table className="w-full min-w-[540px] text-left text-sm">
                      <thead className="bg-surface/60 font-mono text-[10px] uppercase tracking-wide text-muted">
                        <tr>
                          <th scope="col" className="px-3 py-2 font-normal">
                            Field
                          </th>
                          <th scope="col" className="px-3 py-2 font-normal">
                            Type
                          </th>
                          <th scope="col" className="px-3 py-2 font-normal">
                            Required
                          </th>
                          <th scope="col" className="px-3 py-2 font-normal">
                            Default
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {properties.map(([name, property]) => (
                          <tr key={name} className="border-t border-line/30 align-top">
                            <td className="px-3 py-2.5 font-mono text-[11.5px] text-ink">{name}</td>
                            <td className="px-3 py-2.5 font-mono text-[11px] text-muted">{typeLabel(property)}</td>
                            <td className="px-3 py-2.5 text-muted">{required.has(name) ? "yes" : "no"}</td>
                            <td className="px-3 py-2.5 font-mono text-[11px] text-muted">{defaultLabel(property.default)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <dl className="mt-3 space-y-1.5">
                    {properties.map(([name, property]) =>
                      property.description ? (
                        <div key={name} className="flex gap-2 text-xs leading-relaxed">
                          <dt className="w-28 shrink-0 font-mono text-[11px] text-ink">{name}</dt>
                          <dd className="text-muted">{property.description}</dd>
                        </div>
                      ) : null,
                    )}
                  </dl>

                  {EXTRA_NOTES[tool.name] ? (
                    <ul className="mt-4 space-y-1.5 border-l border-line/50 pl-4 text-xs leading-relaxed text-muted">
                      {EXTRA_NOTES[tool.name]!.map((note) => (
                        <li key={note}>{note}</li>
                      ))}
                    </ul>
                  ) : null}

                  <details className="group mt-5">
                    <summary className="cursor-pointer text-xs font-medium text-ink">
                      Example response
                      <span className="ml-2 font-mono text-[10px] uppercase tracking-wide text-muted">
                        generated from the live schema
                      </span>
                    </summary>
                    <div className="mt-3">
                      <CodeBlock title="200 OK" code={JSON.stringify(example.response, null, 2)} />
                    </div>
                  </details>
                </section>
              );
            })}

            {/* Errors */}
            <section id="errors" className="mt-16 scroll-mt-24 border-t border-line/30 pt-10">
              <h2 className="font-heading text-2xl font-semibold tracking-tight">Errors</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Failures use the same envelope with <code className="font-mono text-ink">ok: false</code> and an{" "}
                <code className="font-mono text-ink">error</code> object. Validation errors include per-field issues.
              </p>
              <div className="mt-4 overflow-x-auto rounded-xl border border-line/40">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead className="bg-surface/60 font-mono text-[10px] uppercase tracking-wide text-muted">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-normal">
                        Code
                      </th>
                      <th scope="col" className="px-3 py-2 font-normal">
                        HTTP
                      </th>
                      <th scope="col" className="px-3 py-2 font-normal">
                        Meaning
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {ERROR_CODES.map((error) => (
                      <tr key={error.code} className="border-t border-line/30">
                        <td className="px-3 py-2.5 font-mono text-[11.5px] text-ink">{error.code}</td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-muted">{error.status}</td>
                        <td className="px-3 py-2.5 text-muted">{error.meaning}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-4">
                <CodeBlock
                  title="400 invalid_input"
                  code={`{
  "ok": false,
  "error": {
    "code": "invalid_input",
    "message": "Invalid input for pick_fonts: count: Number must be less than or equal to 3",
    "issues": [
      { "path": "count", "message": "Number must be less than or equal to 3", "code": "too_big" }
    ]
  }
}`}
                />
              </div>
            </section>

            {/* Limits */}
            <section id="limits" className="mt-16 scroll-mt-24 border-t border-line/30 pt-10">
              <h2 className="font-heading text-2xl font-semibold tracking-tight">Limits &amp; caching</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Two limits apply: a per-minute request ceiling that stops runaway loops, and a monthly quota that stops
                surprise bills. Quotas reset on the first of the month, UTC.
              </p>
              <div className="mt-4 overflow-hidden rounded-xl border border-line/40">
                <table className="w-full text-left text-sm">
                  <thead className="bg-surface/60 font-mono text-[10px] uppercase tracking-wide text-muted">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-normal">
                        Plan
                      </th>
                      <th scope="col" className="px-3 py-2 font-normal">
                        Calls / month
                      </th>
                      <th scope="col" className="px-3 py-2 font-normal">
                        Requests / min
                      </th>
                      <th scope="col" className="px-3 py-2 font-normal">
                        Unlimited tools
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {PLAN_ORDER.map((plan) => (
                      <tr key={plan} className="border-t border-line/30">
                        <td className="px-3 py-2.5 text-ink">{PLANS[plan].name}</td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-muted">
                          {PLANS[plan].callsPerMonth.toLocaleString("en-US")}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-muted">{PLANS[plan].rateLimitPerMinute}</td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-muted">
                          {PLANS[plan].unlimitedTools.join(", ") || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted">
                Cache hits do not count against the quota. Deterministic tools are cached for 7–30 days,{" "}
                <code className="font-mono text-ink">audit_page</code> for one hour, and{" "}
                <code className="font-mono text-ink">optimize_copy</code> for seven days. Repeat calls are served from
                Postgres and return <code className="font-mono text-ink">meta.cached: true</code>.
              </p>

              <p className="mt-6 text-sm leading-relaxed text-muted">
                When the quota is exhausted, the response is a 429 whose message is written to be quoted to your user:
              </p>
              <div className="mt-3">
                <CodeBlock title="429 usage_limit_exceeded" code={JSON.stringify(limitExample, null, 2)} />
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted">
                The example above is generated by the same code that serves the limit, so the reset date is the next
                UTC month, Free recommends Pro at $9 with <code className="font-mono text-ink">plan=pro</code> in the
                URL, and Pro recommends Builder at $29 with <code className="font-mono text-ink">plan=builder</code>.
                Builder is the top self-serve plan: <code className="font-mono text-ink">recommended_plan</code> is{" "}
                <code className="font-mono text-ink">null</code>, the URL is <code className="font-mono text-ink">/pricing</code>, and the message
                points to support instead of an upgrade.
              </p>
              <p className="mt-3 text-xs leading-relaxed text-muted">
                Over MCP the same payload is returned as a tool error (
                <code className="font-mono text-ink">isError: true</code>) so the model sees it and can relay it.
                Argument-shape violations are rejected by the MCP SDK before the handler runs; semantic violations
                (like passing both <code className="font-mono text-ink">url</code> and{" "}
                <code className="font-mono text-ink">html</code>) return the structured JSON error above.
              </p>
            </section>

            <section className="mt-16 border-t border-line/30 pt-8">
              <p className="text-xs leading-relaxed text-muted">
                Version {TOOL_VERSION}. Responses are additive: new fields may appear, existing fields will not change
                shape without a new version path. Questions:{" "}
                <Link href="/dashboard" className="text-ink link-underline">
                  open your dashboard
                </Link>
                .
              </p>
            </section>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
