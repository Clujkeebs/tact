import { readFileSync } from "node:fs";
import Ajv from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";
// @ts-expect-error The config is plain JavaScript with no types.
import nextConfig from "../next.config.mjs";
import { GET as card } from "../src/app/api/mcp/card/route";
import { GET as catalog } from "../src/app/api/mcp/catalog/route";
import server from "../server.json";

const ask = (path: string, headers: Record<string, string> = {}) => new Request(`http://localhost${path}`, { headers });
// The schema published with the draft, copied on 1 January 2027.
const schema = JSON.parse(readFileSync("tests/fixtures/mcp-server-card.schema.json", "utf8"));

describe("the server card and the catalog that points to it", () => {
  it("the card is valid against the published schema", async () => {
    const response = card(ask("/mcp/server-card"));
    expect(response.headers.get("content-type")).toBe("application/mcp-server-card+json");
    const check = new Ajv({ strict: false, validateFormats: false }).compile({ ...schema, $ref: "#/$defs/ServerCard" });
    const body = await response.json();
    check(body);
    expect(check.errors).toBeNull();
    expect(body).toMatchObject({ name: server.name, version: server.version, description: server.description });
    expect(body.remotes[0].supportedProtocolVersions).toEqual(expect.arrayContaining(["2026-07-28", "2025-11-25", "2025-06-18"]));
  });

  it("the catalog names an address this site serves the card at", async () => {
    const response = catalog(ask("/.well-known/ai-catalog.json"));
    expect(response.headers.get("content-type")).toBe("application/ai-catalog+json");
    const { entries } = await response.json();
    expect(entries).toHaveLength(1);
    const rewrites = (await nextConfig.rewrites!()) as { source: string; destination: string }[];
    expect(rewrites.find(({ source }) => source === new URL(entries[0].url).pathname)?.destination).toBe("/api/mcp/card");
  });

  it("is readable from another site and not sent twice", () => {
    const first = card(ask("/mcp/server-card"));
    expect(first.headers.get("access-control-allow-origin")).toBe("*");
    const again = card(ask("/mcp/server-card", { "if-none-match": `W/${first.headers.get("etag")}` }));
    expect(again.status).toBe(304);
  });
});
