import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { verifyAccessCode } from "../src/lib/auth/access";
import {
  SESSION_COOKIE,
  createSessionValue,
  verifySessionValue,
} from "../src/lib/auth/session";
import { safeNextPath } from "../src/lib/auth/next-path";
import { authMode } from "../src/lib/env";
import { displayKey, generateApiKey, hashApiKey, looksLikeApiKey } from "../src/lib/keys";

beforeEach(() => {
  process.env.AUTH_SECRET = "unit-test-secret-0123456789abcdef";
  delete process.env.TACT_ACCESS_CODE;
});

afterEach(() => {
  delete process.env.TACT_ACCESS_CODE;
});

describe("session cookies", () => {
  it("round-trips a signed payload", () => {
    const value = createSessionValue("user-123", "unit-test-secret-0123456789abcdef");
    expect(SESSION_COOKIE).toBe("tact_session");
    const payload = verifySessionValue(value, "unit-test-secret-0123456789abcdef");
    expect(payload?.uid).toBe("user-123");
  });

  it("rejects tampering and expiry", () => {
    const secret = "unit-test-secret-0123456789abcdef";
    const value = createSessionValue("user-123", secret);
    const [body] = value.split(".");
    const forged = Buffer.from(JSON.stringify({ uid: "attacker", exp: Date.now() + 1000, v: 1 })).toString("base64url");
    expect(verifySessionValue(`${forged}.${value.split(".")[1]}`, secret)).toBeNull();
    expect(verifySessionValue(`${body}.deadbeef`, secret)).toBeNull();

    const expired = createSessionValue("user-123", secret, Date.now() - 10_000, 1);
    expect(verifySessionValue(expired, secret)).toBeNull();
    expect(verifySessionValue(undefined, secret)).toBeNull();
  });
});

describe("post-login redirects", () => {
  it("accepts same-site paths and rejects protocol-relative and absolute URLs", () => {
    expect(safeNextPath("/dashboard")).toBe("/dashboard");
    expect(safeNextPath("/pricing?plan=pro")).toBe("/pricing?plan=pro");
    expect(safeNextPath("//evil.com")).toBe("/dashboard");
    expect(safeNextPath("/\\evil.com")).toBe("/dashboard");
    expect(safeNextPath("https://evil.com")).toBe("/dashboard");
    expect(safeNextPath("dashboard")).toBe("/dashboard");
    expect(safeNextPath("/dash\u0000board")).toBe("/dashboard");
    expect(safeNextPath(undefined)).toBe("/dashboard");
    expect(safeNextPath(["/pricing"])).toBe("/dashboard");
  });
});

describe("private preview access", () => {
  it("uses a high-entropy shared code and compares it exactly", () => {
    process.env.TACT_ACCESS_CODE = "a-private-preview-code-0123456789";

    expect(authMode()).toBe("access");
    expect(verifyAccessCode("a-private-preview-code-0123456789")).toBe(true);
    expect(verifyAccessCode("  a-private-preview-code-0123456789  ")).toBe(true);
    expect(verifyAccessCode("a-private-preview-code-0123456788")).toBe(false);
    expect(verifyAccessCode("")).toBe(false);
  });

  it("does not enable access mode for a short code", () => {
    process.env.TACT_ACCESS_CODE = "short-code";

    expect(verifyAccessCode("short-code")).toBe(false);
    expect(authMode()).not.toBe("access");
  });
});

describe("api keys", () => {
  it("generates a hashed key and never leaks the plaintext in the hash", () => {
    const generated = generateApiKey("pepper-value-123");
    expect(looksLikeApiKey(generated.plain)).toBe(true);
    expect(generated.plain.startsWith("tct_live_")).toBe(true);
    expect(generated.hash).toHaveLength(64);
    expect(generated.hash).not.toContain(generated.plain);
    expect(hashApiKey(generated.plain, "pepper-value-123")).toBe(generated.hash);
    expect(hashApiKey(generated.plain, "different-pepper")).not.toBe(generated.hash);
    expect(generated.prefix).toBe(generated.plain.slice(0, 13));
    expect(displayKey({ key_prefix: generated.prefix, last_four: generated.lastFour })).toContain("••••");
  });

  it("rejects strings that are not keys", () => {
    expect(looksLikeApiKey("sk_live_123")).toBe(false);
    expect(looksLikeApiKey("tct_live_short")).toBe(false);
  });
});
