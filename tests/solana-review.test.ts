import { expect, it } from "vitest";
import { SolanaReview, explainSolana } from "../src/lib/agent/solana-review";

const now = new Date("2026-01-02T00:00:00Z");
const tx = { type: "transaction", network: "devnet", finality: "confirmed", result: "no_error", slot: "998", fee_lamports: "5000" };
const review = (input: unknown) => explainSolana(SolanaReview.parse(input), now);

it("keeps fees separate from the supplied amount, without floating point rounding", () => {
  expect(review({ ...tx, amount_lamports: "18446744073709551615" })).toMatchObject({
    status: expect.stringContaining("succeeded"), slot: "998", network: "devnet", finality: "confirmed",
    fee: { lamports: "5000", sol: "0.000005000" },
    reported_amount: { sol: "18446744073.709551615" },
  });
});

it("distinguishes a failed finalized execution from missing data or a pending result", () => {
  expect(review({ ...tx, finality: "finalized", result: "error" })).toMatchObject({
    explorer_steps: expect.arrayContaining([expect.stringContaining("separately from finality")]),
    status: expect.stringContaining("failed"), fee: { sol: "0.000005000" }, reported_amount: null,
  });
  expect(review({ ...tx, result: "missing" })).toMatchObject({ status: expect.stringContaining("unavailable"), fee: null, slot: null, finality: "unknown" });
  expect(review({ ...tx, result: "unknown", fee_lamports: "0" })).toMatchObject({ status: expect.stringContaining("unavailable"), fee: { sol: "0.000000000" } });
  expect(review({ ...tx, finality: "processed" })).toMatchObject({ status: expect.stringContaining("not established") });
});

it("requires explicit network and finality and rejects arbitrary fields and malformed amounts", () => {
  for (const patch of [{ network: undefined }, { finality: undefined }, { raw: "fixture" }, { fee_lamports: "-1" }, { amount_lamports: "18446744073709551616" }]) {
    expect(SolanaReview.safeParse({ ...tx, ...patch }).success).toBe(false);
  }
});

it("keeps missing token evidence unknown and warns on stale or future snapshots", () => {
  const token = { type: "token", network: "unknown" };
  expect(review(token)).toMatchObject({ liquidity_note: "Unknown", mint_authority: "unknown", freeze_authority: "unknown" });
  expect(review({ ...token, liquidity_at: "2026-01-01T00:00:00Z" })).toMatchObject({ liquidity_note: expect.stringContaining("Stale") });
  expect(review({ ...token, liquidity_at: "2026-01-03T00:00:00Z" })).toMatchObject({ liquidity_note: expect.stringContaining("Future") });
});
