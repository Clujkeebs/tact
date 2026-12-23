# Saved skill writer cutover (on hold)

**Do not roll this application out alongside legacy writers.** The database can reject stale overwrites. It cannot reconstruct intent from an old whole-array upsert. A legacy save would fail, finish could lose its counter update and the legacy account deletion route catches cleanup errors and continues. The same risk applies to deploying the new application against a prepared database before activation. Health alone checks column and function presence, not write readiness.

## Protocol

Direct PostgreSQL retains each account's original cache key, array and expiry. Migration 0015 adds a nullable UUID. Migration 0016 installs a trigger in preparation mode. Apply both as a schema-only preparation while the original app is still serving. Preparation allows original unversioned writes and blocks premature versioned writes. The original race remains possible between two old servers until the drain. Replaying preparation preserves an active trigger.

Activation is a separate operator transaction outside migration discovery. It requires PostgreSQL 14+ and a verified direct PostgreSQL deployment. It rejects legacy inserts, upserts and body updates on saved skill keys, even for untouched accounts. Reading still increments hits. Other cache namespaces keep working. Upgraded writes require a matching account key, body and revision and rotate the UUID. The trigger alone cannot validate arbitrary SQL that supplies its own new UUID. Only the reviewed conditional writer may issue versioned updates.

Independent additions, counters and cleanup recompute pure changes up to four attempts. Explicit edits and deletions get one attempt. A conflict does not rerun the tool. This protocol does not cover REST or local stores, administrative deletes, or simultaneous account deletion and recreation of state by another session.

## Rehearsal

Run `bash scripts/verify-skill-race.sh` with locked dependencies and Linux Docker. Two distinct backend PIDs use synthetic data in a pinned disposable PostgreSQL 17 image, a private socket and memory-backed storage with networking off. The normal unit suite skips this test. Run `npm run db:verify` separately.

The baseline lost one of two accepted saves. The rehearsal forces both service reads onto one snapshot and separately exercises MCP save and readback. It checks legacy data preservation, migration replay, lock timeout, aborted activation, fresh inserts, tenant isolation, same-body revision conflicts, and legacy writes after activation. The rollback simulation uses the original cache upsert against the retained active fence. A stale write previously reduced five entries to four. Now it raises 40001 and all five survive. A legacy clear also fails, which blocks a rolling release.

## Required maintenance window (not executed)

1. Verify engine, privileges, point-in-time recovery and restore rehearsal, and stage a tested CAS-compatible rollback build. Validate both migration records and the prepared trigger definition on public.cache. Verify that all app instances and jobs use this same database. No automatic release from this draft.
2. Block new saves, edits, forget, finish/counter writes and account deletion **before** any side effects, including on old replicas, workers, queues and retries. Drain in-flight requests through their final write and retire all old writers. A database idle check alone misses clients between read and write. If selective gating is unavailable, this needs a separately approved full service maintenance window.
3. With ingress still closed, run scripts/activate-saved-skill-fence.sql once. Verify the enabled active trigger and deploy only the conditional writer. A two-second lock timeout bounds lock waiting only. On failure roll back the transaction, check trigger state and keep admission closed until the matching build is ready. Verify health and deployment identity and run the isolated two-session rehearsal before reopening.
4. Write downtime spans admission closure, drain, switch, rollout and validation. There is no measured duration or zero-downtime guarantee. Before activation, the original build can resume on prepared schema with the previous concurrency risk. After activation keep the guard and data in place. Drain again before switching to a tested compatible build. If only the old build is available, keep affected operations closed until a forward repair. Never disable protection to permit legacy retries. Check failed cleanup and uncertain saves individually before resuming. Do not replay stale arrays or restore over newer commits.
