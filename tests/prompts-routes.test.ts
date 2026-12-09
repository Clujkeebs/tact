import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { LocalStore } from "../src/lib/store/local";
import { resetRateLimits } from "../src/lib/ratelimit";
import type { UserRecord } from "../src/lib/types";

const mocks = vi.hoisted(() => ({ getSessionUser: vi.fn(), getStore: vi.fn() }));
vi.mock("@/lib/auth/server", () => ({ getSessionUser: mocks.getSessionUser }));
vi.mock("@/lib/store", () => ({ getStore: mocks.getStore }));

import { DELETE } from "../src/app/api/prompts/[id]/route";
import { GET as listMine, POST as saveMine } from "../src/app/api/prompts/route";
import { GET as catalogue } from "../src/app/api/v1/prompts/route";
import { GET as describeOne, POST as render } from "../src/app/api/v1/prompts/[name]/route";
import { POST as reprompt } from "../src/app/api/v1/reprompt/route";

const dirs: string[] = [];
afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

let store: LocalStore;
let user: UserRecord;

beforeEach(async () => {
  resetRateLimits();
  const dir = await mkdtemp(path.join(tmpdir(), "tact-prompt-routes-"));
  dirs.push(dir);
  store = new LocalStore(dir);
  user = await store.upsertUser({ email: "routes@prompts.test" });
  mocks.getStore.mockReturnValue(store);
  mocks.getSessionUser.mockResolvedValue(user);
});

const params = <T extends string>(key: T, value: string) => ({ params: Promise.resolve({ [key]: value } as Record<T, string>) });

function post(url: string, body: unknown, headers: Record<string, string> = {}) {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json", "sec-fetch-site": "same-origin", ...headers },
    body: JSON.stringify(body),
  });
}

describe("public prompt API", () => {
  it("lists the catalogue without a key", async () => {
    const response = await catalogue(new Request("https://tact.test/api/v1/prompts"));
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.prompts.map((prompt: { name: string }) => prompt.name)).toContain("build_landing_page");
    expect(body.saved).toBeUndefined();
  });

  it("describes and renders a prompt, and names missing arguments", async () => {
    const described = await describeOne(new Request("https://tact.test/api/v1/prompts/waitlist_page"), params("name", "waitlist_page"));
    expect((await described.json()).prompt.arguments[0].name).toBe("product");

    const ok = await render(post("https://tact.test/api/v1/prompts/waitlist_page", { arguments: { product: "Acme" } }), params("name", "waitlist_page"));
    expect(ok.status).toBe(200);
    expect((await ok.json()).text).toContain("Acme");

    const missing = await render(post("https://tact.test/api/v1/prompts/waitlist_page", { arguments: {} }), params("name", "waitlist_page"));
    expect(missing.status).toBe(400);
    expect((await missing.json()).error.issues[0].path).toEqual(["arguments", "product"]);

    const unknown = await render(post("https://tact.test/api/v1/prompts/nope", { arguments: {} }), params("name", "nope"));
    expect(unknown.status).toBe(404);
  });

  it("needs a key for saved prompts", async () => {
    const response = await render(post("https://tact.test/api/v1/prompts/my_x", {}), params("name", "my_x"));
    expect(response.status).toBe(401);
  });

  it("reprompts from a result and rejects an empty body", async () => {
    const ok = await reprompt(
      post("https://tact.test/api/v1/reprompt", {
        result: { ok: false, error: { code: "usage_limit_exceeded", message: "Upgrade please" } },
        attempt: 1,
      }),
    );
    expect(ok.status).toBe(200);
    expect((await ok.json()).reprompt.status).toBe("escalate");
    expect((await reprompt(post("https://tact.test/api/v1/reprompt", {}))).status).toBe(400);
  });

  it("limits anonymous use per address", async () => {
    let last = 0;
    for (let i = 0; i < 61; i += 1) {
      last = (await catalogue(new Request("https://tact.test/api/v1/prompts", { headers: { "x-forwarded-for": "203.0.113.9" } }))).status;
    }
    expect(last).toBe(429);
  });
});

describe("saved prompts API (dashboard)", () => {
  const body = { name: "pricing-fix", title: "Pricing fix", body: "Audit /pricing and fix the top finding first.", base: "fix_audit_findings" };

  it("saves, lists with the MCP name, and deletes", async () => {
    const saved = await saveMine(post("https://tact.test/api/prompts", body));
    expect(saved.status).toBe(200);
    expect(saved.headers.get("cache-control")).toContain("no-store");
    const prompt = (await saved.json()).prompt;
    expect(prompt.mcp_name).toBe("my_pricing_fix");

    const listed = await (await listMine()).json();
    expect(listed.prompts).toHaveLength(1);

    const deleted = await DELETE(new Request("https://tact.test/api/prompts/x", { method: "DELETE", headers: { "sec-fetch-site": "same-origin" } }), params("id", prompt.id));
    expect(deleted.status).toBe(200);
    const again = await DELETE(new Request("https://tact.test/api/prompts/x", { method: "DELETE", headers: { "sec-fetch-site": "same-origin" } }), params("id", prompt.id));
    expect(again.status).toBe(404);
  });

  it("refuses signed-out, cross-origin and invalid requests", async () => {
    expect((await saveMine(post("https://tact.test/api/prompts", body, { "sec-fetch-site": "cross-site", origin: "https://evil.test" }))).status).toBe(403);
    expect((await saveMine(post("https://tact.test/api/prompts", { ...body, name: "!" }))).status).toBe(400);
    mocks.getSessionUser.mockResolvedValue(null);
    expect((await listMine()).status).toBe(401);
    expect((await saveMine(post("https://tact.test/api/prompts", body))).status).toBe(401);
  });
});
