import postcss from "postcss";
import tailwindcss, { type Config } from "tailwindcss";
import { designPage } from "../../src/lib/tools/design-page";
import { DesignPageInput } from "../../src/lib/tools/schemas-design";

export type FixtureKey = "docs" | "dashboard" | "checkout" | "pdp" | "saas" | "fallback";

export interface DesignFixture {
  design: ReturnType<typeof designPage>;
  html: string;
}

const BASE = {
  brief: "A design system page for an API that gives coding agents taste",
  industry: "developer tools",
  audience: "developers shipping with Claude, Cursor or custom agents",
  vibe: "technical, editorial, confident",
  goal: "signup" as const,
  scheme: "light" as const,
};

const PAGE_TYPES: Record<FixtureKey, string> = {
  docs: "docs",
  dashboard: "dashboard",
  checkout: "checkout",
  pdp: "ecommerce_pdp",
  saas: "saas_landing",
  fallback: "quantum basket weaving",
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function formMarkup(classes: NonNullable<ReturnType<typeof designPage>["sections"][number]["classes"]["form"]>): string {
  return `<form class="${escapeHtml(classes.form)}" data-form>
    <label class="${escapeHtml(classes.label)}" for="email-input">Email</label>
    <input id="email-input" class="${escapeHtml(classes.input)}" type="email" placeholder="you@example.com" />
    <button class="${escapeHtml(classes.button)}" type="button">Join the waitlist</button>
  </form>
  <p class="${escapeHtml(classes.note)}">One email, no spam.</p>`;
}

function sectionMarkup(
  section: ReturnType<typeof designPage>["sections"][number],
  index: number,
): string {
  const headingTag = index === 0 ? "h1" : "h2";
  const form = section.classes.form ? formMarkup(section.classes.form) : "";
  const card = section.classes.card
    ? `<div class="${escapeHtml(section.classes.card)}" data-card>
        <p class="${escapeHtml(section.classes.body)}">A concrete capability with one outcome.</p>
      </div>`
    : "";
  const cta = section.classes.cta
    ? `<a class="${escapeHtml(section.classes.cta)}" href="#action">Get started</a>`
    : "";
  const media = /gallery/i.test(section.name)
    ? Array.from({ length: 4 })
        .map(
          (_, mediaIndex) =>
            `<div data-media="${mediaIndex}" style="height: 160px; background: var(--color-elevated); border: 1px solid var(--color-border);"></div>`,
        )
        .join("\n")
    : "";
  // The checkout summary only sticks if the page is actually taller than the
  // viewport. This is the kind of content a real payment form supplies.
  const filler = /contact.*payment/i.test(section.name)
    ? `<div data-filler style="height: 900px"></div>`
    : /^content$/i.test(section.name)
      ? `<div data-filler style="height: 1500px"></div>`
      : "";

  return `<section class="${escapeHtml(section.classes.section)} ${escapeHtml(section.placement ?? "")}" data-id="${slug(section.name)}" data-name="${escapeHtml(section.name)}" data-order="${section.order}" data-region="${section.region}">
    <div class="${escapeHtml(section.classes.container)}" data-container>
      <div class="${escapeHtml(section.classes.grid)}" data-content>
        <${headingTag} class="${escapeHtml(section.classes.heading)}">${escapeHtml(section.name)}</${headingTag}>
        <p class="${escapeHtml(section.classes.body)}">${escapeHtml(section.purpose)} A short, concrete sentence that shows the value without inventing proof.</p>
        ${form}
        ${cta}
        ${card}
        ${media}
        ${filler}
      </div>
    </div>
  </section>`;
}

async function compileCss(markup: string, design: DesignFixture["design"]): Promise<string> {
  const config: Config = {
    content: [{ raw: markup, extension: "html" }],
    theme: { extend: design.tokens.tailwind.theme.extend },
  };
  const result = await postcss([
    tailwindcss(config),
  ]).process(
    `${design.tokens.css}\n@tailwind base;\n@tailwind components;\n@tailwind utilities;`,
    { from: undefined },
  );
  return result.css;
}

export async function buildDesignFixtures(): Promise<Map<FixtureKey, DesignFixture>> {
  const fixtures = new Map<FixtureKey, DesignFixture>();

  for (const key of Object.keys(PAGE_TYPES) as FixtureKey[]) {
    const design = designPage(
      DesignPageInput.parse({ ...BASE, page_type: PAGE_TYPES[key] }),
    );
    const sections = design.sections
      .map((section, index) => sectionMarkup(section, index))
      .join("\n");
    // The page wrapper/grid classes must be scanned too: compiling only the
    // sections drops every `lg:grid-cols-*` utility at the page root.
    const page = `<div id="page" class="${escapeHtml(design.page.wrapper)} ${escapeHtml(design.page.grid)}" data-page-layout="${design.page.layout}">
    ${sections}
  </div>`;
    const css = await compileCss(page, design);
    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>design_page ${key}</title>
  <style>${css}</style>
</head>
<body>
  ${page}
</body>
</html>`;
    fixtures.set(key, { design, html });
  }

  return fixtures;
}
