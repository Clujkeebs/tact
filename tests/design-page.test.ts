import { describe, expect, it } from "vitest";
import { LAYOUT_PATTERNS } from "../src/data/layout-patterns";
import { chooseImages } from "../src/lib/tools/choose-images";
import { designPage } from "../src/lib/tools/design-page";
import { getLayoutPatterns } from "../src/lib/tools/layout-patterns";
import { pickColors } from "../src/lib/tools/pick-colors";
import { pickFonts } from "../src/lib/tools/pick-fonts";
import { TOOL_LIST, TOOL_NAMES, TOOLS } from "../src/lib/tools";
import { DesignPageInput, DesignPageOutput } from "../src/lib/tools/schemas-design";

const BASE = {
  brief: "Tact, an API that gives coding agents design taste",
  page_type: "saas_landing",
  industry: "developer tools",
  audience: "developers shipping with Claude, Cursor or custom agents",
  vibe: "technical, editorial, confident",
  goal: "signup" as const,
  scheme: "dark" as const,
};

const run = (overrides: Record<string, unknown> = {}) =>
  designPage(DesignPageInput.parse({ ...BASE, ...overrides }));

describe("design_page", () => {
  it("returns a complete spec that passes its own output schema", () => {
    const output = run();
    const parsed = DesignPageOutput.parse(output);

    expect(parsed.brief.resolved_page_type).toBe("saas_landing");
    expect(parsed.sections.length).toBeGreaterThan(4);
    expect(parsed.sections[0]!.order).toBe(1);
    expect(parsed.tokens.typography.scale.length).toBeGreaterThanOrEqual(5);
    expect(parsed.tokens.css).toContain("--color-accent");
    expect(parsed.tokens.tailwind.theme.extend.colors.accent).toBe(parsed.tokens.colors.accent);
    expect(parsed.notes.length).toBeGreaterThan(0);
    expect(JSON.stringify(parsed)).not.toContain('"markup"');
  });

  it("is deterministic for the same brief", () => {
    expect(run()).toEqual(run());
  });

  it("matches pick_fonts, pick_colors and get_layout_patterns for the same brief", () => {
    const output = run();
    // The same brief goes to every tool, so each reads the same subject.
    const fonts = pickFonts({
      brief: BASE.brief,
      vibe: BASE.vibe,
      industry: BASE.industry,
      use_case: "landing",
      tone: BASE.scheme,
      count: 1,
    });
    const colors = pickColors({
      brief: BASE.brief,
      industry: BASE.industry,
      mood: BASE.vibe,
      scheme: BASE.scheme,
      count: 1,
    });
    const layout = getLayoutPatterns({
      brief: BASE.brief,
      page_type: BASE.page_type,
      goal: BASE.goal,
      industry: BASE.industry,
      style: BASE.vibe,
      include_markup: false,
    });

    expect(output.tokens.typography.pair_id).toBe(fonts.pairs[0]!.id);
    expect(output.tokens.typography.heading).toEqual(fonts.pairs[0]!.heading);
    expect(output.tokens.colors).toEqual(colors.palettes[0]!.roles);
    expect(output.tokens.contrast.worst_ratio).toBe(colors.palettes[0]!.wcag.worst_ratio);
    expect(output.layout.pattern_id).toBe(layout.pattern.id);
    expect(output.layout.confidence).toBe(layout.resolution.confidence);
    expect(output.sections.map((section) => section.name)).toEqual(
      layout.pattern.sections.map((section) => section.name),
    );
  });

  it("defines every CSS variable its classes reference", () => {
    const output = run();
    const defined = new Set(
      [...output.tokens.css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((match) => match[1]!),
    );
    const used = new Set(
      [...JSON.stringify([output.sections, output.tokens.css]).matchAll(/var\((--[a-z0-9-]+)\)/g)].map(
        (match) => match[1]!,
      ),
    );

    expect(used.size).toBeGreaterThan(8);
    const missing = [...used].filter((name) => !defined.has(name));
    expect(missing).toEqual([]);
    for (const step of output.tokens.typography.scale) {
      expect(defined.has(`--text-${step.name}`)).toBe(true);
      expect(defined.has(`--leading-${step.name}`)).toBe(true);
      expect(defined.has(`--tracking-${step.name}`)).toBe(true);
    }
    for (const step of output.tokens.spacing.steps) {
      expect(defined.has(`--space-${step.name}`)).toBe(true);
    }
    expect(defined.has("--container-prose")).toBe(true);
    expect(defined.has("--radius-pill")).toBe(true);
  });

  it("keeps spacing on a 4px base and maps Tailwind colour roles", () => {
    const output = run();
    expect(output.tokens.spacing.base_px).toBe(4);
    expect(output.tokens.spacing.steps[0]!.px).toBe(4);
    for (let index = 1; index < output.tokens.spacing.steps.length; index += 1) {
      expect(output.tokens.spacing.steps[index]!.px).toBeGreaterThan(
        output.tokens.spacing.steps[index - 1]!.px,
      );
    }

    const colors = output.tokens.tailwind.theme.extend.colors;
    expect(colors["accent-text"]).toBe(output.tokens.colors.accentText);
    expect(colors["text-muted"]).toBe(output.tokens.colors.textMuted);
    expect(Object.keys(colors)).toHaveLength(12);
    expect(Object.keys(colors).every((key) => key === key.toLowerCase())).toBe(true);
    expect(output.tokens.tailwind.theme.extend.fontFamily).toEqual(
      pickFonts({
        brief: BASE.brief,
        vibe: BASE.vibe,
        industry: BASE.industry,
        use_case: "landing",
        tone: BASE.scheme,
        count: 1,
      }).pairs[0]!.tailwind.fontFamily,
    );
  });

  it("gives art direction to every section with room for a photograph, the hero first", () => {
    const code = run();
    expect(code.hero.form).toBe("code");
    expect(code.sections.every((section) => section.imagery === null)).toBe(true);

    const input = { brief: "A neighbourhood yoga studio with drop-in classes", industry: "yoga studio", vibe: "calm", scheme: "light" };
    const output = run({ ...input, layout: "classes-room-first" });
    const withPhoto = output.sections.filter((section) => section.imagery !== null);
    // One shoot: the lead picture is briefed in full, the others say only what differs.
    expect(withPhoto.length).toBeGreaterThan(1);
    expect(withPhoto.length).toBeLessThanOrEqual(4);
    expect(new Set(withPhoto.map((section) => section.imagery!.searches[0]!.query)).size).toBe(withPhoto.length);
    expect(withPhoto.some((section) => /visit|hours|find us/i.test(section.name))).toBe(false);
    const imagery = withPhoto[0]!.imagery!;
    expect(withPhoto[0]!.name).toBe("Hero");
    expect(imagery.section).toBe("hero");
    expect(imagery.alt_text.length).toBeGreaterThan(10);
    expect(imagery.searches.map((search) => search.source).sort()).toEqual(["pexels", "unsplash"]);
    expect(imagery.searches.every((search) => search.url.startsWith("https://"))).toBe(true);
    expect(imagery.generation_prompt).toContain("yoga");

    const images = chooseImages({ niche: "yoga studio", section: "hero", style: "calm", orientation: "landscape", count: 1 });
    expect(imagery.direction).toEqual(images.direction);
  });

  it("uses page-type-specific shells instead of reusing marketing sections", () => {
    const docs = run({ page_type: "docs" });
    const leftNav = docs.sections.find((section) => /left nav/i.test(section.name))!;
    const onThisPage = docs.sections.find((section) => /on this page/i.test(section.name))!;
    const topBar = docs.sections.find((section) => /top bar/i.test(section.name))!;
    expect(leftNav.classes.grid).toContain("flex-col");
    expect(leftNav.classes.grid).not.toContain("justify-between");
    expect(onThisPage.classes.grid).toContain("border-l");
    expect(topBar.classes.grid).not.toContain("justify-between");
    expect(topBar.classes.cta).toBeNull();
    expect(topBar.layout.toLowerCase()).toContain("search");

    const ai = run({ page_type: "ai_landing" });
    const outputPanel = ai.sections.find((section) => /output panel/i.test(section.name))!;
    expect(outputPanel.classes.card).not.toBeNull();
    expect(outputPanel.layout.toLowerCase()).toContain("result");

    const integrations = run({ page_type: "integrations" });
    const integrationGrid = integrations.sections.find((section) => /^grid$/i.test(section.name))!;
    const drawer = integrations.sections.find((section) => /detail drawer/i.test(section.name))!;
    expect(integrationGrid.classes.card).not.toBeNull();
    expect(integrationGrid.classes.grid).toContain("lg:grid-cols-3");
    expect(drawer.classes.card).not.toBeNull();
    expect(drawer.layout.toLowerCase()).toContain("drawer");

    const blog = run({ page_type: "blog_post" });
    const articleHeader = blog.sections.find((section) => /header/i.test(section.name))!;
    const heroVisual = blog.sections.find((section) => /hero visual/i.test(section.name))!;
    expect(articleHeader.classes.grid).toContain("flex-col");
    expect(articleHeader.classes.heading).toBe("ds-h1");
    expect(articleHeader.classes.cta).toBeNull();
    expect(heroVisual.classes.cta).toBeNull();
    expect(heroVisual.imagery).not.toBeNull();

    const dashboard = run({ page_type: "dashboard" });
    const dashboardSidebar = dashboard.sections.find((section) => /sidebar/i.test(section.name))!;
    const kpi = dashboard.sections.find((section) => /kpi/i.test(section.name))!;
    expect(dashboardSidebar.classes.grid).toContain("flex-col");
    expect(kpi.classes.card).not.toBeNull();

    const pdp = run({ page_type: "ecommerce_pdp" });
    const breadcrumb = pdp.sections.find((section) => /breadcrumb/i.test(section.name))!;
    const buyBox = pdp.sections.find((section) => /buy box/i.test(section.name))!;
    expect(breadcrumb.classes.cta).toBeNull();
    expect(buyBox.classes.card).not.toBeNull();
    expect(buyBox.classes.cta).not.toBeNull();
    expect(buyBox.classes.grid).not.toContain("lg:grid-cols");

    const checkout = run({ page_type: "checkout" });
    const minimalHeader = checkout.sections.find((section) => /minimal header/i.test(section.name))!;
    const payment = checkout.sections.find((section) => /contact.*payment/i.test(section.name))!;
    const summary = checkout.sections.find((section) => /order summary/i.test(section.name))!;
    const pay = checkout.sections.find((section) => /pay button/i.test(section.name))!;
    expect(minimalHeader.classes.cta).toBeNull();
    expect(payment.classes.grid).not.toContain("lg:grid-cols");
    expect(summary.placement).toContain("lg:sticky");
    expect(summary.classes.grid).not.toContain("sticky");
    expect(pay.classes.grid).toContain("items-center");
    expect(pay.classes.cta).not.toBeNull();
  });

  it("places sections in a page-level grid for docs, dashboard, checkout and pdp", () => {
    const docs = run({ page_type: "docs" });
    expect(docs.page.layout).toBe("docs");
    expect(docs.page.grid).toContain("lg:grid-cols-[16rem");
    const topBar = docs.sections.find((section) => /top bar/i.test(section.name))!;
    const leftNav = docs.sections.find((section) => /left nav/i.test(section.name))!;
    const content = docs.sections.find((section) => /^content$/i.test(section.name))!;
    const toc = docs.sections.find((section) => /on this page/i.test(section.name))!;
    expect(topBar).toMatchObject({ region: "header", placement: "lg:col-span-3" });
    expect(leftNav.region).toBe("nav");
    expect(leftNav.placement).toContain("lg:col-start-1");
    expect(leftNav.placement).toContain("lg:sticky");
    expect(content).toMatchObject({ region: "main", placement: "lg:col-start-2" });
    expect(toc.region).toBe("aside");
    expect(toc.placement).toContain("lg:col-start-3");
    expect(toc.placement).toContain("lg:sticky");
    expect(docs.page.regions.map((region) => region.id)).toEqual(["header", "nav", "main", "aside"]);

    const dashboard = run({ page_type: "dashboard" });
    const sidebar = dashboard.sections.find((section) => /sidebar/i.test(section.name))!;
    const dashboardTop = dashboard.sections.find((section) => /top bar/i.test(section.name))!;
    expect(dashboard.page.layout).toBe("dashboard");
    expect(sidebar).toMatchObject({ region: "nav", placement: expect.stringContaining(`lg:row-span-${dashboard.sections.length - 1}`) });
    expect(dashboardTop).toMatchObject({ region: "header", placement: "lg:col-start-2" });

    const checkout = run({ page_type: "checkout" });
    const checkoutHeader = checkout.sections.find((section) => /minimal header/i.test(section.name))!;
    const summary = checkout.sections.find((section) => /order summary/i.test(section.name))!;
    expect(checkout.page.layout).toBe("checkout");
    expect(checkoutHeader).toMatchObject({ region: "header", placement: "lg:col-span-2" });
    expect(summary.region).toBe("aside");
    expect(summary.placement).toContain("lg:col-start-2");
    expect(summary.placement).toContain("row-span-2");
    expect(summary.placement).toContain("lg:sticky");

    const pdp = run({ page_type: "ecommerce_pdp" });
    const gallery = pdp.sections.find((section) => /gallery/i.test(section.name))!;
    const buyBox = pdp.sections.find((section) => /buy box/i.test(section.name))!;
    expect(pdp.page.layout).toBe("pdp");
    expect(gallery).toMatchObject({ region: "main", placement: "lg:col-start-1" });
    expect(buyBox).toMatchObject({ region: "aside", placement: "lg:col-start-2" });

    const single = run();
    expect(single.page.layout).toBe("single_column");
    expect(single.sections.every((section) => section.placement === null)).toBe(true);
  });

  it("keeps multi-region page maps coherent when max_sections truncates", () => {
    const docs = run({ page_type: "docs", max_sections: 2 });
    expect(docs.sections).toHaveLength(2);
    expect(docs.layout.truncated).toBe(true);
    expect(docs.page.layout).toBe("docs");
    expect(docs.page.regions.flatMap((region) => region.section_orders).sort()).toEqual(
      docs.sections.map((section) => section.order).sort(),
    );
    expect(docs.page.regions.some((region) => region.id === "aside")).toBe(false);
    expect(docs.sections.every((section) => section.placement !== null)).toBe(true);

    const checkout = run({ page_type: "checkout", max_sections: 2 });
    expect(checkout.sections.map((section) => section.name)).toEqual([
      "Minimal header",
      "Contact + payment",
    ]);
    expect(checkout.page.regions.map((region) => region.id)).toEqual(["header", "main"]);
    expect(checkout.sections.find((section) => /payment/i.test(section.name))!.placement).toContain(
      "lg:col-start-1",
    );
  });

  it("gives form sections real form classes and keeps reading sections within prose width", () => {
    const waitlist = run({ page_type: "waitlist" });
    const statement = waitlist.sections.find((section) => /statement/i.test(section.name))!;
    expect(statement.classes.form).not.toBeNull();
    expect(statement.classes.form!.input).toContain("min-h-11");
    expect(statement.classes.form!.label).toBe("ds-label");
    expect(waitlist.tokens.css).toContain(".ds-label");
    expect(statement.classes.cta).not.toBeNull();

    const ai = run({ page_type: "ai_landing" });
    const liveHero = ai.sections.find((section) => /live input/i.test(section.name))!;
    expect(liveHero.classes.form).not.toBeNull();
    expect(liveHero.imagery).toBeNull();

    const integrations = run({ page_type: "integrations" });
    const request = integrations.sections.find((section) => /request/i.test(section.name))!;
    expect(request.classes.form).not.toBeNull();

    const checkout = run({ page_type: "checkout" });
    const payment = checkout.sections.find((section) => /contact.*payment/i.test(section.name))!;
    expect(payment.classes.form).not.toBeNull();

    const blog = run({ page_type: "blog_post" });
    const body = blog.sections.find((section) => /^body$/i.test(section.name))!;
    expect(body.classes.grid).toContain("max-w-[var(--container-prose)]");

    const docs = run({ page_type: "docs" });
    const content = docs.sections.find((section) => /^content$/i.test(section.name))!;
    expect(content.classes.grid).toContain("max-w-[var(--container-prose)]");
  });

  it("derives every spacing and radius CSS value from the structured scale", () => {
    const output = run();
    for (const step of output.tokens.spacing.steps) {
      expect(output.tokens.css).toContain(`--space-${step.name}: ${step.rem};`);
    }
    expect(output.tokens.css).toContain(`--container-page: ${output.tokens.spacing.container_px}px;`);
    expect(output.tokens.css).toContain(`--container-prose: ${output.tokens.spacing.prose_px}px;`);
    expect(output.tokens.css).toContain(`--radius-sm: ${output.tokens.spacing.radius.sm}px;`);
    expect(output.tokens.css).toContain(`--radius-md: ${output.tokens.spacing.radius.md}px;`);
    expect(output.tokens.css).toContain(`--radius-lg: ${output.tokens.spacing.radius.lg}px;`);
    expect(output.tokens.css).toContain(`--radius-pill: ${output.tokens.spacing.radius.pill}px;`);
    expect(JSON.stringify(output.tokens.spacing)).not.toContain("border_px");
  });

  it("alternates only repeating content sections", () => {
    const about = run({ page_type: "about" });
    const content = about.sections.filter((section) => !/careers cta/i.test(section.name));
    expect(content.map((section) => section.surface)).toEqual(["background", "surface", "background"]);
  });

  it("says when the curated pattern's goal differs from the brief goal", () => {
    const output = run({ page_type: "pricing" });
    const notes = output.notes.join(" ");
    expect(notes).toContain('tuned for "purchase"');
    expect(notes).toContain('brief goal is "signup"');
    expect(notes).toContain("does not reorder");
  });

  it("covers every curated page type with defined variables and complete classes", () => {
    const pageTypes = [...new Set(LAYOUT_PATTERNS.map((pattern) => pattern.page_type))];
    for (const pageType of pageTypes) {
      const output = designPage(DesignPageInput.parse({ ...BASE, page_type: pageType }));
      const parsed = DesignPageOutput.parse(output);
      expect(parsed.layout.page_type, pageType).toBe(pageType);
      expect(parsed.sections.length, pageType).toBeGreaterThan(0);
      expect(JSON.stringify(parsed.sections), pageType).not.toContain("undefined");

      const defined = new Set(
        [...parsed.tokens.css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((match) => match[1]!),
      );
      const used = new Set(
        [...JSON.stringify(parsed.sections).matchAll(/var\((--[a-z0-9-]+)\)/g)].map(
          (match) => match[1]!,
        ),
      );
      expect([...used].filter((name) => !defined.has(name)), pageType).toEqual([]);
      expect(parsed.sections.every((section) => section.classes.section.includes("var(--space-"))).toBe(
        true,
      );
      expect([...used].some((name) => name.startsWith("--space-")), pageType).toBe(true);

      expect(
        parsed.sections
          .filter((section) => section.imagery !== null)
          .every((section) => /hero/i.test(section.name)),
        pageType,
      ).toBe(true);
      expect(
        parsed.sections.filter((section) => !/hero/i.test(section.name)).every((section) => section.imagery === null),
        pageType,
      ).toBe(true);
    }
  });

  it("reports a page type it could not match instead of pretending", () => {
    const output = run({ page_type: "quantum basket weaving" });
    const parsed = DesignPageOutput.parse(output);

    expect(parsed.layout.confidence).toBe("none");
    expect(parsed.layout.page_type).toBe("saas_landing");
    expect(parsed.layout.requested_page_type).toBe("quantum basket weaving");
    expect(parsed.notes.join(" ")).toContain("quantum basket weaving");
    expect(parsed.notes.join(" ")).toContain("confidence \"none\"");
    expect(parsed.sections.length).toBeGreaterThan(4);
  });

  it("resolves a valid page type exactly", () => {
    const output = run({ page_type: "pricing" });
    expect(output.layout.confidence).toBe("exact");
    expect(output.layout.page_type).toBe("pricing");

    const pricing = output.sections.find((section) => /tier|plan/i.test(section.name))!;
    const faq = output.sections.find((section) => /faq/i.test(section.name))!;
    expect(pricing).toBeDefined();
    expect(pricing.classes.card).not.toBeNull();
    expect(pricing.classes.cta).not.toBeNull();
    expect(faq).toBeDefined();
    expect(faq.classes.card).toBeNull();
    expect(faq.classes.grid).toContain("--container-prose");
  });

  it("trims to max_sections and says that it did", () => {
    const trimmed = run({ max_sections: 3 });
    expect(trimmed.sections).toHaveLength(3);
    expect(trimmed.layout.truncated).toBe(true);
    expect(trimmed.notes.join(" ")).toContain("trimmed to 3 sections");
    expect(DesignPageOutput.parse(trimmed).sections).toHaveLength(3);

    const full = run();
    const roomy = run({ max_sections: 16 });
    expect(roomy.layout.truncated).toBe(false);
    expect(roomy.sections).toHaveLength(full.sections.length);
  });

  it("derives the palette from base_color and keeps every text pair at AA", () => {
    const derived = run({ base_color: "#0F62FE" });
    const viaColors = pickColors({
      brand: undefined,
      industry: BASE.industry,
      mood: BASE.vibe,
      base_color: "#0F62FE",
      scheme: BASE.scheme,
      count: 1,
    });
    const defaultPalette = run();

    expect(derived.tokens.palette.origin).toBe("Derived from #0F62FE");
    expect(derived.tokens.colors).toEqual(viaColors.palettes[0]!.roles);
    expect(derived.tokens.colors.background).not.toBe(defaultPalette.tokens.colors.background);
    expect(derived.tokens.contrast.aa_text).toBe(true);
    expect(derived.tokens.contrast.worst_ratio).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps light and dark schemes distinct", () => {
    const light = run({ scheme: "light" });
    const dark = run({ scheme: "dark" });

    expect(light.brief.scheme).toBe("light");
    expect(dark.brief.scheme).toBe("dark");
    expect(light.tokens.palette.scheme).toBe("light");
    expect(dark.tokens.palette.scheme).toBe("dark");
    expect(light.tokens.colors.background).not.toBe(dark.tokens.colors.background);
    expect(light.tokens.colors.text).not.toBe(dark.tokens.colors.text);
  });

  it("carries the brief and the honesty notes through", () => {
    const output = run();
    expect(output.brief.text).toBe(BASE.brief);
    expect(output.brief.audience).toBe(BASE.audience);
    expect(output.direction.summary).toContain(BASE.brief);
    expect(output.direction.rationale.join(" ")).toContain(BASE.audience);
    expect(output.next[0]).toContain(BASE.audience);

    const notes = output.notes.join(" ");
    expect(notes).toContain("not rendered HTML");
    expect(notes).toContain("same parent");
    expect(notes).toContain("does not supply or license");
    expect(notes).toContain("hover, focus, disabled");
  });

  it("is wired through the single registry with a 30-day cache and a valid example", async () => {
    expect(TOOL_NAMES).toContain("design_page");
    expect(TOOL_LIST).toHaveLength(TOOL_NAMES.length);
    expect(TOOL_LIST.map((tool) => tool.name)).toEqual([...TOOL_NAMES]);

    const definition = TOOLS.design_page;
    expect(definition.engine).toBe("deterministic");
    expect(definition.rateCost).toBe(1);
    expect(definition.cacheTtlSeconds).toBe(60 * 60 * 24 * 30);
    expect(definition.planGate.unlimitedFor).toEqual([]);
    expect(definition.annotations).toMatchObject({
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    });

    const input = DesignPageInput.parse(definition.examples[0]);
    const result = await definition.run(definition.examples[0], {
      appUrl: "http://127.0.0.1:3001",
      now: new Date("2026-12-03T12:00:00Z"),
      allowLlm: false,
    });
    const output = DesignPageOutput.parse(result.output);
    expect(result.model).toBeNull();
    expect(result.tokensIn).toBe(0);
    expect(output.brief.text).toBe(input.brief);
    expect(output.sections).toHaveLength(6);
  });
});
