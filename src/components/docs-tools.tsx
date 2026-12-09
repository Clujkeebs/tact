import { CodeBlock } from "@/components/code-block";
import type { ToolDefinition, ToolName } from "@/lib/tools";

interface JsonSchemaProperty {
  type?: string;
  description?: string;
  default?: unknown;
  enum?: unknown[];
  anyOf?: { type?: string }[];
}

export interface DocsToolSchema {
  properties?: Record<string, JsonSchemaProperty>;
  required?: string[];
}

export interface DocsToolEntry {
  tool: ToolDefinition;
  schema: DocsToolSchema;
  example: { request: Record<string, unknown>; response: unknown };
}

/** Keep the docs curl examples short where the real input is a full HTML document. */
const REQUEST_OVERRIDES: Partial<Record<ToolName, unknown>> = {
  audit_page: { url: "https://example.com", goal: "signup" },
  verify_fix: { before_url: "https://staging.example.com", after_url: "https://example.com", goal: "signup" },
};

const EXTRA_NOTES: Partial<Record<ToolName, string[]>> = {
  design_page: [
    "The response is a specification, not rendered HTML: the classes assume Tailwind with `tokens.tailwind` merged, and the CSS variables in `tokens.css` are defined there. The repo's render proof compiles them for the tested docs, dashboard, checkout, PDP and single-column layouts at 1280px and measures region geometry; it does not judge visual quality.",
    "The font pairing, palette and section order are the same helpers `pick_fonts`, `pick_colors` and `get_layout_patterns` use, called with the same brief; request those tools directly if you only need one of them.",
    "`layout.confidence` is `exact`, `alias`, `fuzzy` or `none`. A non-exact match is named in `notes`; check the section order before building.",
    "Section names use a generic recipe, with page-type-specific shells for article headers and images, the docs top bar/sidebar/TOC, the AI output panel, the integration grid/drawer, the dashboard shell, the PDP buy box and the checkout header/payment/summary. `page` places those sections in a real grid (docs, dashboard, checkout, PDP); every section has a `region` and `placement`.",
    "Sections whose pattern components include an input (waitlist, the live-input hero, an integration request, checkout payment) carry `classes.form` with label, input, button and note classes.",
    "Imagery is art direction and search queries for the hero only. Tact never supplies or licenses the asset.",
    "Contrast is measured for the palette's ten text pairs, not for hover, focus or disabled states.",
  ],
  audit_page: [
    "Provide exactly one of `url` or `html`. Both or neither returns invalid_input.",
    "URLs are fetched server-side with SSRF protection: private, loopback and link-local addresses are refused, redirects are re-checked, bodies are capped at 600KB and requests time out at 8s.",
    "The audit parses markup; it does not render the page. Colour contrast and real layout shift are out of scope by design.",
  ],
  verify_fix: [
    "Provide exactly one source per side: `before_url` or `before_html`, and `after_url` or `after_html`.",
    "Findings match by stable rule id: `resolved` disappeared, `persisting` is unchanged and `introduced` is new. The verdict comes from those findings, not the score: resolved plus new is `mixed`, new alone is `regressed`, resolved alone is `improved`.",
    "`slow-ttfb` is excluded from every diff: response time varies between fetches, so it cannot prove a page fix. It still contributes to each side's score and to `delta`; `comparison.excluded_findings` names it.",
    "The before document is caller-supplied: `resolved` means the check no longer fires on the after page, not that a particular change caused it.",
    "Inline snapshots are capped at 250KB of UTF-8 each; this tool's REST route accepts up to 4MB so two snapshots always fit (MCP already allows 4MB). Both sides run the same engine as `audit_page`.",
    "The example response is generated from an inline-HTML call; the request above shows the URL form.",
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

function typeLabel(property: JsonSchemaProperty): string {
  if (Array.isArray(property.enum)) return property.enum.map(String).join(" | ");
  if (typeof property.type === "string") return property.type;
  if (Array.isArray(property.anyOf)) {
    return property.anyOf.map((entry) => entry.type ?? "any").join(" | ");
  }
  return "any";
}

function cacheLabel(seconds: number): string {
  return seconds < 86400 ? `${Math.round(seconds / 3600)}h` : `${Math.round(seconds / 86400)}d`;
}

function defaultLabel(value: unknown): string {
  if (value === undefined) return "—";
  if (Array.isArray(value)) return value.length === 0 ? "[]" : JSON.stringify(value);
  return JSON.stringify(value);
}

export function DocsTools({ base, entries }: { base: string; entries: DocsToolEntry[] }) {
  return (
    <>
      {/* Tools */}
      <section className="mt-16">
        <h2 className="font-heading text-2xl tracking-tight">Tools</h2>
        <div className="mt-4 overflow-hidden rounded-card border border-line/40">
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
                    {cacheLabel(tool.cacheTtlSeconds)}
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
                cache {cacheLabel(tool.cacheTtlSeconds)}
              </span>
            </div>
            <p className="mt-2 text-sm font-medium text-ink">{tool.title}</p>
            <p className="mt-2 text-sm leading-relaxed text-muted">{tool.description}</p>

            <div className="mt-5 grid gap-3">
              <CodeBlock
                title={`POST /api/v1/${tool.name}`}
                code={`curl -s -X POST ${base}/api/v1/${tool.name} \\\n  -H "Authorization: Bearer $TACT_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify(request)}'`}
              />
            </div>

            <h3 className="mt-7 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">Inputs</h3>
            <div
              role="region"
              tabIndex={0}
              aria-label={`${tool.name} input schema`}
              className="mt-2 overflow-x-auto rounded-card border border-line/40"
            >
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
                <CodeBlock title="200 OK · long values trimmed" code={JSON.stringify(example.response, null, 2)} />
              </div>
            </details>
          </section>
        );
      })}
    </>
  );
}
