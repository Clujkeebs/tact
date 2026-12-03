import { describe, expect, it } from "vitest";
import { readJsonObject } from "../src/lib/api/http";

function request(raw: string): Request {
  return new Request("http://localhost:3001/api/test", { method: "POST", body: raw });
}

describe("readJsonObject", () => {
  it("returns a parsed object", async () => {
    await expect(readJsonObject(request('{"granted":true}'))).resolves.toEqual({ granted: true });
  });

  it("treats an empty body as an empty object", async () => {
    await expect(readJsonObject(request(""))).resolves.toEqual({});
  });

  it.each(["null", "[]", "42", '"text"', "true"])(
    "rejects non-object JSON (%s) as a 400, not an internal error",
    async (raw) => {
      await expect(readJsonObject(request(raw))).rejects.toMatchObject({
        status: 400,
        code: "invalid_input",
      });
    },
  );

  it("rejects malformed JSON as a 400", async () => {
    await expect(readJsonObject(request("{"))).rejects.toMatchObject({ status: 400 });
  });
});
