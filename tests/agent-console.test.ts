import { describe, expect, it } from "vitest";
import { LAYOUT_PATTERNS, PAGE_TYPE_LABELS } from "../src/data/layout-patterns";
import { getSkill } from "../src/lib/agent/skills";
import { designPage } from "../src/lib/tools/design-page";
import { getLayoutPatterns, routeByBrief } from "../src/lib/tools/layout-patterns";
import { pickColors } from "../src/lib/tools/pick-colors";
import { pickFonts } from "../src/lib/tools/pick-fonts";
import { DesignPageInput, DesignPageOutput } from "../src/lib/tools/schemas-design";

/** The brief that, in real use, came back as a KPI dashboard. */
const WINGMAN = {
  brief:
    "Wingman: a personal AI agent console. The owner speaks or types a command; the agent works on his 18 live products in the background, shows live progress, asks for approval only on money or public posts.",
  page_type: "dashboard",
  vibe: "special, premium, calm, alive, voice-first, iPad-native, confident",
  scheme: "dark" as const,
};

const SECTION_ORDER = ["Command surface", "Live work", "Approvals", "Results", "Products", "Settings sheet"];

const design = (overrides: Record<string, unknown> = {}) =>
  designPage(DesignPageInput.parse({ ...WINGMAN, ...overrides }));

describe("agent_console layout pattern", () => {
  const pattern = LAYOUT_PATTERNS.find((entry) => entry.page_type === "agent_console")!;

  it("is curated with the console sections in order and no dashboard furniture", () => {
    expect(pattern).toBeDefined();
    expect(pattern.id).toBe("agent-console");
    expect(PAGE_TYPE_LABELS.agent_console).toMatch(/agent console/i);
    expect(pattern.sections.map((section) => section.name)).toEqual(SECTION_ORDER);
    expect(pattern.sections.map((section) => section.order)).toEqual([1, 2, 3, 4, 5, 6]);
    for (const section of pattern.sections) {
      expect(section.copy_notes.length, section.name).toBeGreaterThan(20);
      expect(section.conversion_tip.length, section.name).toBeGreaterThan(20);
      expect(section.components.length, section.name).toBeGreaterThan(2);
    }
    const names = pattern.sections.map((section) => section.name).join(" ");
    expect(names).not.toMatch(/sidebar|kpi|chart|table|top bar/i);
    expect(pattern.markup).not.toMatch(/sidebar|<nav/i);
  });

  it("puts the owner's rules in the checklist", () => {
    const checklist = pattern.checklist.join(" | ");
    expect(checklist).toContain("No KPI cards or charts unless the owner asked");
    expect(checklist).toContain("No suggestion chips");
    expect(checklist).toContain("Empty states are one short line");
    expect(checklist).toContain("Nothing on screen the owner did not ask for");
    expect(checklist).toMatch(/Approve \/ Not now/);
  });

  it("keeps the mode decision with the agent and settings out of the navigation", () => {
    const live = pattern.sections.find((section) => section.name === "Live work")!;
    expect(live.conversion_tip).toMatch(/never show a mode toggle/i);
    const settings = pattern.sections.find((section) => section.name === "Settings sheet")!;
    expect(settings.conversion_tip).toMatch(/no settings page/i);
  });

  it("is a page skill an agent can start from", () => {
    const skill = getSkill("page.agent-console");
    expect(skill?.steps.join(" ")).toContain(SECTION_ORDER.join(" → "));
  });
});

describe("agent_console resolution", () => {
  it("resolves the exact type and every plain-language alias", () => {
    for (const raw of ["agent_console", "agent-console"]) {
      const output = getLayoutPatterns({ page_type: raw, include_markup: false });
      expect(output.resolution, raw).toMatchObject({ resolved: "agent_console", confidence: "exact" });
    }
    for (const raw of [
      "agent",
      "assistant",
      "copilot",
      "command center",
      "command centre",
      "agent dashboard",
      "agent console",
      "voice assistant",
      "AI assistant",
      "AI agent",
      "console",
    ]) {
      const output = getLayoutPatterns({ page_type: raw, include_markup: false });
      expect(output.resolution, raw).toMatchObject({ resolved: "agent_console", confidence: "alias" });
      expect(output.pattern.id, raw).toBe("agent-console");
    }
  });

  it("leaves existing page types and aliases where they were", () => {
    const cases: [string, string][] = [
      ["dashboard", "dashboard"],
      ["app", "dashboard"],
      ["admin", "dashboard"],
      ["ai", "ai_landing"],
      ["ai_landing", "ai_landing"],
      ["landing page", "saas_landing"],
    ];
    for (const [raw, resolved] of cases) {
      expect(getLayoutPatterns({ page_type: raw, include_markup: false }).resolution.resolved, raw).toBe(resolved);
    }
  });

  it("routes a dashboard request to the console when the brief describes an agent", () => {
    expect(routeByBrief("dashboard", WINGMAN.brief)).toBe("agent_console");
    expect(routeByBrief("app", WINGMAN.brief)).toBe("agent_console");
    expect(routeByBrief("quantum basket weaving", WINGMAN.brief)).toBe("agent_console");
    expect(routeByBrief("dashboard", "A copilot for support leads that drafts replies")).toBe("agent_console");
    expect(routeByBrief("dashboard", "Voice-first command center for my shop")).toBe("agent_console");
    expect(routeByBrief("dashboard", "My personal AI assistant, which runs errands")).toBe("agent_console");
  });

  it("never overrides an exact non-dashboard type or an analytics brief", () => {
    expect(routeByBrief("ai_landing", WINGMAN.brief)).toBeNull();
    expect(routeByBrief("saas_landing", WINGMAN.brief)).toBeNull();
    expect(routeByBrief("pricing", WINGMAN.brief)).toBeNull();
    expect(routeByBrief("dashboard", "Usage analytics for an AI assistant: metrics, revenue and charts")).toBeNull();
    expect(routeByBrief("dashboard", "Tact, an API that gives coding agents design taste")).toBeNull();
    expect(routeByBrief("dashboard", "Support dashboard where agents triage tickets")).toBeNull();
    expect(routeByBrief("dashboard", "API keys and billing for a developer platform")).toBeNull();
  });
});

describe("design_page for an agent console", () => {
  it("returns the console, not the dashboard shell, for the Wingman brief", () => {
    const output = DesignPageOutput.parse(design());
    expect(output.brief.resolved_page_type).toBe("agent_console");
    expect(output.layout).toMatchObject({
      pattern_id: "agent-console",
      page_type: "agent_console",
      requested_page_type: "dashboard",
      confidence: "brief",
    });
    expect(output.sections.map((section) => section.name)).toEqual(SECTION_ORDER);
    expect(JSON.stringify(output.sections)).not.toMatch(/KPI|sparkline|line\/area chart/i);
    expect(output.notes.join(" ")).toContain('page type "dashboard" was routed to agent_console');
    expect(output.notes.join(" ")).not.toContain("does not reorder");
    expect(output.checklist).toContain("No KPI cards or charts unless the owner asked for one");
    expect(output.next.join(" ")).not.toContain("hero headline");
    expect(design()).toEqual(design());
  });

  it("pins the command surface and keeps products and settings out of the work column", () => {
    const output = design();
    expect(output.page.layout).toBe("console");
    expect(output.page.grid).toContain("lg:grid-cols-[minmax(0,1fr)_20rem]");
    const byName = Object.fromEntries(output.sections.map((section) => [section.name, section]));

    const command = byName["Command surface"]!;
    expect(command.region).toBe("footer");
    expect(command.placement).toContain("sticky");
    expect(command.placement).toContain("order-last");
    expect(command.placement).toContain("lg:col-span-2");
    expect(command.classes.form).not.toBeNull();
    expect(command.classes.cta).toContain("size-16");
    expect(command.classes.cta).toContain("bg-[var(--color-accent)]");

    for (const name of ["Live work", "Approvals", "Results"]) {
      expect(byName[name], name).toMatchObject({ region: "main", placement: "lg:col-start-1" });
    }
    expect(byName["Live work"]!.layout).toMatch(/no mode toggle/i);
    expect(byName["Approvals"]!.classes.cta).not.toBeNull();
    expect(byName["Approvals"]!.layout).toMatch(/not rendered when nothing waits/i);
    expect(byName["Products"]!.region).toBe("aside");
    expect(byName["Products"]!.placement).toContain("lg:col-start-2");
    expect(byName["Settings sheet"]!.placement).toContain("fixed");
    expect(output.sections.every((section) => section.imagery === null)).toBe(true);
  });

  it("defines every CSS variable the console classes use", () => {
    for (const scheme of ["dark", "light"] as const) {
      const output = design({ scheme });
      const defined = new Set([...output.tokens.css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((match) => match[1]!));
      const used = new Set(
        [...JSON.stringify(output.sections).matchAll(/var\((--[a-z0-9-]+)\)/g)].map((match) => match[1]!),
      );
      const placements = output.sections.map((section) => section.placement ?? "").join(" ");
      for (const match of placements.matchAll(/var\((--[a-z0-9-]+)\)/g)) used.add(match[1]!);
      expect([...used].filter((name) => !defined.has(name)), scheme).toEqual([]);
      expect(output.tokens.contrast.aa_text, scheme).toBe(true);
    }
  });

  it("does not fall back to the generic palette and type for voice-first, alive vibes", () => {
    const dark = design();
    const light = design({ scheme: "light" });
    for (const output of [dark, light]) {
      expect(output.tokens.palette.name).toBe("Pilot Light");
      expect(output.tokens.palette.name).not.toMatch(/Deep Space|Rose Quartz|Monochrome Press/);
      expect(output.tokens.typography.heading.family).not.toBe("Sora");
      expect(output.tokens.typography.body.family).toBe("Atkinson Hyperlegible Next");
    }
    expect(dark.tokens.colors.accent).not.toBe("#A5B4FC");
    expect(dark.notes.join(" ")).toContain('ranked for "agent tools"');
  });

  it("ranks for the industry the caller passes instead of the console default", () => {
    const output = design({ industry: "fintech" });
    expect(output.brief.industry).toBe("fintech");
    expect(output.notes.join(" ")).not.toContain('ranked for "agent tools"');
    expect(output.layout.page_type).toBe("agent_console");
  });

  it("keeps the dashboard shell for a real analytics dashboard", () => {
    const output = design({
      brief: "Usage analytics for an AI assistant: metrics, revenue and charts by team",
      vibe: "technical, clean, calm",
    });
    expect(output.layout.pattern_id).toBe("dashboard-shell");
    expect(output.layout.confidence).toBe("exact");
    expect(output.page.layout).toBe("dashboard");
  });
});

describe("agent vibe words in pick_colors and pick_fonts", () => {
  it("rank the agent palette and pair for alive, voice-first briefs", () => {
    const colors = pickColors({ mood: "alive, voice-first, agentic", scheme: "dark", count: 1 });
    expect(colors.palettes[0]!.name).toBe("Pilot Light");
    const fonts = pickFonts({ vibe: "alive, voice-first, agentic", use_case: "mobile", count: 1 });
    expect(fonts.pairs[0]!.heading.family).toBe("Instrument Sans");
  });

  it("do not pull the agent palette into briefs that never mention an agent or voice", () => {
    for (const mood of ["calm, premium", "premium, confident", "technical, editorial, confident", "warm, minimal"]) {
      const colors = pickColors({ mood, scheme: "both", count: 3 });
      expect(colors.palettes.map((palette) => palette.name), mood).not.toContain("Pilot Light");
      const fonts = pickFonts({ vibe: mood, count: 3 });
      expect(fonts.pairs.map((pair) => pair.id), mood).not.toContain("instrument-sans-atkinson-next");
    }
  });
});
