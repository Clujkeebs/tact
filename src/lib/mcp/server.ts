import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { toolEnvelope } from "../api/envelope";
import { ApiError } from "../errors";
import { TOOL_LIST } from "../tools";
import { executeTool } from "../tools/execute";
import { UsageLimitError } from "../usage";
import type { Store } from "../store/types";
import type { Plan } from "../types";

/**
 * MCP server (Streamable HTTP, stateless).
 *
 * One server instance per request: no session state to leak between tenants, and
 * it works on Vercel's serverless runtime. Every tool returns compact JSON plus a
 * usage block, and quota errors carry a ready-to-quote upgrade message so the
 * calling agent can tell its human what to do.
 */

export interface McpContext {
  store: Store;
  userId: string;
  apiKeyId: string | null;
  plan: Plan;
  appUrl: string;
  analyticsConsent?: boolean;
  now?: Date;
}

const INSTRUCTIONS = `Taste is a design and conversion intelligence API for coding agents.

Use it before writing UI:
1. get_layout_patterns for the page type — the section order that converts.
2. pick_fonts and pick_colors for type and colour tokens (WCAG-checked).
3. optimize_copy for the hero headline and CTA.
4. choose_images for art direction and stock search queries.
5. audit_page on the built page to score it and get prioritized fixes.

Every response is JSON. Apply the returned CSS variables, Tailwind config and markup directly.
Do not invent testimonials, numbers or logos. Only use proof values the user supplied.
If a call returns code "usage_limit_exceeded", quote error.message to the user verbatim — it contains the upgrade link.`;

function errorPayload(tool: string, error: unknown) {
  if (error instanceof UsageLimitError) {
    return {
      ok: false,
      tool,
      error: {
        code: error.code,
        message: error.message,
        ...error.details,
      },
    };
  }
  if (error instanceof ApiError) {
    return {
      ok: false,
      tool,
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
        retryable: error.retryable,
      },
    };
  }
  console.error("[taste] MCP tool failure", error);
  return {
    ok: false,
    tool,
    error: {
      code: "internal_error",
      message: "The tool failed unexpectedly. Retry once; if it persists, contact support.",
      retryable: true,
    },
  };
}

export function createTasteMcpServer(context: McpContext): McpServer {
  const server = new McpServer(
    { name: "taste", version: "1.0.0", title: "Taste — design & conversion intelligence" },
    { instructions: INSTRUCTIONS },
  );

  for (const definition of TOOL_LIST) {
    server.registerTool(
      definition.name,
      {
        title: definition.title,
        description: definition.description,
        inputSchema: definition.inputShape,
        annotations: definition.annotations,
      },
      async (args: Record<string, unknown>) => {
        try {
          const result = await executeTool({
            tool: definition.name,
            input: args,
            store: context.store,
            userId: context.userId,
            apiKeyId: context.apiKeyId,
            plan: context.plan,
            appUrl: context.appUrl,
            analyticsConsent: context.analyticsConsent === true,
            now: context.now,
          });
          return {
            content: [{ type: "text" as const, text: JSON.stringify(toolEnvelope(result, context.appUrl)) }],
          };
        } catch (error) {
          return {
            isError: true,
            content: [{ type: "text" as const, text: JSON.stringify(errorPayload(definition.name, error)) }],
          };
        }
      },
    );
  }

  return server;
}
