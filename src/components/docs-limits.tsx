import { DIGEST_TTL_SECONDS, DIGESTS_PER_HOUR, MAX_DIGESTS, MAX_TEXT_CHARS } from "@/lib/agent/digest";
import { CodeBlock } from "@/components/code-block";
import { formatUsd } from "@/lib/format";
import { forSale, PLANS, PLAN_ORDER } from "@/lib/plans";
import { unlimitedToolsFor } from "@/lib/tool-plans";
import { TOOL_LIST } from "@/lib/tools";
import { buildUpgradeBlock, currentPeriod, nextPeriodStart } from "@/lib/usage";

/** "30 days", "1 hour": a cache lifetime in the largest whole unit. */
export function cacheLifetime(seconds: number): string {
  if (seconds <= 0) return "Never kept";
  const [count, unit] =
    seconds >= 86400 ? [Math.round(seconds / 86400), "day"] : seconds >= 3600 ? [Math.round(seconds / 3600), "hour"] : [Math.round(seconds / 60), "minute"];
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

/** The design tools grouped by how long their results are cached, longest first, read from the registry. */
export function cacheGroups(): { lifetime: string; tools: string[] }[] {
  const byLifetime = new Map<number, string[]>();
  for (const tool of TOOL_LIST) {
    byLifetime.set(tool.cacheTtlSeconds, [...(byLifetime.get(tool.cacheTtlSeconds) ?? []), tool.name]);
  }
  return [...byLifetime.entries()]
    .sort(([a], [b]) => b - a)
    .map(([seconds, tools]) => ({ lifetime: cacheLifetime(seconds), tools }));
}

export function DocsLimits({ base }: { base: string }) {
  const freeLimit = PLANS.free.callsPerMonth;
  const examplePeriod = currentPeriod();
  const exampleUpgrade = buildUpgradeBlock({
    plan: "free",
    used: freeLimit,
    limit: freeLimit,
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
      used: freeLimit,
      limit: freeLimit,
      period: examplePeriod,
      resets_at: nextPeriodStart(examplePeriod),
      upgrade: exampleUpgrade,
    },
  };

  return (
    <section id="limits" className="mt-16 scroll-mt-24 border-t border-line/30 pt-10">
      <h2 className="font-heading text-2xl tracking-tight">Limits and caching</h2>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        A run is one call: the <code className="font-mono text-ink">start</code> that opens it. Each design tool call is
        one call too. <code className="font-mono text-ink">finish</code>, <code className="font-mono text-ink">setup</code>,
        saved skills and the other agent tools are free.
      </p>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        <code className="font-mono text-ink">digest_text</code> takes up to {MAX_TEXT_CHARS.toLocaleString("en-US")} characters,
        over MCP or REST, and {DIGESTS_PER_HOUR} calls an hour. It keeps up to {MAX_DIGESTS} documents or transcripts per
        account for {DIGEST_TTL_SECONDS / 3600} hours, and none with <code className="font-mono text-ink">keep: false</code>.
      </p>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        Two limits apply: a per-minute request ceiling that stops runaway loops, and a monthly quota that stops surprise
        bills. A billable call holds its quota unit until it completes, so the quota meter can include a call that is
        still running or was stranded and is not a completed call. <code className="font-mono text-ink">meta.usage</code>{" "}
        labels this with <code className="font-mono text-ink">basis: &quot;quota&quot;</code>. Completed-call reports
        filter on <code className="font-mono text-ink">completed_at</code>. Quotas reset on the first of the month, UTC.
      </p>
      <div className="mt-4 overflow-hidden rounded-card border border-line/40">
        <table className="w-full text-left text-sm">
          <thead className="bg-surface/60 text-xs text-muted">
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
                  {unlimitedToolsFor(plan).join(", ") || "none"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted">
        Cache hits do not count against the quota. A design tool call that repeats the same inputs is served from the
        cache and returns <code className="font-mono text-ink">meta.cached: true</code>. How long a result is kept
        depends on the tool:
      </p>
      <dl className="mt-2 divide-y divide-line/20 border-y border-line/20 text-xs leading-relaxed">
        {cacheGroups().map((group) => (
          <div key={group.lifetime} className="grid gap-x-4 py-2 sm:grid-cols-[5rem_minmax(0,1fr)]">
            <dt className="text-ink">{group.lifetime}</dt>
            <dd className="min-w-0 break-words font-mono text-[11.5px] text-muted">{group.tools.join(", ")}</dd>
          </div>
        ))}
      </dl>

      <p className="mt-6 text-sm leading-relaxed text-muted">
        At the limit, <code className="font-mono text-ink">start</code> still answers: it returns{" "}
        <code className="font-mono text-ink">status: &quot;limited&quot;</code> with your rules, permissions and known
        traps and the same upgrade block, so your agent keeps working your way. The plan, skills and routing wait for
        the next month or an upgrade. A design tool call returns a 429 whose message is written to be quoted to you:
      </p>
      <div className="mt-3">
        <CodeBlock title="429 usage_limit_exceeded" code={JSON.stringify(limitExample, null, 2)} />
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted">
        The example above is generated by the same code that serves the limit, so the reset date is the next UTC month,
        {forSale("pro") ? (
          <>
            Free recommends Pro at {formatUsd(PLANS.pro.priceMonthly)} with{" "}
            <code className="font-mono text-ink">buy=pro</code> in the URL, and Pro
          </>
        ) : (
          "Free"
        )}{" "}
        recommends Builder at {formatUsd(PLANS.builder.priceMonthly)} with <code className="font-mono text-ink">buy=builder</code>. That link
        opens checkout for the plan. Builder is the top self-serve plan: <code className="font-mono text-ink">recommended_plan</code> is{" "}
        <code className="font-mono text-ink">null</code>, the URL is{" "}
        <code className="font-mono text-ink">/pricing</code>, and the message points to support instead of an upgrade.
      </p>
      <p className="mt-3 text-xs leading-relaxed text-muted">
        Over MCP a design tool returns the same payload as a tool error (
        <code className="font-mono text-ink">isError: true</code>) so your agent sees it and can relay it. Argument-shape
        violations are rejected by the MCP SDK before the handler runs; semantic violations (like passing both{" "}
        <code className="font-mono text-ink">url</code> and <code className="font-mono text-ink">html</code>) return the
        structured JSON error above.
      </p>
    </section>
  );
}
