import { Client, Pool } from "pg";
import { isWorkersRuntime } from "../runtime";
import type { SqlExecutor } from "../store/postgres";

/**
 * One `pg` pool per server instance. Serverless instances are many and short
 * lived, so each keeps few connections and lets idle ones go quickly; Neon's
 * pooled endpoint (`DATABASE_URL`) multiplexes them.
 *
 * Workers cannot reuse a socket opened by another request, so there each query
 * uses its own short-lived client instead of a shared pool.
 */
const globalForPg = globalThis as unknown as { __tactPg?: { url: string; pool: Pool } };

export function pgExecutor(url: string): SqlExecutor {
  if (isWorkersRuntime) {
    return {
      async query(text, params) {
        const client = new Client({ connectionString: url, connectionTimeoutMillis: 5_000 });
        await client.connect();
        try {
          return await client.query(text, params as unknown[] | undefined);
        } finally {
          await client.end().catch(() => undefined);
        }
      },
    } as SqlExecutor;
  }
  if (globalForPg.__tactPg?.url !== url) {
    const pool = new Pool({
      connectionString: url,
      max: 3,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 5_000,
    });
    // An idle client dropped by the server must not crash the process; the next
    // query checks out a fresh connection.
    pool.on("error", (error) => console.error("[tact] postgres pool error", error.message));
    globalForPg.__tactPg = { url, pool };
  }
  const pool = globalForPg.__tactPg!.pool;
  return { query: (text, params) => pool.query(text, params as unknown[] | undefined) } as SqlExecutor;
}
