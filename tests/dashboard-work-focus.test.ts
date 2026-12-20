import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DashboardWorkFocus } from "@/components/dashboard-work-focus";
import { runFocusLink, runFocusView } from "@/components/dashboard-run-focus";
import type { RunEntry } from "@/lib/agent/run";

const date = "2026-12-20T12:00:00Z";
const make = (id: string, changes: Partial<RunEntry> = {}): RunEntry => ({
  id, goal: id, scope: "demo", kind: "general", size: "quick", started_at: date, skills: [], ...changes,
});
const closed = (id: string, outcome: RunEntry["outcome"]) => make(id, { finished_at: date, outcome });

describe("dashboard work focus", () => {
  it("filters the full saved history before paginating", () => {
    const runs = Array.from({ length: 9 }, (_, i) => closed(`done-${i}`, "done"));
    runs.push(make("open"), closed("partial", "partial"), closed("failed", "failed"), closed("dropped", "abandoned"));
    expect(runFocusView(runs, undefined, undefined).rows.map(({ id }) => id)).toEqual(["open", "partial"]);
    expect(runFocusView(runs, "done", "2")).toMatchObject({
      page: 2, pages: 2, offset: 6, count: 9, counts: { unfinished: 2, done: 9 },
    });
  });

  it("handles invalid, duplicate or obsolete query values", () => {
    const runs = [make("open"), closed("done", "done")];
    expect(runFocusView(runs, ["done", "unfinished"], "999")).toMatchObject({ filter: "unfinished", page: 1 });
    expect(runFocusView(runs, "done", ["1", "2"])).toMatchObject({ filter: "done", page: 1 });
    expect(runFocusLink("done", 2)).toBe("/dashboard?work=done&workPage=2#work-focus");
  });

  it("shows reported next steps without calling an unverified run active or rendering HTML", () => {
    const html = renderToStaticMarkup(createElement(DashboardWorkFocus, { runs: [
      make("open"),
      make("partial", { finished_at: date, outcome: "partial", remaining: ["<script>Finish review</script>"] }),
      closed("do-not-show-in-focus", "done"),
    ] }));
    expect(html).toContain("No finish recorded");
    expect(html).toContain("Partly done");
    expect(html).toContain("&lt;script&gt;Finish review&lt;/script&gt;");
    expect(html).not.toContain("<script>Finish review");
    expect(html).not.toContain("do-not-show-in-focus");
  });
});
