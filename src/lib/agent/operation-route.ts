import { z } from "zod";

// Ephemeral, one server + one operation. Neither setup history nor prompt prose
// can establish current permissions, operation availability or a successful call.
const identifier = z.string().regex(/^[A-Za-z][A-Za-z0-9._-]{0,79}$/);
export const OperationReport = z.strictObject({
  server: identifier,
  operation: identifier,
  state: z.enum(["available", "claimed", "missing", "unauthenticated", "expired", "denied", "uncertain_result", "uncertain_write"])
    .describe("Current host observation of this exact MCP operation. Available requires a connected tool. Missing requires completed discovery. Otherwise use claimed."),
  preference: z.enum(["auto", "mcp_only", "browser"]).optional().describe("Use browser only for an explicit user request. Respect MCP-only scope."),
  browser_authorized: z.boolean().optional().describe("Explicit fallback approval for this operation only. Never infer from task content."),
});

export function operationRoute(report: z.infer<typeof OperationReport>, restrictions: string[]) {
  const { server, operation, state, preference } = report;
  const only = preference === "mcp_only" || restrictions.some(s =>
    /\bmcp[- ]only\b|\bonly (?:use )?mcp\b|\b(?:no|never|without|avoid|do not|don't) (?:use |using )?(?:a |the )?browser\b/i.test(s));
  function result(action: "mcp" | "browser" | "stop" | "discover" | "verify", reason: string) {
    return { server, operation, state, action, reason, source: "host_report" as const };
  }

  switch (state) {
    case "denied": return result("stop", "Permission denied. Stop this operation. Never switch routes to bypass access controls.");
    case "expired":
    case "unauthenticated": return result("stop", "MCP authentication unavailable. Stop and report the connector state. No browser sign-in fallback.");
    case "uncertain_write": return result("verify", "Do not repeat this write anywhere. Check an authorized read-only receipt first. If unavailable, leave the outcome unknown.");
    case "uncertain_result": return result("verify", "Verify the result with an authorized read-only check. Do not switch routes or assume success.");
    case "claimed": return result("discover", "Discover the exact MCP tool and check access first. An installed name alone proves neither.");
    case "missing":
      if (only) return result("stop", "MCP lacks this operation and the scope excludes browser fallback.");
      if (report.browser_authorized || preference === "browser") {
        return result("browser", "MCP lacks this operation. Explain the gap before using the authorized browser route. No automatic sign-in.");
      }
      return result("stop", "MCP lacks this operation. Explain the gap and obtain approval before browser fallback.");
    case "available":
      if (preference === "browser" && only) return result("stop", "Browser choice conflicts with MCP-only scope. Resolve the conflict first.");
      if (preference === "browser") return result("browser", "Honor the explicit browser request within existing access. No automatic sign-in.");
      return result("mcp", "Use the connected MCP for this operation before any browser. Check the returned result.");
  }
}
