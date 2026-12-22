import { load, type CheerioAPI } from "cheerio";
import type { AnyNode, Element } from "domhandler";
import { contrastRatio } from "../wcag";
import { LOGO_GATES } from "./logo-brief";
import { n } from "./svg";

/**
 * The review half of design_logo: take a mark the agent drew, keep only plain
 * geometry, measure it against the gates in the brief, and hand back markup
 * that is safe to place inside Tact's lockups and icons. make_creatives runs a
 * mark through the same function before it places one.
 *
 * It only ever cleans and measures what it was given. It draws nothing of its
 * own: when no mark can be read, `mark` is null and the caller shows none.
 *
 * Nothing is rendered. Every check is read from the markup, so the result is
 * deterministic and says so when a measurement is approximate or skipped.
 */

export interface MarkCheck {
  id: string;
  rule: string;
  ok: boolean;
  detail: string;
}

export interface ReviewedMark {
  /** The mark's own colours, most used first. */
  colors: string[];
  /** How many of its paints match the background, and so read as cut-outs. */
  cutouts: number;
  /**
   * The cleaned artwork fitted to a 64×64 box. Pass a colour to draw every part
   * in it; parts painted in the background colour (knockouts) take `ground`.
   */
  body: (color?: string, ground?: string) => string;
}

export interface MarkReview {
  passes: boolean;
  score: number;
  checks: MarkCheck[];
  fixes: string[];
  /** Things about the idea that show in the markup: not failures, but each should be a choice. */
  flags: string[];
  mark: ReviewedMark | null;
}

const SHAPES = new Set(["path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "use"]);
const CONTAINERS = new Set(["svg", "g", "defs", "clipPath", "mask"]);
const NOT_FLAT = new Set(["linearGradient", "radialGradient", "stop", "filter", "pattern", "feGaussianBlur", "feDropShadow", "feOffset", "feBlend", "feColorMatrix", "feMerge", "feMergeNode", "feFlood", "feComposite"]);
const ATTRIBUTES = new Set([
  "d", "x", "y", "width", "height", "rx", "ry", "cx", "cy", "r", "x1", "y1", "x2", "y2", "points",
  "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-miterlimit", "stroke-dasharray",
  "fill-rule", "clip-rule", "opacity", "fill-opacity", "stroke-opacity", "transform", "id", "clip-path", "mask", "href",
]);

const NAMED: Record<string, string> = { black: "#000000", white: "#FFFFFF", red: "#FF0000", blue: "#0000FF", green: "#008000", gray: "#808080", grey: "#808080" };

/** A paint value as #RRGGBB, "none", "current", or null when it is not a flat colour we can read. */
function readPaint(value: string | undefined): string | null {
  if (value === undefined) return null;
  const paint = value.trim().toLowerCase();
  if (paint === "none" || paint === "transparent") return "none";
  if (paint === "currentcolor") return "current";
  if (NAMED[paint]) return NAMED[paint];
  const hex = paint.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
  if (hex) {
    const digits = hex[1].length === 3 ? [...hex[1]].map((digit) => digit + digit).join("") : hex[1];
    return `#${digits.toUpperCase()}`;
  }
  const rgb = paint.match(/^rgb\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*\)$/);
  if (rgb) {
    return `#${rgb
      .slice(1, 4)
      .map((part) => Math.min(255, Number(part)).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()}`;
  }
  return null;
}

interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function grow(box: Box | null, x: number, y: number, pad = 0): Box {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return box ?? { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const next = box ?? { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  return { minX: Math.min(next.minX, x - pad), minY: Math.min(next.minY, y - pad), maxX: Math.max(next.maxX, x + pad), maxY: Math.max(next.maxY, y + pad) };
}

const ARITY: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };

/** Bounding box of a path from its points. Control points are included, so curves read slightly large. */
function pathBox(d: string): { box: Box | null; commands: number } {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
  let box: Box | null = null;
  let commands = 0;
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;
  let index = 0;
  let command = "";
  while (index < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[index])) {
      command = tokens[index];
      index += 1;
    } else if (!command) {
      break;
    }
    const lower = command.toLowerCase();
    const arity = ARITY[lower];
    if (arity === undefined) break;
    commands += 1;
    if (lower === "z") {
      x = startX;
      y = startY;
      continue;
    }
    const args = tokens.slice(index, index + arity).map(Number);
    if (args.length < arity || args.some((value) => Number.isNaN(value))) break;
    index += arity;
    const relative = command === lower;
    const at = (dx: number, dy: number): [number, number] => (relative ? [x + dx, y + dy] : [dx, dy]);
    if (lower === "h") {
      x = relative ? x + args[0] : args[0];
    } else if (lower === "v") {
      y = relative ? y + args[0] : args[0];
    } else if (lower === "a") {
      const [endX, endY] = at(args[5], args[6]);
      const exact = arcExtremes(x, y, args[0], args[1], args[2], args[3] !== 0, args[4] !== 0, endX, endY);
      if (exact) {
        for (const [pointX, pointY] of exact) box = grow(box, pointX, pointY);
      } else {
        // A rotated ellipse: an arc bulges away from its chord by at most its radius.
        const bulge = Math.min(Math.max(Math.abs(args[0]), Math.abs(args[1])), Math.hypot(endX - x, endY - y) / 2);
        box = grow(box, (x + endX) / 2, (y + endY) / 2, bulge);
      }
      x = endX;
      y = endY;
    } else {
      for (let pair = 0; pair < arity - 2; pair += 2) {
        const [controlX, controlY] = at(args[pair], args[pair + 1]);
        box = grow(box, controlX, controlY);
      }
      [x, y] = at(args[arity - 2], args[arity - 1]);
    }
    box = grow(box, x, y);
    if (lower === "m") {
      startX = x;
      startY = y;
      // Further pairs after a moveto are implicit linetos.
      command = relative ? "l" : "L";
    }
  }
  return { box, commands };
}

/**
 * The points that bound an unrotated elliptical arc: its ends and every axis extreme the sweep
 * passes (SVG 1.1 F.6.5, endpoint to centre). Null for a rotated ellipse, which falls back to a
 * looser estimate.
 */
export function arcExtremes(
  x1: number,
  y1: number,
  rxIn: number,
  ryIn: number,
  rotation: number,
  large: boolean,
  sweep: boolean,
  x2: number,
  y2: number,
): [number, number][] | null {
  if (rotation % 180 !== 0) return null;
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx === 0 || ry === 0 || (x1 === x2 && y1 === y2)) return [[x2, y2]];
  const dx = (x1 - x2) / 2;
  const dy = (y1 - y2) / 2;
  const lambda = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
  if (lambda > 1) {
    rx *= Math.sqrt(lambda);
    ry *= Math.sqrt(lambda);
  }
  const numerator = rx * rx * ry * ry - rx * rx * dy * dy - ry * ry * dx * dx;
  const denominator = rx * rx * dy * dy + ry * ry * dx * dx;
  const factor = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, numerator / denominator));
  const cx = factor * ((rx * dy) / ry) + (x1 + x2) / 2;
  const cy = factor * (-(ry * dx) / rx) + (y1 + y2) / 2;
  const angle = (px: number, py: number) => Math.atan2((py - cy) / ry, (px - cx) / rx);
  const start = angle(x1, y1);
  let delta = angle(x2, y2) - start;
  if (sweep && delta < 0) delta += Math.PI * 2;
  if (!sweep && delta > 0) delta -= Math.PI * 2;
  const points: [number, number][] = [
    [x1, y1],
    [x2, y2],
  ];
  for (let k = -4; k <= 4; k += 1) {
    const theta = (k * Math.PI) / 2;
    const offset = sweep ? theta - start : start - theta;
    const turned = ((offset % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    if (turned > 1e-9 && turned < Math.abs(delta) - 1e-9) points.push([cx + rx * Math.cos(theta), cy + ry * Math.sin(theta)]);
  }
  return points;
}

function num(element: Element, name: string): number {
  const value = Number.parseFloat(element.attribs[name] ?? "");
  return Number.isFinite(value) ? value : 0;
}

function shapeBox(element: Element): { box: Box | null; commands: number } {
  switch (element.name) {
    case "path":
      return pathBox(element.attribs.d ?? "");
    case "rect": {
      const x = num(element, "x");
      const y = num(element, "y");
      return { box: grow(grow(null, x, y), x + num(element, "width"), y + num(element, "height")), commands: 4 };
    }
    case "circle":
      return { box: grow(null, num(element, "cx"), num(element, "cy"), num(element, "r")), commands: 4 };
    case "ellipse": {
      const box = grow(grow(null, num(element, "cx") - num(element, "rx"), num(element, "cy") - num(element, "ry")), num(element, "cx") + num(element, "rx"), num(element, "cy") + num(element, "ry"));
      return { box, commands: 4 };
    }
    case "line":
      return { box: grow(grow(null, num(element, "x1"), num(element, "y1")), num(element, "x2"), num(element, "y2")), commands: 2 };
    case "polyline":
    case "polygon": {
      const values = (element.attribs.points ?? "").match(/-?(?:\d+\.?\d*|\.\d+)/g)?.map(Number) ?? [];
      let box: Box | null = null;
      for (let index = 0; index + 1 < values.length; index += 2) box = grow(box, values[index], values[index + 1]);
      return { box, commands: Math.floor(values.length / 2) };
    }
    default:
      return { box: null, commands: 1 };
  }
}

function isElement(node: AnyNode): node is Element {
  return node.type === "tag";
}

/** Walk up to the root for the first ancestor (or self) that sets `name`. */
function inherited(element: Element, name: string): string | undefined {
  let current: Element | null = element;
  while (current) {
    if (current.attribs[name] !== undefined) return current.attribs[name];
    current = current.parent && isElement(current.parent) ? current.parent : null;
  }
  return undefined;
}

function insideDefs(element: Element): boolean {
  let current = element.parent;
  while (current && isElement(current)) {
    if (current.name === "defs" || current.name === "clipPath" || current.name === "mask") return true;
    current = current.parent;
  }
  return false;
}

function hasTransform(element: Element): boolean {
  let current: Element | null = element;
  while (current && current.name !== "svg") {
    if (current.attribs.transform) return true;
    current = current.parent && isElement(current.parent) ? current.parent : null;
  }
  return false;
}

const RULES = new Map(LOGO_GATES.map((gate) => [gate.id, gate.rule]));

export function reviewMark(svg: string, palette: { paper: string; ink: string; primary: string }): MarkReview {
  const checks: MarkCheck[] = [];
  const add = (id: string, ok: boolean, detail: string) => checks.push({ id, rule: RULES.get(id) ?? id, ok, detail });
  const flags: string[] = [];
  const finish = (mark: ReviewedMark | null): MarkReview => {
    const passed = checks.filter((check) => check.ok).length;
    return {
      passes: mark !== null && passed === checks.length,
      score: Math.round((passed / Math.max(checks.length, 1)) * 100),
      checks,
      fixes: checks.filter((check) => !check.ok).map((check) => check.detail),
      flags,
      mark,
    };
  };

  let $: CheerioAPI;
  try {
    $ = load(svg, { xml: true });
  } catch {
    add("view_box", false, "The markup could not be parsed as SVG. Send one complete <svg>…</svg> element.");
    return finish(null);
  }
  const root = $("svg").first().get(0);
  if (!root || !isElement(root)) {
    add("view_box", false, "No <svg> element found. Send one complete <svg>…</svg> element.");
    return finish(null);
  }

  // 1. Canvas.
  const viewBox = (root.attribs.viewBox ?? "").trim().split(/[\s,]+/).map(Number);
  let [minX, minY, width, height] = viewBox.length === 4 && viewBox.every((value) => Number.isFinite(value)) ? viewBox : [0, 0, 0, 0];
  const hadViewBox = width > 0 && height > 0;
  if (!hadViewBox) {
    width = Number.parseFloat(root.attribs.width ?? "") || 64;
    height = Number.parseFloat(root.attribs.height ?? "") || 64;
    minX = 0;
    minY = 0;
  }
  const square = Math.abs(width - height) <= Math.max(width, height) * 0.01;
  add(
    "view_box",
    hadViewBox && square,
    !hadViewBox
      ? 'Add viewBox="0 0 64 64" to the <svg> element.'
      : square
        ? `viewBox is ${n(width)} × ${n(height)}.`
        : `viewBox is ${n(width)} × ${n(height)}. Make it square (0 0 64 64) so the mark fits icons without cropping.`,
  );
  const size = Math.max(width, height);

  // 2. Keep plain geometry only.
  const removed = new Set<string>();
  const notFlat = new Set<string>();
  let liveText = 0;
  $(root)
    .find("*")
    .each((_, node) => {
      if (!isElement(node)) return;
      const name = node.name;
      if (name === "text" || name === "tspan" || name === "textPath") {
        liveText += 1;
        $(node).remove();
        return;
      }
      if (NOT_FLAT.has(name)) {
        notFlat.add(name);
        $(node).remove();
        return;
      }
      if (name === "title" || name === "desc" || name === "metadata") {
        $(node).remove();
        return;
      }
      if (!SHAPES.has(name) && !CONTAINERS.has(name)) {
        removed.add(`<${name}>`);
        $(node).remove();
      }
    });
  $(root)
    .find("*")
    .each((_, node) => {
      if (!isElement(node)) return;
      for (const [name, value] of Object.entries(node.attribs)) {
        const local = name.replace(/^xlink:/, "");
        const reference = /url\(/i.test(value);
        if (!ATTRIBUTES.has(local)) {
          // Harmless bookkeeping attributes are dropped without comment.
          if (!/^(xmlns|version$|xml:|aria-|role$|data-)/.test(name)) removed.add(name);
          delete node.attribs[name];
        } else if (/[<>]|javascript:|data:|&#/i.test(value)) {
          removed.add(name);
          delete node.attribs[name];
        } else if (local === "href" && !/^#[\w-]+$/.test(value.trim())) {
          removed.add("external href");
          delete node.attribs[name];
        } else if (reference && (local === "fill" || local === "stroke")) {
          // The gradient or pattern it pointed at is gone; fall back to the palette colour.
          notFlat.add("gradient fill");
          node.attribs[name] = palette.primary;
        } else if (reference && !/^url\(#[\w-]+\)$/.test(value.trim())) {
          removed.add("external reference");
          delete node.attribs[name];
        }
      }
    });
  // A <use> whose target was stripped draws nothing.
  $(root)
    .find("use")
    .each((_, node) => {
      if (isElement(node) && !node.attribs.href && !node.attribs["xlink:href"]) $(node).remove();
    });
  // Only elements survive. A comment, a CDATA section or a processing instruction
  // can carry markup that an HTML parser reads differently from an XML one (a
  // comment closed early by `--!>`, for one), so none of them reach the files.
  const elementsOnly = (parent: Element) => {
    for (const child of [...parent.children]) {
      if (isElement(child)) {
        elementsOnly(child);
        continue;
      }
      if (child.type === "cdata") removed.add("a CDATA section");
      else if (child.type === "directive") removed.add("a processing instruction");
      else if (child.type === "text" && child.data.trim()) removed.add("loose text");
      // Comments and whitespace go without a note: they are harmless in the source.
      if (child.prev) child.prev.next = child.next;
      if (child.next) child.next.prev = child.prev;
      parent.children.splice(parent.children.indexOf(child), 1);
      child.prev = null;
      child.next = null;
      child.parent = null;
    }
  };
  elementsOnly(root);
  add(
    "self_contained",
    removed.size === 0,
    removed.size === 0 ? "Only shapes and paths." : `Removed ${[...removed].slice(0, 6).join(", ")}. Use plain shapes with presentation attributes (fill="#…"), not styles, images or scripts.`,
  );
  add("no_live_text", liveText === 0, liveText === 0 ? "No live text." : "Removed <text>: a font that is not installed will not render. Draw the letters as <path> elements.");

  // 3. Measure what is left.
  const shapes = $(root)
    .find("*")
    .toArray()
    .filter((node): node is Element => isElement(node) && SHAPES.has(node.name) && !insideDefs(node));
  if (shapes.length === 0) {
    add("simple", false, "Nothing to draw: the SVG has no shapes or paths.");
    return finish(null);
  }
  let commands = 0;
  let box: Box | null = null;
  let measurable = true;
  let thinnest = Infinity;
  const usage = new Map<string, number>();
  const unreadable = new Set<string>();
  for (const shape of shapes) {
    const measured = shapeBox(shape);
    commands += measured.commands;
    const strokeRaw = inherited(shape, "stroke");
    const stroke = readPaint(strokeRaw);
    const fillRaw = inherited(shape, "fill");
    // SVG's default fill is black.
    const fill = fillRaw === undefined ? "#000000" : readPaint(fillRaw);
    const strokeWidth = stroke && stroke !== "none" ? Number.parseFloat(inherited(shape, "stroke-width") ?? "1") || 1 : 0;
    if (strokeWidth > 0) thinnest = Math.min(thinnest, strokeWidth);
    if (fill === null) unreadable.add(fillRaw ?? "");
    if (strokeRaw !== undefined && stroke === null) unreadable.add(strokeRaw);
    for (const paint of [fill, stroke]) {
      if (!paint || paint === "none") continue;
      const color = paint === "current" ? palette.ink.toUpperCase() : paint;
      usage.set(color, (usage.get(color) ?? 0) + 1);
    }
    if (hasTransform(shape) || shape.name === "use" || !measured.box) {
      measurable = false;
    } else {
      const pad = strokeWidth / 2;
      box = grow(grow(box, measured.box.minX, measured.box.minY, pad), measured.box.maxX, measured.box.maxY, pad);
    }
  }
  const tooMany = shapes.length > 8 || commands > 120;
  add(
    "simple",
    !tooMany,
    tooMany
      ? `${shapes.length} shapes and ${commands} path commands. Cut it to 8 shapes and 120 commands: merge parts, drop the smallest details.`
      : `${shapes.length} ${shapes.length === 1 ? "shape" : "shapes"}, ${commands} path commands.`,
  );
  add("flat", notFlat.size === 0, notFlat.size === 0 ? "Flat colour." : `Removed ${[...notFlat].join(", ")}. A mark has to print in one ink; use solid fills.`);

  // A shape painted in the background colour is a knockout, not a colour of the mark.
  const isKnockout = (color: string) => contrastRatio(color, palette.paper) < 1.15;
  const colors = [...usage.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([color]) => color)
    .filter((color) => !isKnockout(color));
  const knockouts = usage.size - colors.length;
  add(
    "colors",
    colors.length >= 1 && colors.length <= 2 && unreadable.size === 0,
    unreadable.size > 0
      ? `Could not read ${[...unreadable].filter(Boolean).slice(0, 3).join(", ") || "a colour"}. Write colours as hex (#RRGGBB).`
      : colors.length > 2
        ? `${colors.length} colours (${colors.slice(0, 4).join(", ")}). Use one, or two at most; show depth with opacity on the same colour.`
        : colors.length === 0
          ? "Every shape is the background colour, so nothing shows. Paint the mark in the brief's mark colour."
          : `${colors.join(" and ")}${knockouts > 0 ? `, with cut-outs in the background colour` : ""}.`,
  );

  const weak = colors.map((color) => ({ color, ratio: Math.round(contrastRatio(color, palette.paper) * 100) / 100 })).filter((entry) => entry.ratio < 3);
  add(
    "contrast",
    weak.length === 0 && colors.length > 0,
    weak.length === 0
      ? `Every colour is at least 3:1 on ${palette.paper}.`
      : `${weak.map((entry) => `${entry.color} is ${entry.ratio}:1`).join(", ")} on ${palette.paper}. Use ${palette.primary} or ${palette.ink} from the brief.`,
  );

  const thinAt16 = thinnest === Infinity ? null : (thinnest / size) * 16;
  add(
    "stroke",
    thinAt16 === null || thinAt16 >= 1,
    thinAt16 === null
      ? "No strokes; the mark is built from filled shapes."
      : thinAt16 >= 1
        ? `Thinnest stroke is ${n(thinAt16)}px at 16px.`
        : `Thinnest stroke is ${n(thinAt16)}px at 16px and will vanish in a browser tab. Make it at least ${n(size / 16)} units wide.`,
  );

  if (!measurable || !box) {
    add("fills_canvas", true, "Not measured: the mark uses transforms or <use>, so its bounds cannot be read from the markup. Check it by eye at 16px.");
  } else {
    const spanX = (box.maxX - box.minX) / size;
    const spanY = (box.maxY - box.minY) / size;
    const offX = ((box.minX + box.maxX) / 2 - (minX + width / 2)) / size;
    const offY = ((box.minY + box.maxY) / 2 - (minY + height / 2)) / size;
    const outside = box.minX < minX - 1 || box.minY < minY - 1 || box.maxX > minX + width + 1 || box.maxY > minY + height + 1;
    const small = Math.max(spanX, spanY) < 0.7;
    const offCentre = Math.abs(offX) > 0.08 || Math.abs(offY) > 0.08;
    const percent = (value: number) => `${Math.round(value * 100)}%`;
    add(
      "fills_canvas",
      !outside && !small && !offCentre,
      outside
        ? "Part of the artwork is outside the viewBox and will be cropped. Move it inside 4 to 60 on a 64 grid."
        : small
          ? `The artwork spans ${percent(spanX)} × ${percent(spanY)} of the canvas. Scale it up to at least 70% in one direction, or it will look small next to other icons.`
          : offCentre
            ? `The artwork sits ${percent(Math.abs(offX))} off centre horizontally and ${percent(Math.abs(offY))} vertically. Centre it within 8%.`
            : `Spans ${percent(spanX)} × ${percent(spanY)} of the canvas, centred.`,
    );
  }

  // What the markup gives away about the idea. Not a check: a plain shape can be right, but it should be a choice.
  const covers = (shape: Element) => {
    const { box: own } = shapeBox(shape);
    return own !== null && !hasTransform(shape) && own.maxX - own.minX >= size * 0.75 && own.maxY - own.minY >= size * 0.75;
  };
  const primitive = (shape: Element) => shape.name === "circle" || shape.name === "ellipse" || shape.name === "rect";
  if (shapes.length === 1 && primitive(shapes[0])) flags.push("It is one plain shape. On its own it belongs to nobody; make one change to it that comes from the business.");
  else if (shapes.length === 2 && primitive(shapes[0]) && covers(shapes[0])) flags.push(`It is one shape sitting inside a ${shapes[0].name === "rect" ? "tile" : "circle"}. The app icon already adds a tile, so draw the inner shape alone, or let it break the edge.`);

  // 4. The cleaned artwork, fitted to the 64 box Tact's lockups are built on.
  const scale = 64 / size;
  const shiftX = -minX * scale + (64 - width * scale) / 2;
  const shiftY = -minY * scale + (64 - height * scale) / 2;
  const fit = scale === 1 && shiftX === 0 && shiftY === 0 ? "" : ` transform="translate(${n(shiftX)} ${n(shiftY)}) scale(${Number(scale.toFixed(5))})"`;
  const original = $(root).html() ?? "";
  const body = (color?: string, ground?: string): string => {
    if (!color) return `<g${fit}>${original}</g>`;
    const copy = load(`<svg>${original}</svg>`, { xml: true });
    copy("svg")
      .find("*")
      .each((_, node) => {
        if (!isElement(node)) return;
        for (const name of ["fill", "stroke"]) {
          const value = node.attribs[name];
          if (value === undefined) continue;
          const paint = readPaint(value);
          if (paint === "none") continue;
          node.attribs[name] = paint && paint !== "current" && isKnockout(paint) ? (ground ?? palette.paper) : color;
        }
      });
    return `<g${fit} fill="${color}">${copy("svg").html() ?? ""}</g>`;
  };

  return finish({ colors, cutouts: knockouts, body });
}
