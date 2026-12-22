import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import BenchmarkPage from "../src/app/benchmark/page";
import { ARMS, BENCHMARK, totals } from "../src/lib/benchmark";

vi.mock("next/navigation", () => ({ usePathname: () => "/benchmark", useRouter: () => ({ push() {}, refresh() {} }) }));

describe("the published benchmark", () => {
  it("holds every run: 20 tasks, three ways, two settings, two rounds", () => {
    const keys = BENCHMARK.runs.map((run) => [run.setting, run.round, run.arm, run.task].join("|"));
    expect(new Set(keys).size).toBe(240);
    for (const setting of ["branches", "one-line"] as const) for (const arm of ARMS) expect(totals(setting, arm.id).tasks).toBe(40);
  });

  it("counts a repeat only for a mistake that was corrected the first time", () => {
    for (const run of BENCHMARK.runs.filter((entry) => entry.repeated !== undefined)) {
      const first = BENCHMARK.runs.find((entry) => entry.half === "first" && entry.fact === run.fact && entry.arm === run.arm && entry.setting === run.setting && entry.round === run.round);
      expect(first?.corrected).toBe(true);
      expect(run.half).toBe("second");
    }
  });

  it("says where Tact lost as plainly as where it won", () => {
    const text = renderToStaticMarkup(createElement(BenchmarkPage)).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    const [none, memory, tact] = ARMS.map((arm) => totals("all", arm.id));
    expect(text).toContain(`Tact repeated ${tact.repeats} of ${tact.chances} corrected mistakes. It also cost ${Math.round((tact.costUsd / none.costUsd - 1) * 100)}% more.`);
    expect(text).toContain(`Its own auto memory repeated ${memory.repeats} of ${memory.chances}`);
    expect(memory.costUsd / tact.costUsd).toBeCloseTo(0.5, 1);
    expect(tact.seconds).toBeGreaterThan(memory.seconds);
  });
});
