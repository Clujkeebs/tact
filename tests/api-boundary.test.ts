import { afterEach, describe, expect, it } from "vitest";
import { POST as loginRoute } from "../src/app/api/auth/login/route";
import { maxJsonBodyBytes, readJson } from "../src/lib/api/http";

const ORIGINAL_ACCESS_CODE = process.env.TACT_ACCESS_CODE;

afterEach(() => {
  if (ORIGINAL_ACCESS_CODE === undefined) delete process.env.TACT_ACCESS_CODE;
  else process.env.TACT_ACCESS_CODE = ORIGINAL_ACCESS_CODE;
});

function loginRequest(raw: string): Request {
  return new Request("http://localhost:3001/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: raw,
  });
}

function jsonRequest(url: string, body: string): Request {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
}

describe("JSON body limits", () => {
  it("gives verify_fix room for two snapshots while other tools stay at 1.1MB", async () => {
    expect(maxJsonBodyBytes("verify_fix")).toBe(4_000_000);
    expect(maxJsonBodyBytes("audit_page")).toBe(1_100_000);

    const body = JSON.stringify({ before_html: "x".repeat(1_400_000), after_html: "y".repeat(100) });
    const accepted = jsonRequest("http://localhost:3001/api/v1/verify_fix", body);
    await expect(readJson(accepted, maxJsonBodyBytes("verify_fix"))).resolves.toBeTruthy();

    const rejected = jsonRequest("http://localhost:3001/api/v1/audit_page", body);
    await expect(readJson(rejected, maxJsonBodyBytes("audit_page"))).rejects.toMatchObject({
      status: 400,
      code: "invalid_input",
      message: "Request body too large (max 1074KB).",
    });
  });
});

describe("POST /api/auth/login", () => {
  it.each(["null", "[]", "42"])(
    "rejects non-object JSON (%s) with 400 instead of an internal error",
    async (raw) => {
      const response = await loginRoute(loginRequest(raw));
      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toMatchObject({
        ok: false,
        error: {
          code: "invalid_input",
          message: "Request body must be a JSON object.",
        },
      });
    },
  );

  it("asks for the shared access code before creating a preview account", async () => {
    process.env.TACT_ACCESS_CODE = "a-private-preview-code-0123456789";
    process.env.AUTH_SECRET = "unit-test-secret-0123456789abcdef";

    const response = await loginRoute(loginRequest(JSON.stringify({ email: "preview@example.com" })));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      ok: true,
      mode: "access",
      step: "code",
    });
  });

  it("rejects a wrong access code without setting a session", async () => {
    process.env.TACT_ACCESS_CODE = "a-private-preview-code-0123456789";
    process.env.AUTH_SECRET = "unit-test-secret-0123456789abcdef";

    const response = await loginRoute(
      loginRequest(JSON.stringify({ email: "preview@example.com", code: "not-the-code" })),
    );

    expect(response.status).toBe(400);
    expect(response.headers.get("set-cookie")).toBeNull();
    await expect(response.json()).resolves.toMatchObject({
      ok: false,
      error: { code: "invalid_code" },
    });
  });
});
