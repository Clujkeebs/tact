import { z } from "zod";

// Public facts only. Do not accept RPC dumps, signatures, addresses or free text.
const network = z.enum(["mainnet-beta", "devnet", "testnet", "unknown"]);
const timestamp = z.iso.datetime();
const integer = z.string().regex(/^(0|[1-9][0-9]{0,19})$/)
  .refine(value => value.length < 20 || value <= "18446744073709551615", "Expected a u64 decimal string");
const authority = z.enum(["present", "revoked", "unknown"]).default("unknown");

export const SolanaReview = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("transaction"),
    network,
    finality: z.enum(["processed", "confirmed", "finalized", "unknown"]),
    result: z.enum(["missing", "error", "no_error", "unknown"])
      .describe("missing for null RPC result, error for non-null err, no_error for explicit err=null, unknown for absent metadata"),
    slot: integer.optional(),
    observed_at: timestamp.optional(),
    fee_lamports: integer.optional(),
    amount_lamports: integer.optional().describe("Separately reported native SOL amount only. Never infer from fees or balance differences."),
  }),
  z.strictObject({
    type: z.literal("token"),
    network,
    mint_authority: authority,
    freeze_authority: authority,
    observed_at: timestamp.optional(),
    liquidity_at: timestamp.optional().describe("Timestamp of a sourced liquidity snapshot. Omit if unavailable."),
  }),
]).describe("Optional read-only Solana review from sanitized public fields. Use a generic request. Never send keys, seed phrases, addresses or raw RPC data.");

function money(lamports?: string) {
  if (lamports === undefined) return null;
  const digits = lamports.padStart(10, "0");
  return { lamports, sol: digits.slice(0, -9) + "." + digits.slice(-9) };
}

export function explainSolana(input: z.output<typeof SolanaReview>, now: Date) {
  const common = {
    network: input.network,
    observed_at: input.observed_at ?? null,
    basis: "User-supplied snapshot only. No network lookup or independent verification.",
  };
  if (input.type === "token") {
    const age = input.liquidity_at ? now.getTime() - Date.parse(input.liquidity_at) : null;
    return {
      ...common,
      mint_authority: input.mint_authority,
      freeze_authority: input.freeze_authority,
      liquidity_at: input.liquidity_at ?? null,
      liquidity_note: age === null ? "Unknown" : age < 0 ? "Future timestamp. Check the clock."
        : age >= 86_400_000 ? "Stale by the 24-hour review rule. Refresh the source." : "Dated snapshot only. Recheck before relying on it.",
      checklist: [
        "Match the exact public mint address on the named network locally. A ticker is insufficient.",
        "Record the source and timestamp for mint and freeze authorities. Unknown does not mean revoked.",
        "Cite the pool, venue, pair, liquidity amount, units, source and time. Do not substitute volume or market cap.",
        "List missing or conflicting evidence. No safety score or trading recommendation.",
      ],
    };
  }
  const missing = input.result === "missing";
  const failed = input.result === "error";
  const settled = input.finality === "confirmed" || input.finality === "finalized";
  const status = missing ? "Transaction unavailable at the requested commitment. This does not establish failure."
    : failed ? "Execution failed. The intended transfer did not settle. A fee may still have been charged."
    : input.result === "unknown" ? "Execution outcome unavailable. Finality alone does not establish success."
    : settled ? "Execution succeeded at the reported commitment. Recipient delivery was not independently checked."
    : "No execution error reported. Confirmation is not established.";
  return {
    ...common, status,
    explorer_steps: [
      "In your own explorer, match the network and slot. A missing result can mean the wrong network or commitment.",
      "Read execution status separately from finality. Finalized means the record is settled, even if execution failed.",
      "Compare the fee with the intended amount separately. Check the actual balance changes before claiming receipt.",
    ],
    finality: missing ? "unknown" : input.finality,
    slot: missing ? null : input.slot ?? null,
    fee: missing ? null : money(input.fee_lamports),
    reported_amount: missing || failed ? null : money(input.amount_lamports),
    ...(failed ? { intended_amount: money(input.amount_lamports) } : {}),
    note: "Null means unavailable. The reported amount is separate from the fee and does not prove a transfer.",
  };
}
