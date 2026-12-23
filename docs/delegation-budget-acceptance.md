# Follow-up acceptance test for a shared delegation budget

No cross-worker reservation is implemented here. Before dispatch, use one
atomic transaction keyed by account, approved source, task generation and
canonical job. Reserve reads, bytes, rows, time and estimated tokens against
the same parent ceiling. Join equivalent in-flight jobs without dispatching
again. A retry must use the original receipt until reconciliation.

Run two independent workers behind a barrier against the same durable store.

1. Race identical jobs for the last unit. Expect one dispatch, one join and
   one debit. Race distinct jobs next. Exactly one may proceed.
2. Exhaust one scope and prove another remains isolated. Reject a changed
   scope or stale private evidence pointer before reading. Store no raw data.
3. Record measured usage separately from estimates and unknowns. Release
   confirmed unused capacity once, including repeated callbacks. A timeout
   with unknown spend must hold capacity pending reconciliation.
4. Start a newer generation before the old worker returns. Charge any actual
   old spend once without closing the new assignment. Recheck authority,
   source revision and freshness on resume. Test cancellation and crashes.

Require race results and audit of authorized boundaries before rollout.
