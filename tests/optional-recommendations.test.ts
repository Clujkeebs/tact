import { describe, expect, it } from "vitest";
import { optionalRecommendations } from "../src/lib/agent/optional-recommendations";
import catalog from "../src/data/optional-recommendations.json";

describe("optional links", () => {
  it("matches a named task without broad defaults", () => {
    expect(optionalRecommendations("accessibility").map(x => x.name)).toEqual(["axe-core"]);
    expect(optionalRecommendations("mobile-layout").map(x => x.name)).toEqual(["Playwright"]);
    expect(optionalRecommendations("install")).toEqual([]);
  });
  it("keeps the first three distinct relevant links in caller order", () => {
    const tasks = ["chart", "mobile-layout", "browser-flow", "diagram", "accessibility", "data-cleanup"];
    expect(optionalRecommendations(tasks).map(x => x.name)).toEqual(["Vega-Lite", "Playwright", "Mermaid"]);
    expect(optionalRecommendations(["document-conversion", "data-cleanup"]).map(x => x.name)).toEqual(["Pandoc", "OpenRefine"]);
    expect(optionalRecommendations(["motion", "other"])).toEqual([]);
  });
  it("requires a reviewed license, revision and boundaries", () => {
    for (const item of catalog) {
      expect(item.upstream).toMatch(/^https:\/\/github\.com\/[\w-]+\/[\w-]+$/);
      expect(item.revision).toMatch(/^[a-f0-9]{40}$/);
      expect(item.usage).toBe("recommend-link");
      expect(["Apache-2.0", "MPL-2.0", "MIT", "BSD-3-Clause", "GPL-2.0-or-later"]).toContain(item.license);
      expect(item.unknowns.length).toBeGreaterThan(10);
      expect(Number.isFinite(Date.parse(item.verifiedOn))).toBe(true);
      expect(optionalRecommendations(item.tasks[0]).some(r => r.licenseUrl === item.upstream + "/blob/" + item.revision + "/" + item.licensePath)).toBe(true);
    }
  });
});
