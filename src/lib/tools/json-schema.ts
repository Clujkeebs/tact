import { z } from "zod";

/**
 * Public JSON Schema for a tool's input. Zod's native converter replaces the
 * third-party bridge; a single fallback keeps one malformed schema from taking
 * down the catalogue or docs page.
 */
export function inputJsonSchema(schema: z.ZodTypeAny): unknown {
  try {
    return z.toJSONSchema(schema, { target: "draft-07", io: "input" });
  } catch (error) {
    console.error("[taste] input JSON Schema conversion failed", error);
    return null;
  }
}

/** Public JSON Schema for a tool's output, used by OpenAPI and discovery. */
export function outputJsonSchema(schema: z.ZodTypeAny): unknown {
  try {
    return z.toJSONSchema(schema, { target: "draft-07", io: "output" });
  } catch (error) {
    console.error("[taste] output JSON Schema conversion failed", error);
    return null;
  }
}
