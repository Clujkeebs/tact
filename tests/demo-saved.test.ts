import { readFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import audit from "@/data/demo-audit.generated.json";
import saved from "@/data/demo-tools.generated.json";
import { AuditRegrade } from "../src/components/audit-regrade";
import { CreativesResult, headlineChange, LogoResult, type CreativesData, type LogoData } from "../src/components/demo-results";
import { LiveDemo } from "../src/components/live-demo";
import { responseSample } from "../src/components/seo-landing";
import {
  BRIEF_DEMO_TOOLS,
  DEMO_BODY_LIMIT,
  DEMO_BUSINESS,
  DEMO_CREATIVE_FORMATS,
  DEMO_DEFAULTS,
  demoAuditRequest,
  demoProblem,
  demoRequest,
  headlineLimits,
  type BriefDemoTool,
  type SavedDemos,
} from "../src/lib/demo-tools";
import { buildDemoAudit, DEMO_AUDIT_FILE, FIXED_PAGE, WEAK_PAGE } from "../scripts/demo-audit";
import { auditPage } from "../src/lib/tools/audit-page";
import { buildDemoTools, DEMO_TOOLS_FILE, SPECIMEN_HEADING, specimenBody } from "../scripts/demo-tools";

/**
 * Every demo panel opens on a saved result, and the pages call those results
 * real. These checks make that a contract: each committed file must equal a
 * fresh run of the same input through the real tool code, it must carry every
 * field the panels read, and the panels must open on it with nothing sent.
 *
 * No grade, score or count from the audit is written down here. When a tool
 * changes, run the two scripts again and these checks follow the new output:
 *
 *   npx tsx scripts/demo-audit.ts && npx tsx scripts/demo-tools.ts
 */

const freshAudit = await buildDemoAudit();
const freshTools = await buildDemoTools();
/** What a fresh build looks like once written to disk and read back. */
const written = <T>(value: T) => JSON.parse(JSON.stringify(value)) as T;
const tools = saved as unknown as SavedDemos;

const CATEGORIES = ["hierarchy", "cta", "trust", "clarity", "mobile", "speed"];
const STATUSES = ["done", "retry", "revert", "fix_input", "escalate"];
const VERDICTS = ["improved", "unchanged", "mixed", "regressed"];
/** The dashes the site's copy rules forbid. */
const DASHES = /[\u2013\u2014]/;
const text = expect.stringMatching(/\S/);

const count = (value: string, pattern: RegExp) => (value.match(pattern) ?? []).length;
/** What a visitor reads in a piece of markup: its text, without the tags. */
const read = (html: string) =>
  html
    .replace(/<[^>]+>/g, "")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

/** The demo page's tour, the way the server sends it before anything is pressed. */
const tour = () =>
  renderToStaticMarkup(React.createElement(LiveDemo, { saved: tools, audit: React.createElement(AuditRegrade, { level: 2, intro: false }) }));
/** One tool's panel, as a free tool page mounts it. */
const panel = (only: BriefDemoTool) => renderToStaticMarkup(React.createElement(LiveDemo, { only, saved: tools[only] }));
const regrade = (props: Parameters<typeof AuditRegrade>[0] = {}) => renderToStaticMarkup(React.createElement(AuditRegrade, props));

const ids = (side: { findings: { id: string }[] }) => side.findings.map((finding) => finding.id);

describe("the saved audit is generated", () => {
  it("is exactly what the audit, verify_fix and the reprompt step return for the two sample pages", () => {
    expect(audit).toEqual(written(freshAudit));
  });

  it("is written the way the script writes it", () => {
    const file = readFileSync(join(process.cwd(), DEMO_AUDIT_FILE), "utf8");
    expect(file).toBe(`${JSON.stringify(freshAudit, null, 2)}\n`);
  });

  it("is the same on every build", async () => {
    expect(await buildDemoAudit()).toEqual(freshAudit);
  });

  it("carries no dashes the site's copy rules forbid", () => {
    expect(JSON.stringify(audit)).not.toMatch(DASHES);
  });

  it("grades a made-up business whose pages fetch nothing and fit in one demo request", () => {
    expect(audit.business).toBe(DEMO_BUSINESS);
    for (const page of [WEAK_PAGE, FIXED_PAGE]) {
      expect(page).toContain(DEMO_BUSINESS);
      // Nothing to load or run: the pages are shown in frames, as pictures.
      expect(page).not.toMatch(/<script|<link|<img|<iframe|<object|<embed|@import|url\(|\ssrc=|https?:/i);
      // No address a person could be reached at.
      expect(page).not.toMatch(/[a-z0-9._-]+@[a-z0-9-]+\.[a-z]{2,}/i);
      expect(JSON.stringify(demoAuditRequest({ html: page })).length).toBeLessThanOrEqual(DEMO_BODY_LIMIT);
    }
  });
});

describe.each([
  ["first draft", audit.before, WEAK_PAGE],
  ["fixed page", audit.after, FIXED_PAGE],
] as const)("the saved %s has what the demo reads", (_name, side, page) => {
  it("is the page the script grades, with a label and a caption", () => {
    expect(side.html).toBe(page);
    expect(side.label).toEqual(text);
    expect(side.caption).toEqual(text);
  });

  it("has a grade, an overall score and the six category scores", () => {
    expect(side.grade).toMatch(/^[A-F]$/);
    const scores = side.scores as Record<string, number>;
    for (const key of ["overall", ...CATEGORIES]) {
      expect(scores[key], key).toBeTypeOf("number");
      expect(scores[key], key).toBeGreaterThanOrEqual(0);
      expect(scores[key], key).toBeLessThanOrEqual(100);
    }
  });

  it("has findings the panels can print, and a count of the checks that ran", () => {
    for (const finding of side.findings) {
      expect(finding).toEqual({ id: text, severity: text, title: text, evidence: text, fix: text });
    }
    expect(new Set(ids(side)).size).toBe(side.findings.length);
    expect(Number.isInteger(side.skipped)).toBe(true);
    expect(side.skipped).toBeGreaterThanOrEqual(0);
    expect(Number.isInteger(audit.rules)).toBe(true);
    expect(audit.rules).toBeGreaterThan(side.skipped);
  });

  it("has the reprompt step's answer about findings that are on the page", () => {
    expect(STATUSES).toContain(side.reprompt.status);
    expect(side.reprompt.summary).toEqual(text);
    expect(side.reprompt.stop_rule).toEqual(text);
    for (const item of side.reprompt.focus) {
      expect(item).toEqual({ finding_id: text, title: text, severity: text, fix: text, acceptance: text });
      expect(ids(side)).toContain(item.finding_id);
    }
  });
});

describe("the saved audit tells the story the demo shows", () => {
  const before = ids(audit.before);
  const after = ids(audit.after);
  const { resolved, persisting, introduced } = audit.verify as { resolved: string[]; persisting: string[]; introduced: string[] };

  it("has a verify_fix verdict that accounts for every finding on both pages", () => {
    expect(VERDICTS).toContain(audit.verify.verdict);
    for (const id of resolved) {
      expect(before).toContain(id);
      expect(after).not.toContain(id);
    }
    for (const id of introduced) {
      expect(before).not.toContain(id);
      expect(after).toContain(id);
    }
    expect([...resolved, ...persisting].sort()).toEqual([...before].sort());
    expect([...persisting, ...introduced].sort()).toEqual([...after].sort());
  });

  it("starts on a page with something to fix, and the fix round fixes some of what was listed", () => {
    const listed = audit.before.reprompt.focus.map((item) => item.finding_id);
    expect(audit.before.reprompt.status).not.toBe("done");
    expect(listed.length).toBeGreaterThan(0);
    expect(listed.some((id) => resolved.includes(id))).toBe(true);
    expect(audit.after.scores.overall).toBeGreaterThan(audit.before.scores.overall);
  });

  it("ends on a page without the draft's filler, with nothing open and no proof made up", () => {
    expect(FIXED_PAGE).not.toMatch(/click here|learn more|read more|have a look around/i);
    expect([...after]).toEqual([]);
    // The panel says the page has no customer quotes, and that this was not scored.
    expect(FIXED_PAGE).not.toMatch(/testimonial|blockquote|trusted by/i);
    // The policies are a trust signal and not customer proof, so the tick beside that fix says which it was.
    for (const id of Object.keys(audit.notes)) expect(resolved).toContain(id);
    expect(audit.notes["trust-none"]).toMatch(/no customer proof/i);
  });

  it("keeps the next prompt as the reprompt step wrote it", () => {
    expect(audit.next_prompt).toEqual(text);
  });
});

describe("the saved tool results are generated", () => {
  it("is exactly what the tools return for the example input", () => {
    expect(saved).toEqual(written(freshTools));
  });

  it("is written the way the script writes it", () => {
    const file = readFileSync(join(process.cwd(), DEMO_TOOLS_FILE), "utf8");
    expect(file).toBe(`${JSON.stringify(freshTools, null, 2)}\n`);
  });

  it("is the same on every build", async () => {
    expect(await buildDemoTools()).toEqual(freshTools);
  });

  it("answers the request each form opens on, field for field and in the same order", () => {
    expect(Object.keys(tools).sort()).toEqual([...BRIEF_DEMO_TOOLS].sort());
    for (const tool of BRIEF_DEMO_TOOLS) {
      expect(JSON.stringify(tools[tool].request), tool).toBe(JSON.stringify(demoRequest(tool, DEMO_DEFAULTS)));
    }
  });

  it("carries no dashes the site's copy rules forbid", () => {
    expect(JSON.stringify(saved)).not.toMatch(DASHES);
  });
});

describe("the saved tool results have what the panels read", () => {
  it("has a font pairing with both faces, a type scale and the reason for it", () => {
    const pair = (tools.pick_fonts.data as { pairs: { heading: Record<string, unknown>; body: Record<string, unknown>; scale: unknown[]; rationale: string }[] })
      .pairs[0];
    for (const face of [pair.heading, pair.body]) {
      expect(face).toEqual(expect.objectContaining({ family: text, stack: text, category: text }));
      expect(face.google_fonts_url).toMatch(/^https:\/\/fonts\.googleapis\.com\//);
    }
    expect(pair.scale.length).toBeGreaterThanOrEqual(4);
    for (const step of pair.scale) expect(step).toEqual(expect.objectContaining({ name: text, size: text, line_height: text }));
    expect(pair.rationale).toEqual(text);
  });

  it("draws the saved pairing from the two faces' own outlines, or says it has none", () => {
    const pair = (tools.pick_fonts.data as { pairs: { heading: { family: string }; body: { family: string } }[] }).pairs[0];
    const specimen = tools.pick_fonts.specimen;
    // Null means a face has no outlines here: the panel then names the pair and draws nothing.
    expect(specimen).not.toBeUndefined();
    if (!specimen) return;
    expect(specimen.heading).toEqual(expect.objectContaining({ text: SPECIMEN_HEADING, family: pair.heading.family }));
    expect(specimen.body).toEqual(expect.objectContaining({ text: specimenBody(pair.body.family), family: pair.body.family }));
    for (const line of [specimen.heading, specimen.body]) {
      expect(line.weight).toBeGreaterThan(0);
      expect(line.width).toBeGreaterThan(0);
      expect(line.glyphs.length).toBeGreaterThan(0);
      for (const glyph of line.glyphs) {
        expect(glyph.d).toMatch(/^M/);
        expect(glyph.x).toBeTypeOf("number");
      }
    }
  });

  it("has a palette with every role the preview paints, and it passes the check the preview names", () => {
    const palette = (tools.pick_colors.data as { palettes: { name: string; roles: Record<string, string>; wcag: { aa_text: boolean; worst_ratio: number } }[] })
      .palettes[0];
    expect(palette.name).toEqual(text);
    for (const role of ["background", "surface", "accent", "accentText", "secondary", "text", "textMuted"]) {
      expect(palette.roles[role], role).toMatch(/^#[0-9a-f]{6}$/i);
    }
    // The preview says every text pair passes WCAG AA and prints the worst ratio.
    expect(palette.wcag.aa_text).toBe(true);
    expect(palette.wcag.worst_ratio).toBeGreaterThanOrEqual(4.5);
  });

  it("has an image for each placement at that placement's size, each with its checks", () => {
    const data = tools.make_creatives.data as {
      copy: { headline_variants: string[] };
      creatives: { format: string; platform: string; width: number; height: number; file_name: string; svg: string; checks: unknown[] }[];
    };
    expect(data.creatives.map((creative) => creative.format)).toEqual([...DEMO_CREATIVE_FORMATS]);
    for (const creative of data.creatives) {
      expect(creative.platform).toEqual(text);
      expect(creative.file_name).toMatch(/\.svg$/);
      expect(creative.svg.startsWith("<svg")).toBe(true);
      expect(creative.svg.slice(0, 200)).toContain(`viewBox="0 0 ${creative.width} ${creative.height}"`);
      expect(creative.checks.length).toBeGreaterThan(0);
      for (const check of creative.checks) expect(check).toEqual({ rule: text, ok: expect.any(Boolean), detail: text });
    }
    for (const variant of data.copy.headline_variants) expect(variant).toEqual(text);
  });

  it("has the three logos the panel announces and the brief, with no review and no files yet", () => {
    const data = tools.design_logo.data as {
      starters: Record<string, string>[];
      brief: { name_notes: string[]; directions: unknown[]; avoid: string[]; construction: Record<string, unknown>; gates: unknown[] };
      review: unknown;
      kit: unknown;
    };
    // The panel's heading and the demo list both say three.
    expect(data.starters).toHaveLength(3);
    for (const starter of data.starters) {
      expect(starter).toEqual(expect.objectContaining({ id: text, title: text, why: text }));
      for (const file of [starter.mark_svg, starter.horizontal, starter.favicon]) expect(file.startsWith("<svg")).toBe(true);
    }
    expect(data.review).toBeNull();
    expect(data.kit).toBeNull();
    expect(data.brief.name_notes.length).toBeGreaterThan(0);
    expect(data.brief.avoid.length).toBeGreaterThan(0);
    expect(data.brief.directions.length).toBeGreaterThan(0);
    for (const direction of data.brief.directions) expect(direction).toEqual(expect.objectContaining({ id: text, title: text, idea: text }));
    expect(data.brief.gates.length).toBeGreaterThan(0);
    for (const gate of data.brief.gates) expect(gate).toEqual(expect.objectContaining({ id: text, rule: text }));
    expect(data.brief.construction).toEqual(
      expect.objectContaining({
        view_box: text,
        stroke_px: expect.any(Number),
        corner_radius_px: expect.any(Number),
        colors: expect.objectContaining({ mark: text, ink: text, paper: text }),
      }),
    );
  });
});

describe("every panel opens on a saved result, with nothing sent", () => {
  it("opens the demo page on the graded first draft and what Tact tells the agent", () => {
    const html = tour();
    const page = read(html);
    expect(page).toContain("What each demo proves");
    expect(page).toContain(audit.before.label);
    expect(page).toContain(`Grade ${audit.before.grade}`);
    expect(page).toContain(`${Math.round(audit.before.scores.overall)} of 100`);
    expect(page).toContain(audit.before.reprompt.summary);
    for (const item of audit.before.reprompt.focus) expect(page).toContain(item.title);
    expect(page).toContain(audit.before.reprompt.stop_rule);
    expect(html).toContain(">Apply the fixes</button>");
    expect(page).toContain("Nothing sent yet.");
    // Both sample pages are there, in frames that can run nothing.
    expect(count(html, /<iframe/g)).toBe(2);
    expect(count(html, /<iframe[^>]*sandbox=""/g)).toBe(2);
    expect(page).not.toContain("Run the demo to inspect the result");
    expect(html).not.toContain("example.com");
    expect(html).not.toContain("fonts.googleapis.com");
  });

  it("shows the second grade, what happened to each fix and the next prompt once the fixes are applied", () => {
    const html = regrade({ defaultApplied: true });
    const page = read(html);
    const listed = audit.before.reprompt.focus;
    const fixed = listed.filter((item) => (audit.verify.resolved as string[]).includes(item.finding_id)).length;
    expect(page).toContain(audit.after.label);
    expect(page).toContain(`Grade ${audit.after.grade}`);
    expect(page).toContain(`${Math.round(audit.after.scores.overall)} of 100, up from ${Math.round(audit.before.scores.overall)}`);
    expect(page).toContain(`Its verdict: ${audit.verify.verdict}.`);
    for (const item of listed) expect(page).toContain(item.title);
    expect(page).toContain(`${fixed} of ${listed.length} fixed`);
    expect(count(html, />Fixed</g)).toBe(fixed);
    expect(count(html, />Still open</g)).toBe(listed.length - fixed);
    expect(page).toContain("What Tact tells the agent next");
    expect(page).toContain(audit.after.reprompt.summary);
    for (const item of audit.after.reprompt.focus as { acceptance: string }[]) expect(page).toContain(item.acceptance);
    expect(page).toContain(audit.after.reprompt.stop_rule);
    expect(html).toContain(">Copy next prompt</button>");
    // The button now says what a press does: it takes the visitor back to the first draft.
    expect(html).toContain(">Show the first draft</button>");
    expect(html).not.toContain("Apply the fixes");
    expect(page).toContain(audit.notes["trust-none"]);
  });

  it("asks for a visitor's own page with an empty field and a form that posts", () => {
    const html = regrade();
    expect(read(html)).toContain("Now your page");
    expect(html).toMatch(/<input[^>]*name="url"[^>]*value=""/);
    expect(html).not.toContain("example.com");
    expect(html).toMatch(/<form[^>]*method="post"/);
    expect(html).toContain(">Grade my page</button>");
    expect(read(regrade({ yourPage: false }))).not.toContain("Now your page");
  });

  it.each([...BRIEF_DEMO_TOOLS])("opens the %s panel on its saved result", (tool) => {
    const html = panel(tool);
    const page = read(html);
    expect(page).not.toContain("Run the demo to inspect the result");
    expect(page).toContain(`Saved example for ${DEMO_BUSINESS}`);
    expect(page).toContain("A saved result for this example is on screen. Nothing sent yet.");
    expect(page).not.toContain("The fields changed");
    expect(page).toContain(`POST /api/demo/${tool}`);
    expect(html).not.toContain("example.com");
    // Nothing on a page that has not been asked for anything points at Google Fonts.
    expect(html).not.toContain("fonts.googleapis.com");
  });

  it("draws each saved result, not a placeholder for it", () => {
    const specimen = tools.pick_fonts.specimen;
    const fonts = panel("pick_fonts");
    if (specimen) {
      expect(fonts).toContain(`aria-label="${SPECIMEN_HEADING} Set in ${specimen.heading.family} ${specimen.heading.weight}."`);
      expect(count(fonts, /<path/g)).toBeGreaterThanOrEqual(specimen.heading.glyphs.length + specimen.body.glyphs.length);
    }

    const palette = (tools.pick_colors.data as { palettes: { name: string; roles: Record<string, string> }[] }).palettes[0];
    const colours = panel("pick_colors");
    expect(read(colours)).toContain(palette.name);
    expect(colours).toContain(palette.roles.accent);

    const creatives = (tools.make_creatives.data as { creatives: { width: number; height: number }[] }).creatives;
    const ads = panel("make_creatives");
    expect(count(ads, /<img/g)).toBe(creatives.length);
    for (const creative of creatives) expect(read(ads)).toContain(`${creative.width}×${creative.height}`);

    const starters = (tools.design_logo.data as { starters: { title: string }[] }).starters;
    const logos = panel("design_logo");
    // Each starter shows as a lockup and a favicon.
    expect(count(logos, /<img/g)).toBe(starters.length * 2);
    for (const starter of starters) expect(read(logos)).toContain(starter.title);
    expect(read(logos)).not.toContain("2. The files");
  });
});

describe("a panel never says more than the tool did", () => {
  const long = "Send your invoices to every client the same day the job is finished and get paid sooner";

  it("says when a size does not carry the headline that was sent", () => {
    expect(headlineChange(long, long)).toBeNull();
    expect(headlineChange("Send the invoice when the job is done", "Send the invoice")).toBe('This size uses one sentence of your headline: "Send the invoice"');
    expect(headlineChange(long, `Meet ${DEMO_BUSINESS}`)).toContain(`uses another of your sentences: "Meet ${DEMO_BUSINESS}"`);
  });

  it("does not call a size all clear when its headline was changed", async () => {
    const { TOOLS } = await import("../src/lib/tools");
    const tool = TOOLS.make_creatives;
    const { output } = await tool.run(tool.inputSchema.parse(demoRequest("make_creatives", { ...DEMO_DEFAULTS, headline: long })), {
      appUrl: "https://www.tactmcp.com",
      now: new Date("2026-12-01T00:00:00.000Z"),
      allowLlm: false,
    });
    const data = output as CreativesData;
    // A size either uses another of the sentences and says so, keeps it and fails its length check, or is not drawn and named. None is all clear.
    const changed = data.creatives!.filter((creative) => creative.headline && creative.headline !== long);
    const failed = data.creatives!.filter((creative) => creative.checks.some((check) => !check.ok));
    const html = read(renderToStaticMarkup(React.createElement(CreativesResult, { data })));
    const flagged = new Set([...changed, ...failed]);
    expect(flagged.size + (data.needs_headline?.length ?? 0)).toBeGreaterThan(0);
    if (data.needs_headline?.length) expect(html).toContain("too long to read at");
    expect(count(html, /all checks pass/g)).toBeLessThanOrEqual(data.creatives!.length - flagged.size);
    expect(count(html, /uses one sentence of your headline|uses another of your sentences/g)).toBe(changed.length);
  });

  it("shows the headline limits the tool reports", () => {
    const limits = headlineLimits(tools.make_creatives.data);
    expect(limits.length).toBeGreaterThan(0);
    expect(read(panel("make_creatives"))).toContain(`take up to ${limits[0]}`);
  });

  it("counts a gate that could not be measured apart from the ones that passed", () => {
    const base = tools.design_logo.data as LogoData;
    const checks = [
      { id: "a", rule: "a", ok: true, detail: "Square canvas." },
      { id: "b", rule: "b", ok: true, detail: "Not measured: the mark uses transforms." },
    ];
    const data = { ...base, brief: { ...base.brief!, gates: checks }, review: { passes: true, score: 100, checks } } as LogoData;
    const html = read(renderToStaticMarkup(React.createElement(LogoResult, { data, brand: DEMO_BUSINESS, submitted: { svg: "<svg></svg>", sample: false } })));
    expect(html).toContain("This draft passes 1 of 2 gates, 1 not measured.");
  });

  it("never asks for an industry the visitor has filled in", () => {
    const page = read(panel("design_logo"));
    expect(page).not.toContain("`industry`");
  });

  it("explains a slip in the form in plain words before anything is sent", () => {
    for (const tool of BRIEF_DEMO_TOOLS) expect(demoProblem(tool, DEMO_DEFAULTS), tool).toBeNull();
    expect(demoProblem("make_creatives", { ...DEMO_DEFAULTS, brand: "   " })).toBe("Enter a product name of at least 2 letters.");
    expect(demoProblem("design_logo", { ...DEMO_DEFAULTS, brand: "\u65e5\u672c\u8336" })).toMatch(/no letters for this name/);
    expect(demoProblem("design_logo", { ...DEMO_DEFAULTS, brand: "M\u00fcller & S\u00f6hne" })).toBeNull();
  });
});

describe("the response sample on a tool's page is the tool's own answer", () => {
  /** Every value in the sample is in the real answer at the same place; lists may be cut, and drawings are clipped. */
  function within(sample: unknown, real: unknown, at: string): void {
    if (Array.isArray(sample)) {
      for (const item of sample) {
        const found = (real as unknown[]).some((candidate) => {
          try {
            within(item, candidate, at);
            return true;
          } catch {
            return false;
          }
        });
        expect(found, `${at}[]`).toBe(true);
      }
    } else if (sample && typeof sample === "object") {
      for (const [key, value] of Object.entries(sample)) {
        expect(Object.keys(real as object), at).toContain(key);
        within(value, (real as Record<string, unknown>)[key], `${at}.${key}`);
      }
    } else if (typeof sample === "string" && sample.endsWith("\u2026</svg>")) {
      expect((real as string).startsWith(sample.slice(0, -7)), at).toBe(true);
    } else {
      expect(real, at).toBe(sample);
    }
  }

  it.each([...BRIEF_DEMO_TOOLS])("%s", async (tool) => {
    const sample = await responseSample(tool);
    expect(Object.keys(sample!).length).toBeGreaterThan(0);
    within(sample, tools[tool].data, tool);
  });

  it("audit_page", async () => {
    const sample = await responseSample("audit_page");
    expect(Object.keys(sample!)).toEqual(["grade", "scores", "findings", "priorities", "quick_wins", "passed"]);
    within(sample, await auditPage(demoAuditRequest({ html: WEAK_PAGE }) as Parameters<typeof auditPage>[0]), "audit_page");
  });
});
