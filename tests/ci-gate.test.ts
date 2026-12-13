import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM script without type declarations
import { runGate } from "../action/gate.mjs";

function fakeFetch(grade: string, overall: number, ok = true) {
  return async () =>
    new Response(
      JSON.stringify(
        ok
          ? {
              ok: true,
              data: {
                grade,
                scores: { overall, conversion: overall, design: overall },
                priorities: [{ title: "No primary CTA", fix: "Add one outcome-led CTA." }],
              },
            }
          : { ok: false, error: { message: "Invalid API key" } },
      ),
      { status: ok ? 200 : 401, headers: { "content-type": "application/json" } },
    );
}

const base = { url: "https://example.com", apiKey: "tct_test", baseUrl: "https://tact.example" };

describe("Tact CI design gate", () => {
  it("passes when the grade meets the threshold", async () => {
    const result = await runGate({ ...base, minGrade: "B", fetchImpl: fakeFetch("A", 93) });
    expect(result).toEqual({ passed: true, grade: "A", score: 93 });
  });

  it("fails below the threshold", async () => {
    const result = await runGate({ ...base, minGrade: "b", fetchImpl: fakeFetch("C", 74) });
    expect(result.passed).toBe(false);
  });

  it("surfaces API errors and bad inputs", async () => {
    await expect(runGate({ ...base, minGrade: "B", fetchImpl: fakeFetch("A", 90, false) })).rejects.toThrow(
      "Invalid API key",
    );
    await expect(runGate({ ...base, minGrade: "Z", fetchImpl: fakeFetch("A", 90) })).rejects.toThrow("min-grade");
    await expect(runGate({ ...base, url: "", minGrade: "B", fetchImpl: fakeFetch("A", 90) })).rejects.toThrow("url");
  });
});
