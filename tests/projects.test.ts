import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTactMcpServer } from "../src/lib/mcp/server";
import { applyPatch, PatchError } from "../src/lib/projects/patch";
import { remixFromHtml, RemixInput } from "../src/lib/projects/remix";
import { createProject, patchProject, PROJECT_LIMIT } from "../src/lib/projects/service";
import { resetRateLimits } from "../src/lib/ratelimit";
import { LocalStore } from "../src/lib/store/local";
import { buildTemplate, parseTemplateSlug } from "../src/lib/templates/catalog";
import { renderPage } from "../src/lib/templates/render";
import type { PageDoc } from "../src/lib/templates/types";
import type { UserRecord } from "../src/lib/types";

const mocks = vi.hoisted(() => ({ getSessionUser: vi.fn(), getStore: vi.fn() }));
vi.mock("@/lib/auth/server", () => ({ getSessionUser: mocks.getSessionUser }));
vi.mock("@/lib/store", () => ({ getStore: mocks.getStore }));

import { GET as getOne, PATCH as patchOne } from "../src/app/api/projects/[id]/route";
import { POST as createRoute } from "../src/app/api/projects/route";
import { GET as v1List } from "../src/app/api/v1/projects/route";

const dirs: string[] = [];
afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

let store: LocalStore;
let user: UserRecord;
beforeEach(async () => {
  resetRateLimits();
  const dir = await mkdtemp(path.join(tmpdir(), "tact-projects-"));
  dirs.push(dir);
  store = new LocalStore(dir);
  user = await store.upsertUser({ email: "studio@projects.test" });
  mocks.getStore.mockReturnValue(store);
  mocks.getSessionUser.mockResolvedValue(user);
});

const doc = (): PageDoc => buildTemplate(parseTemplateSlug("saas-landing--coffee--signature")!);

describe("patches", () => {
  it("edits allow-listed fields, restyles and switches kind", () => {
    const edited = applyPatch(doc(), { set: { "content.headline": "Fresh beans weekly", "style.roles.accent": "#1f6feb" } });
    expect(edited.doc.content.headline).toBe("Fresh beans weekly");
    expect(edited.doc.style.roles.accent).toBe("#1F6FEB");
    expect(edited.summary).toBe("edited headline, accent");
    const restyled = applyPatch(doc(), { restyle: { mood: "bold, vivid, confident", scheme: "dark" } });
    expect(restyled.doc.style.scheme).toBe("dark");
    expect(restyled.doc.style.roles.background).not.toBe(doc().style.roles.background);
    const pricing = applyPatch(doc(), { kind: "pricing" });
    expect(pricing.doc.sections[1]).toBe("pricing");
  });

  it("rejects unknown paths, bad colours and empty patches, and warns on poor contrast", () => {
    expect(() => applyPatch(doc(), { set: { "style.fonts.googleFontsUrl": "https://evil.test/x.css" } } as never)).toThrow();
    expect(() => applyPatch(doc(), { set: { "style.roles.accent": "red" } })).toThrow(PatchError);
    expect(() => applyPatch(doc(), { set: { sections: ["nav", "<script>"] } })).toThrow(PatchError);
    const low = applyPatch(doc(), { set: { "style.roles.text": "#FFFFFF", "style.roles.background": "#F8F8F8" } });
    expect(low.warnings[0]).toMatch(/Body text contrast/);
  });

  it("keeps patched text escaped in the rendered page", () => {
    const { doc: next } = applyPatch(doc(), { set: { "content.headline": "<script>alert(1)</script>" } });
    expect(renderPage(next)).not.toContain("<script>alert(1)");
  });
});

describe("shared editing", () => {
  it("lands a person's and an agent's simultaneous edits to different fields", async () => {
    // Seed a pre-retirement record directly, as if loaded from an older version.
    const template = "saas-landing--coffee--signature";
    const project = (await store.createProject({
      userId: user.id, name: "Existing project", doc: doc(), template,
      sourceUrl: null, by: "user", summary: "Legacy project",
    }, PROJECT_LIMIT))!;
    await Promise.all([
      patchProject(store, user.id, project.id, { set: { "content.headline": "From the person" } }, "user"),
      patchProject(store, user.id, project.id, { set: { "content.cta": "From the agent" }, summary: "Agent changed the CTA" }, "agent"),
    ]);
    const final = (await store.getProject(user.id, project.id))!;
    const finalDoc = final.doc as PageDoc;
    expect(finalDoc.content.headline).toBe("From the person");
    expect(finalDoc.content.cta).toBe("From the agent");
    expect(final.version).toBe(3);
    expect(final.template).toBe(template);
    expect(final.activity.map((a) => a.by).sort()).toEqual(["agent", "user", "user"]);
  });

  it("enforces the project limit and refuses unpublished templates", async () => {
    await expect(createProject(store, user.id, { template: "nope--x--y", by: "user" })).rejects.toMatchObject({ code: "not_found" });
    await expect(createProject(store, user.id, { template: "saas-landing--coffee--signature", by: "user" })).rejects.toMatchObject({ code: "not_found" });
    for (let i = 0; i < PROJECT_LIMIT; i += 1) await createProject(store, user.id, { kind: "waitlist", by: "user" });
    await expect(createProject(store, user.id, { kind: "waitlist", by: "user" })).rejects.toMatchObject({ code: "project_limit_reached" });
  });
});

describe("remix", () => {
  const SOURCE = `<!doctype html><html><head><title>Brewly | Coffee subscriptions</title><meta name="theme-color" content="#7c2d12">
  <meta name="description" content="Fresh coffee delivered every two weeks from independent roasters."></head><body>
  <script>steal()</script><nav><a href="/">Home</a><a href="/signup">Start your subscription</a></nav>
  <h1>Great coffee, delivered fresh</h1><p>Independent roasters, shipped within two days of roasting.</p>
  <a href="/signup">Start your subscription</a><a href="/how">See how it works</a><p>No contract, cancel any time.</p>
  <section><h3>Roaster's choice</h3><p>A new single origin every delivery.</p></section>
  <section><h3>Flexible deliveries</h3><p>Every one, two or four weeks.</p></section>
  <section><h3>Fair prices</h3><p>Roasters get paid more than wholesale.</p></section>
  <ol><li><strong>Pick a plan</strong> Choose size and frequency.</li><li><strong>We roast</strong> Within two days.</li><li><strong>You brew</strong> With our guide.</li></ol>
  <h3>Can I pause?</h3><p>Yes, from your account at any time.</p>
  <h2>Ready for better coffee?</h2></body></html>`;

  it("keeps the page's own words and structure, drops what it can't fill, never runs its script", () => {
    const result = remixFromHtml(SOURCE, RemixInput.parse({ html: SOURCE, mood: "warm, crafted, premium" }), "https://brewly.example/");
    expect(result.doc.brand.name).toBe("Brewly");
    expect(result.doc.content.headline).toBe("Great coffee, delivered fresh");
    expect(result.doc.content.cta).toBe("Start your subscription");
    expect(result.doc.content.features.map((f) => f.title)).toEqual(["Roaster's choice", "Flexible deliveries", "Fair prices"]);
    expect(result.doc.content.steps.map((s) => s.title)).toEqual(["Pick a plan", "We roast", "You brew"]);
    expect(result.doc.content.faqs[0]).toEqual({ q: "Can I pause?", a: "Yes, from your account at any time." });
    expect(result.doc.content.reassurance).toMatch(/cancel any time/i);
    expect(result.doc.content.closing).toBe("Ready for better coffee?");
    expect(result.doc.sections).not.toContain("quote");
    expect(result.dropped).toContain("quote");
    expect(result.kept.join(" ")).toContain("#7c2d12");
    const html = renderPage(result.doc);
    expect(html).not.toContain("steal()");
    expect(html).toContain("Great coffee, delivered fresh");
  });

  it("leaves the tagline empty rather than repeating the brand", () => {
    const html = `<html><head><title>Acme</title></head><body><h1>Rockets for everyone</h1><a href="/start">Get started</a></body></html>`;
    const result = remixFromHtml(html, RemixInput.parse({ html, mood: "modern, clear, confident" }), "https://acme.example/");
    expect(result.doc.brand.name).toBe("Acme");
    expect(result.doc.brand.tagline).toBe("");
  });

  it("requires exactly one source", () => {
    expect(RemixInput.safeParse({ mood: "x y" }).success).toBe(false);
    expect(RemixInput.safeParse({ url: "https://a.example", html: "<p>".repeat(30) }).success).toBe(false);
  });
});

describe("MCP workspace tools", () => {
  it("retires MCP template browsing while preserving project creation, editing, reading and export", async () => {
    const server = createTactMcpServer({ store, userId: user.id, apiKeyId: null, plan: "free", appUrl: "https://tact.dev" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    const client = new Client({ name: "t", version: "1" });
    await client.connect(clientTransport);
    const call = async (name: string, args: Record<string, unknown>) => {
      const result = await client.callTool({ name, arguments: args });
      return JSON.parse((result.content as { text: string }[])[0].text);
    };
    try {
      const found = await call("list_templates", { kind: "waitlist", industry: "fashion" });
      expect(found).toMatchObject({ retired: true, templates: [], total: 0 });
      const created = await call("create_project", { kind: "waitlist" });
      expect(created.project.studio_url).toBe(`https://tact.dev/studio/${created.project.id}`);
      const updated = await call("update_project", { project_id: created.project.id, set: { "content.headline": "Knitwear that lasts a decade" }, summary: "Sharper headline" });
      expect(updated.project.version).toBe(2);
      expect(updated.project.activity[0]).toMatchObject({ by: "agent", summary: "Sharper headline" });
      const bad = await call("update_project", { project_id: created.project.id, set: { "style.roles.accent": "nope" } });
      expect(bad.ok).toBe(false);
      const read = await call("get_project", { project_id: created.project.id });
      expect(read.project.doc.content.headline).toBe("Knitwear that lasts a decade");
      const exported = await call("export_project", { project_id: created.project.id });
      expect(exported.html).toContain("Knitwear that lasts a decade");
      const remixed = await call("remix_site", { html: "<html><head><title>Acme Co</title></head><body><h1>Rockets for everyone</h1><p>Fast and safe rockets.</p><a href='/x'>Get started</a></body></html>" });
      expect(remixed.project.name).toBe("Acme Co — remix");
      expect((await call("list_projects", {})).projects).toHaveLength(2);
    } finally {
      await client.close();
      await server.close();
    }
  });
});

describe("project routes", () => {
  const req = (url: string, init: RequestInit = {}) =>
    new Request(url, { ...init, headers: { "content-type": "application/json", "sec-fetch-site": "same-origin", ...(init.headers ?? {}) } });

  it("creates, patches and polls a project for the signed-in user", async () => {
    const created = await createRoute(req("https://tact.test/api/projects", { method: "POST", body: JSON.stringify({ kind: "pricing" }) }));
    expect(created.status).toBe(201);
    const { project } = await created.json();
    const ctx = { params: Promise.resolve({ id: project.id }) };
    expect(await (await getOne(req(`https://tact.test/api/projects/${project.id}?since=1`), ctx)).json()).toMatchObject({ unchanged: true });
    const patched = await patchOne(req(`https://tact.test/api/projects/${project.id}`, { method: "PATCH", body: JSON.stringify({ set: { "brand.name": "Hale & Co" } }) }), ctx);
    expect(patched.status).toBe(200);
    const polled = await (await getOne(req(`https://tact.test/api/projects/${project.id}?since=1`), ctx)).json();
    expect(polled.project.doc.brand.name).toBe("Hale & Co");
  });

  it("keeps projects private", async () => {
    const created = await (await createRoute(req("https://tact.test/api/projects", { method: "POST", body: JSON.stringify({ kind: "about" }) }))).json();
    const other = await store.upsertUser({ email: "other@projects.test" });
    mocks.getSessionUser.mockResolvedValue(other);
    expect((await getOne(req(`https://tact.test/api/projects/${created.project.id}`), { params: Promise.resolve({ id: created.project.id }) })).status).toBe(404);
    expect((await createRoute(req("https://tact.test/api/projects", { method: "POST", body: "{}", headers: { "sec-fetch-site": "cross-site", origin: "https://evil.test" } }))).status).toBe(403);
    mocks.getSessionUser.mockResolvedValue(null);
    expect((await createRoute(req("https://tact.test/api/projects", { method: "POST", body: JSON.stringify({ kind: "about" }) }))).status).toBe(401);
    expect((await v1List(new Request("https://tact.test/api/v1/projects"))).status).toBe(401);
  });
});
