import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";

/**
 * The model call behind optimize_copy, with the client's one network method
 * replaced. Nothing here reaches the API: `create` is a mock, and the base URL
 * points at a closed local port in case that ever stops being true.
 */

interface CreateBody {
  model: string;
  max_tokens: number;
  system: string;
  messages: { role: string; content: string }[];
}

const sdk = vi.hoisted(() => ({
  create: vi.fn<(body: CreateBody, options: { signal: AbortSignal }) => Promise<unknown>>(),
  constructed: [] as unknown[],
}));

vi.mock("@anthropic-ai/sdk", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@anthropic-ai/sdk")>();
  // The real client with `messages.create` swapped out: option handling and the
  // error classes stay real, so the code under test meets what it meets in production.
  class MockedClient extends actual.default {
    constructor(options: ConstructorParameters<typeof actual.default>[0]) {
      super(options);
      sdk.constructed.push(options);
      this.messages.create = sdk.create as never;
    }
  }
  return { ...actual, default: MockedClient, Anthropic: MockedClient };
});

import Anthropic from "@anthropic-ai/sdk";
import { generateCopyWithLlm, type LlmCopyRequest } from "../src/lib/tools/llm";
import { FORMULA_CACHE_SECONDS, optimizeCopy } from "../src/lib/tools/optimize-copy";

const KEY = "sk-test-not-a-real-key";
const BASE_URL = "http://127.0.0.1:9";
const DEFAULT_MODEL = "claude-sonnet-5-5";
const FAILED_NOTE = "The copy model did not return usable variants for this call, so these are formula-built variants.";

const REQUEST: LlmCopyRequest = {
  kind: "headline",
  product: "Ledgerline, bookkeeping for freelancers",
  audience: "freelance designers",
  benefit: "invoices that chase themselves",
  count: 3,
  frameworks: ["PAS", "Specificity", "Benefit-led"],
};

function variant(text: string, framework = "PAS") {
  return { text, framework, rationale: "Names the cost of the problem before the fix.", best_for: ["saas"] };
}

const THREE = [
  variant("Stop chasing invoices by hand"),
  variant("Get paid 9 days sooner", "Specificity"),
  variant("Bookkeeping that sends its own reminders", "Benefit-led"),
];

function reply(text: string, overrides: Record<string, unknown> = {}) {
  return {
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: DEFAULT_MODEL,
    content: [{ type: "text", text }],
    stop_reason: "end_turn",
    stop_sequence: null,
    usage: { input_tokens: 412, output_tokens: 187 },
    ...overrides,
  };
}

function apiError(status: number, type: string, message: string) {
  return Anthropic.APIError.generate(status, { type: "error", error: { type, message } }, undefined, {
    "request-id": "req_test",
  });
}

let errorLog: MockInstance<typeof console.error>;

beforeEach(() => {
  vi.stubEnv("ANTHROPIC_API_KEY", KEY);
  vi.stubEnv("ANTHROPIC_BASE_URL", BASE_URL);
  vi.stubEnv("ANTHROPIC_MODEL", "");
  sdk.create.mockReset();
  sdk.constructed.length = 0;
  errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("the request", () => {
  it("sends only fields every current model accepts, with no sampling parameters", async () => {
    sdk.create.mockResolvedValue(reply(JSON.stringify({ variants: THREE })));
    await generateCopyWithLlm(REQUEST);

    expect(sdk.create).toHaveBeenCalledTimes(1);
    const [body, options] = sdk.create.mock.calls[0];

    // The whole shape, so a field added later has to be added here on purpose.
    expect(Object.keys(body).sort()).toEqual(["max_tokens", "messages", "model", "system"]);
    // Non-default sampling values are a 400 on current models. This is the bug the test guards.
    for (const removed of ["temperature", "top_p", "top_k"]) expect(body).not.toHaveProperty(removed);

    expect(body.model).toBe(DEFAULT_MODEL);
    // Room for the thinking that precedes the JSON, not only the JSON.
    expect(body.max_tokens).toBe(16_000);
    expect(body.system).toContain("Return only JSON");

    // One user turn and nothing after it: a trailing assistant turn is a 400 as well.
    expect(body.messages).toHaveLength(1);
    expect(body.messages[0].role).toBe("user");
    expect(body.messages[0].content).toContain('"product": "Ledgerline, bookkeeping for freelancers"');
    expect(body.messages[0].content).toContain('"allowed_frameworks"');
    expect(body.messages[0].content).toContain("Write exactly 3 headline variants.");

    expect(options.signal).toBeInstanceOf(AbortSignal);
    expect(options.signal.aborted).toBe(false);
  });

  it("builds the client from the environment with one retry and a 25 second attempt", async () => {
    sdk.create.mockResolvedValue(reply(JSON.stringify({ variants: THREE })));
    await generateCopyWithLlm(REQUEST);

    expect(sdk.constructed).toEqual([{ apiKey: KEY, baseURL: BASE_URL, timeout: 25_000, maxRetries: 1 }]);
  });

  it("uses ANTHROPIC_MODEL when it is set", async () => {
    vi.stubEnv("ANTHROPIC_MODEL", "claude-opus-5-5");
    sdk.create.mockResolvedValue(reply(JSON.stringify({ variants: THREE })));
    const outcome = await generateCopyWithLlm(REQUEST);

    expect(sdk.create.mock.calls[0][0].model).toBe("claude-opus-5-5");
    expect(outcome).toMatchObject({ status: "ok", result: { model: "claude-opus-5-5" } });
  });
});

describe("a usable reply", () => {
  it("returns the variants, the model and the token counts, and logs nothing", async () => {
    sdk.create.mockResolvedValue(reply(JSON.stringify({ variants: THREE })));

    await expect(generateCopyWithLlm(REQUEST)).resolves.toEqual({
      status: "ok",
      result: { variants: THREE, model: DEFAULT_MODEL, tokensIn: 412, tokensOut: 187 },
    });
    expect(errorLog).not.toHaveBeenCalled();
  });

  it("reads text blocks by type, past a thinking block, and accepts fenced JSON", async () => {
    sdk.create.mockResolvedValue(
      reply("", {
        content: [
          { type: "thinking", thinking: "", signature: "sig" },
          { type: "text", text: `\`\`\`json\n${JSON.stringify({ variants: THREE })}\n\`\`\`` },
        ],
      }),
    );

    await expect(generateCopyWithLlm(REQUEST)).resolves.toMatchObject({ status: "ok", result: { variants: THREE } });
  });

  it("keeps no more variants than were asked for", async () => {
    const five = [...THREE, variant("Close the books in an afternoon"), variant("Invoices that follow up for you")];
    sdk.create.mockResolvedValue(reply(JSON.stringify({ variants: five })));

    await expect(generateCopyWithLlm(REQUEST)).resolves.toMatchObject({ status: "ok", result: { variants: THREE } });
  });

  it("is still used when the reply reached the cap with its JSON complete", async () => {
    sdk.create.mockResolvedValue(reply(JSON.stringify({ variants: THREE }), { stop_reason: "max_tokens" }));

    await expect(generateCopyWithLlm(REQUEST)).resolves.toMatchObject({ status: "ok" });
  });
});

describe("a failed call", () => {
  it("logs the 400 a rejected parameter causes, with what to do about it", async () => {
    sdk.create.mockRejectedValue(
      apiError(400, "invalid_request_error", "temperature: non-default values are not supported for this model"),
    );

    await expect(generateCopyWithLlm(REQUEST)).resolves.toEqual({ status: "failed", reason: "rejected" });

    expect(errorLog).toHaveBeenCalledTimes(1);
    const [message, fields] = errorLog.mock.calls[0];
    expect(message).toBe("[tact] optimize_copy model call failed; serving formula variants");
    expect(fields).toMatchObject({ reason: "rejected", status: 400, request_id: "req_test", model: DEFAULT_MODEL });
    expect(fields.detail).toContain("temperature");
    expect(fields.fix).toContain("every call fails");
  });

  it.each([
    [401, "authentication_error", "unauthorized"],
    [403, "permission_error", "unauthorized"],
    [404, "not_found_error", "model_not_found"],
    [429, "rate_limit_error", "rate_limited"],
    [500, "api_error", "api_error"],
    [529, "overloaded_error", "api_error"],
  ])("names a %i %s as %s", async (status, type, reason) => {
    sdk.create.mockRejectedValue(apiError(status, type, "x"));

    await expect(generateCopyWithLlm(REQUEST)).resolves.toEqual({ status: "failed", reason });
    expect(errorLog).toHaveBeenCalledTimes(1);
    expect(errorLog.mock.calls[0][1]).toMatchObject({ reason, status });
  });

  it("names a request that never got a response", async () => {
    sdk.create.mockRejectedValue(new Anthropic.APIConnectionError({ cause: new Error("ECONNRESET") }));

    await expect(generateCopyWithLlm(REQUEST)).resolves.toEqual({ status: "failed", reason: "connection" });
    expect(errorLog).toHaveBeenCalledTimes(1);
  });

  it("names an error that is not the client's own", async () => {
    sdk.create.mockRejectedValue(new TypeError("boom"));

    await expect(generateCopyWithLlm(REQUEST)).resolves.toEqual({ status: "failed", reason: "unexpected" });
    expect(errorLog.mock.calls[0][1]).toMatchObject({ reason: "unexpected", detail: "boom" });
  });

  it("does not read the content of a refusal", async () => {
    // A refusal is a 200. Partial content can look complete, and must not be used.
    sdk.create.mockResolvedValue(reply(JSON.stringify({ variants: THREE }), { stop_reason: "refusal" }));

    await expect(generateCopyWithLlm(REQUEST)).resolves.toEqual({ status: "failed", reason: "refusal" });
    expect(errorLog).toHaveBeenCalledTimes(1);
  });

  it("names a reply cut off at the token cap", async () => {
    const cut = JSON.stringify({ variants: THREE }).slice(0, 80);
    sdk.create.mockResolvedValue(reply(cut, { stop_reason: "max_tokens" }));

    await expect(generateCopyWithLlm(REQUEST)).resolves.toEqual({ status: "failed", reason: "truncated" });
    expect(errorLog).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["prose", "Here are three headlines you could try."],
    ["JSON of another shape", JSON.stringify({ headlines: ["Stop chasing invoices by hand"] })],
    ["an empty list", JSON.stringify({ variants: [] })],
  ])("names a reply that is %s", async (_label, text) => {
    sdk.create.mockResolvedValue(reply(text));

    await expect(generateCopyWithLlm(REQUEST)).resolves.toEqual({ status: "failed", reason: "unparseable" });
    expect(errorLog).toHaveBeenCalledTimes(1);
  });

  it("gives up at 25 seconds in total and aborts the request", async () => {
    vi.useFakeTimers();
    // A call that never settles on its own: a hung connection, or a client waiting out a retry-after.
    sdk.create.mockReturnValue(new Promise(() => undefined));

    let outcome: unknown = "pending";
    void generateCopyWithLlm(REQUEST).then((value) => {
      outcome = value;
    });

    await vi.advanceTimersByTimeAsync(24_999);
    expect(outcome).toBe("pending");

    await vi.advanceTimersByTimeAsync(1);
    expect(outcome).toEqual({ status: "failed", reason: "timeout" });
    expect(sdk.create.mock.calls[0][1].signal.aborted).toBe(true);
    expect(errorLog).toHaveBeenCalledTimes(1);
    expect(errorLog.mock.calls[0][1]).toMatchObject({ reason: "timeout" });
  });

  it("leaves no timer behind when the reply arrives in time", async () => {
    vi.useFakeTimers();
    sdk.create.mockResolvedValue(reply(JSON.stringify({ variants: THREE })));

    await generateCopyWithLlm(REQUEST);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("without a key", () => {
  it("makes no call and logs nothing", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");

    await expect(generateCopyWithLlm(REQUEST)).resolves.toEqual({ status: "not_configured" });
    expect(sdk.constructed).toHaveLength(0);
    expect(sdk.create).not.toHaveBeenCalled();
    expect(errorLog).not.toHaveBeenCalled();
  });
});

describe("optimize_copy on top of the call", () => {
  const input = {
    kind: "headline" as const,
    product: "Ledgerline, bookkeeping for freelancers",
    audience: "freelance designers",
    benefit: "invoices that chase themselves",
    problem: "late payments",
    count: 3,
  };

  it("leads with the model's variants and reports the model and tokens", async () => {
    sdk.create.mockResolvedValue(reply(JSON.stringify({ variants: THREE })));
    const { output, tokensIn, tokensOut, model } = await optimizeCopy(input);

    expect(output.variants.map((entry) => entry.text)).toEqual(THREE.map((entry) => entry.text));
    expect(output.variants[0]).toEqual({ ...THREE[0], length_words: 5 });
    expect(output.model).toBe(DEFAULT_MODEL);
    expect({ tokensIn, tokensOut, model }).toEqual({ tokensIn: 412, tokensOut: 187, model: DEFAULT_MODEL });
    expect(output.recommendation).toEqual({
      index: 0,
      why: '"Stop chasing invoices by hand" leads with the pas structure and matches the requested headline length.',
    });
    expect(output.notes.join(" ")).not.toContain("formula-built");
  });

  it("keeps a model-written result for the tool's full cache lifetime and a formula result for ten minutes", async () => {
    sdk.create.mockResolvedValue(reply(JSON.stringify({ variants: THREE })));
    expect((await optimizeCopy(input)).cacheTtlSeconds).toBeUndefined();

    sdk.create.mockRejectedValue(apiError(400, "invalid_request_error", "temperature: not supported"));
    expect((await optimizeCopy(input)).cacheTtlSeconds).toBe(FORMULA_CACHE_SECONDS);
    expect(FORMULA_CACHE_SECONDS).toBe(600);

    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect((await optimizeCopy(input)).cacheTtlSeconds).toBe(FORMULA_CACHE_SECONDS);
    expect((await optimizeCopy(input, { allowLlm: false })).cacheTtlSeconds).toBe(FORMULA_CACHE_SECONDS);
  });

  it("serves formula variants and says the model failed, not that it is missing", async () => {
    sdk.create.mockRejectedValue(apiError(400, "invalid_request_error", "temperature: not supported"));
    const { output, tokensIn, tokensOut, model } = await optimizeCopy(input);

    expect(output.variants.length).toBeGreaterThan(0);
    expect(output.model).toBeNull();
    expect({ tokensIn, tokensOut, model }).toEqual({ tokensIn: 0, tokensOut: 0, model: null });
    expect(output.notes[0]).toBe(FAILED_NOTE);
    expect(output.notes.join(" ")).not.toContain("not configured");
    expect(errorLog).toHaveBeenCalledTimes(1);
  });

  it("keeps the configuration note when there is no key", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    const { output } = await optimizeCopy(input);

    expect(output.model).toBeNull();
    expect(output.notes[0]).toContain("not configured on this deployment");
    expect(sdk.create).not.toHaveBeenCalled();
    expect(errorLog).not.toHaveBeenCalled();
  });
});
