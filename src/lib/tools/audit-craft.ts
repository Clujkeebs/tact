import type { CheerioAPI } from "cheerio";
import type { Element } from "domhandler";
import { contrastRatio, toHex } from "../wcag";
import { equalColumns, fontPx, hueOf, isColourWash, readStyles, solidColour, splitTop, toPx, type Solid, type Styles } from "./audit-css";

/**
 * The craft half of audit_page: the habits that make a page look generated,
 * and the floor a finished page stands on, read from HTML and the CSS in the
 * page. Each check answers with evidence that quotes the page, or null.
 *
 * A habit is not a mistake in itself. One centred section, one icon row or one
 * small label can be the right choice, so every check asks for the habit to
 * run through the page before it speaks, and leaves out what is really
 * content: prices, opening hours, product photographs, menus, real sources.
 */

export interface CraftEvidence {
  eyebrows: string | null;
  cardGrids: string | null;
  iconCards: string | null;
  gradients: string | null;
  headlineAccent: string | null;
  centred: string | null;
  families: string | null;
  ctaArrows: string | null;
  claims: string | null;
  quotes: string | null;
  placeholder: string | null;
  lineLength: string | null;
  focus: string | null;
  motion: string | null;
  /** Text and background pairs below WCAG AA, worst first. */
  contrast: string | null;
  /** True when running text, not only a label, is below AA. */
  contrastBody: boolean;
  /** Why no pair could be measured, when none could. */
  contrastUnread: string | null;
  stockLook: string | null;
  dotMetas: string | null;
  vagueHeadline: string | null;
  /** Fixed widths and column counts in the page's CSS, for the fixed-width check. */
  fixedCss: string[];
  /** True when the page links stylesheets the audit cannot read. */
  cssUnread: boolean;
  /** The first quoted testimonial or customer number, whether or not it is sourced. */
  hasQuote: boolean;
}

const HEADINGS = "h1,h2,h3,h4,h5,h6";
const BUTTON_CLASS = /(?:^|[\s_-])(?:btn|button|cta)(?:$|[\s_-])/i;
const ARROW = /[\u2190-\u2193\u2196-\u2199\u2794\u279C-\u27BE\u27F5-\u27FA\u2B95\u203A\u00BB]\uFE0E?\s*$|(?:->|=>)\s*$/;
const EMOJI = /^(?:\p{Extended_Pictographic}|[\u2600-\u27BF])/u;
const DATE = /\b(?:19|20)\d\d\b|\b(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\b\.?|\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/i;
const SOURCE = /\b(?:source|according to|as of|measured|surveyed|audited|counted|published|report(?:ed)?|study|companies house|registered)\b/i;

const PLACEHOLDER_BRANDS = [
  "acme", "acme corp", "acme inc", "globex", "initech", "umbrella", "umbrella corp", "hooli", "soylent", "soylent corp", "stark industries", "wayne enterprises",
  "wonka industries", "contoso", "fabrikam", "northwind", "pied piper", "vandelay", "vandelay industries", "cyberdyne", "massive dynamic", "tyrell corp", "oscorp", "aperture", "dunder mifflin",
  "techcorp", "company name", "your logo", "company logo", "client logo", "brand name", "logoipsum", "sisyphus", "circooles", "command+r",
];
/** Some are also ordinary words or real firms, so it takes two different ones to count. */
const PLACEHOLDER_SET = new Set(PLACEHOLDER_BRANDS);

const COPY_PLACEHOLDERS: RegExp[] = [
  /lorem ipsum dolor[^.]{0,40}/i,
  /\b(?:consectetur adipiscing elit|sed do eiusmod tempor)\b/i,
  /\[(?:your|insert|add|company|product|brand|name|city|headline|placeholder|todo|tbd)\b[^\]]{0,50}\]/i,
  /\{\{\s*[\w.]+\s*\}\}/,
  /\b(?:your (?:headline|tagline|text|copy|title|content|description|company name|brand name) (?:goes )?here|insert (?:text|headline|copy|image) here|add your (?:text|copy|headline) here|placeholder text|sample text)\b/i,
  /\bTODO:[^.]{0,40}/,
];

const CUSTOMER_WORDS = "customers|users|teams|companies|businesses|clients|developers|members|subscribers|reviews|ratings|downloads|brands|creators|people|founders|agencies";
const CUSTOMER_CLAIM = new RegExp(`\\b(\\d[\\d,.]*\\s?(?:k|m|bn?|million|thousand)?\\+?)\\s+(?:[a-z-]+\\s+){0,2}(?:${CUSTOMER_WORDS})\\b`, "gi");
const RATING_CLAIM = /\b[1-5]\.\d\s?(?:\/\s?5|out of 5|stars?\b|★|average\b)|★{4,5}/gi;
const STAT = /^[~<>≈+$£€]?\s?\d[\d.,]*\s?(?:k|m|bn?|x|%|\+|★|\/\s?5|ms|hrs?|h|s|min|days?|\/\s?7|million|billion)*(?=\s|$|[A-Z\p{L}])/iu;
const BOASTFUL = new RegExp(`[%+★]|\\d\\s?(?:k|m|bn?|x)\\b|/\\s?[57]\\b|\\b(?:${CUSTOMER_WORDS}|uptime|satisfaction|countries|faster|saved|processed|automated|delivered|served|projects|awards|happy|growth|accuracy|support)\\b`, "i");
const PRICE = /[$£€¥]\s?\d|\b\d+(?:[.,]\d\d)?\s?(?:usd|gbp|eur|per|\/\s?(?:mo|month|yr|year|night|person|head))\b/i;

/** Words that fit any company. A headline made only of these has not said what the page is about. */
const ANYONE = new Set(
  "a able about again ahead ai all always amazing an and any app apps are as at beautiful beautifully be been begin best better beyond big bigger bold boost brand brands bring brought build builder builders building built business businesses by calm can change clarity collaborate companies company complete confidence connect connected considered create creating creation create customer customers deliver delight deserve deserves designed different digital do doing done dream dreams drive easier easy effortless effortlessly elevate empower empowered empowering engage enterprise every everyone everything excellence experience experiences experts extraordinary fast faster feel feels finally focus for forward founders from fully future generation get give go goals great greater grow growing growth happen help helps how idea ideas imagine impact in innovate innovation innovative insight insights inspire intention intentional intelligence intelligent into is it its journey just launch lead leaders less level life like limitless limits love loved magic make makes made making matter matters mission modern modernise modernize moment momentum more most move moves moving need needs new next no of on one online operations our partner people perfect performance platform platforms possibilities possible potential power powered powerful powering powers present product productive productivity products progress purpose quality ready real reality reimagine reimagined results right run scale scaling seamless seamlessly secure service services shape ship should simple simpler simplified simplify smart smarter software solution solutions something stack start step story streamline streamlined strategy succeed success supercharge support take team teams tech technology than that the them there things think thinking this those through time to thoughtful together today tomorrow tool tools toward towards transform transforming trust trusted turn ultimate unified unleash unlock up us value vision want way we what when where which who why will win with without work workflow workflows working works world you your yours".split(" "),
);

const squash = (text: string) => text.replace(/\s+/g, " ").trim();
const clip = (text: string, max = 60) => {
  const chars = [...squash(text)];
  return chars.length > max ? `${chars.slice(0, max - 3).join("").trimEnd()}...` : chars.join("");
};
const quote = (text: string, max?: number) => `"${clip(text, max)}"`;
const wordCount = (text: string) => squash(text).split(" ").filter(Boolean).length;
const some = (items: string[], max = 3) => [...new Set(items)].slice(0, max).join(", ");

function classKey(el: Element): string {
  return `${el.tagName}.${(el.attribs.class ?? "").split(/\s+/).filter(Boolean).slice().sort().join(".")}`;
}

function childrenOf(el: Element): Element[] {
  return el.children.filter((child): child is Element => child.type === "tag");
}

/** The element's own first words, ignoring what its descendants say, for "does this node hold text". */
function directText(el: Element): string {
  return squash(el.children.map((child) => (child.type === "text" ? child.data : "")).join(" "));
}

/** How much of a page is read. Past this a document is a list or an attack, and the habits show long before it. */
const MAX_ELEMENTS = 12_000;
const MAX_HEADINGS = 200;
/** Text taken from one element, and the nodes walked to get it. */
const MAX_TEXT = 1600;
const MAX_NODES = 800;

/**
 * The page once walked: elements in document order with where each one starts
 * and ends, so "is this inside that" and "is this hidden" cost nothing.
 */
class Outline {
  readonly els: Element[] = [];
  private readonly span = new Map<Element, { from: number; to: number; hidden: boolean }>();
  private readonly texts = new Map<Element, [string, string]>();

  constructor($: CheerioAPI) {
    const body = $("body").get(0) as Element | undefined;
    if (!body) return;
    const hides = (el: Element) => /^(?:template|noscript|script|style|svg)$/.test(el.tagName) || el.attribs.hidden !== undefined || el.attribs["aria-hidden"] === "true" || el.attribs.role === "img" || (el.tagName === "dialog" && el.attribs.open === undefined);
    const stack: { el: Element; next: number }[] = [];
    const enter = (el: Element, hidden: boolean) => {
      this.span.set(el, { from: this.els.length, to: Infinity, hidden: hidden || hides(el) });
      this.els.push(el);
      stack.push({ el, next: 0 });
    };
    enter(body, false);
    while (stack.length > 0) {
      const top = stack[stack.length - 1];
      const child = top.el.tagName === "svg" ? undefined : top.el.children[top.next];
      const span = this.span.get(top.el)!;
      if (!child || this.els.length >= MAX_ELEMENTS) {
        span.to = this.els.length;
        stack.pop();
      } else {
        top.next += 1;
        if (child.type === "tag" || child.type === "script" || child.type === "style") enter(child as Element, span.hidden);
      }
    }
  }

  tagged(pattern: RegExp): Element[] {
    return this.els.filter((el) => pattern.test(el.tagName));
  }
  visible(el: Element): boolean {
    return this.span.get(el)?.hidden === false;
  }
  /** True when the element or one of its nearer ancestors has a tag that matches. */
  within(el: Element, tags: RegExp): boolean {
    let at: Element | null = el;
    for (let hop = 0; at && at.type === "tag" && hop < 60; hop += 1, at = at.parent as Element | null) if (tags.test(at.tagName)) return true;
    return false;
  }
  /** True when `el` is `box` or inside it. */
  inside(box: Element, el: Element): boolean {
    const outer = this.span.get(box);
    const inner = this.span.get(el);
    return Boolean(outer && inner && inner.from >= outer.from && inner.from < outer.to);
  }
  /** What the element says, as [run together, one space between nodes]: `<b>10+</b><i>teams</i>` reads "10+teams" and "10+ teams". */
  private read(el: Element): [string, string] {
    const held = this.texts.get(el);
    if (held) return held;
    const parts: string[] = [];
    let size = 0;
    let nodes = 0;
    const stack: Element["children"] = [el];
    while (stack.length > 0 && size < MAX_TEXT && nodes < MAX_NODES) {
      const node = stack.pop()!;
      nodes += 1;
      if (node.type === "text") {
        parts.push(node.data.slice(0, MAX_TEXT));
        size += squash(parts[parts.length - 1]).length;
      } else if (node.type === "tag" && !/^(?:svg|template|noscript)$/.test((node as Element).tagName)) {
        if ((node as Element).tagName === "br") parts.push(" ");
        const kids = (node as Element).children;
        for (let i = Math.min(kids.length, MAX_NODES) - 1; i >= 0; i -= 1) stack.push(kids[i]);
      }
    }
    const read: [string, string] = [squash(parts.join("")), squash(parts.join(" "))];
    this.texts.set(el, read);
    return read;
  }
  text(el: Element): string {
    return this.read(el)[0];
  }
  spaced(el: Element): string {
    return this.read(el)[1];
  }
}

export function craftEvidence($: CheerioAPI, brand: string): CraftEvidence {
  const styles = readStyles($);
  const page = new Outline($);
  const visible = (el: Element) => page.visible(el);
  const text = (el: Element) => page.text(el);
  const spaced = (el: Element) => page.spaced(el);

  const headings = page.tagged(/^h[12]$/).filter((el) => visible(el) && text(el)).slice(0, MAX_HEADINGS);
  const sections = pageSections(page, headings);
  const sectionSet = new Set(sections);
  const sectionOf = (el: Element): Element | null => {
    let at: Element | null = el;
    for (let hop = 0; at && hop < 60; hop += 1, at = at.parent as Element | null) if (sectionSet.has(at)) return at;
    return null;
  };

  const groups = repeatedGroups($, page, styles);
  return {
    eyebrows: eyebrows(headings),
    ...cards(),
    gradients: gradients(),
    headlineAccent: headlineAccent(),
    centred: centred(),
    families: families(),
    ctaArrows: ctaArrows(),
    claims: claims(),
    ...quotes(),
    placeholder: placeholder(),
    lineLength: lineLength(),
    focus: focus(),
    motion: motion(),
    ...contrast(),
    stockLook: stockLook(),
    dotMetas: dotMetas(),
    vagueHeadline: vagueHeadline(),
    fixedCss: fixedCss(),
    cssUnread: styles.external > 0,
  };

  function eyebrows(all: Element[]): string | null {
    const found: string[] = [];
    let looked = 0;
    for (const heading of all) {
      looked += 1;
      const before = $(heading).prev().get(0) as Element | undefined;
      if (!before || !visible(before) || $(before).is(`${HEADINGS},nav,ul,ol,figure,img,picture,form,table,a[href]`)) continue;
      const label = text(before);
      if (!label || label.length > 48 || wordCount(label) > 6 || $(before).find("time,img,a[href],input").length > 0) continue;
      // A date, a price or "Step 2" tells the reader something the heading does not.
      if (DATE.test(label) || PRICE.test(label) || /^(?:step|part|chapter|week|day|stage|phase)\s+\w+$/i.test(label)) continue;
      const holder = directText(before) ? before : (($(before).find("*").toArray() as Element[]).find((el) => directText(el)) ?? before);
      const letters = label.replace(/[^\p{L}]/gu, "");
      const caps = styles.get(holder, "text-transform").includes("uppercase") || (letters.length >= 3 && letters === letters.toUpperCase() && letters !== letters.toLowerCase());
      const spacing = toPx(styles.get(holder, "letter-spacing"), 12) ?? 0;
      if (caps && spacing >= 0.4) found.push(label);
    }
    return found.length >= 3 && found.length >= looked / 2
      ? `${found.length} of ${looked} headings sit under a small spaced capitals label: ${some(found.map((label) => quote(label, 30)))}.`
      : null;
  }

  function cards(): { cardGrids: string | null; iconCards: string | null } {
    const boxed = groups.filter((group) => group.boxed && group.columns && !group.goods && group.titles.length >= group.items.length / 2 && group.items.every((item) => wordCount(spaced(item)) >= 4));
    // The same box style is one card design, whatever the class is called.
    const bySkin = new Map<string, { sections: Set<Element>; titles: string[]; name: string }>();
    for (const group of boxed) {
      const section = sectionOf(group.parent);
      if (!section) continue;
      const held = bySkin.get(group.skin) ?? { sections: new Set<Element>(), titles: [], name: group.items[0].attribs.class ?? group.items[0].tagName };
      held.sections.add(section);
      held.titles.push(group.titles[0] || text(group.items[0]));
      bySkin.set(group.skin, held);
    }
    const body = sections.filter((section) => !headings.some((el) => el.tagName === "h1" && page.inside(section, el))).length || sections.length;
    const worst = [...bySkin.values()].sort((a, b) => b.sections.size - a.sections.size)[0];
    const cardGrids = worst && worst.sections.size >= 3 && worst.sections.size >= body / 2
      ? `${worst.sections.size} of ${body} sections below the hero are a grid of the same card (class ${quote(worst.name, 40)}), opening with ${some(worst.titles.map((title) => quote(title, 32)))}.`
      : null;

    const iconLed = groups.filter((group) => group.icons && group.columns && group.titles.length === group.items.length && !group.goods && group.items.length % 3 === 0);
    // Anything that shows rather than describes: photographs, tables, code, menus, a working form.
    const shown = page.els
      .filter((el) => (/^(?:img|picture|video|table|pre|dl|canvas|iframe|audio|select|textarea)$/.test(el.tagName) || (el.tagName === "input" && el.attribs.type === "range")) && visible(el) && !page.within(el, /^(?:header|nav|footer)$/) && !iconLed.some((group) => page.inside(group.parent, el)) && !isSmallImage(el)).length
      + groups.filter((group) => group.goods).length;
    const iconCards = iconLed.length > 0 && (shown === 0 || (iconLed.length >= 2 && iconLed.length >= shown))
      ? `${iconLed.length === 1 ? "The page explains itself with one row" : `${iconLed.length} rows`} of ${iconLed[0].items.length} equal cards, each an icon, a title and a line of text: ${some(iconLed[0].titles.map((title) => quote(title, 32)))}.${shown === 0 ? " Nothing on the page shows the thing itself: no photograph, table, code or working example." : ""}`
      : null;
    return { cardGrids, iconCards };
  }

  function gradients(): string | null {
    const words: string[] = [];
    const painted = new Set<Element>();
    const names: string[] = [];
    for (const el of page.els) {
      const image = styles.own(el, "background-image");
      if (!image || image === "none" || !isColourWash(image) || !visible(el)) continue;
      const label = text(el);
      if (/\btext\b/.test(styles.own(el, "background-clip"))) {
        if (label && (page.within(el, /^h[123]$/) || headings.some((heading) => page.inside(el, heading)))) words.push(label);
        continue;
      }
      // An empty box painted with a gradient may be a drawing; a wash sits behind words.
      if (!label) continue;
      const place = $(el).is("body,html,main") ? el : sectionOf(el) ?? el;
      if (!painted.has(place)) names.push(`${el.tagName}${el.attribs.class ? `.${el.attribs.class.trim().split(/\s+/)[0]}` : ""}`);
      painted.add(place);
    }
    const parts = [
      ...(words.length > 0 ? [`gradient-filled text in ${words.length === 1 ? "a heading" : `${words.length} headings`} (${some(words.map((word) => quote(word, 30)))})`] : []),
      ...(painted.size >= (words.length > 0 ? 1 : 3) ? [`colour gradients behind ${painted.size} ${painted.size === 1 ? "part" : "parts"} of the page (${some(names)})`] : []),
    ];
    return parts.length > 0 ? `Found ${parts.join(" and ")}.` : null;
  }

  function headlineAccent(): string | null {
    const h1 = headings.find((el) => el.tagName === "h1");
    if (!h1) return null;
    const whole = text(h1);
    const base = { color: styles.get(h1, "color"), style: styles.get(h1, "font-style") || "normal" };
    for (const el of page.tagged(/^(?:span|em|i|strong|b|mark)$/).filter((part) => page.inside(h1, part))) {
      const part = text(el);
      if (!visible(el) || !part || part.length > whole.length * 0.6 || wordCount(whole) < 3) continue;
      const colour = styles.own(el, "color");
      const italic = (styles.own(el, "font-style") || (/^(?:em|i)$/.test(el.tagName) && styles.external === 0 ? "italic" : "")).includes("italic") && !base.style.includes("italic");
      const clipped = /\btext\b/.test(styles.own(el, "background-clip"));
      const marked = el.tagName === "mark" || (/gradient/.test(styles.own(el, "background-image")) && !clipped);
      const recoloured = Boolean(colour) && !/^(?:inherit|currentcolor)$/i.test(colour) && colour !== base.color;
      if (!italic && !clipped && !marked && !recoloured) continue;
      const how = clipped ? "a gradient" : italic ? "italic" : marked ? "a highlight" : "a different colour";
      return `The h1 ${quote(whole, 80)} sets ${quote(part, 40)} in ${how}.`;
    }
    return null;
  }

  function centred(): string | null {
    const blocks = page.tagged(/^(?:h[123]|p)$/).slice(0, 400).filter((el) => visible(el) && !page.within(el, /^(?:footer|nav|button|a)$/) && wordCount(text(el)) >= 3);
    const middle = blocks.filter((el) => styles.get(el, "text-align") === "center");
    const titles = middle.filter((el) => el.tagName === "h2");
    const share = middle.length / Math.max(1, blocks.length);
    const h2s = blocks.filter((el) => el.tagName === "h2");
    // Cards inside a centred section are often left aligned; the section openings are what the eye follows down the page.
    const openings = h2s.length >= 4 && titles.length >= h2s.length * 0.8 && styles.get(headings[0], "text-align") === "center";
    return (blocks.length >= 8 && titles.length >= 3 && share >= 0.75) || openings
      ? `${titles.length} of ${h2s.length} section headings${share >= 0.75 ? ` and ${Math.round(share * 100)}% of all headings and paragraphs` : ", and the hero,"} are centred, from ${quote(text(titles[0]), 36)} to ${quote(text(titles[titles.length - 1]), 36)}.`
      : null;
  }

  function families(): string | null {
    const used = new Map<string, { name: string; words: number; places: number }>();
    for (const el of page.tagged(/^(?:h[1-4]|p|li|a|span|strong|b|em|small|label|t[dh]|d[td]|blockquote|figcaption|div)$/).slice(0, 3000)) {
      const own = directText(el);
      if (!own || !visible(el) || page.within(el, /^(?:code|pre|kbd|samp|button)$/)) continue;
      const first = splitTop(styles.get(el, "font-family"), ",")[0]?.replace(/["']/g, "").trim() ?? "";
      if (!first || /var\(|icon|symbol|mono|code|courier|consolas|menlo|emoji/i.test(first)) continue;
      // Cuts of one superfamily (Barlow and Barlow Semi Condensed) read as one voice.
      const key = /^(?:ui-|system-ui|-apple-system|blinkmacsystemfont|segoe|sans-serif|serif|arial|helvetica|roboto$|inherit|initial)/i.test(first)
        ? "system"
        : first.toLowerCase().replace(/\b(?:semi|extra|ultra)?\s?(?:condensed|expanded|narrow|compressed|display|text|variable|headline|micro|deck|sans|serif|flex|pro|next|vf|\d+pt)\b/g, "").replace(/\s+/g, " ").trim() || first.toLowerCase();
      const held = used.get(key) ?? { name: first, words: 0, places: 0 };
      held.words += wordCount(own);
      held.places += 1;
      used.set(key, held);
    }
    // A wordmark in its own face is a logo, not a third family.
    const real = [...used.values()].filter((family) => family.places >= 2 && family.words >= 12);
    return real.length > 2 ? `${real.length} typefaces carry text: ${real.sort((a, b) => b.words - a.words).map((family) => `${family.name} (${family.words} words)`).slice(0, 5).join(", ")}.` : null;
  }

  function ctaArrows(): string | null {
    const drawn = new Set<Element>();
    for (const rule of styles.rules) {
      if (!/:{1,2}(?:after|before)/.test(rule.selector)) continue;
      const content = rule.decls.get("content") ?? "";
      if (!/[\u2192\u2197\u203A\u00BB\u279C]|\\(?:2192|2197|203a|bb|279c)/i.test(content)) continue;
      for (const el of styles.match(rule.selector.replace(/:{1,2}(?:after|before)/g, ""))) drawn.add(el);
    }
    const buttons = page.els.filter((el) => (el.tagName === "button" || el.attribs.role === "button" || (el.tagName === "a" && el.attribs.href !== undefined)) && visible(el) && !page.within(el, /^(?:footer)$/) && text(el) && (el.tagName === "button" || el.attribs.role === "button" || BUTTON_CLASS.test(el.attribs.class ?? "") || styles.own(el, "border-radius") !== "" && Boolean(styles.own(el, "background-color") || styles.own(el, "border") || styles.own(el, "background-image"))));
    const pointed = buttons.filter((el) => ARROW.test(text(el)) || drawn.has(el) || $(el).find("svg").filter((_, svg) => /arrow|chevron-right/i.test(`${$(svg).attr("class") ?? ""} ${$(svg).attr("data-lucide") ?? ""} ${$(svg).attr("aria-label") ?? ""}`)).length > 0);
    return pointed.length >= 3 && pointed.length >= buttons.length * 0.6
      ? `${pointed.length} of ${buttons.length} buttons end in an arrow: ${some(pointed.map((el) => quote(text(el), 30)), 4)}.`
      : null;
  }

  function claims(): string | null {
    // A link away from the page, a named source or a date gives the reader something to check.
    const sourced = (el: Element) => {
      const words = spaced(el);
      return DATE.test(words) || SOURCE.test(words) || $(el).find("cite,time,sup a").length > 0 || $(el).find("a[href]").toArray().some((a) => /^https?:|source|report|stud(?:y|ies)|review|case|status|method|proof/i.test($(a).attr("href") ?? ""));
    };
    for (const group of groups) {
      if (group.items.length < 3 || group.items.length > 8) continue;
      const lines = group.items.map(spaced);
      const numbers = lines.filter((line) => line.length <= 90 && STAT.test(line) && !PRICE.test(line) && !/^\d{1,2}[:.]\d\d(?![\d%])/.test(line));
      if (numbers.length < 3 || numbers.length < lines.length - 1 || numbers.filter((line) => BOASTFUL.test(line)).length < 2) continue;
      // Shares that add up to a whole are a breakdown, not a boast.
      const shares = numbers.map((line) => Number(line.match(/^([\d.]+)\s?%/)?.[1] ?? NaN));
      if (shares.every((share) => !Number.isNaN(share)) && Math.abs(shares.reduce((sum, share) => sum + share, 0) - 100) <= 5) continue;
      if (sourced(group.parent) || ($(group.parent).parent().is("section,div") && spaced($(group.parent).parent().get(0) as Element).length < 600 && sourced($(group.parent).parent().get(0) as Element))) continue;
      return `A row of ${numbers.length} numbers with no source, date or link: ${some(numbers.map((line) => quote(line, 40)), 4)}.`;
    }
    const loose: string[] = [];
    for (const el of page.tagged(/^(?:h[123]|p|li|span|div|small|strong)$/)) {
      if (!directText(el) || !visible(el) || page.within(el, /^(?:footer|pre|code)$/)) continue;
      const line = text(el);
      if (line.length > 400) continue;
      const found = [...line.matchAll(CUSTOMER_CLAIM)].filter((m) => Number(m[1].replace(/[^\d.]/g, "")) >= 100 || /[km]|million|thousand/i.test(m[1])).map((m) => m[0]).concat([...line.matchAll(RATING_CLAIM)].map((m) => m[0]));
      if (found.length > 0 && !sourced(el)) loose.push(...found);
    }
    const distinct = [...new Set(loose.map((claim) => squash(claim)))];
    return distinct.length >= 2 ? `${distinct.length} customer or rating claims with no source, date or link: ${some(distinct.map((claim) => quote(claim, 40)), 4)}.` : null;
  }

  function quotes(): { quotes: string | null; hasQuote: boolean } {
    const loose: string[] = [];
    let total = 0;
    let last: Element | null = null;
    for (const el of page.tagged(/^(?:blockquote|q|p|div|li)$/)) {
      if (total >= 40) break;
      if (!visible(el) || (last && page.inside(last, el)) || page.within(el, /^(?:pre|code|footer|table)$/)) continue;
      const isQuote = /^(?:blockquote|q)$/.test(el.tagName);
      if (!isQuote && !directText(el)) continue;
      const line = text(el);
      if (line.length > 1200) continue;
      const m = line.match(/["\u201C\u00AB]([^"\u201D\u00BB]{24,})["\u201D\u00BB]\s*([\s\S]*)$/);
      const words = isQuote ? line : m?.[1] ?? "";
      if (wordCount(words) < 5) continue;
      const box = quoteBox($, page, el);
      let rest = isQuote ? squash(spaced(box).replace(spaced(el), " ")) : squash(`${m?.[2] ?? ""} ${spaced(box).replace(spaced(el), " ")}`);
      if (!rest) {
        // Signed in the line below, with no wrapper around the two.
        const below = $(el).next().get(0) as Element | undefined;
        if (below && !/^h\d$/.test(below.tagName) && text(below).length <= 80) rest = spaced(below);
      }
      const signed = /^[\s\-\u2013\u2014~,.]*(?:\p{Lu}[\p{L}'\u2019.-]*)(?:\s+(?:\p{Lu}[\p{L}'\u2019.-]*|de|van|von|da))+/u.test(rest) || (isQuote && /[\u2013\u2014-]\s*\p{Lu}[\p{L}'.-]+(?:\s\p{Lu}|,)[^.]{0,60}$/u.test(line));
      const context = /testimonial|review|customer|quote/i.test(`${el.attribs.class ?? ""} ${box.attribs.class ?? ""}`);
      if (!signed && !context) continue;
      if (rest.length > 160 && !m?.[2] && !context) continue;
      last = el;
      total += 1;
      const linked = $(box).add($(box).next().filter("p,cite,footer,div")).find("a[href]").toArray().concat($(box).is("a[href]") ? [box] : []).some((a) => !/^#?$/.test($(a).attr("href") ?? "")) || Boolean($(el).attr("cite")) || $(box).find("[cite]").length > 0;
      if (!linked) loose.push(`${quote(words, 60)}${rest ? `, signed ${quote(rest.replace(/^[\s\-\u2013\u2014,.]+/, ""), 40)}` : ""}`);
    }
    return {
      hasQuote: total > 0,
      quotes: loose.length > 0 ? `${loose.length === 1 ? "A customer quote links" : `${loose.length} customer quotes link`} to nobody who can confirm ${loose.length === 1 ? "it" : "them"}: ${loose.slice(0, 2).join("; ")}.` : null,
    };
  }

  function placeholder(): string | null {
    const found: string[] = [];
    const all = page.els.filter((el) => visible(el) && !/^(?:pre|code|kbd|samp|textarea)$/.test(el.tagName) && !page.within(el, /^(?:pre|code|kbd|samp)$/)).map(directText).filter(Boolean).join(" ").slice(0, 200_000);
    for (const pattern of COPY_PLACEHOLDERS) {
      const m = all.match(pattern);
      if (m) found.push(m[0]);
    }
    const own = brand.toLowerCase();
    const names: string[] = [];
    for (const el of page.tagged(/^(?:span|li|div|p|small|strong|b|a|figcaption|img|svg)$/)) {
      if (page.within(el, /^(?:pre|code|nav|label)$/)) continue;
      const raw = squash(el.attribs.alt ?? el.attribs["aria-label"] ?? directText(el));
      if (!raw || raw.length > 60) continue;
      const key = raw.toLowerCase().replace(/\s+logo$|^logo of\s+/, "").replace(/[.,]$/, "");
      const company = key.split(/,\s*|\bat\s+/).pop()!.trim();
      for (const name of [key, company]) if ((PLACEHOLDER_SET.has(name) || /^(?:logo|company|client|brand|partner)\s*#?\d$/.test(name)) && !own.includes(name)) names.push(raw);
    }
    const brands = [...new Set(names)];
    if (brands.length >= 2) found.push(...brands.slice(0, 6));
    const images = page.tagged(/^img$/).map((el) => el.attribs.src ?? "").filter((src) => /(?:via\.placeholder|placehold\.(?:co|it)|placekitten|dummyimage|placeimg|picsum\.photos)/i.test(src));
    if (images.length > 0) found.push(images[0]);
    return found.length > 0 ? `Stand-ins presented as real content: ${some(found.map((item) => quote(item, 60)), 6)}.` : null;
  }

  function contrast(): { contrast: string | null; contrastBody: boolean; contrastUnread: string | null } {
    const none = { contrast: null, contrastBody: false };
    // Another stylesheet can recolour anything this one says.
    if (styles.external > 0) return { ...none, contrastUnread: null };
    const over = (top: Solid, under: Solid): Solid => [0, 1, 2].map((i) => Math.round(top[i] * top[3] + under[i] * (1 - top[3]))).concat(1) as Solid;
    /** The solid colour behind an element, or null when a picture, a gradient or a layer above another decides it. */
    const grounds = new Map<Element, Solid | null>();
    const ground = (el: Element): Solid | null => {
      const chain: Element[] = [];
      let result: Solid | null = [255, 255, 255, 1];
      for (let at: Element | null = el; at && at.type === "tag" && chain.length < 100; at = at.parent as Element | null) {
        if (grounds.has(at)) {
          result = grounds.get(at)!;
          break;
        }
        chain.push(at);
      }
      for (const at of chain.reverse()) {
        const image = styles.own(at, "background-image");
        const fill = styles.own(at, "background-color");
        const colour = fill && !/^(?:none|initial|unset|inherit)$/i.test(fill) ? solidColour(fill) : ([0, 0, 0, 0] as Solid);
        if (colour?.[3] === 1 && (!image || image === "none")) result = colour;
        else if (!colour || (image && image !== "none") || styles.opaque(at) || /absolute|fixed/.test(styles.own(at, "position"))) result = null;
        else if (result && colour[3] > 0) result = over(colour, result);
        // Faded, blended or filtered: the eye sees another colour than the one written down.
        if (/^0?\.\d|^\d\d?%/.test(styles.own(at, "opacity")) || !/^(?:|none|normal)$/.test(styles.own(at, "mix-blend-mode")) || !/^(?:|none)$/.test(styles.own(at, "filter"))) result = null;
        // A picture beside the words may lie under them.
        if (result && childrenOf(at).some((child) => /^(?:img|picture|video|canvas)$/.test(child.tagName) && /absolute|fixed/.test(styles.own(child, "position")))) result = null;
        grounds.set(at, result);
      }
      return result;
    };
    const pairs = new Map<string, { words: number; ratio: number; need: number; says: string; running: boolean }>();
    let judged = 0;
    let running = 0;
    let unknown = 0;
    for (const el of page.tagged(/^(?:h[1-6]|p|li|a|button|span|strong|b|em|small|label|t[dh]|d[td]|blockquote|figcaption|div|time|summary|legend)$/).slice(0, 4000)) {
      const own = directText(el);
      if (!own || !/[\p{L}\p{N}]/u.test(own) || !visible(el) || el.attribs.disabled !== undefined || styles.own(el, "display") === "none" || styles.get(el, "visibility") === "hidden") continue;
      const said = wordCount(own);
      const written = styles.get(el, "color");
      // An unstyled link keeps the browser's blue, which passes on white and is not the author's choice.
      if (el.tagName === "a" && !styles.own(el, "color")) continue;
      const colour = written ? solidColour(written) : ([0, 0, 0, 1] as Solid);
      const under = colour && colour[3] > 0 && !styles.opaque(el) ? ground(el) : null;
      if (!colour || !under) {
        unknown += said;
        continue;
      }
      const seen = over(colour, under);
      const rgb = ([r, g, b]: Solid) => ({ r, g, b });
      const ratio = contrastRatio(rgb(seen), rgb(under));
      // Text the same colour as its ground is almost always sitting on something this audit did not see.
      if (ratio < 1.1) {
        unknown += said;
        continue;
      }
      const size = fontPx(styles, el);
      const heavy = /^h[1-6]$/.test(el.tagName) ? !/^[1-5]\d\d$|normal/.test(styles.get(el, "font-weight")) : /^(?:[7-9]\d\d|bold)/.test(styles.get(el, "font-weight"));
      const fallback = el.tagName === "h1" || el.tagName === "h2" ? 24 : 16;
      const px = size === 16 && !styles.own(el, "font-size") ? fallback : size;
      const need = px >= 24 || (px >= 18.66 && heavy) ? 3 : 4.5;
      const text = need === 4.5 && said >= 6;
      judged += said;
      if (text) running += said;
      if (ratio >= need) continue;
      const key = `${toHex(rgb(seen))} on ${toHex(rgb(under))}`;
      const held = pairs.get(key) ?? { words: 0, ratio, need, says: own, running: false };
      held.words += said;
      held.running ||= text;
      pairs.set(key, held);
    }
    if (judged === 0) return { ...none, contrastUnread: unknown > 0 ? "No text could be measured: its colour or background comes from a picture, a gradient or a value this audit cannot read." : null };
    if (pairs.size === 0) return { ...none, contrastUnread: unknown > judged ? `Only ${judged} of ${judged + unknown} words sit on a plain colour this audit can read, and those pass. Check the rest by eye, above all text over pictures.` : null };
    const worst = [...pairs].sort((a, b) => a[1].ratio - b[1].ratio);
    const faint = worst.filter(([, pair]) => pair.running).reduce((sum, [, pair]) => sum + pair.words, 0);
    return {
      contrast: `${worst.slice(0, 3).map(([key, pair]) => `${key} is ${pair.ratio}:1 and needs ${pair.need}:1 (${quote(pair.says, 40)})`).join("; ")}${worst.length > 3 ? `; and ${worst.length - 3} more pairs` : ""}.`,
      contrastBody: faint >= 12 && faint >= running * 0.2,
      contrastUnread: null,
    };
  }

  function stockLook(): string | null {
    let ground: Solid | null = null;
    for (const el of page.els) {
      if (!/^(?:body|main|div)$/.test(el.tagName)) break;
      const fill = solidColour(styles.own(el, "background-color") || "none");
      if (fill?.[3] === 1) ground = fill;
      if (ground || page.els.indexOf(el) > 6) break;
    }
    if (!ground) {
      const root = ($("html").get(0) as Element | undefined) ?? null;
      const fill = root ? solidColour(styles.own(root, "background-color") || "none") : null;
      if (fill?.[3] === 1) ground = fill;
    }
    const h1 = headings.find((el) => el.tagName === "h1");
    if (!ground || !h1) return null;
    const accents = new Map<string, Solid>();
    for (const el of page.els.slice(0, 4000)) {
      if (!visible(el)) continue;
      for (const prop of ["background-color", "color"] as const) {
        const colour = solidColour(styles.own(el, prop) || "none");
        if (colour && colour[3] === 1 && hueOf(colour).s > 0.35 && hueOf(colour).l > 0.25 && hueOf(colour).l < 0.85) accents.set(toHex({ r: colour[0], g: colour[1], b: colour[2] }), colour);
      }
    }
    const hues = [...accents].map(([hex, colour]) => ({ hex, ...hueOf(colour) }));
    const back = toHex({ r: ground[0], g: ground[1], b: ground[2] });
    const tone = hueOf(ground);
    const face = styles.get(h1, "font-family");
    const first = splitTop(face, ",")[0]?.replace(/["']/g, "").trim() ?? "";
    const serif = (/(?:^|,)\s*serif\s*$/i.test(face) || /serif|playfair|garamond|fraunces|lora|georgia|times|didot|bodoni|newsreader|caslon|baskerville|tiempos|canela/i.test(first)) && !/sans/i.test(first);
    if (hues.length === 0 || hues.some((one) => Math.abs(((one.h - hues[0].h + 540) % 360) - 180) > 25)) return null;
    const cream = tone.l >= 0.9 && tone.l < 0.985 && tone.h >= 25 && tone.h <= 65 && ground[0] - ground[2] >= 8;
    const clay = hues.find((one) => one.h >= 8 && one.h <= 28 && one.s <= 0.8 && one.l >= 0.35 && one.l <= 0.66);
    if (cream && serif && clay) return `Cream (${back}), a serif headline (${first}) and one terracotta accent (${clay.hex}): the most common default of generated pages that aim for tasteful.`;
    const acid = hues.find((one) => one.h >= 60 && one.h <= 165 && one.s >= 0.7 && one.l >= 0.42);
    if (tone.l <= 0.1 && acid) return `Near-black (${back}) with one acid accent (${acid.hex}): the most common dark default of generated pages.`;
    return null;
  }

  function dotMetas(): string | null {
    const lines: string[] = [];
    for (const el of page.tagged(/^(?:p|div|span|li|small|figcaption|dd)$/).slice(0, 3000)) {
      if (lines.length >= 40) break;
      if (!visible(el) || page.within(el, /^(?:footer|nav|pre|code)$/)) continue;
      const line = directText(el).length > 0 || childrenOf(el).length <= 6 ? spaced(el) : "";
      if (line.length > 120 || !/\S\s*[\u00B7\u2022\u2219]\s*\S/.test(line) || lines.some((held) => held.includes(line) || line.includes(held))) continue;
      lines.push(line);
    }
    return lines.length >= 4 ? `${lines.length} lines are facts strung together with middle dots: ${some(lines.map((line) => quote(line, 44)))}.` : null;
  }

  function vagueHeadline(): string | null {
    const h1 = headings.find((el) => el.tagName === "h1");
    if (!h1) return null;
    const says = spaced(h1);
    const words = says.toLowerCase().replace(/[\u2019']\w*/g, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    // "What we make" is a label for the page, not a promise. Any word outside the list, a brand's name included, is something real.
    if (words.length < 3 || /\d/.test(says) || /^(?:what|how|who|where|why|when)\b/i.test(says) || words.some((word) => !ANYONE.has(word))) return null;
    return `The h1 ${quote(says, 80)} names no thing, place, person or number. It would fit any company.`;
  }

  function lineLength(): string | null {
    // A limit may be set in a stylesheet this audit has not read.
    if (styles.external > 0) return null;
    const wide: { words: string; chars: number | null }[] = [];
    for (const el of page.tagged(/^(?:p|li|dd|blockquote)$/).slice(0, 600)) {
      if (!visible(el) || page.within(el, /^(?:table|pre|footer|nav|td)$/)) continue;
      const words = text(el);
      if (words.length < 180 || $(el).find("p,li").length > 0) continue;
      const size = fontPx(styles, el);
      let limit: number | null = null;
      let unsure = false;
      let at: Element | null = el;
      for (let hop = 0; at && at.type === "tag" && hop < 100; hop += 1, at = at.parent as Element | null) {
        for (const prop of ["max-width", "width"]) {
          const value = styles.own(at, prop);
          if (!value || /^(?:none|auto|100%|100vw|inherit|initial|fit-content|max-content|-webkit-fill-available)$/i.test(value)) continue;
          const px = toPx(value, at === el ? size : fontPx(styles, at));
          if (px === null) unsure = true;
          else limit = limit === null ? px : Math.min(limit, px);
        }
        // Beside something else, the paragraph's share of the row is unknown.
        const up = at.parent as Element | null;
        if (up && up.type === "tag" && up.tagName !== "body" && childrenOf(up).filter(visible).length > 1) {
          const display = styles.own(up, "display");
          if (/flex/.test(display) && !/column/.test(styles.own(up, "flex-direction"))) unsure = true;
        }
        // A grid cell, a column or a computed gutter narrows text in ways only a browser can add up.
        // A class the page's CSS never names is styled by something the audit did not see, such as a script.
        const classes = (at.attribs.class ?? "").split(/\s+/).filter(Boolean);
        if (classes.some((name) => !styles.source.includes(name))) unsure = true;
        if (/grid|contents/.test(styles.own(at, "display")) || styles.own(at, "grid-column") || styles.own(at, "grid-area") || styles.own(at, "columns") || /%|vw|calc|max|clamp/.test(styles.own(at, "padding"))) unsure = true;
      }
      if (unsure) continue;
      const chars = limit === null ? null : Math.round(limit / (size * 0.5));
      if (chars === null || chars > 100) wide.push({ words, chars });
    }
    if (wide.length === 0 || styles.rules.length === 0) return null;
    const first = wide[0];
    return `${wide.length} ${wide.length === 1 ? "paragraph has" : "paragraphs have"} ${first.chars === null ? "no maximum width at all, so on a wide screen a line runs the full window" : `room for about ${first.chars} characters a line`}, starting with ${quote(first.words, 60)}.`;
  }

  function focus(): string | null {
    // Another stylesheet may draw the ring this one takes away.
    if (styles.external > 0) return null;
    const removed: string[] = [];
    let replaced = false;
    for (const rule of styles.rules) {
      const outline = rule.decls.get("outline") ?? rule.decls.get("outline-style") ?? rule.decls.get("outline-width") ?? "";
      const off = /^(?:none|0(?:px)?)(?:\s|!|$)/i.test(outline.trim()) || /^0(?:px)?\s+none/i.test(outline.trim());
      const redrawn = ["box-shadow", "border", "border-color", "background", "background-color", "text-decoration", "outline-color"].some((name) => rule.decls.has(name) && !/^(?:none|0|inherit)$/i.test(rule.decls.get(name)!));
      for (const selector of splitTop(rule.selector, ",")) {
        const onFocus = /:focus(?!-within)/.test(selector) && !/:not\(:focus-visible\)/.test(selector);
        if (onFocus && ((outline && !off) || redrawn)) {
          // A ring on one field does not stand in for the ring taken off everything.
          if (!/^(?:input|textarea|select|\.?(?:input|field)[\w-]*)[^\s]*:focus/i.test(selector.trim()) || /button|a\b/.test(rule.selector)) replaced = true;
          continue;
        }
        if (!off || redrawn) continue;
        const reach = onFocus ? selector.replace(/:focus(?:-visible)?/g, "") || "*" : selector;
        const interactive = onFocus || /(?:^|[\s,>])(?:\*|a|button|input|textarea|select|summary)(?:$|[.:[\s>])/i.test(selector);
        if (!interactive || /tabindex|^(?:h1|h2|main|\[id\])/i.test(selector) || /:not\(:focus-visible\)/.test(selector)) continue;
        if (reach === "*" || styles.match(reach).some((el) => /^(?:a|button|input|textarea|select|summary)$/.test(el.tagName) || el.attribs.tabindex !== undefined || $(el).find("a,button,input").length > 0)) removed.push(`${selector.trim()} { outline: ${outline.trim()} }`);
      }
    }
    if (removed.length > 0 && !replaced) return `The page removes the focus outline and draws nothing in its place: ${some(removed, 2)}.`;
    const bare = page.tagged(/^(?:a|button|input|textarea|select)$/).filter((el) => {
      const classes = el.attribs.class ?? "";
      return /(?:^|\s)(?:focus(?:-visible)?:)?outline-(?:none|hidden)(?:\s|$)/.test(classes) && !/focus/.test(classes.replace(/focus(?:-visible)?:outline-(?:none|hidden)!?/g, ""));
    });
    return bare.length > 0 && !replaced ? `${bare.length} controls carry outline-none with no focus style of their own, such as ${quote(text(bare[0]) || bare[0].attribs.name || bare[0].tagName, 30)}.` : null;
  }

  function motion(): string | null {
    const scripts = $("script:not([src])").text();
    if (/prefers-reduced-motion/i.test(styles.source) || /prefers-reduced-motion/i.test(scripts)) return null;
    const moving = new Map<string, number>();
    let entrance = 0;
    for (const el of page.els) {
      const value = styles.own(el, "animation");
      const classes = el.attribs.class ?? "";
      if (!value || /^(?:none|initial|unset)\b/.test(value) || /motion-(?:reduce|safe):/.test(classes)) continue;
      const name = splitTop(value, " ").map((part) => part.replace(/,$/, "")).find((part) => styles.keyframes.has(part)) ?? (value.startsWith("animate-") ? value : "");
      if (!name) continue;
      moving.set(name, (moving.get(name) ?? 0) + 1);
      const frames = styles.keyframes.get(name) ?? "";
      if (/opacity/.test(frames) && /transform|translate/.test(frames) && (sectionSet.has(el) || $(el).is("section,header"))) entrance += 1;
    }
    const aos = $("[data-aos]").length;
    if (moving.size === 0 && aos === 0) return null;
    const names = [...moving].map(([name, count]) => `${name} on ${count} ${count === 1 ? "element" : "elements"}`);
    if (aos > 0) names.push(`data-aos on ${aos} elements`);
    return `Animations run (${some(names)}) and nothing on the page mentions prefers-reduced-motion.${entrance >= 3 ? ` The same fade and slide opens ${entrance} sections.` : ""}`;
  }

  function fixedCss(): string[] {
    const adapts = /@container|@media[^{]*(?:width|orientation)/i.test(styles.source) || styles.external > 0;
    const out: string[] = [];
    for (const rule of styles.rules) {
      if (!rule.applies) continue;
      const width = rule.decls.get("width") ?? rule.decls.get("min-width") ?? "";
      const px = width.trim().match(/^(\d{3,5})px$/);
      if (px && Number(px[1]) > 600 && !rule.decls.has("max-width") && !/fixed|absolute/.test(rule.decls.get("position") ?? "") && !adapts && styles.match(rule.selector).some((el) => visible(el) && $(el).parents().toArray().every((up) => !/auto|scroll|hidden/.test(overflowOf(styles, up as Element))))) out.push(`${px[1]}px on ${clip(rule.selector, 40)}`);
      const columns = equalColumns(rule.decls.get("grid-template-columns") ?? "");
      if (!adapts && typeof columns === "number" && columns >= 3 && styles.match(rule.selector).some((el) => visible(el) && text(el).length > 80)) out.push(`${columns} fixed columns on ${clip(rule.selector, 40)} with no media or container query in the page`);
    }
    return [...new Set(out)];
  }
}

function overflowOf(styles: Styles, el: Element): string {
  const inline = /overflow(?:-x)?\s*:\s*([\w-]+)/i.exec(el.attribs.style ?? "")?.[1];
  if (inline) return inline;
  const classes = (el.attribs.class ?? "").split(/\s+/);
  return styles.rules.find((rule) => (rule.decls.has("overflow") || rule.decls.has("overflow-x")) && classes.some((name) => name && rule.selector.includes(`.${name}`)))?.decls.get("overflow-x") ?? "";
}

function isSmallImage(el: Element): boolean {
  if (el.tagName !== "img") return false;
  const size = Number(el.attribs.width ?? el.attribs.height ?? NaN);
  return size > 0 && size <= 96;
}

/** The block a quote is signed in: the nearest wrapper that holds this quote and little else. */
function quoteBox($: CheerioAPI, page: Outline, el: Element): Element {
  const figure = $(el).closest("figure").get(0);
  if (figure) return figure as Element;
  let box = el;
  for (let hop = 0; hop < 3; hop += 1) {
    const up = box.parent as Element | null;
    if (!up || up.type !== "tag" || /^(?:section|main|body|article|header|ul|ol)$/.test(up.tagName)) break;
    if (page.text(up).length > page.text(el).length + 220 || $(up).find("h1,h2,form").length > 0) break;
    box = up;
  }
  return box;
}

/** One element per part of the page: each outermost section, and for a heading outside them the largest block that holds no other heading. */
function pageSections(page: Outline, headings: Element[]): Element[] {
  const found: Element[] = [];
  const outer = page.tagged(/^section$/);
  for (const el of outer) if (found.length === 0 || !page.inside(found[found.length - 1], el)) found.push(el);
  const all = found.slice(0, MAX_HEADINGS);
  for (const heading of headings) {
    if (all.some((section) => page.inside(section, heading))) continue;
    let at: Element = heading;
    for (let hop = 0; hop < 60 && at.parent && at.parent.type === "tag"; hop += 1) {
      const up = at.parent as Element;
      if (/^(?:main|body|html)$/.test(up.tagName) || headings.filter((other) => page.inside(up, other)).length > 1 || all.some((section) => page.inside(up, section))) break;
      at = up;
    }
    all.push(at);
  }
  return all;
}

interface Group {
  parent: Element;
  items: Element[];
  titles: string[];
  /** Laid out side by side in equal columns. */
  columns: boolean;
  boxed: boolean;
  /** How the box is drawn, so two classes with one look count as one card. */
  skin: string;
  icons: boolean;
  /** Things with a photograph or a price: a shelf, a menu, a price list. */
  goods: boolean;
}

/** Runs of three or more alike siblings. */
function repeatedGroups($: CheerioAPI, page: Outline, styles: Styles): Group[] {
  const groups: Group[] = [];
  for (const parent of page.els) {
    if (groups.length >= 200) break;
    if (parent.children.length < 3) continue;
    const kids = childrenOf(parent);
    if (kids.length < 3 || kids.length > 60 || !page.visible(parent) || page.within(parent, /^(?:nav|footer|table|pre|form|p|select|h1|h2|h3)$/)) continue;
    const byKey = new Map<string, Element[]>();
    for (const kid of kids) byKey.set(kid.tagName, [...(byKey.get(kid.tagName) ?? []), kid]);
    const items = [...byKey.values()].sort((a, b) => b.length - a.length)[0];
    if (items.length < 3 || items.length < kids.length - 1 || /^(?:p|span|a|br|option|h\d|section|script|style)$/.test(items[0].tagName) && !/^(?:a|span)$/.test(items[0].tagName)) continue;
    const shapes = new Set(items.map(classKey));
    if (shapes.size > Math.max(2, items.length / 2)) continue;

    const display = styles.own(parent, "display");
    const template = styles.own(parent, "grid-template-columns");
    const equal = equalColumns(template);
    const columns = /grid/.test(display) || template ? equal === "auto" || equal >= 2 : /flex/.test(display) && !/column/.test(styles.own(parent, "flex-direction"));
    const first = items[1] ?? items[0];
    const border = styles.own(first, "border");
    const shadow = styles.own(first, "box-shadow");
    const fill = styles.own(first, "background-color");
    const radius = styles.own(first, "border-radius");
    const real = (value: string) => Boolean(value) && !/^(?:none|0|0px|transparent|inherit|initial|unset)\b/i.test(value.trim());
    const titles = items.map((item) => $(item).find("h2,h3,h4,h5,strong,b").get(0) as Element | undefined).map((title) => (title ? page.text(title) : "")).filter(Boolean);
    const icons = items.every((item) => leadsWithIcon($, item));
    const goods = items.filter((item) => PRICE.test(page.spaced(item)) || $(item).find("img,picture,video").toArray().some((img) => !isSmallImage(img as Element))).length >= items.length / 2;
    groups.push({
      parent, items, titles, columns, icons, goods,
      boxed: [border, shadow, fill].some(real),
      skin: [border, shadow, fill, radius].map((value) => value.replace(/\s+/g, " ")).join("|"),
    });
  }
  return groups;
}

/** An icon, an emoji, a small picture or a bare "01" before the title. */
function leadsWithIcon($: CheerioAPI, item: Element): boolean {
  const title = $(item).find("h2,h3,h4,h5,strong,b").get(0) as Element | undefined;
  if (!title) return false;
  let at: Element = item;
  for (let hop = 0; hop < 4; hop += 1) {
    const first = childrenOf(at)[0];
    if (!first || first === title || $(first).is(HEADINGS)) return Boolean(first && $(first).find("svg").length > 0 && $(first).children().first().is("svg"));
    if (/^(?:svg|i)$/.test(first.tagName) || (first.tagName === "img" && (isSmallImage(first) || /icon/i.test(`${first.attribs.class ?? ""} ${first.attribs.src ?? ""}`)))) return true;
    const words = squash($(first).text());
    if (EMOJI.test(words) && [...words].length <= 3) return true;
    if (/icon/i.test(first.attribs.class ?? "") && words.length <= 3) return true;
    if (!$(first).find(title).length) return words === "" && $(first).find("svg,i,img").length > 0;
    at = first;
  }
  return false;
}
