import type { Cheerio, CheerioAPI } from "cheerio";
import type { Element } from "domhandler";

/**
 * A small cascade for audit_page: enough CSS to answer "is this label
 * uppercase", "how wide can this paragraph get" and "does this card have a
 * box" from the `<style>` blocks, style attributes and utility classes of one
 * HTML document. It is not a browser. It reads the page as a 1440px desktop
 * would, skips what it cannot parse, and never loads an external stylesheet;
 * `external` says when there is one, so a rule about something missing can stay
 * quiet instead of guessing.
 */

const DESKTOP = 1440;
/** Work limits, so a hostile stylesheet costs a bounded amount of time. */
const MAX_CSS_CHARS = 600_000;
const MAX_RULES = 8000;
const MAX_CHECKS = 300_000;
const MAX_ANCESTORS = 200;

const INHERITED = new Set(["font-weight", "text-transform", "letter-spacing", "color", "font-style", "font-family", "font-size", "text-align"]);
const TRACKED = new Set([
  ...INHERITED, "background-image", "background-color", "background-clip", "max-width", "width", "display", "grid-template-columns",
  "flex-direction", "columns", "outline", "animation", "border", "border-radius", "box-shadow", "grid-column", "grid-area", "padding",
  "position", "opacity", "mix-blend-mode", "filter", "transform", "visibility",
]);

export interface CssRule {
  selector: string;
  decls: Map<string, string>;
  /** False inside a media query that does not match a 1440px desktop with default preferences. */
  applies: boolean;
}

interface Won { value: string; weight: number }

/** Split on a separator that is not inside brackets or a string. */
export function splitTop(value: string, separator: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = "";
  let start = 0;
  for (let i = 0; i < value.length; i += 1) {
    const char = value[i];
    if (quote) {
      if (char === "\\") i += 1;
      else if (char === quote) quote = "";
    } else if (char === '"' || char === "'") quote = char;
    else if (char === "(" || char === "[") depth += 1;
    else if (char === ")" || char === "]") depth = Math.max(0, depth - 1);
    else if (depth === 0 && char === separator) {
      out.push(value.slice(start, i));
      start = i + 1;
    }
  }
  out.push(value.slice(start));
  return out.map((part) => part.trim()).filter(Boolean);
}

function mediaApplies(query: string): boolean {
  return splitTop(query.toLowerCase(), ",").some((one) => {
    if (/\bprint\b|prefers-|hover:\s*none|pointer:\s*coarse|forced-colors|orientation:\s*portrait/.test(one)) return false;
    const px = (text: string) => parseFloat(text) * (/r?em/.test(text) ? 16 : 1);
    for (const m of one.matchAll(/max-width:\s*([\d.]+(?:px|r?em))/g)) if (px(m[1]) < DESKTOP) return false;
    for (const m of one.matchAll(/min-width:\s*([\d.]+(?:px|r?em))/g)) if (px(m[1]) > DESKTOP) return false;
    if (/width\s*<=?\s*[\d.]+/.test(one) && !/[\d.]+(?:px|r?em)\s*<=?\s*width/.test(one)) {
      const m = one.match(/width\s*<=?\s*([\d.]+(?:px|r?em))/);
      if (m && px(m[1]) < DESKTOP) return false;
    }
    return true;
  });
}

function readDecls(body: string): Map<string, string> {
  const decls = new Map<string, string>();
  for (const part of splitTop(body, ";")) {
    const colon = part.indexOf(":");
    if (colon < 1) continue;
    const rawName = part.slice(0, colon).trim();
    const name = rawName.startsWith("--") ? rawName : rawName.toLowerCase();
    const value = part.slice(colon + 1).trim();
    if (value && value.length <= 4000 && /^-{0,2}[\w-]+$/.test(name)) decls.set(name, value);
  }
  return decls;
}

/** Rules and keyframes of a stylesheet, nesting included. Broken CSS yields fewer rules, never an error. */
export function parseCss(source: string): { rules: CssRule[]; keyframes: Map<string, string> } {
  const css = source.slice(0, MAX_CSS_CHARS).replace(/\/\*[\s\S]*?(?:\*\/|$)/g, " ").replace(/<!--|-->/g, " ");
  const rules: CssRule[] = [];
  const keyframes = new Map<string, string>();

  const walk = (from: number, to: number, parent: string | null, applies: boolean, level: number) => {
    let i = from;
    let start = from;
    let loose = "";
    while (i < to && rules.length < MAX_RULES) {
      const char = css[i];
      if (char === '"' || char === "'") {
        i += 1;
        while (i < to && css[i] !== char) i += css[i] === "\\" ? 2 : 1;
        i += 1;
      } else if (char === "(") {
        const close = css.indexOf(")", i);
        i = close < 0 || close >= to ? i + 1 : /^url\((?!["'])/i.test(css.slice(i - 3, i + 2)) ? close + 1 : i + 1;
      } else if (char === ";") {
        loose += css.slice(start, i + 1);
        i += 1;
        start = i;
      } else if (char === "}") {
        i += 1;
        start = i;
      } else if (char === "{") {
        const prelude = css.slice(start, i).trim();
        let depth = 1;
        let end = i + 1;
        while (end < to && depth > 0) {
          const c = css[end];
          if (c === '"' || c === "'") {
            end += 1;
            while (end < to && css[end] !== c) end += css[end] === "\\" ? 2 : 1;
          } else if (c === "{") depth += 1;
          else if (c === "}") depth -= 1;
          end += 1;
        }
        const bodyEnd = depth === 0 ? end - 1 : end;
        if (prelude.startsWith("@")) {
          const [, name = "", rest = ""] = prelude.match(/^@([\w-]+)\s*([\s\S]*)$/) ?? [];
          if (/keyframes$/i.test(name)) keyframes.set(rest.trim().replace(/["']/g, ""), css.slice(i + 1, bodyEnd));
          else if (/^(media|supports|layer|container|scope|starting-style)$/i.test(name) && level < 8) {
            if (!/^starting-style$/i.test(name)) walk(i + 1, bodyEnd, parent, applies && (name.toLowerCase() !== "media" || mediaApplies(rest)), level + 1);
          }
        } else if (level < 8) {
          const selector = parent === null ? prelude : splitTop(prelude, ",").flatMap((child) => splitTop(parent, ",").map((up) => (child.includes("&") ? child.replaceAll("&", up) : `${up} ${child}`))).slice(0, 40).join(",");
          walk(i + 1, bodyEnd, selector, applies, level + 1);
        }
        i = end;
        start = end;
      } else i += 1;
    }
    loose += css.slice(start, to);
    if (parent !== null) {
      const decls = readDecls(loose);
      if (decls.size > 0) rules.push({ selector: parent, decls, applies });
    }
  };
  walk(0, css.length, null, true, 0);
  return { rules, keyframes };
}

/** Shorthands become the longhands the rules ask about. */
function expand(name: string, value: string): [string, string][] {
  if (name.startsWith("--")) return [[name, value]];
  switch (name) {
    case "background":
      return [
        ["background-image", /gradient\(|url\(|var\(/i.test(value) ? value : "none"],
        ["background-color", /gradient\(|url\(/i.test(value) ? "none" : value],
        ["background-clip", /\btext\b/.test(value) ? "text" : "border-box"],
      ];
    case "-webkit-background-clip": return [["background-clip", value]];
    case "font": {
      if (/^(inherit|initial|unset)$/i.test(value)) return value.toLowerCase() === "inherit" ? [["font-family", value], ["font-size", value]] : [];
      const m = value.match(/^(.*?)((?:[\d.]+(?:px|r?em|%|pt|vw)|(?:clamp|calc|min|max|var)\([\s\S]*?\)+))(?:\s*\/\s*[\w.()%-]+)?\s+([\s\S]+)$/i);
      return m ? [["font-style", /italic|oblique/.test(m[1]) ? "italic" : "normal"], ["font-size", m[2]], ["font-family", m[3]]] : [];
    }
    case "max-inline-size": return [["max-width", value]];
    case "inline-size": return [["width", value]];
    case "outline-style": case "outline-width": return [["outline", value]];
    case "animation-name": return [["animation", value]];
    case "border-width": case "border-style": return [["border", value]];
    case "column-count": case "column-width": return [["columns", value]];
    case "grid-template": return [["grid-template-columns", value.includes("/") ? value.split("/").pop()!.trim() : "none"]];
    case "padding-inline": case "padding-left": return [["padding", value]];
    case "flex-flow": return [["flex-direction", value]];
    default: return TRACKED.has(name) ? [[name, value]] : [];
  }
}

function specificity(selector: string): number {
  const bare = selector.replace(/:where\((?:[^()]|\([^()]*\))*\)/g, "").replace(/:(?:is|not|has)\(/g, " ");
  const ids = (bare.match(/#[\w-]+/g) ?? []).length;
  const classes = (bare.match(/\.[\w\\-]+|\[[^\]]*\]|(?<!:):(?!:)[\w-]+/g) ?? []).length;
  const tags = (bare.match(/(?:^|[\s>+~(,])[a-z][\w-]*/gi) ?? []).length;
  return ids * 10_000 + classes * 100 + tags;
}

/* -------------------------------------------------------------------------- */
/* Utility classes (Tailwind and its look-alikes)                              */
/* -------------------------------------------------------------------------- */

const MAX_W: Record<string, string> = {
  prose: "65ch", xs: "320px", sm: "384px", md: "448px", lg: "512px", xl: "576px", "2xl": "672px", "3xl": "768px", "4xl": "896px", "5xl": "1024px",
  "6xl": "1152px", "7xl": "1280px", "screen-sm": "640px", "screen-md": "768px", "screen-lg": "1024px", "screen-xl": "1280px", none: "none",
};
const TEXT_SIZE: Record<string, string> = { xs: "12px", sm: "14px", base: "16px", lg: "18px", xl: "20px", "2xl": "24px", "3xl": "30px", "4xl": "36px", "5xl": "48px", "6xl": "60px", "7xl": "72px" };
const COLOUR = "(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\\d{2,3}|primary|accent|brand|secondary|muted-foreground|white|black";

function utility(name: string): [string, string] | null {
  const base = name.replace(/^(?:sm|md|lg|xl):/, "");
  if (/^(?:hover|focus|dark|group|peer|motion|print|max-)/.test(base) && base.includes(":")) return null;
  if (base === "uppercase") return ["text-transform", "uppercase"];
  if (base === "normal-case") return ["text-transform", "none"];
  if (base === "italic") return ["font-style", "italic"];
  if (base === "not-italic") return ["font-style", "normal"];
  if (/^text-(?:center|left|right|start|end)$/.test(base)) return ["text-align", base.slice(5)];
  let m = base.match(/^tracking-(?:(wide|wider|widest)|(tight|tighter|normal)|\[([^\]]+)\])$/);
  if (m) return ["letter-spacing", m[3] ?? (m[1] ? { wide: "0.025em", wider: "0.05em", widest: "0.1em" }[m[1]]! : "0")];
  if (base === "bg-clip-text") return ["background-clip", "text"];
  if (/^bg-(?:gradient|linear|radial|conic)(?:-|$)/.test(base)) return ["background-image", "utility-gradient"];
  if (base === "text-transparent") return ["color", "transparent"];
  m = base.match(new RegExp(`^text-(${COLOUR}|\\[(?:#|rgb|hsl|oklch|var|--)[^\\]]+\\])(?:/\\d+)?$`));
  if (m) return ["color", m[1]];
  m = base.match(/^text-([\w]+)$/);
  if (m && TEXT_SIZE[m[1]]) return ["font-size", TEXT_SIZE[m[1]]];
  m = base.match(/^max-w-(?:\[([^\]]+)\]|([\w-]+))$/);
  if (m) return m[1] ? ["max-width", m[1]] : MAX_W[m[2]] ? ["max-width", MAX_W[m[2]]] : null;
  m = base.match(/^grid-cols-(\d+)$/);
  if (m) return ["grid-template-columns", `repeat(${m[1]},1fr)`];
  if (/^(?:grid|flex|inline-flex)$/.test(base)) return ["display", base];
  if (base === "hidden") return ["display", "none"];
  if (/^(?:absolute|fixed|relative|sticky)$/.test(base)) return ["position", base];
  if (/^opacity-\d+$/.test(base)) return ["opacity", String(Number(base.slice(8)) / 100)];
  if (/^font-(?:semibold|bold|extrabold|black)$/.test(base)) return ["font-weight", "700"];
  if (base === "flex-col") return ["flex-direction", "column"];
  if (/^rounded(?:-(?:sm|md|lg|xl|2xl|3xl|full|\[.+\]))?$/.test(base)) return ["border-radius", base];
  if (/^border(?:-\d)?$/.test(base)) return ["border", "1px solid"];
  if (/^shadow(?:-(?:sm|md|lg|xl|2xl))?$/.test(base)) return ["box-shadow", base];
  if (/^bg-(?:white|card|muted|surface|black|\[#|[a-z]+-\d+)/.test(base)) return ["background-color", base];
  if (/^animate-(?!none)/.test(base)) return ["animation", base];
  return null;
}

/* -------------------------------------------------------------------------- */
/* The page's styles                                                           */
/* -------------------------------------------------------------------------- */

export interface Styles {
  rules: CssRule[];
  keyframes: Map<string, string>;
  /** The page's own CSS, for "is this mentioned anywhere" questions. */
  source: string;
  /** Stylesheets the audit cannot read; font services are not counted. */
  external: number;
  /** Declared on the element itself (no inheritance), with var() resolved. */
  own(el: Element, prop: string): string;
  /** Own or inherited value. */
  get(el: Element, prop: string): string;
  /** Elements a selector matches; an unsupported selector matches nothing. */
  match(selector: string): Element[];
  /** A colour utility class on the element that this reader has no value for. */
  opaque(el: Element): boolean;
}

const FONT_HOSTS = /fonts\.googleapis\.com|fonts\.bunny\.net|use\.typekit\.net|fontshare\.com|rsms\.me/i;

function parentOf(el: Element): Element | null {
  const parent = el.parent;
  return parent && parent.type === "tag" ? (parent as Element) : null;
}

export function readStyles($: CheerioAPI): Styles {
  const source = $("style").map((_, el) => $(el).text()).get().join("\n");
  const { rules, keyframes } = parseCss(source);
  const external = $('link[rel~="stylesheet"][href]').filter((_, el) => !FONT_HOSTS.test($(el).attr("href") ?? "")).length + (/@import/i.test(source.replace(/@import[^;]*(?:fonts\.|tailwindcss)[^;]*;?/gi, "")) ? 1 : 0);

  const won = new Map<Element, Map<string, Won>>();
  const put = (el: Element, name: string, raw: string, weight: number) => {
    const important = /!\s*important\s*$/i.test(raw);
    const value = raw.replace(/!\s*important\s*$/i, "").trim();
    const total = weight + (important ? 1e9 : 0);
    for (const [prop, longhand] of expand(name, value)) {
      let props = won.get(el);
      if (!props) won.set(el, (props = new Map()));
      const held = props.get(prop);
      if (!held || total >= held.weight) props.set(prop, { value: longhand, weight: total });
    }
  };

  // Elements by class, id and tag, so a selector is only tried on elements its last part names.
  const byKey = new Map<string, Element[]>();
  const all: Element[] = [];
  const add = (key: string, el: Element) => {
    const held = byKey.get(key);
    if (held) held.push(el);
    else byKey.set(key, [el]);
  };
  $("*").each((_, node) => {
    const el = node as Element;
    all.push(el);
    add(el.tagName.toLowerCase(), el);
    if (el.attribs.id) add(`#${el.attribs.id}`, el);
    for (const name of new Set((el.attribs.class ?? "").split(/\s+/).filter(Boolean))) {
      add(`.${name}`, el);
      const found = utility(name);
      if (found) put(el, found[0], found[1], /^(?:sm|md|lg|xl):/.test(name) ? -1 : -2);
    }
  });

  let checks = 0;
  const cache = new Map<string, Element[]>();
  const matchOne = (selector: string): Element[] => {
    if (selector.length > 600) return [];
    const held = cache.get(selector);
    if (held) return held;
    const last = selector.split(/[\s>+~]+(?![^()]*\))/).pop() ?? "";
    const plain = last.replace(/:[\w-]+\((?:[^()]|\([^()]*\))*\)|\[[^\]]*\]/g, "");
    const key = plain.match(/#[\w-]+/)?.[0] ?? plain.match(/\.(?:[\w-]|\\.)+/)?.[0].replace(/\\/g, "") ?? plain.match(/^[a-z][\w-]*/i)?.[0].toLowerCase();
    const pool = key ? byKey.get(key) ?? [] : all;
    checks += pool.length;
    let found: Element[] = [];
    if (pool.length > 0 && checks < MAX_CHECKS) {
      try {
        found = ($(pool) as Cheerio<Element>).filter(selector).toArray();
      } catch {
        found = [];
      }
    }
    cache.set(selector, found);
    return found;
  };
  const match = (selector: string) => [...new Set(splitTop(selector, ",").flatMap(matchOne))];

  rules.forEach((rule, order) => {
    if (!rule.applies) return;
    const wanted = [...rule.decls].filter(([name, value]) => expand(name, value).length > 0);
    if (wanted.length === 0) return;
    for (const selector of splitTop(rule.selector, ",")) {
      if (/::|:(?:before|after|hover|focus|active|visited|target|checked|disabled|placeholder|open)\b/i.test(selector.replace(/:not\([^)]*\)/g, ""))) continue;
      const weight = specificity(selector) * MAX_RULES + order;
      const found = matchOne(selector);
      checks += found.length;
      if (checks > MAX_CHECKS) return;
      for (const el of found) for (const [name, value] of wanted) put(el, name, value, weight);
    }
  });
  $("[style]").each((_, node) => {
    for (const [name, value] of readDecls($(node).attr("style") ?? "")) put(node as Element, name, value, 1e8 * 5);
  });

  const lookup = (el: Element, prop: string): string => {
    let at: Element | null = el;
    for (let hop = 0; at && hop < MAX_ANCESTORS; hop += 1, at = parentOf(at)) {
      const value = won.get(at)?.get(prop)?.value;
      if (value !== undefined && !/^(?:inherit|unset|currentcolor)$/i.test(value)) return value;
    }
    return "";
  };
  const resolve = (el: Element, value: string, depth = 0): string => {
    if (!value.includes("var(") || depth > 6 || value.length > 4000) return value;
    const next = value.replace(/var\(\s*(--[\w-]+)\s*(?:,((?:[^()]|\((?:[^()]|\([^()]*\))*\))*))?\)/g, (_, name: string, fallback?: string) => lookup(el, name) || (fallback ?? "").trim());
    return next === value ? value : resolve(el, next, depth + 1);
  };

  return {
    rules,
    keyframes,
    source,
    external,
    match,
    opaque: (el) => (el.attribs.class ?? "").split(/\s+/).some((name) => /^(?:bg|text|from|via)-/.test(name) && !source.includes(name.replace(/([:[\]/.%#(),])/g, "\\$1")) && !utility(name) && !/^text-(?:balance|pretty|wrap|nowrap|ellipsis|clip|\[)/.test(name)),
    own: (el, prop) => {
      const value = won.get(el)?.get(prop)?.value ?? "";
      return resolve(el, value);
    },
    get: (el, prop) => {
      if (!INHERITED.has(prop)) return resolve(el, won.get(el)?.get(prop)?.value ?? "");
      let at: Element | null = el;
      for (let hop = 0; at && hop < MAX_ANCESTORS; hop += 1, at = parentOf(at)) {
        const value = won.get(at)?.get(prop)?.value;
        if (value !== undefined && !/^(?:inherit|unset)$/i.test(value)) return resolve(at, value);
      }
      return "";
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Values                                                                      */
/* -------------------------------------------------------------------------- */

/** A length in pixels at a 1440px desktop, or null when it cannot be known. */
export function toPx(raw: string, fontSize = 16): number | null {
  const value = raw.trim().toLowerCase();
  if (!value || /^(?:none|auto|100%|fit-content|max-content|min-content)$/.test(value)) return null;
  const fn = value.match(/^(min|max|clamp)\(([\s\S]*)\)$/);
  if (fn) {
    const parts = splitTop(fn[2], ",").map((part) => toPx(part, fontSize));
    if (fn[1] === "min") {
      const known = parts.filter((part): part is number => part !== null);
      return known.length > 0 ? Math.min(...known) : null;
    }
    if (parts.some((part) => part === null)) return null;
    const [a, b, c] = parts as number[];
    return fn[1] === "max" ? Math.max(...(parts as number[])) : Math.min(Math.max(a, b), c);
  }
  const m = value.match(/^(-?[\d.]+)(px|rem|em|ch|vw|pt)?$/);
  if (!m) return null;
  const size = parseFloat(m[1]);
  if (Number.isNaN(size)) return null;
  switch (m[2]) {
    case "rem": return size * 16;
    case "em": return size * fontSize;
    case "ch": return size * fontSize * 0.5;
    case "vw": return (size / 100) * DESKTOP;
    case "pt": return size * 1.333;
    default: return m[2] || size === 0 ? size : null;
  }
}

/** Font size in pixels, following em and % up the tree. */
export function fontPx(styles: Styles, el: Element): number {
  let factor = 1;
  let at: Element | null = el;
  for (let hop = 0; at && hop < MAX_ANCESTORS; hop += 1, at = parentOf(at)) {
    const value = styles.own(at, "font-size").trim().toLowerCase();
    if (!value || value === "inherit") continue;
    const relative = value.match(/^([\d.]+)(em|%)$/);
    if (relative) {
      factor *= parseFloat(relative[1]) / (relative[2] === "%" ? 100 : 1);
      continue;
    }
    const px = toPx(value);
    if (px !== null) return px * factor;
  }
  return 16 * factor;
}

/** Equal columns a grid value asks for: 3 for `repeat(3,1fr)` and `1fr 1fr 1fr`, "auto" for auto-fit, 0 otherwise. */
export function equalColumns(value: string): number | "auto" {
  const text = value.trim().toLowerCase();
  const repeat = text.match(/^repeat\(\s*([\w-]+)\s*,\s*([\s\S]+)\)$/);
  if (repeat) return /^auto-/.test(repeat[1]) ? "auto" : splitTop(repeat[2], " ").length === 1 ? Number(repeat[1]) || 0 : 0;
  const tracks = splitTop(text, " ");
  return tracks.length > 1 && tracks.every((track) => track === tracks[0]) ? tracks.length : 0;
}

/** Red, green, blue and alpha of a literal colour; null for anything else. */
function rgba(raw: string): [number, number, number, number] | null {
  const value = raw.trim().toLowerCase();
  const hex = value.match(/^#([0-9a-f]{3,8})$/)?.[1];
  if (hex) {
    const full = hex.length < 6 ? [...hex].map((c) => c + c).join("") : hex;
    const at = (i: number) => parseInt(full.slice(i, i + 2), 16);
    return [at(0), at(2), at(4), full.length === 8 ? at(6) / 255 : 1];
  }
  const rgb = value.match(/^rgba?\(([^)]+)\)$/)?.[1].split(/[\s,/]+/).filter(Boolean);
  if (rgb && rgb.length >= 3) return [Number(rgb[0]), Number(rgb[1]), Number(rgb[2]), rgb[3] ? parseFloat(rgb[3]) / (rgb[3].endsWith("%") ? 100 : 1) : 1];
  // Only the strength of the colour matters here, so hsl() and oklch() map to a stand-in with the same chroma.
  const hsl = value.match(/^hsla?\(\s*[\d.a-z]+[\s,]+([\d.]+)%[\s,]+([\d.]+)%(?:[\s,/]+([\d.]+)(%?))?/);
  if (hsl) return [Number(hsl[1]) * (1 - Math.abs((2 * Number(hsl[2])) / 100 - 1)) * 2.55, 0, 0, hsl[3] ? Number(hsl[3]) / (hsl[4] ? 100 : 1) : 1];
  const ok = value.match(/^oklch\(\s*[\d.]+%?\s+([\d.]+)\s+[\d.]+(?:deg)?(?:\s*\/\s*([\d.]+)(%?))?/);
  if (ok) return [Number(ok[1]) * 1000, 0, 0, ok[2] ? Number(ok[2]) / (ok[3] ? 100 : 1) : 1];
  if (/^(?:purple|violet|indigo|blue|cyan|teal|magenta|pink|hotpink|orange|coral|tomato|gold|crimson|rebeccapurple|royalblue|dodgerblue)$/.test(value)) return [255, 0, 0, 1];
  return null;
}

/**
 * A colour wash: a gradient that moves between colours and holds a clear hue.
 * Scrims over photographs, grey fades, hard-edged stripes and drawn rules are
 * working CSS, so they do not count.
 */
export function isColourWash(image: string): boolean {
  if (image === "utility-gradient") return true;
  if (/url\(|repeating-/i.test(image)) return false;
  for (const layer of splitTop(image, ",")) {
    const m = layer.match(/^(?:-webkit-)?(?:linear|radial|conic)-gradient\(([\s\S]*)\)/i);
    if (!m) continue;
    const stops = splitTop(m[1], ",").filter((part) => !/^(?:to |at |from |circle|ellipse|closest|farthest|-?[\d.]+(?:deg|turn|rad))/i.test(part));
    // `#000 1px`, or one stop starting exactly where the last ended, draws an edge rather than a wash.
    const places = stops.map((stop) => stop.replace(/^[\w-]+\((?:[^()]|\([^()]*\))*\)|^\S+/, "").trim());
    if (places.some((place) => /\dpx/.test(place)) || places.some((place, i) => i > 0 && place && place.split(/\s+/)[0] === places[i - 1].split(/\s+/).pop()) || places.slice(1).some((place) => /^0(?:%|$)/.test(place))) continue;
    const colours = stops.map((stop) => stop.match(/^[\w-]+\((?:[^()]|\([^()]*\))*\)|^\S+/)?.[0] ?? "");
    if (new Set(colours).size < 2) continue;
    if (colours.some((colour) => {
      const c = rgba(colour);
      return c !== null && c[3] >= 0.08 && Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]) > 60;
    })) return true;
  }
  return false;
}

/** The neutral steps of the usual utility palettes, which carry most muted text. Other steps stay unknown. */
const NEUTRALS: Record<string, string> = {
  "gray-300": "#d1d5db", "gray-400": "#9ca3af", "gray-500": "#6b7280", "gray-600": "#4b5563", "gray-900": "#111827", "gray-50": "#f9fafb", "gray-100": "#f3f4f6",
  "slate-300": "#cbd5e1", "slate-400": "#94a3b8", "slate-500": "#64748b", "slate-600": "#475569", "slate-900": "#0f172a", "slate-50": "#f8fafc", "slate-100": "#f1f5f9",
  "zinc-300": "#d4d4d8", "zinc-400": "#a1a1aa", "zinc-500": "#71717a", "zinc-600": "#52525b", "zinc-900": "#18181b", "zinc-50": "#fafafa", "zinc-100": "#f4f4f5",
};
const NAMED: Record<string, string> = {
  white: "#ffffff", black: "#000000", gray: "#808080", grey: "#808080", silver: "#c0c0c0", dimgray: "#696969", dimgrey: "#696969", lightgray: "#d3d3d3", lightgrey: "#d3d3d3", darkgray: "#a9a9a9", darkgrey: "#a9a9a9",
  whitesmoke: "#f5f5f5", gainsboro: "#dcdcdc", ivory: "#fffff0", snow: "#fffafa", red: "#ff0000", green: "#008000", blue: "#0000ff", navy: "#000080", orange: "#ffa500", yellow: "#ffff00", purple: "#800080",
};

export type Solid = [red: number, green: number, blue: number, alpha: number];

/** The exact value of a colour written plainly, or null when it cannot be read off the page. */
export function solidColour(raw: string): Solid | null {
  let value = raw.trim().toLowerCase().replace(/^bg-/, "");
  if (value === "transparent") return [0, 0, 0, 0];
  value = NAMED[value] ?? NEUTRALS[value] ?? value.replace(/^\[(.+)\]$/, "$1");
  if (/^(?:#[0-9a-f]{3,8}|rgba?\()/.test(value)) {
    const c = /^#[0-9a-f]{4}$/.test(value) ? rgba(`#${[...value.slice(1)].map((ch) => ch + ch).join("")}`) : rgba(value);
    return c && c.every((part) => Number.isFinite(part)) ? c : null;
  }
  const hsl = value.match(/^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%(?:[\s,/]+([\d.]+)(%?))?\s*\)$/);
  if (!hsl) return null;
  const [h, s, l] = [Number(hsl[1]), Number(hsl[2]) / 100, Number(hsl[3]) / 100];
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [channel(0), channel(8), channel(4), hsl[4] ? Number(hsl[4]) / (hsl[5] ? 100 : 1) : 1];
}

/** Hue in degrees, saturation and lightness from 0 to 1. */
export function hueOf([r, g, b]: readonly number[]): { h: number; s: number; l: number } {
  const [max, min] = [Math.max(r, g, b) / 255, Math.min(r, g, b) / 255];
  const [l, d] = [(max + min) / 2, max - min];
  if (d === 0) return { h: 0, s: 0, l };
  const [x, y, z] = [r / 255, g / 255, b / 255];
  const h = max === x ? ((y - z) / d) % 6 : max === y ? (z - x) / d + 2 : (x - y) / d + 4;
  return { h: (h * 60 + 360) % 360, s: d / (1 - Math.abs(2 * l - 1)), l };
}
