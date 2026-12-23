import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { clearCheckpoints, loadCheckpoint, saveCheckpoint } from "../src/lib/agent/context";
import { clearReferrals } from "../src/lib/referrals";
import { LocalStore } from "../src/lib/store/local";

/** Refuses an empty value, as a hosted database does: its cache column is `jsonb not null`. */
class StrictStore extends LocalStore {
  override async cacheSet(input: Parameters<LocalStore["cacheSet"]>[0]) {
    if (input.output === null) throw new Error('null value in column "output" violates not-null constraint');
    return super.cacheSet(input);
  }
}

const strict = () => new StrictStore(mkdtempSync(path.join(tmpdir(), "tact-clear-")));
const checkpoint = { name: "job", goal: "Ship the page", done: ["wrote it"], next: ["check it"] };

describe("clearing saved data on a database that refuses empty values", () => {
  it("clears every checkpoint of a deleted account", async () => {
    const store = strict();
    await saveCheckpoint(store, "user-1", checkpoint as never);
    expect(await clearCheckpoints(store, "user-1")).toBe(1);
    expect(await loadCheckpoint(store, "user-1", { name: "job" } as never)).toMatchObject({ found: false });
  });

  it("clears the invite records of a deleted account", async () => {
    await expect(clearReferrals(strict(), "user-1")).resolves.toBeUndefined();
  });
});
