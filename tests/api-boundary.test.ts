import { describe, expect, it } from "vitest";
import { POST as loginRoute } from "../src/app/api/auth/login/route";

function loginRequest(raw: string): Request {
  return new Request("http://localhost:3001/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: raw,
  });
}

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
});
