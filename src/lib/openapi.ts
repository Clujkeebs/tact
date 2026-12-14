import type { z } from "zod";
import { inputJsonSchema, outputJsonSchema } from "./tools/json-schema";
import { TOOL_LIST, TOOL_VERSION } from "./tools";
import type { ToolDefinition } from "./tools";

/**
 * OpenAPI 3.1 for the REST front door, generated from the single tool registry.
 *
 * Nothing here lists a tool by hand: names, descriptions, input schemas, output
 * schemas, examples, cache TTLs, plan gates and rate costs all come from
 * `TOOL_LIST`. Adding a tool updates this document automatically.
 */

type JsonObject = Record<string, unknown>;

export interface OpenApiOperation {
  tags: string[];
  operationId: string;
  summary: string;
  description: string;
  security: { bearerAuth: string[] }[];
  "x-rate-cost": number;
  "x-cache-ttl-seconds": number;
  "x-unlimited-plans": string[];
  requestBody: {
    required: boolean;
    content: { "application/json": { schema: JsonObject; example: unknown } };
  };
  responses: Record<string, unknown>;
}

export interface OpenApiDocument {
  openapi: string;
  info: { title: string; version: string; description: string; license: { name: string } };
  servers: { url: string; description: string }[];
  tags: { name: string; description: string }[];
  paths: Record<string, { post: OpenApiOperation }>;
  components: Record<string, unknown>;
}

function jsonSchema(schema: z.ZodTypeAny, io: "input" | "output"): JsonObject {
  const raw = io === "input" ? inputJsonSchema(schema) : outputJsonSchema(schema);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { type: "object" };
  const clone: JsonObject = { ...(raw as JsonObject) };
  // OpenAPI 3.1 embeds schemas; a nested `$schema` is redundant and can confuse tools.
  delete clone.$schema;
  return clone;
}

function errorResponse(description: string): JsonObject {
  return {
    description,
    content: {
      "application/json": { schema: { $ref: "#/components/schemas/Error" } },
    },
  };
}

function responseSchema(tool: ToolDefinition, output: JsonObject): JsonObject {
  return {
    type: "object",
    required: ["ok", "tool", "version", "data", "meta"],
    properties: {
      ok: { const: true },
      tool: { const: tool.name },
      version: { const: TOOL_VERSION },
      data: output,
      meta: { $ref: "#/components/schemas/ResponseMeta" },
    },
  };
}

export function buildOpenApi(baseUrl: string): OpenApiDocument {
  const base = baseUrl.replace(/\/$/, "");
  const paths: Record<string, { post: OpenApiOperation }> = {};

  for (const tool of TOOL_LIST) {
    const input = jsonSchema(tool.inputSchema, "input");
    const output = jsonSchema(tool.outputSchema, "output");

    paths[`/api/v1/${tool.name}`] = {
      post: {
        tags: [tool.engine],
        operationId: tool.name,
        summary: tool.title,
        description: tool.description,
        security: [{ bearerAuth: [] }],
        "x-rate-cost": tool.rateCost,
        "x-cache-ttl-seconds": tool.cacheTtlSeconds,
        "x-unlimited-plans": tool.planGate.unlimitedFor,
        requestBody: {
          required: true,
          content: {
            "application/json": { schema: input, example: tool.examples[0] },
          },
        },
        responses: {
          "200": {
            description: "Successful tool response",
            content: {
              "application/json": { schema: responseSchema(tool, output) },
            },
          },
          "400": errorResponse("Invalid input. `error.issues` lists each field."),
          "401": errorResponse("Missing, malformed, unknown or revoked API key."),
          "404": errorResponse("Unknown tool."),
          "429": errorResponse("Per-minute rate limit or monthly quota exhausted."),
          "500": errorResponse("Unexpected server error. Retry once."),
        },
      },
    };
  }

  return {
    openapi: "3.1.0",
    info: {
      title: "Tact API",
      version: TOOL_VERSION,
      description: `The REST door to Tact, the manager for your coding agent. It serves the ${TOOL_LIST.length} design tools as structured JSON: fonts, colour, copy, imagery, layout and page audits. The run loop (start, finish, setup, save_skill), memory, skills and missions are MCP only, at \`/mcp\`. Authenticate with \`Authorization: Bearer tct_live_...\`.`,
      license: { name: "Proprietary" },
    },
    servers: [{ url: base, description: "Tact deployment" }],
    tags: [
      { name: "deterministic", description: "Curated datasets and rules; no model call, cached." },
      { name: "claude", description: "Claude when configured, curated formulas otherwise." },
    ],
    paths,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "tct_live_...",
          description: "Create a key at /dashboard. Send it as `Authorization: Bearer <key>` or `X-Api-Key`.",
        },
      },
      schemas: {
        ResponseMeta: {
          type: "object",
          required: ["cached", "latency_ms", "tokens", "model", "usage", "request_id"],
          properties: {
            cached: { type: "boolean" },
            latency_ms: { type: "number" },
            tokens: { type: "number", description: "Input + output tokens; 0 for deterministic tools." },
            model: { type: ["string", "null"] },
            request_id: { type: "string" },
            usage: { $ref: "#/components/schemas/Usage" },
            upgrade: { $ref: "#/components/schemas/Upgrade" },
          },
        },
        Usage: {
          type: "object",
          required: [
            "plan",
            "plan_name",
            "period",
            "basis",
            "window",
            "used",
            "limit",
            "remaining",
            "unlimited",
            "resets_at",
          ],
          properties: {
            plan: { type: "string", enum: ["free", "pro", "builder"] },
            plan_name: { type: "string" },
            period: { type: "string", description: "YYYY-MM in UTC" },
            basis: { const: "quota" },
            window: { const: "month" },
            used: {
              type: "number",
              description:
                "Monthly billable quota units. Includes calls that have not completed (in flight or stranded), so it is not a completed-call count.",
            },
            limit: { type: "number" },
            remaining: { type: "number" },
            unlimited: { type: "boolean" },
            resets_at: { type: "string", format: "date-time" },
          },
        },
        Upgrade: {
          type: "object",
          properties: {
            needed: { type: "boolean" },
            recommended_plan: { type: ["string", "null"] },
            message: { type: "string" },
            url: { type: "string" },
            resets_at: { type: "string", format: "date-time" },
            plans: { type: "array", items: { type: "object" } },
          },
        },
        Error: {
          type: "object",
          required: ["ok", "error"],
          properties: {
            ok: { const: false },
            error: {
              type: "object",
              required: ["code", "message"],
              properties: {
                code: { type: "string" },
                message: { type: "string" },
                retryable: { type: "boolean" },
                issues: { type: "array", items: { type: "object" } },
                retry_after_seconds: { type: "number" },
                upgrade: { $ref: "#/components/schemas/Upgrade" },
              },
            },
          },
        },
      },
    },
  };
}
