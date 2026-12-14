import { CodeBlock } from "@/components/code-block";

const ERROR_CODES = [
  { code: "invalid_input", status: 400, meaning: "A field failed validation. The issues array lists each path." },
  { code: "missing_api_key", status: 401, meaning: "No bearer token on the request." },
  { code: "invalid_api_key", status: 401, meaning: "Unknown or malformed key." },
  { code: "revoked_api_key", status: 401, meaning: "The key was rotated or revoked." },
  { code: "rate_limited", status: 429, meaning: "Per-minute request ceiling for the plan." },
  { code: "usage_limit_exceeded", status: 429, meaning: "Monthly quota exhausted. Includes the upgrade block." },
  { code: "audit_fetch_failed", status: 400, meaning: "The URL could not be fetched safely (timeout, non-HTML, private host)." },
  { code: "unknown_tool", status: 404, meaning: "No tool with that name." },
  { code: "internal_error", status: 500, meaning: "Our bug. Retry once, then contact support." },
];

export function DocsErrors() {
  return (
    <section id="errors" className="mt-16 scroll-mt-24 border-t border-line/30 pt-10">
      <h2 className="font-heading text-2xl tracking-tight">Errors</h2>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        Failures use the same envelope with <code className="font-mono text-ink">ok: false</code> and an{" "}
        <code className="font-mono text-ink">error</code> object. Validation errors include per-field issues. The
        monthly limit is the one case that is not an error for <code className="font-mono text-ink">start</code>: see{" "}
        <a href="#limits" className="text-ink link-underline">
          limits
        </a>
        .
      </p>
      <div role="region" tabIndex={0} aria-label="Error reference" className="mt-4 overflow-x-auto rounded-card border border-line/40">
        <table className="w-full min-w-[520px] text-left text-sm">
          <thead className="bg-surface/60 text-xs text-muted">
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
    "message": "Invalid input for pick_fonts: too_small: Too small: expected string to have >=2 characters; count: Too big: expected number to be <=3",
    "issues": [
      { "path": "vibe", "message": "Too small: expected string to have >=2 characters", "code": "too_small" },
      { "path": "count", "message": "Too big: expected number to be <=3", "code": "too_big" }
    ]
  }
}`}
        />
      </div>
    </section>
  );
}
