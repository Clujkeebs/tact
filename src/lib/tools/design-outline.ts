import type { SectionStructure } from "../../data/design-layouts";
import type { HeroForm } from "../../data/design-subjects";

/**
 * Outline markup for get_layout_patterns: semantic HTML with structure only.
 *
 * No colours, type, sample copy or brand names. Every `{slot}` is a fact the
 * owner supplies, so nothing here can be shipped by accident as if it were real.
 */

const WRAP = "mx-auto w-full max-w-6xl px-6";
const action = `<a href="{url}" class="inline-flex min-h-11 items-center px-5">{primary action}</a>`;
const figure = (ratio: string) => `<img src="{photo}" alt="{what it shows}" class="${ratio} w-full object-cover">`;
const field = `<label for="{id}">{label}</label>\n<input id="{id}" name="{name}" class="min-h-11 w-full px-3">`;

const HERO: Partial<Record<HeroForm, string>> = {
  photo: figure("aspect-[4/3]"),
  product: figure("aspect-[16/10]"),
  schedule: `<ul>\n  <li class="grid grid-cols-[5rem_1fr_auto] gap-4 py-4"><time>{time}</time><span>{session}</span><a href="{url}">{book}</a></li>\n</ul>`,
  menu: `<h2>{menu heading}</h2>\n<dl>\n  <div class="flex gap-3"><dt class="flex-1">{item}</dt><dd>{price}</dd></div>\n</dl>`,
  code: `<pre class="overflow-x-auto"><code>{command and its real output}</code></pre>`,
  demo: `<form class="flex flex-col gap-3">\n${field}\n<button class="min-h-11">{run it}</button>\n</form>\n<output aria-live="polite">{result}</output>`,
  form: `<form class="flex flex-col gap-3">\n${field}\n<button class="min-h-11">{primary action}</button>\n</form>`,
  catalogue: `<ul class="grid grid-cols-2 gap-4 lg:grid-cols-4">\n  <li><a href="{url}">${figure("aspect-square")}<span>{product}</span> <span>{price}</span></a></li>\n</ul>`,
  index: `<ol>\n  <li class="py-4"><a href="{url}">{title}</a> <time>{date}</time></li>\n</ol>`,
  letter: `<p>{three or four sentences in the first person}</p>\n<p>{name}, {role}</p>`,
  proof: `<blockquote>{a real quotation}</blockquote>\n<p>{name and source}</p>`,
};

const items = (inner: string, grid: string) => `<ul class="${grid}">\n  <li>${inner}</li>\n</ul>`;
const BODY: Record<Exclude<SectionStructure, "nav" | "hero" | "footer">, string> = {
  table: HERO.schedule!,
  ruled: items("<h3>{title}</h3><p>{detail}</p>", "divide-y"),
  menu: HERO.menu!.replaceAll("h2", "h3"),
  list: items("<h3>{name}</h3><p>{what it means for the visitor}</p>", "grid gap-8 md:grid-cols-2"),
  products: HERO.catalogue!,
  tiles: items(`<a href="{url}">${figure("aspect-[4/3]")}<h3>{name}</h3></a>`, "grid gap-4 md:grid-cols-3"),
  gallery: items(`<figure>${figure("aspect-[4/3]")}<figcaption>{what and where}</figcaption></figure>`, "grid grid-cols-2 gap-3 md:grid-cols-3"),
  split: `<p>{two short paragraphs}</p>\n${figure("aspect-[4/3]")}`,
  people: items(`${figure("aspect-[4/5]")}<h3>{name}</h3><p>{role}</p>`, "grid grid-cols-2 gap-6 md:grid-cols-3"),
  steps: `<ol class="grid gap-6 md:grid-cols-3">\n  <li><h3>{step}</h3><p>{what happens}</p></li>\n</ol>`,
  figure: `<figure>${figure("aspect-[16/9]")}<figcaption>{what the visitor is looking at}</figcaption></figure>`,
  code: HERO.code!,
  output: HERO.code!,
  pricing: items("<h3>{option}</h3><p>{price and unit}</p><p>{what is included}</p>", "grid gap-6 md:grid-cols-2 lg:grid-cols-3"),
  quote: HERO.proof!,
  faq: `<details class="py-4"><summary>{question}</summary><p>{answer}</p></details>`,
  form: HERO.form!,
  band: action,
  visit: `<address>{address}</address>\n<a href="tel:{number}">{phone}</a>\n<dl>\n  <div class="flex justify-between"><dt>{day}</dt><dd>{hours}</dd></div>\n</dl>`,
};

export interface OutlineSection {
  name: string;
  structure: SectionStructure;
  hero?: HeroForm;
}

const indent = (text: string, by: string) => text.split("\n").map((line) => by + line).join("\n");

export function outlineMarkup(sections: OutlineSection[]): string {
  return sections
    .map(({ name, structure, hero }) => {
      if (structure === "nav") {
        return `<header>\n  <nav aria-label="Main" class="${WRAP} flex flex-wrap items-center justify-between gap-4 py-4">\n    <a href="/">{name}</a>\n    ${action}\n  </nav>\n</header>`;
      }
      if (structure === "footer") return `<footer class="${WRAP} py-12">{contact, hours or address, legal links}</footer>`;
      const id = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const inner =
        structure === "hero"
          ? `<h1>{headline}</h1>\n<p>{one sentence}</p>\n${hero === "form" || hero === "demo" ? "" : `${action}\n`}${HERO[hero ?? "headline"] ?? "<p>{one practical fact}</p>"}`
          : `<h2 id="${id}">{${name.toLowerCase()} heading}</h2>\n${BODY[structure]}`;
      const label = structure === "hero" ? "" : ` aria-labelledby="${id}"`;
      return `<section${label} class="${WRAP} py-16">\n${indent(inner, "  ")}\n</section>`;
    })
    .join("\n\n");
}
