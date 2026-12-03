import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as consentRoute } from "../src/app/api/analytics/consent/route";
import { POST as eventsRoute } from "../src/app/api/analytics/events/route";
import type { AnalyticsEventRecord } from "../src/lib/types";

function request(body: unknown, cookie?: string): Request {
  return new Request("http://localhost:3001/api/analytics/events", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  });
}

function consentRequest(body: unknown): Request {
  return new Request("http://localhost:3001/api/analytics/consent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function storedEvents(dir: string): Promise<AnalyticsEventRecord[]> {
  try {
    const raw = await fs.readFile(path.join(dir, "store.json"), "utf8");
    return (JSON.parse(raw) as { analytics_events?: AnalyticsEventRecord[] }).analytics_events ?? [];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

describe("POST /api/analytics/events", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "taste-events-"));
    process.env.LOCAL_DATA_DIR = dir;
  });

  afterEach(async () => {
    delete process.env.LOCAL_DATA_DIR;
  });

  it("records nothing without consent, even for a valid payload", async () => {
    const response = await eventsRoute(request({ name: "upgrade_success", properties: { plan: "pro" } }));
    expect(response.status).toBe(204);
    expect(await storedEvents(dir)).toEqual([]);
  });

  it("rejects server-only event names", async () => {
    const response = await eventsRoute(
      request({ name: "signup" }, "taste_analytics_consent=granted"),
    );
    expect(response.status).toBe(400);
    expect(await storedEvents(dir)).toEqual([]);
  });

  it("ignores upgrade_success from a signed-out visitor but records upgrade_click", async () => {
    const cookie = "taste_analytics_consent=granted";

    expect((await eventsRoute(request({ name: "upgrade_success", properties: { plan: "pro" } }, cookie))).status).toBe(204);
    expect((await eventsRoute(request({ name: "upgrade_click", properties: { plan: "pro" } }, cookie))).status).toBe(204);
    expect((await eventsRoute(request({ name: "upgrade_click", properties: { plan: "pro" } }, cookie))).status).toBe(204);

    const events = await storedEvents(dir);
    expect(events.map((event) => event.name)).toEqual(["upgrade_click", "upgrade_click"]);
    expect(events[0].properties).toEqual({ plan: "pro" });
  });

  it("rejects upgrade_click without a valid target plan", async () => {
    const response = await eventsRoute(
      request({ name: "upgrade_click", properties: { owner: "someone" } }, "taste_analytics_consent=granted"),
    );
    expect(response.status).toBe(400);
    expect(await storedEvents(dir)).toEqual([]);
  });

  it("rejects unsanitised properties", async () => {
    const response = await eventsRoute(
      request({ name: "upgrade_click", properties: { plan: { nested: true } } }, "taste_analytics_consent=granted"),
    );
    expect(response.status).toBe(400);
    expect(await storedEvents(dir)).toEqual([]);
  });

  it("rejects null and array bodies as client errors", async () => {
    for (const body of [null, []]) {
      const response = await eventsRoute(request(body, "taste_analytics_consent=granted"));
      expect(response.status).toBe(400);
    }
  });
});

describe("POST /api/analytics/consent", () => {
  it("rejects a null body with 400 instead of an internal error", async () => {
    const response = await consentRoute(consentRequest(null));
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      ok: false,
      error: { code: "invalid_input" },
    });
  });
});
