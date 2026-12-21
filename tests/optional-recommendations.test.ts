import { describe, expect, it } from "vitest";
import { creativeReferences, optionalRecommendations } from "../src/lib/agent/optional-recommendations";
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
    for (const item of catalog.filter(i => !i.lane)) {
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

describe("scoped creative catalog", () => {
  it.each([
    ["web", ["GSAP", "Lenis", "Playwright MCP"]],
    ["games", ["three.js", "Rapier", "Tone.js"]],
    ["3d", ["Blender MCP", "TRELLIS", "Hunyuan3D-2"]],
    ["video", ["HyperFrames", "Remotion", "FFmpeg"]],
    ["design", ["OpenCV", "SAM 2", "CadQuery"]],
    ["ui-motion", ["Motion", "Anime.js", "LottieFiles Motion Design Skill"]],
    ["explainer", ["HyperFrames", "Manim Community", "Motion Canvas"]],
    ["spatial", ["three.js", "Spark", "TRELLIS.2"]],
    ["development", ["Context7", "Chrome DevTools MCP", "Superpowers"]],
    ["authoring", ["Anthropic Frontend Design", "PhotoCraft", "WordCraft"]],
    ["audio", ["WhisperX", "pyannote.audio", "Silero VAD"]],
  ] as const)("returns three pinned references for %s", (lane, names) => {
    const result = creativeReferences({ lane, audio_consent: true }, 25);
    expect(result.references.map(r => r.name)).toEqual(names);
    expect(result).toMatchObject({ status: "references_only", installed: "unknown", live_tested: false, execution_authorized: false });
    expect(result.bytes).toBe(Buffer.byteLength(JSON.stringify(result.references)) - 2);
    for (const item of result.references) {
      expect(item.revision).toMatch(/^[a-f0-9]{40}$/);
      expect(item.readme).toContain(item.revision);
      expect(item.licenseUrl).toBe(item.name === "GSAP" ? "https://gsap.com/standard-license/" : item.upstream + "/blob/" + item.revision + "/" + item.licensePath);
      expect(item.modelCard === undefined || /\/tree\/[a-f0-9]{40}$/.test(item.modelCard)).toBe(true);
      for (const field of [item.reason, item.inputs, item.verify, item.requires, item.unknowns, item.license, item.version]) expect(field).toBeTruthy();
      expect(creativeReferences({ lane, task: item.tasks[0], audio_consent: true }).references).toEqual([item]);
      expect(optionalRecommendations(item.tasks[0])).toEqual([]);
    }
  });
  it("holds restricted and ambiguous entries for review", () => {
    expect(catalog.filter(i => i.usage === "discovery-only").map(i => i.name)).toEqual([
      "GSAP", "Blender MCP", "TRELLIS", "Hunyuan3D-2", "Remotion", "FFmpeg", "WhisperX", "pyannote.audio",
      "Chrome DevTools MCP", "PhotoCraft", "WordCraft", "TRELLIS.2",
    ]);
    expect(new Set(catalog.map(i => i.upstream)).size).toBe(catalog.length);
    expect(catalog.filter(i => i.lane)).toHaveLength(31);
  });
  it("does not round up the response budget or mix lanes", () => {
    const first = creativeReferences({ lane: "games" }, 1);
    expect(first.references).toHaveLength(1);
    expect(creativeReferences({ lane: "games", max_bytes: first.bytes - 1 })).toMatchObject({ references: [], bytes: 0, status: "budget_stop" });
    expect(creativeReferences({ lane: "games", max_bytes: first.bytes })).toMatchObject({ references: first.references, status: "budget_stop" });
    expect(creativeReferences({ lane: "games", task: "transcript" }).references).toEqual([]);
    expect(creativeReferences({ lane: "audio", audio_consent: false }).references).toEqual([]);
  });
});

it("keeps sensitive tools gated and pins component and alternative licenses", () => {
  const [docs, browser, process] = creativeReferences({ lane: "development" }).references;
  expect(docs.unknowns).toContain("private");
  expect(browser.requires).toContain("isolated");
  expect(browser.unknowns).toMatch(/exposes.*CrUX/);
  expect(process.requires).toContain("Codex");
  const [frontend, photo, word] = creativeReferences({ lane: "authoring" }).references;
  expect(frontend.licenseUrl).toContain("/skills/frontend-design/LICENSE.txt");
  expect(frontend.component).toBe(frontend.upstream + "/tree/" + frontend.revision + "/skills/frontend-design");
  for (const editor of [photo, word]) {
    expect(editor.requires).toMatch(/copies only.*read and write roots/);
    expect(editor.unknowns).toContain("alpha");
    expect(editor.alternativeLicenseUrl).toBe(editor.upstream + "/blob/" + editor.revision + "/LICENSE-APACHE");
  }
  expect(word.verify).toContain("pagination");
});
