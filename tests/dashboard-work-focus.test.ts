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
    expect(runFocusView(runs, undefined, undefined).rows.map(({ id }) => id)).toEqual(["open", "partial", "failed"]);
    expect(runFocusView(runs, "done", "2")).toMatchObject({
      page: 2, pages: 2, offset: 6, count: 9, counts: { unfinished: 3, done: 9 },
    });
  });

  it("shows a failed attempt to review but does not revive failures superseded by a later run", () => {
    const old = "2026-12-19T12:00:00Z";
    const runs = [
      closed("still-failed", "failed"),
      make("later-done", { goal: "Fix build", finished_at: date, outcome: "done" }),
      make("old-failed", { goal: "  FIX   build ", started_at: old, finished_at: old, outcome: "failed" }),
      make("other-project-failed", { goal: "Fix build", scope: "another", started_at: old, finished_at: old, outcome: "failed" }),
      closed("abandoned", "abandoned"),
    ];
    expect(runFocusView(runs, "unfinished", undefined).rows.map(({ id }) => id)).toEqual(["still-failed", "other-project-failed"]);
    expect(runFocusView(runs, "done", undefined).rows.map(({ id }) => id)).toEqual(["later-done"]);
    const html = renderToStaticMarkup(createElement(DashboardWorkFocus, { runs }));
    expect(html).toContain("Failed attempt · review or retry");
    expect(html).not.toContain("No finish recorded");
  });

  it("drops superseded instructions without hiding newer work or another project", () => {
    const old = "2026-12-19T12:00:00Z";
    const runs = [
      make("sent", { goal: "Send notice", finished_at: date, outcome: "done" }),
      make("waiting", {
        goal: "Check delivery", finished_at: date, outcome: "partial",
        remaining: ["Wait for provider receipt"],
      }),
      make("draft", {
        goal: " SEND   notice ", started_at: old, finished_at: old, outcome: "partial",
        remaining: ["Send the notice now"],
      }),
      make("open", { goal: "Send notice", started_at: old }),
      make("enabled", {
        goal: "Check delivery", started_at: old, finished_at: old, outcome: "done",
        evidence_reported: true, summary: "Action enabled",
      }),
      make("other", { goal: "Send notice", scope: "another", started_at: old }),
    ];
    const view = runFocusView(runs, "unfinished", undefined);
    expect(view.rows.map(({ id }) => id)).toEqual(["waiting", "other"]);
    expect(view.counts).toEqual({ unfinished: 2, done: 2 });
    const html = renderToStaticMarkup(createElement(DashboardWorkFocus, { runs }));
    expect(html).toContain("Wait for provider receipt");
    expect(html).not.toContain("Send the notice now");
    expect(runFocusView(runs, "done", undefined).rows.map(({ id }) => id)).toEqual(["sent", "enabled"]);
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

it("separates reported outcomes from accepted evidence without copying client text into receipts", () => {
  const render = (row: RunEntry) => renderToStaticMarkup(createElement(DashboardWorkFocus, {
    runs: [row], filter: row.outcome === "done" ? "done" : "unfinished",
  }));
  const done = { ...closed("example", "done"), original: "raw-request", summary: "opaque-payload", client: "private-alias" };
  const unchecked = render(done);
  expect(unchecked).toContain("No qualifying proof on record");
  const accepted = render({ ...done, evidence_reported: true });
  expect(accepted).toContain("Client report accepted");
  expect(accepted).toContain("Confirm external results");
  for (const text of ["raw-request", "opaque-payload", "private-alias"]) expect(accepted).not.toContain(text);
  expect(render({ ...done, evidence_reported: true, finished_at: "invalid" })).toContain("Execution unknown");
  expect(render(make("open", { outcome: "failed" }))).not.toContain("Failed attempt");
  expect(render(closed("failed", "failed"))).toContain("Review the failed check");
  expect(render(closed("partial", "partial"))).toContain("Confirm what remains");
});
