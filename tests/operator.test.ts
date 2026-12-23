import { activationCounts } from "../src/lib/activation-counts";
import { expect, it, vi } from "vitest";
import { accountQuery, signupSnapshot } from "../src/lib/operator";
import { channelReport } from "../src/lib/channels";
import type { Store } from "../src/lib/store/types";

it("uses rolling UTC boundaries and distinguishes zero from an unavailable source", async () => {
  const countRegistrations = vi.fn().mockResolvedValueOnce(0).mockRejectedValueOnce(new Error("offline"));
  const snapshot = await signupSnapshot({ countRegistrations }, new Date("2026-03-09T00:30:00-07:00"));
  expect(snapshot.windows).toEqual([{ days: 7, count: 0 }, { days: 30, count: null }]);
  expect(countRegistrations.mock.calls).toEqual([
    ["2026-03-02T07:30:00.000Z", snapshot.until], ["2026-02-07T07:30:00.000Z", snapshot.until],
  ]);
  expect(accountQuery("-1", "unknown")).toEqual({ offset: 0 });
  expect(accountQuery("9", "active")).toEqual({ offset: 200, status: "active" });
});

it("does not report a missing channel counter as zero", async () => {
  const cacheGet = vi.fn().mockResolvedValueOnce({ output: { channels: ["direct"] } }).mockResolvedValue(null);
  await expect(channelReport({ cacheGet } as unknown as Store)).rejects.toThrow("Incomplete channel");
});

it("fails closed before reading receipts and keeps missing reports distinct from zero", async () => {
  const actor = "operator@example.test";
  vi.stubEnv("ADMIN_EMAILS", actor);
  try {
    const input = { actor, tools: ["pick_fonts"], until: "2026-01-01T00:00:00Z" };
    const read = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce([]);
    const store = { activationCounts: read };
    expect(await activationCounts(store, { ...input, actor: "ordinary@example.test" })).toBeNull();
    expect(read).not.toHaveBeenCalled();
    expect(await activationCounts({}, input)).toBeNull();
    expect(await activationCounts(store, input)).toBeNull();
    expect(await activationCounts(store, input)).toBeNull();
  } finally {
    vi.unstubAllEnvs();
  }
});
