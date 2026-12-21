# Saved skill concurrency review

**Hold deployment until all legacy writers can be drained.** The direct PostgreSQL adapter now uses the same account key and JSON array with one nullable UUID revision. Existing arrays have a null revision. A first write creates a new token without copying the data elsewhere. A competing insert or a mismatched revision or body rejects the write. The service rereads and recomputes at most four times for independent additions, counters and account cleanup. An explicit edit or deletion gets one attempt. Retries do not repeat tool calls.

## Reproduce on a disposable database

From the locked checkout with dependencies installed, run `bash scripts/verify-skill-race.sh` on Linux with Docker. The script uses a pinned PostgreSQL 17 image, a temporary socket directory and a memory-backed data directory with networking disabled. It does not use the application's database URL. The database test skips during ordinary unit runs. Also run `npm run db:verify` for the schema contract.

The test synchronizes two independent backend sessions after reading the same snapshot. On the previous implementation both saves reported success but only one new skill remained. The test covers fresh and existing arrays, tenant separation, a stale revision with unchanged content, server tool save and readback, migration replay and a transactional schema rollback check. The contention test invokes the shared save service directly to avoid serializing both calls in the same MCP process.

The mixed-version test intentionally demonstrates a hazard. An older server can still upsert its old copy after a successful conditional write. The document falls from five entries to four. Matching the old body protects only writes by upgraded servers. A green test confirms this hazard is understood.

## Deployment gate and rollback

1. Verify the direct PostgreSQL driver, migration privileges, backup recovery and a way to quiesce every saved-skill writer. Include in-flight finish, save, forget and account cleanup calls. Do not use a rolling update with unrestricted old writers.
2. Apply the additive migration before starting upgraded processes. With writes paused, retire older processes and verify the schema contract and isolated rehearsal. Resume writes only after all writers use the same protocol.
3. For rollback, pause and drain writers again. Revert the application as a unit and leave the nullable column in place. Legacy reads still use the original array. Check the old revision's schema health contract before rollback. If the old strict verifier rejects the added column, use a compatible contract or revert the additive schema under database-owner review before resuming. Do not drop documents or replay stale snapshots.

This change covers direct PostgreSQL saved skills only. Supabase REST and local storage still use their existing writes. Account deletion concurrent with fresh writes needs separate fencing. Run history still replaces a cached array. Checkpoints still write the item and its index separately. Studio already checks the project version on updates.
