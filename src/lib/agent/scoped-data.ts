// Adapter contract for an explicitly approved projection, never a connection
// to the application's store. The host binds the tenant and authorized task
// and must enforce read-only transactions, row security and statement timeout.
type ReadOnly = {
  query: (statement: string, params: readonly unknown[], signal: AbortSignal) => Promise<readonly Record<string, unknown>[]>;
};
const schema = "select column_name, data_type from information_schema.columns where table_schema = $1 and table_name = $2 and column_name in ('tenant_id','task_id','seq','state') limit 4";
const page = `select seq, case when state in ('open','closed') then state else 'unknown' end as state
  from public.tact_review_items where tenant_id = $1 and task_id = $2 and seq > $3 order by seq limit 10`;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

export async function reviewPage(db: ReadOnly, scope: { tenant: string; task: string }, after = 0) {
  const signal = AbortSignal.timeout(3000);
  let calls = 0, rows = 0, bytes = 0;
  const receipt = () => ({ calls, rows, bytes, actual_tokens: null });
  const pause = () => ({ status: "paused", receipt: receipt(), next: "Stop and recheck the approved projection and scope." });
  async function read(statement: string, params: readonly unknown[], maxRows: number) {
    // Reserve for all rows before dispatch, including fixed-size schema metadata.
    if (signal.aborted || calls >= 2 || rows + maxRows > 14 || bytes + maxRows * 128 > 2048) throw Error();
    calls++;
    const result = await db.query(statement, params, signal);
    if (signal.aborted || result.length > maxRows) throw Error();
    rows += result.length;
    bytes += Buffer.byteLength(JSON.stringify(result));
    if (bytes > 2048) throw Error();
    return result;
  }
  try {
    if (!uuid.test(scope.tenant) || !uuid.test(scope.task) || !Number.isSafeInteger(after) || after < 0) return pause();
    const columns = await read(schema, ["public", "tact_review_items"], 4);
    const types = new Map(columns.map(c => [c.column_name, c.data_type]));
    if (types.get("seq") !== "integer" || types.get("state") !== "text" ||
        types.get("tenant_id") !== "uuid" || types.get("task_id") !== "uuid") return pause();
    const items = await read(page, [scope.tenant, scope.task, after], 10);
    const counts = { open: 0, closed: 0, unknown: 0 };
    let cursor = after;
    for (const { seq, state } of items) {
      if (typeof seq !== "number" || !Number.isSafeInteger(seq) || seq <= cursor) return pause();
      cursor = seq;
      counts[state === "open" || state === "closed" ? state : "unknown"]++;
    }
    return { status: items.length === 10 ? "approval_required" : "ok", counts,
      nextOffset: items.length === 10 ? cursor : null, receipt: receipt() };
  } catch {
    return pause();
  }
}
