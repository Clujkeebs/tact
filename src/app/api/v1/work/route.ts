import { listCheckpoints } from "@/lib/agent/context";
import { checkInFor, tidyBoard } from "@/lib/agent/checkin";
import type { RunEntry } from "@/lib/agent/run";
import { authenticateApiRequest, errorResponse, json, preflight } from "@/lib/api/http";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function label(value: string) {
  return value.replace(/tct_live_[A-Za-z0-9_-]+/g, "[redacted]").replace(/\s+/g, " ").trim().slice(0, 180);
}

export async function GET(request: Request) {
  try {
    const store = getStore();
    const auth = await authenticateApiRequest(request, store);
    if (!auth.ok) return auth.response;

    // Use the run log's account-specific key, but read it strictly: unlike the
    // dashboard fallback, a store failure must not look like an empty work list.
    const userId = auth.user.id;
    const [entry, saved] = await Promise.all([
      store.cacheGet(`runs:v1:${userId}`),
      listCheckpoints(store, userId),
    ]);
    if (entry && !Array.isArray(entry.output)) {
      throw new Error("Invalid retained Tact run history");
    }
    const runs = (entry?.output ?? []) as RunEntry[];
    const now = new Date();
    // tidyBoard returns a projection; this path does not persist any closures.
    const { priorities } = checkInFor(tidyBoard(runs, now), saved, [], now);
    return json({
      ok: true,
      basis: "retained_history",
      checked_at: now.toISOString(),
      work: priorities.map(({ rank, what, state, project, since }) => ({
        rank,
        title: label(what),
        state,
        project: project ? label(project) : null,
        since,
      })),
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function OPTIONS() {
  return preflight();
}
