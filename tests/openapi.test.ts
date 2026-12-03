import { describe, expect, it } from "vitest";

import { buildOpenApi } from "../src/lib/openapi";
import { TOOL_LIST, TOOL_VERSION } from "../src/lib/tools";

const ORIGIN = "https://taste.example";

function operationFor(name: string) {
  const operation = buildOpenApi(ORIGIN).paths[`/api/v1/${name}`]?.post;
  if (!operation) throw new Error(`missing operation for ${name}`);
  return operation;
}

describe("OpenAPI generation", () => {
  it("is an OpenAPI 3.1 document for the deployment origin", () => {
    const spec = buildOpenApi(ORIGIN);

    expect(spec.openapi).toBe("3.1.0");
    expect(spec.info.title).toBe("Taste API");
    expect(spec.info.version).toBe(TOOL_VERSION);
    expect(spec.servers).toEqual([{ url: ORIGIN, description: "Taste deployment" }]);
    expect(JSON.stringify(spec)).not.toContain("localhost");
  });

  it("documents every registered tool exactly once", () => {
    const spec = buildOpenApi(ORIGIN);

    expect(Object.keys(spec.paths)).toHaveLength(TOOL_LIST.length);
    for (const tool of TOOL_LIST) {
      const operation = spec.paths[`/api/v1/${tool.name}`]?.post;
      expect(operation).toBeDefined();
      expect(operation?.operationId).toBe(tool.name);
      expect(operation?.summary).toBe(tool.title);
      expect(operation?.description).toBe(tool.description);
      expect(operation?.["x-rate-cost"]).toBe(tool.rateCost);
      expect(operation?.["x-cache-ttl-seconds"]).toBe(tool.cacheTtlSeconds);
      expect(operation?.["x-unlimited-plans"]).toEqual(tool.planGate.unlimitedFor);
      expect(operation?.requestBody.content["application/json"].example).toEqual(tool.examples[0]);
      expect(operation?.security).toEqual([{ bearerAuth: [] }]);
    }
  });

  it("publishes a concrete input and output schema for every tool", () => {
    for (const tool of TOOL_LIST) {
      const operation = operationFor(tool.name);
      const input = operation.requestBody.content["application/json"].schema;
      expect(input).toMatchObject({ type: "object" });
      expect(input).toHaveProperty("properties");

      const success = operation.responses["200"] as {
        content: { "application/json": { schema: { properties?: Record<string, unknown> } } };
      };
      const data = success.content["application/json"].schema.properties?.data;
      expect(data, `${tool.name} has no output schema`).toBeDefined();
      expect(Object.keys(data as Record<string, unknown>).length).toBeGreaterThan(1);
    }
  });

  it("documents the shared envelope, error codes and bearer auth", () => {
    const spec = buildOpenApi(ORIGIN);
    const schemas = spec.components.schemas as Record<string, unknown>;
    const security = spec.components.securitySchemes as Record<string, { scheme: string }>;

    expect(security.bearerAuth.scheme).toBe("bearer");
    expect(schemas.ResponseMeta).toBeDefined();
    expect(schemas.Error).toBeDefined();

    const usage = schemas.Usage as {
      required: string[];
      properties: Record<string, { const?: string; description?: string }>;
    };
    expect(usage.required).toContain("basis");
    expect(usage.required).toContain("window");
    expect(usage.properties.basis.const).toBe("quota");
    expect(usage.properties.window.const).toBe("month");
    expect(usage.properties.used.description).toMatch(/quota/i);
    expect(usage.properties.used.description).toMatch(/not completed/i);

    for (const status of ["400", "401", "404", "429", "500"]) {
      expect(operationFor("pick_fonts").responses[status]).toBeDefined();
    }
  });

  it("serves the generated document at /openapi.json", async () => {
    const previous = process.env.NEXT_PUBLIC_APP_URL;
    process.env.NEXT_PUBLIC_APP_URL = ORIGIN;
    try {
      const { GET } = await import("../src/app/openapi.json/route");
      const response = GET();
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("application/json");

      const body = (await response.json()) as {
        openapi: string;
        servers: { url: string }[];
        paths: Record<string, unknown>;
      };
      expect(body.openapi).toBe("3.1.0");
      expect(body.servers[0]?.url).toBe(ORIGIN);
      expect(Object.keys(body.paths)).toHaveLength(TOOL_LIST.length);
    } finally {
      if (previous === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
      else process.env.NEXT_PUBLIC_APP_URL = previous;
    }
  });
});
