import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ACQUISITION_COOKIE,
  acquisitionAllowed,
  acquisitionCookie,
  acquisitionFromUrl,
  decodeAcquisitionCookie,
  readAcquisitionCookie,
  sanitizeAcquisition,
} from "../src/lib/acquisition";
import { LocalStore } from "../src/lib/store/local";

async function tempDir(): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), "tact-acquisition-"));
}

const NOW = new Date("2026-12-07T10:00:00.000Z");

describe("consent", () => {
  it("allows the campaign cookie only after an explicit grant", () => {
    expect(acquisitionAllowed("tact_analytics_consent=granted")).toBe(true);
    expect(acquisitionAllowed("a=1; tact_analytics_consent=granted; b=2")).toBe(true);
    expect(acquisitionAllowed("tact_analytics_consent=denied")).toBe(false);
    expect(acquisitionAllowed("")).toBe(false);
    expect(acquisitionAllowed(undefined)).toBe(false);
  });
});

describe("acquisitionFromUrl", () => {
  it("reads and normalises every campaign label", () => {
    const acquisition = acquisitionFromUrl(
      "https://tact-clujkeebs-projects.vercel.app/pricing?utm_source=Reddit&utm_medium=Paid_Social&utm_campaign=Launch_2026&utm_content=hero&utm_term=Design%20API",
      "",
      NOW,
    );
    expect(acquisition).toEqual({
      source: "reddit",
      medium: "paid_social",
      campaign: "launch_2026",
      content: "hero",
      term: "design api",
      landing_path: "/pricing",
      captured_at: NOW.toISOString(),
    });
  });

  it("falls back to the referring host and then to ref= links", () => {
    expect(acquisitionFromUrl("https://tact.app/", "https://www.reddit.com/r/mcp/comments/1", NOW)).toEqual({
      source: "reddit.com",
      referrer: "reddit.com",
      landing_path: "/",
      captured_at: NOW.toISOString(),
    });
    expect(acquisitionFromUrl("https://tact.app/docs?ref=hn", "", NOW)?.source).toBe("hn");
  });

  it("ignores internal navigation and visits with no signal", () => {
    expect(acquisitionFromUrl("https://tact.app/pricing", "https://tact.app/blog", NOW)).toBeNull();
    expect(acquisitionFromUrl("https://tact.app/pricing", "", NOW)).toBeNull();
    expect(acquisitionFromUrl("not a url", "https://reddit.com", NOW)).toBeNull();
  });

  it("drops labels that are not plain campaign values", () => {
    // A source that fails validation leaves no source, so nothing is stored.
    expect(acquisitionFromUrl("https://tact.app/?utm_source=%3Cscript%3E", "", NOW)).toBeNull();
    expect(acquisitionFromUrl("https://tact.app/?utm_source=reddit&utm_campaign=hello%20there!", "", NOW)).toEqual({
      source: "reddit",
      landing_path: "/",
      captured_at: NOW.toISOString(),
    });
  });

  it("never stores a query string or fragment as the landing path", () => {
    expect(
      acquisitionFromUrl("https://tact.app/docs?utm_source=google#limits", "", NOW)?.landing_path,
    ).toBe("/docs");
  });
});

describe("acquisition cookie", () => {
  it("round-trips through a cookie header", () => {
    const acquisition = {
      source: "reddit",
      medium: "paid_social",
      campaign: "launch_2026",
      landing_path: "/",
      captured_at: NOW.toISOString(),
    };
    const cookie = acquisitionCookie(acquisition, true);
    expect(cookie).toContain(`${ACQUISITION_COOKIE}=`);
    expect(cookie).toContain("Max-Age=2592000");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Secure");

    const value = cookie.split(";")[0].slice(ACQUISITION_COOKIE.length + 1);
    expect(readAcquisitionCookie(`session=abc; ${ACQUISITION_COOKIE}=${value}`)).toEqual(acquisition);
  });

  it("rejects malformed or tampered values instead of trusting the browser", () => {
    expect(readAcquisitionCookie(undefined)).toBeNull();
    expect(readAcquisitionCookie("other=1")).toBeNull();
    expect(readAcquisitionCookie(`${ACQUISITION_COOKIE}=not-json`)).toBeNull();
    expect(decodeAcquisitionCookie(encodeURIComponent(JSON.stringify({ source: 42 })))).toBeNull();
    expect(sanitizeAcquisition(null)).toBeNull();
    expect(sanitizeAcquisition(["reddit"])).toBeNull();
  });

  it("drops unknown keys and invalid optional fields", () => {
    expect(
      sanitizeAcquisition({
        source: "Google",
        medium: "cpc",
        campaign: "",
        referrer: "javascript:alert(1)",
        landing_path: "/pricing",
        email: "should-not-be-stored@example.com",
      }),
    ).toEqual({ source: "google", medium: "cpc", landing_path: "/pricing" });
  });
});

describe("first-touch storage", () => {
  it("keeps the first campaign and never lets a later visit take credit", async () => {
    const dir = await tempDir();
    const store = new LocalStore(dir);
    const user = await store.upsertUser({ email: "ads@example.com" });

    await store.recordAcquisition(user.id, { source: "reddit", campaign: "launch_2026" });
    await store.recordAcquisition(user.id, { source: "google", campaign: "later" });

    expect((await store.getUserById(user.id))?.acquisition).toEqual({
      source: "reddit",
      campaign: "launch_2026",
    });
  });

  it("clears attribution when the account is deleted", async () => {
    const dir = await tempDir();
    const store = new LocalStore(dir);
    const user = await store.upsertUser({ email: "delete-ads@example.com" });
    await store.recordAcquisition(user.id, { source: "reddit" });

    const result = await store.deleteAccount(user.id);
    expect(result.deleted).toBe(true);
    expect((await store.getUserById(user.id))?.acquisition).toBeNull();
  });
});
