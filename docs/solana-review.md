# Read a public Solana snapshot

Call MCP `start` with a generic request and a separate `solana` object. Use this
mode for one snapshot only. It replaces the free-text task with a generic label
in run history. Normal Tact metering and run recording apply. Use a generic
finish summary.

For structured Solana runs, finish requires the matching start in the
authenticated account’s history. If unavailable, it refuses to recover the run
from the token alone. On every outcome the server records the outcome and
fixed summary `Solana snapshot review` alongside ordinary run metadata.
It discards caller text before response checks, evidence credit, partial
items, metrics, skill creation and lesson learning. These finishes return
`verified: false`. Repeating a finish does not count it twice.

This is a run-specific storage guard. It cannot remove data from client chat
history, transport logs, other tools, ordinary runs or records created before
this guard. Inputs still traverse the connection and must pass validation.
Do not include private keys, recovery phrases, account
identifiers, raw logs, signed payloads or wallet history anywhere in the call.

```json
{
  "request": "Explain a transaction",
  "solana": {
    "type": "transaction",
    "network": "devnet",
    "finality": "finalized",
    "result": "error",
    "slot": "12345",
    "fee_lamports": "5000"
  }
}
```

This example reports a failed execution with a fee of 0.000005000 SOL.
Finalized describes commitment, not execution success. If a failed transaction
includes an amount, the result labels it intended_amount and leaves
reported_amount null. The fee remains separate. Copy the observed
status from [getSignatureStatuses](https://solana.com/docs/rpc/http/getsignaturestatuses).
Use unknown when it is unavailable. A requested commitment alone does not
prove finality. For [getTransaction](https://solana.com/docs/rpc/http/gettransaction)
use missing for a null result, unknown for absent metadata, error for a
non-null execution error, and no_error only for an explicit null error.
A provider or transport error does not prove a failed execution.

Supply unsigned decimal strings for slot, fee_lamports and optional
amount_lamports. The amount is a separate reported native SOL amount, never
a token quantity or inferred transfer. Missing fields stay null. Include
observed_at as a UTC timestamp when known. See the official
[lamport definition](https://solana.com/docs/references/terminology) and
[fees](https://solana.com/docs/core/fees).

```json
{
  "request": "Review token evidence",
  "solana": {
    "type": "token",
    "network": "mainnet-beta",
    "mint_authority": "present",
    "freeze_authority": "unknown",
    "observed_at": "2026-01-02T00:00:00Z",
    "liquidity_at": "2026-01-01T00:00:00Z"
  }
}
```

Review the exact mint locally. For each [authority](https://solana.com/docs/tokens/basics/set-authority)
use present, revoked or unknown. Cite the liquidity source, venue, pool,
units, value and timestamp in the local analysis. Only the timestamp goes
into this checklist. The 24-hour warning is a Tact review heuristic. Even a
recent timestamp cannot validate a quote or establish token safety.

The client supplies the facts. This workflow performs no RPC lookup, identity
resolution, wallet operation, asset recommendation or independent validation.
