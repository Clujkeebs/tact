import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import { matchHas } from "next/dist/shared/lib/router/utils/prepare-destination";
import { GET as metadata } from "../src/app/api/oauth/metadata/[kind]/[[...path]]/route";
import { POST as mcpPost } from "../src/app/api/mcp/route";
import { requestOrigin, siblingHost } from "../src/lib/hosts";

/**
 * The app is configured with https://www.tactmcp.com, but Product Hunt and some
 * clients link the bare domain. Pages move to www (one host keeps one session
 * cookie); /mcp and its OAuth discovery answer on either host, naming the URL the
 * client actually used.
 */

const WWW = "https://www.tactmcp.com";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_APP_URL", WWW);
  vi.stubEnv("AUTH_SECRET", "hosts-test-secret-0123456789");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

function on(host: string, path: string, init: RequestInit = {}, extra: Record<string, string> = {}): Request {
  return new Request(`http://localhost:3001${path}`, { ...init, headers: { host, ...extra, ...(init.headers as Record<string, string> | undefined) } });
}

const params = (kind: string, path?: string[]) => ({ params: Promise.resolve({ kind, path }) });

describe("siblingHost", () => {
  it.each([
    ["www.tactmcp.com", "tactmcp.com"],
    ["tactmcp.com", "www.tactmcp.com"],
    ["WWW.TactMCP.com", "tactmcp.com"],
  ])("pairs %s with %s", (host, sibling) => {
    expect(siblingHost(host)).toBe(sibling);
  });

  it.each(["localhost", "localhost:3001", "127.0.0.1", "127.0.0.1:3001", "[::1]:3001", "www.localhost"])("has no pair for %s", (host) => {
    expect(siblingHost(host)).toBeNull();
  });
});

describe("requestOrigin", () => {
  it("keeps the bare domain when the client came in on it", () => {
    expect(requestOrigin(on("tactmcp.com", "/mcp"))).toBe("https://tactmcp.com");
  });

  it("keeps www", () => {
    expect(requestOrigin(on("www.tactmcp.com", "/mcp"))).toBe(WWW);
  });

  it("reads the proxy's forwarded host first", () => {
    expect(requestOrigin(on("internal:8080", "/mcp", {}, { "x-forwarded-host": "tactmcp.com, other.example" }))).toBe("https://tactmcp.com");
  });

  it.each(["evil.example", "tactmcp.com.evil.example", "evil-tactmcp.com", "api.tactmcp.com"])(
    "ignores a Host header that is not the site's own (%s)",
    (host) => {
      expect(requestOrigin(on(host, "/mcp"))).toBe(WWW);
    },
  );

  it("falls back to the configured address without a Host header", () => {
    expect(requestOrigin(new Request("http://localhost:3001/mcp"))).toBe(WWW);
  });
});

describe("OAuth discovery on the bare domain", () => {
  it("names the bare-domain MCP URL as the resource, with sign-in on www", async () => {
    const response = await metadata(on("tactmcp.com", "/.well-known/oauth-protected-resource/mcp"), params("resource", ["mcp"]));
    expect(response.status).toBe(200);
    expect(response.headers.get("vary")).toContain("Host");
    await expect(response.json()).resolves.toMatchObject({
      resource: "https://tactmcp.com/mcp",
      authorization_servers: [WWW],
      resource_documentation: `${WWW}/docs`,
    });
  });

  it("names the www MCP URL on www", async () => {
    const response = await metadata(on("www.tactmcp.com", "/.well-known/oauth-protected-resource"), params("resource"));
    await expect(response.json()).resolves.toMatchObject({ resource: `${WWW}/mcp`, authorization_servers: [WWW] });
  });

  it("keeps /api/mcp as its own resource", async () => {
    const response = await metadata(on("tactmcp.com", "/.well-known/oauth-protected-resource/api/mcp"), params("resource", ["api", "mcp"]));
    await expect(response.json()).resolves.toMatchObject({ resource: "https://tactmcp.com/api/mcp" });
  });

  it("cannot be pointed at another site with a forged Host header", async () => {
    const response = await metadata(on("evil.example", "/.well-known/oauth-protected-resource/mcp"), params("resource", ["mcp"]));
    await expect(response.json()).resolves.toMatchObject({ resource: `${WWW}/mcp`, authorization_servers: [WWW] });
  });

  it("keeps the authorization server's issuer on www whichever host is asked", async () => {
    const response = await metadata(on("tactmcp.com", "/.well-known/oauth-authorization-server"), params("server"));
    await expect(response.json()).resolves.toMatchObject({ issuer: WWW, authorization_endpoint: `${WWW}/oauth/authorize` });
  });

  it("points the MCP bearer challenge at metadata on the host the client used", async () => {
    const response = await mcpPost(
      on("tactmcp.com", "/api/mcp", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }),
      }),
    );
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toBe(
      'Bearer realm="tact", resource_metadata="https://tactmcp.com/.well-known/oauth-protected-resource"',
    );
  });
});

describe("bare-domain redirect in next.config.mjs", () => {
  type Redirect = { source: string; destination: string; permanent: boolean; has?: { type: "host"; value: string }[] };

  async function redirectsFor(appUrl: string): Promise<Redirect[]> {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", appUrl);
    vi.resetModules();
    const configPath = "../next.config.mjs";
    const config = (await import(/* @vite-ignore */ configPath)).default as { redirects: () => Promise<Redirect[]> };
    return config.redirects();
  }

  function hostRule(rules: Redirect[]): Redirect | undefined {
    return rules.find((rule) => rule.has?.some((item) => item.type === "host"));
  }

  function applies(rule: Redirect, host: string, path: string): boolean {
    const match = getPathMatch(rule.source, { removeUnnamedParams: true, strict: true })(path);
    if (!match) return false;
    const request = { headers: { host }, cookies: {} } as unknown as Parameters<typeof matchHas>[0];
    return matchHas(request, {}, rule.has, undefined) !== false;
  }

  it("sends pages on the bare domain to www, permanently", async () => {
    const rule = hostRule(await redirectsFor(WWW));
    expect(rule).toMatchObject({ destination: `${WWW}/:path`, permanent: true });
    for (const path of ["/", "/pricing", "/login", "/dashboard", "/oauth/authorize", "/logo-maker"]) {
      expect(applies(rule!, "tactmcp.com", path), path).toBe(true);
    }
  });

  it("leaves /mcp, /api and /.well-known on the bare domain", async () => {
    const rule = hostRule(await redirectsFor(WWW))!;
    for (const path of ["/mcp", "/mcp/", "/api/mcp", "/api/health", "/api", "/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp"]) {
      expect(applies(rule, "tactmcp.com", path), path).toBe(false);
    }
  });

  it("does not touch www or other hosts", async () => {
    const rule = hostRule(await redirectsFor(WWW))!;
    expect(applies(rule, "www.tactmcp.com", "/pricing")).toBe(false);
    expect(applies(rule, "tactmcpxcom", "/pricing")).toBe(false);
    expect(applies(rule, "tact-mcp.up.railway.app", "/pricing")).toBe(false);
  });

  it("adds no host rule when the app is not configured on www", async () => {
    expect(hostRule(await redirectsFor("https://tactmcp.com"))).toBeUndefined();
    expect(hostRule(await redirectsFor("http://localhost:3001"))).toBeUndefined();
  });
});
