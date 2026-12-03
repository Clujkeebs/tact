import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ANALYTICS_CONSENT_COOKIE,
  consentCookie,
  parseConsentCookie,
  sanitizeProperties,
} from "../src/lib/analytics";
import { persistConsent, recordEvent, recordSignup } from "../src/lib/analytics/server";
import { LocalStore } from "../src/lib/store/local";
import { executeTool } from "../src/lib/tools/execute";
import type { AnalyticsEventRecord } from "../src/lib/types";

async function tempDir(): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), "taste-analytics-"));
}

async function readEvents(dir: string): Promise<AnalyticsEventRecord[]> {
  try {
    const raw = await fs.readFile(path.join(dir, "store.json"), "utf8");
    return (JSON.parse(raw) as { analytics_events?: AnalyticsEventRecord[] }).analytics_events ?? [];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

describe("consent cookie", () => {
  it("reads granted and denied values from a cookie header", () => {
    expect(parseConsentCookie(`${ANALYTICS_CONSENT_COOKIE}=granted`)).toBe("granted");
    expect(parseConsentCookie(`a=1; ${ANALYTICS_CONSENT_COOKIE}=denied; b=2`)).toBe("denied");
    expect(parseConsentCookie(`${ANALYTICS_CONSENT_COOKIE}=%67ranted`)).toBe("granted");
  });

  it("returns null for missing, unknown or malformed values", () => {
    expect(parseConsentCookie(undefined)).toBeNull();
    expect(parseConsentCookie("other=1")).toBeNull();
    expect(parseConsentCookie(`${ANALYTICS_CONSENT_COOKIE}=maybe`)).toBeNull();
    expect(parseConsentCookie(`${ANALYTICS_CONSENT_COOKIE}`)).toBeNull();
  });

  it("writes a 180-day first-party preference with SameSite=Lax", () => {
    const cookie = consentCookie(true);
    expect(cookie).toContain(`${ANALYTICS_CONSENT_COOKIE}=granted`);
    expect(cookie).toContain("Max-Age=15552000");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Path=/");
  });
});

describe("event properties", () => {
  it("accepts a small flat object of primitives", () => {
    expect(sanitizeProperties({ plan: "pro", retry: false, calls: 2 })).toEqual({
      plan: "pro",
      retry: false,
      calls: 2,
    });
    expect(sanitizeProperties(undefined)).toEqual({});
  });

  it("rejects nested values, bad keys, too many keys and long strings", () => {
    expect(sanitizeProperties({ plan: { name: "pro" } })).toBeNull();
    expect(sanitizeProperties({ "bad-key": "x" })).toBeNull();
    expect(sanitizeProperties({ plan: ["pro"] })).toBeNull();
    expect(sanitizeProperties({ value: "x".repeat(121) })).toBeNull();
    expect(
      sanitizeProperties(Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`k${i}`, i]))),
    ).toBeNull();
    expect(sanitizeProperties("nope")).toBeNull();
  });
});

describe("analytics storage", () => {
  it("stores consent on the account", async () => {
    const dir = await tempDir();
    const store = new LocalStore(dir);
    const user = await store.upsertUser({ email: "consent@example.com" });
    expect(user.analytics_consent).toBe(false);

    await store.setAnalyticsConsent(user.id, true);
    expect((await store.getUserById(user.id))?.analytics_consent).toBe(true);

    await store.setAnalyticsConsent(user.id, false);
    expect((await store.getUserById(user.id))?.analytics_consent).toBe(false);
  });

  it("dedupes once-per-account events and keeps repeatable ones", async () => {
    const dir = await tempDir();
    const store = new LocalStore(dir);
    const user = await store.upsertUser({ email: "dedupe@example.com" });

    expect(
      await store.recordAnalyticsEvent({
        name: "upgrade_success",
        userId: user.id,
        dedupeKey: `upgrade_success:${user.id}`,
        properties: { plan: "pro" },
      }),
    ).toBe(true);
    expect(
      await store.recordAnalyticsEvent({
        name: "upgrade_success",
        userId: user.id,
        dedupeKey: `upgrade_success:${user.id}`,
        properties: { plan: "pro" },
      }),
    ).toBe(false);

    expect(
      await store.recordAnalyticsEvent({
        name: "upgrade_click",
        userId: user.id,
        dedupeKey: null,
        properties: { plan: "pro" },
      }),
    ).toBe(true);

    const events = await readEvents(dir);
    expect(events.map((event) => event.name)).toEqual(["upgrade_success", "upgrade_click"]);
    expect(events[0].properties).toEqual({ plan: "pro" });
  });

  it("records signup only for a new account that already granted consent", async () => {
    const dir = await tempDir();
    const store = new LocalStore(dir);
    const user = await store.upsertUser({ email: "signup@example.com" });

    expect(await recordSignup(store, { user, created: false, consent: "granted" })).toBe(false);
    expect(await recordSignup(store, { user, created: true, consent: "denied" })).toBe(false);
    expect(await readEvents(dir)).toEqual([]);

    expect(await recordSignup(store, { user, created: true, consent: "granted" })).toBe(true);
    expect((await store.getUserById(user.id))?.analytics_consent).toBe(true);
    expect(await recordSignup(store, { user, created: true, consent: "granted" })).toBe(false);

    const events = await readEvents(dir);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ name: "signup", user_id: user.id });
  });

  it("never throws when the store rejects an event", async () => {
    const store = {
      recordAnalyticsEvent: async () => {
        throw new Error("database down");
      },
    } as unknown as LocalStore;
    await expect(
      recordEvent(store, { name: "upgrade_click", userId: null, properties: { plan: "pro" } }),
    ).resolves.toBe(false);
  });

  it("surfaces a consent write failure so the banner can retry", async () => {
    const store = {
      setAnalyticsConsent: async () => {
        throw new Error("database down");
      },
    } as unknown as LocalStore;
    await expect(persistConsent(store, "user-1", false)).rejects.toThrow("database down");
  });
});

describe("first_api_call", () => {
  const input = { vibe: "technical, editorial", industry: "developer tools", use_case: "landing", count: 1 };

  async function run(options: { consent: boolean; email: string }) {
    const dir = await tempDir();
    const store = new LocalStore(dir);
    const user = await store.upsertUser({ email: options.email });
    const result = await executeTool({
      tool: "pick_fonts",
      input,
      store,
      userId: user.id,
      apiKeyId: null,
      plan: "free",
      appUrl: "https://taste.test",
      analyticsConsent: options.consent,
      useCache: false,
      allowLlm: false,
    });
    return { dir, store, user, result };
  }

  it("records once on the first successful call when consent is on", async () => {
    const first = await run({ consent: true, email: `first-${Date.now()}@example.com` });
    expect(first.result.quota.used).toBe(1);

    let events = await readEvents(first.dir);
    expect(events.filter((event) => event.name === "first_api_call")).toHaveLength(1);
    expect(events.find((event) => event.name === "first_api_call")?.properties).toMatchObject({
      tool: "pick_fonts",
      plan: "free",
    });

    await executeTool({
      tool: "pick_fonts",
      input: { ...input, vibe: "warm, friendly, calm" },
      store: first.store,
      userId: first.user.id,
      apiKeyId: null,
      plan: "free",
      appUrl: "https://taste.test",
      analyticsConsent: true,
      useCache: false,
      allowLlm: false,
    });

    events = await readEvents(first.dir);
    expect(events.filter((event) => event.name === "first_api_call")).toHaveLength(1);
  });

  it("records nothing without consent", async () => {
    const runResult = await run({ consent: false, email: `noconsent-${Date.now()}@example.com` });
    expect(await readEvents(runResult.dir)).toEqual([]);
  });
});
