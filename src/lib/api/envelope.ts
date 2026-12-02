import { buildUpgradeBlock, usageMeta } from "../usage";
import type { ExecutionResult } from "../tools/execute";

/**
 * The success envelope returned by both the REST API and MCP.
 *
 * Shape is deliberately flat and stable: `data` is the tool output, `meta` carries
 * everything an agent needs to decide whether to continue (cache, latency, usage,
 * and an upgrade hint as the account approaches its limit).
 */
export function toolEnvelope(result: ExecutionResult, appUrl: string) {
  const { quota } = result;
  // Only warn once the account has actually exhausted this month's quota. A
  // "limit reached" block at 45/50 makes agents tell users something false.
  const exhausted = !quota.unlimited && !quota.allowed;

  return {
    ok: true as const,
    tool: result.tool,
    version: result.version,
    data: result.output,
    meta: {
      cached: result.cached,
      latency_ms: result.latencyMs,
      tokens: result.tokensIn + result.tokensOut,
      model: result.model,
      usage: usageMeta(quota),
      request_id: result.requestId,
      ...(exhausted
        ? {
            upgrade: buildUpgradeBlock({
              plan: quota.plan,
              used: quota.used,
              limit: quota.limit,
              period: quota.period,
              appUrl,
              tool: result.tool,
            }),
          }
        : {}),
    },
  };
}
