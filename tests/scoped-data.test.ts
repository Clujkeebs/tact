import { expect, it, vi } from "vitest";
import { reviewPage } from "../src/lib/agent/scoped-data";

const scope = { tenant: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", task: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb" };
const columns = Object.entries({ tenant_id: "uuid", task_id: "uuid", seq: "integer", state: "text" })
  .map(([column_name, data_type]) => ({ column_name, data_type }));

it("checks scope and schema before any data query", async () => {
  const query = vi.fn().mockResolvedValue([]);
  expect((await reviewPage({ query }, { ...scope, task: "*" })).status).toBe("paused");
  expect(query).not.toHaveBeenCalled();
  expect((await reviewPage({ query }, scope)).status).toBe("paused");
  expect(query).toHaveBeenCalledOnce();
  expect(query.mock.calls[0][0]).toContain("information_schema.columns");
});

it("reads one bounded keyset page and returns only counts and an offset", async () => {
  const query = vi.fn().mockResolvedValueOnce(columns).mockResolvedValueOnce(
    Array.from({ length: 10 }, (_, i) => ({ seq: i + 21, state: "open", extra: "synthetic-marker" })));
  const result = await reviewPage({ query }, scope, 20);
  expect(query.mock.calls[1]).toEqual([expect.stringContaining("tenant_id = $1 and task_id = $2 and seq > $3 order by seq limit 10"),
    [scope.tenant, scope.task, 20], expect.any(AbortSignal)]);
  expect(result).toMatchObject({ status: "approval_required", counts: { open: 10 }, nextOffset: 30, receipt: { calls: 2, rows: 14 } });
  expect(JSON.stringify(result)).not.toContain("synthetic-marker");
});
