import type { ImageSlot, PageDoc, PageImage } from "./types";

/**
 * Shared building blocks for the template renderer: escaping, a stable hash for
 * per-brand variety, line glyphs, small animated graphics, a product-window
 * mock and generative art tiles. Everything is plain HTML, SVG and CSS: no
 * script, so it runs inside a sandboxed preview.
 */

export const esc = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** A small stable hash, so each brand gets its own arrangement of the same parts. */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const n = (value: number) => Number(value.toFixed(2));

/* ----------------------------------------------------------------- glyphs */

const GLYPHS: { match: RegExp; d: string }[] = [
  { match: /fast|speed|minute|instant|quick|live|real.?time|seconds?/i, d: "M13 2 4 14h7l-1 8 9-12h-7z" },
  { match: /secur|access|permission|private|control|safe|protect|trust|complian/i, d: "M12 3 4 6v6c0 4.5 3.2 8 8 9 4.8-1 8-4.500 8-9V6zM9 12l2 2 4-4" },
  { match: /comment|chat|message|feedback|talk|support|answer|ask/i, d: "M4 5h16v11H9l-5 4z" },
  { match: /data|report|analytic|chart|track|insight|metric|dashboard|number/i, d: "M4 20V10M10 20V4M16 20v-8M22 20H2" },
  { match: /team|group|member|people|community|together|share|coach|class/i, d: "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c0-3 2.700-5 6-5s6 2 6 5M17 11a2.500 2.500 0 1 0 0-5M16 15c3 0 6 1.700 6 5" },
  { match: /time|schedule|calendar|week|day|book|appointment|deadline|hour/i, d: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2" },
  { match: /pay|price|cost|fee|budget|money|invoice|bill|saving|refund/i, d: "M12 2v20M17 6.500c-1-1.300-2.800-2-5-2-3 0-5 1.400-5 3.500 0 5 10 2.500 10 7.500 0 2.100-2 3.500-5 3.500-2.300 0-4.100-.700-5.200-2.100" },
  { match: /integrat|connect|link|sync|api|plug|works with|import/i, d: "M9 15l6-6M10.500 6.500l1.600-1.600a4 4 0 0 1 5.700 5.700L16.200 12.200M13.500 17.500l-1.600 1.600a4 4 0 0 1-5.700-5.700L7.800 11.800" },
  { match: /craft|made|build|hand|design|custom|order|quality|material/i, d: "M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3" },
  { match: /deliver|ship|route|travel|trip|local|place|map|location|near/i, d: "M12 22s7-6.200 7-12a7 7 0 1 0-14 0c0 5.800 7 12 7 12zM12 12.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z" },
  { match: /learn|guide|lesson|course|doc|read|writ|source|cite|note/i, d: "M4 5c3-1.200 6-1.200 8 0 2-1.200 5-1.200 8 0v14c-3-1.200-6-1.200-8 0-2-1.200-5-1.200-8 0zM12 5v14" },
  { match: /auto|adjust|smart|ai|learn|adapt|repeat|loop|reset|renew/i, d: "M20 12a8 8 0 0 1-13.700 5.700M4 12a8 8 0 0 1 13.700-5.700M17 3v4h-4M7 21v-4h4" },
];

const FALLBACK_GLYPHS = [
  "M12 3l2.600 5.800L21 9.600l-4.700 4.300L17.600 20 12 16.800 6.400 20l1.300-6.100L3 9.600l6.400-.800z",
  "M12 3 3 8l9 5 9-5zM3 12l9 5 9-5M3 16l9 5 9-5",
  "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.010",
  "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  "M5 12l5 5 9-10",
  "M12 2v4M12 18v4M2 12h4M18 12h4M5 5l2.800 2.800M16.200 16.200 19 19M19 5l-2.800 2.800M7.800 16.200 5 19",
];

/** A line glyph chosen from the item's own words, so icons mean something. */
export function glyph(title: string, index: number): string {
  const found = GLYPHS.find((item) => item.match.test(title));
  const d = found ? found.d : FALLBACK_GLYPHS[index % FALLBACK_GLYPHS.length];
  return `<svg class="glyph" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
}

/* ------------------------------------------------------- animated minis */

export const MINI_KINDS = ["bars", "line", "ring", "pulse", "toggles", "dots"] as const;
export type MiniKind = (typeof MINI_KINDS)[number];

/** A small looping graphic. Decorative: always hidden from assistive tech. */
export function mini(kind: MiniKind, seed = 0): string {
  switch (kind) {
    case "bars": {
      const heights = [46, 72, 38, 88, 60, 96, 54].map((h, i) => (h + ((seed >> i) & 15)) % 60 + 40);
      return `<div class="mini mini-bars" aria-hidden="true">${heights.map((h, i) => `<i style="height:${h}%;animation-delay:${n(i * -0.35)}s"></i>`).join("")}</div>`;
    }
    case "line":
      return `<svg class="mini mini-line" viewBox="0 0 200 80" preserveAspectRatio="none" aria-hidden="true"><path class="fill" d="M0 62 C22 58 30 34 52 40 S86 66 108 44 S146 8 168 20 S192 24 200 12 V80 H0z"/><path class="stroke" pathLength="1" d="M0 62 C22 58 30 34 52 40 S86 66 108 44 S146 8 168 20 S192 24 200 12"/></svg>`;
    case "ring":
      return `<svg class="mini mini-ring" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="30" class="track"/><circle cx="40" cy="40" r="30" class="arc" pathLength="1"/><circle cx="40" cy="40" r="17" class="track thin"/><circle cx="40" cy="40" r="17" class="arc two" pathLength="1"/></svg>`;
    case "pulse":
      return `<div class="mini mini-pulse" aria-hidden="true"><i></i><i></i><i></i><b></b></div>`;
    case "toggles":
      return `<div class="mini mini-toggles" aria-hidden="true">${[0, 1, 2].map((i) => `<span><em style="width:${[58, 42, 66][i]}%"></em><i style="animation-delay:${n(i * -1.3)}s"></i></span>`).join("")}</div>`;
    default:
      return `<div class="mini mini-dots" aria-hidden="true">${Array.from({ length: 24 }, (_, i) => `<i style="animation-delay:${n(((seed + i * 7) % 12) * -0.3)}s"></i>`).join("")}</div>`;
  }
}

export const MINI_CSS = `.mini{display:block;width:100%;height:5.5rem}
.mini-bars{display:flex;align-items:flex-end;gap:6%}
.mini-bars i{flex:1;border-radius:4px 4px 0 0;background:color-mix(in srgb,var(--accent) 30%,transparent);transform-origin:bottom;animation:tact-grow 3.2s ease-in-out infinite alternate}
.mini-bars i:nth-child(3n+1){background:var(--accent)}
@keyframes tact-grow{from{transform:scaleY(.45)}to{transform:scaleY(1)}}
.mini-line .fill{fill:color-mix(in srgb,var(--accent) 14%,transparent)}
.mini-line .stroke{fill:none;stroke:var(--accent);stroke-width:2.5;stroke-linecap:round;stroke-dasharray:1;animation:tact-draw 4.5s ease-in-out infinite;vector-effect:non-scaling-stroke}
@keyframes tact-draw{0%{stroke-dashoffset:1}55%,85%{stroke-dashoffset:0}100%{stroke-dashoffset:0;opacity:0}}
.mini-ring{height:5.5rem;width:5.5rem}
.mini-ring circle{fill:none;stroke-width:7}
.mini-ring .track{stroke:color-mix(in srgb,var(--text) 10%,transparent)}
.mini-ring .thin{stroke-width:5}
.mini-ring .arc{stroke:var(--accent);stroke-linecap:round;stroke-dasharray:1;transform:rotate(-90deg);transform-origin:center;animation:tact-arc 5s ease-in-out infinite alternate}
.mini-ring .arc.two{stroke:var(--secondary);stroke-width:5;animation-duration:3.6s}
@keyframes tact-arc{from{stroke-dashoffset:.85}to{stroke-dashoffset:.18}}
.mini-pulse{position:relative;display:grid;place-items:center}
.mini-pulse i{position:absolute;width:2.2rem;height:2.2rem;border-radius:50%;border:2px solid var(--accent);animation:tact-pulse 3s ease-out infinite}
.mini-pulse i:nth-child(2){animation-delay:-1s}.mini-pulse i:nth-child(3){animation-delay:-2s}
.mini-pulse b{width:1rem;height:1rem;border-radius:50%;background:var(--accent)}
@keyframes tact-pulse{from{transform:scale(.5);opacity:.9}to{transform:scale(2.6);opacity:0}}
.mini-toggles{display:grid;gap:.6rem;align-content:center}
.mini-toggles span{display:flex;align-items:center;justify-content:space-between;gap:1rem}
.mini-toggles em{height:.5rem;border-radius:99px;background:color-mix(in srgb,var(--text) 12%,transparent)}
.mini-toggles i{width:2.1rem;height:1.15rem;border-radius:99px;background:color-mix(in srgb,var(--text) 14%,transparent);position:relative;animation:tact-track 4s steps(1) infinite}
.mini-toggles i::after{content:"";position:absolute;top:.15rem;left:.15rem;width:.85rem;height:.85rem;border-radius:50%;background:var(--bg);animation:tact-knob 4s ease-in-out infinite;animation-delay:inherit}
@keyframes tact-track{0%,100%{background:color-mix(in srgb,var(--text) 14%,transparent)}50%{background:var(--accent)}}
@keyframes tact-knob{0%,45%,100%{transform:translateX(0)}50%,95%{transform:translateX(.95rem)}}
.mini-dots{display:grid;grid-template-columns:repeat(8,1fr);grid-template-rows:repeat(3,1fr);gap:.45rem}
.mini-dots i{border-radius:3px;background:var(--accent);opacity:.15;animation:tact-twinkle 3.6s ease-in-out infinite}
@keyframes tact-twinkle{0%,100%{opacity:.12}50%{opacity:1}}`;

/* ------------------------------------------------------- product window */

/** A product window drawn from the page's own words: features as navigation, steps as activity. */
export function windowMock(doc: PageDoc): string {
  const c = doc.content;
  const seed = hash(doc.brand.name);
  const side = c.features.slice(0, 5);
  const kpis = c.features.slice(0, 3);
  const kinds: MiniKind[] = ["bars", "line", "ring"];
  const host = `${doc.brand.name.toLowerCase().replace(/[^a-z0-9]+/g, "") || "app"}.app`;
  return `<div class="win" role="img" aria-label="${esc(doc.brand.name)} product preview"><div class="win-bar"><i></i><i></i><i></i><span>${esc(host)}</span></div><div class="win-body"><div class="win-side">${side
    .map((item, i) => `<span${i === 0 ? ' class="on"' : ""}>${glyph(item.title, i)}<em>${esc(item.title)}</em></span>`)
    .join("")}</div><div class="win-main"><div class="win-kpis">${kpis
    .map((item, i) => `<div><em>${esc(item.title)}</em>${mini(kinds[(i + seed) % 3], seed + i)}</div>`)
    .join("")}</div><div class="win-rows">${c.steps
    .slice(0, 3)
    .map((item, i) => `<p><b></b><em>${esc(item.title)}</em><span>${["Done", "In progress", "Next"][i]}</span></p>`)
    .join("")}</div></div></div></div>`;
}

export const WINDOW_CSS = `.win{border:1px solid var(--border);border-radius:var(--r-card);background:var(--surface);overflow:hidden;box-shadow:0 1px 0 color-mix(in srgb,var(--text) 6%,transparent),0 30px 60px -30px color-mix(in srgb,var(--text) 35%,transparent);font-size:.82rem;text-align:left}
.win em{font-style:normal}
.win-bar{display:flex;align-items:center;gap:.4rem;padding:.7rem .9rem;border-bottom:1px solid var(--border);background:color-mix(in srgb,var(--text) 3%,var(--surface))}
.win-bar i{width:.62rem;height:.62rem;border-radius:50%;background:color-mix(in srgb,var(--text) 18%,transparent)}
.win-bar i:first-child{background:var(--accent)}
.win-bar span{margin-left:auto;margin-right:auto;padding:.15rem 1.4rem;border-radius:99px;background:var(--bg);color:var(--muted);font-size:.72rem}
.win-body{display:grid;grid-template-columns:minmax(0,11rem) minmax(0,1fr);min-height:17rem}
.win-side{display:grid;align-content:start;gap:.2rem;padding:.9rem .6rem;border-right:1px solid var(--border)}
.win-side span{display:flex;align-items:center;gap:.5rem;padding:.42rem .5rem;border-radius:min(var(--r-control),10px);color:var(--muted);min-width:0}
.win-side span.on{background:color-mix(in srgb,var(--accent) 14%,transparent);color:var(--text)}
.win-side .glyph{width:1rem;height:1rem;flex:none}
.win-side em{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.win-main{padding:1rem;display:grid;gap:.9rem;align-content:start;min-width:0}
.win-kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.7rem}
.win-kpis>div{border:1px solid var(--border);border-radius:min(var(--r-card),14px);padding:.7rem;background:var(--bg);min-width:0}
.win-kpis em{display:block;color:var(--muted);font-size:.72rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-bottom:.5rem}
.win-kpis .mini{height:3.6rem}.win-kpis .mini-ring{width:3.6rem;margin-inline:auto}
.win-rows{display:grid}
.win-rows p{display:flex;align-items:center;gap:.6rem;padding:.55rem .2rem;border-top:1px solid var(--border)}
.win-rows b{width:.5rem;height:.5rem;border-radius:50%;background:var(--accent);flex:none}
.win-rows p:nth-child(2) b{animation:tact-twinkle 1.6s ease-in-out infinite}
.win-rows p:nth-child(3) b{background:color-mix(in srgb,var(--text) 22%,transparent)}
.win-rows em{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.win-rows span{color:var(--muted);font-size:.72rem;border:1px solid var(--border);border-radius:99px;padding:.1rem .55rem;white-space:nowrap}
@media(max-width:640px){.win-body{grid-template-columns:minmax(0,1fr)}.win-side{display:none}}`;

/* -------------------------------------------------------- generative art */

type Shape = (x: number, y: number, s: number, a: string, b: string, turn: number) => string;

const SHAPES: Shape[] = [
  (x, y, s, a) => `<circle cx="${x + s / 2}" cy="${y + s / 2}" r="${s / 2}" fill="${a}"/>`,
  (x, y, s, a, _b, t) => `<path d="M${x} ${y}h${s}a${s} ${s} 0 0 1-${s} ${s}z" fill="${a}" transform="rotate(${t * 90} ${x + s / 2} ${y + s / 2})"/>`,
  (x, y, s, a, b, t) =>
    `<g transform="rotate(${t * 90} ${x + s / 2} ${y + s / 2})"><path d="M${x} ${y + s}a${s} ${s} 0 0 1 ${s}-${s}v${s}z" fill="${a}"/><circle cx="${x + s * 0.72}" cy="${y + s * 0.72}" r="${s * 0.16}" fill="${b}"/></g>`,
  (x, y, s, a, b) => `<rect x="${x}" y="${y}" width="${s}" height="${s}" fill="${a}"/><circle cx="${x + s / 2}" cy="${y + s / 2}" r="${s * 0.28}" fill="${b}"/>`,
  (x, y, s, a, _b, t) =>
    `<g transform="rotate(${t * 90} ${x + s / 2} ${y + s / 2})">${[0, 1, 2, 3].map((i) => `<rect x="${x}" y="${n(y + (i * s) / 4)}" width="${s}" height="${n(s / 8)}" fill="${a}"/>`).join("")}</g>`,
  (x, y, s, a, b, t) =>
    `<g transform="rotate(${t * 90} ${x + s / 2} ${y + s / 2})"><path d="M${x} ${y}h${s / 2}a${s / 2} ${s / 2} 0 0 1 0 ${s}h-${s / 2}z" fill="${a}"/><path d="M${x + s / 2} ${y}a${s / 2} ${s / 2} 0 0 1 0 ${s}z" fill="${b}" opacity=".0"/></g>`,
  (x, y, s, a) => `<path d="M${x + s / 2} ${y}l${s / 2} ${s / 2}-${s / 2} ${s / 2}-${s / 2}-${s / 2}z" fill="${a}"/>`,
  (x, y, s, a, b) =>
    `<circle cx="${x + s / 2}" cy="${y + s / 2}" r="${s * 0.46}" fill="none" stroke="${a}" stroke-width="${n(s * 0.08)}"/><circle cx="${x + s / 2}" cy="${y + s / 2}" r="${s * 0.2}" fill="${b}"/>`,
];

/**
 * A generative plate of geometric tiles, different for every brand and index.
 * It stands where a photograph will go, and says so in its label.
 */
export function artPlate(doc: PageDoc, index: number, cols = 4, rows = 3, label?: string): string {
  const seed = hash(`${doc.brand.name}:${index}`);
  const s = 100;
  const inks = ["var(--accent)", "var(--text)", "var(--secondary)", "color-mix(in srgb,var(--accent) 38%,var(--surface))"];
  let cells = "";
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const k = hash(`${seed}:${row}:${col}`);
      const shape = SHAPES[k % SHAPES.length];
      const a = inks[(k >> 4) % inks.length];
      const b = inks[((k >> 4) + 1 + ((k >> 9) % 3)) % inks.length];
      const spins = (k >> 12) % 5 === 0;
      const body = shape(col * s, row * s, s, a, b, (k >> 7) % 4);
      cells += spins
        ? `<g class="spin" style="transform-origin:${col * s + s / 2}px ${row * s + s / 2}px;animation-delay:${n(((k >> 15) % 8) * -1.1)}s">${body}</g>`
        : body;
    }
  }
  return `<svg class="plate" viewBox="0 0 ${cols * s} ${rows * s}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${esc(label ?? `${doc.brand.name} artwork`)}"><rect width="${cols * s}" height="${rows * s}" fill="var(--surface)"/>${cells}</svg>`;
}

export const PLATE_CSS = `.plate{width:100%;height:100%;display:block}
.plate .spin{animation:tact-quarter 9s cubic-bezier(.7,0,.2,1) infinite}
@keyframes tact-quarter{0%,20%{transform:rotate(0)}30%,45%{transform:rotate(90deg)}55%,70%{transform:rotate(180deg)}80%,100%{transform:rotate(360deg)}}`;

/* ---------------------------------------------------------------- photos */

const SAFE_SRC = /^(https:\/\/[^\s"'<>]+|http:\/\/localhost(:\d+)?\/[^\s"'<>]*|\/(?!\/)[^\s"'<>]*)$/;

/** The picture for a slot, falling back to the other slot, when it has a usable address. */
export function imageFor(doc: PageDoc, slot: ImageSlot): PageImage | undefined {
  const order: ImageSlot[] = slot === "hero" ? ["hero", "detail"] : ["detail", "hero"];
  return order.map((id) => doc.images?.[id]).find((image) => image?.src && SAFE_SRC.test(image.src));
}

/**
 * A photograph for a slot, or `fallback` (generated artwork) when the page has
 * none yet. Only https and root-relative addresses are ever written.
 */
export function photo(doc: PageDoc, slot: ImageSlot, fallback: string, options: { eager?: boolean } = {}): string {
  const image = imageFor(doc, slot);
  if (!image) return fallback;
  // Our own photographs have known sizes: stating them reserves the space so the page does not shift as they load.
  const size = /\/photos\/[a-z-]+(-detail)?\.webp$/.test(image.src!) ? (/-detail\.webp$/.test(image.src!) ? ' width="880" height="1100"' : ' width="1536" height="864"') : "";
  return `<img class="ph" src="${esc(image.src!)}"${size} alt="${esc(image.alt)}" ${options.eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
}

export const PHOTO_CSS = `.ph{display:block;width:100%;height:100%;object-fit:cover}`;

/** Resolve root-relative picture addresses against a site, so an exported page works anywhere. */
export function withAssetBase(doc: PageDoc, base: string): PageDoc {
  if (!doc.images) return doc;
  const root = base.replace(/\/$/, "");
  const images: PageDoc["images"] = {};
  for (const [slot, image] of Object.entries(doc.images) as [ImageSlot, PageImage | undefined][]) {
    if (image) images[slot] = image.src?.startsWith("/") ? { ...image, src: `${root}${image.src}` } : image;
  }
  return { ...doc, images };
}

/* --------------------------------------------------------------- marquee */

/** A looping strip of short phrases. The second copy is hidden from assistive tech. */
export function marquee(items: string[], separator = "✦"): string {
  const run = (hidden: boolean) =>
    `<ul${hidden ? ' aria-hidden="true"' : ""}>${items.map((item) => `<li>${esc(item)}<span aria-hidden="true">${separator}</span></li>`).join("")}</ul>`;
  return `<div class="marquee"><div class="marquee-track">${run(false)}${run(true)}</div></div>`;
}

export const MARQUEE_CSS = `.marquee{overflow:hidden;white-space:nowrap}
.marquee-track{display:inline-flex;animation:tact-marquee 38s linear infinite}
.marquee ul{display:inline-flex;list-style:none;padding:0;margin:0}
.marquee li{display:inline-flex;align-items:center}
.marquee li span{margin:0 1.4rem;color:var(--accent)}
@keyframes tact-marquee{to{transform:translateX(-50%)}}`;
