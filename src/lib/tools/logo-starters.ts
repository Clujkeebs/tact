import { LOGO_IDEAS } from "./logo-ideas";
import { reviewMark } from "./logo-review";
import { outlineText } from "./logo-type";
import { hashString, initials, n, svgDoc } from "./svg";

/**
 * Starters: something to react to while the real mark is drawn. They follow the
 * brief's three kinds of direction, but they are not drawings of the ideas in it:
 *  - idea: the subject, drawn (`logo-ideas`), when Tact knows the subject
 *  - letter: the initial from the wordmark's own typeface with one level cut through it
 *  - wordmark: the name alone, with its initial for the places that are square
 *
 * They are starting points and say so. Deterministic: the same brand and
 * business give the same three.
 */

export interface StarterMark {
  id: "idea" | "letter" | "wordmark";
  title: string;
  why: string;
  svg: string;
  /** What to use below 32px, when the mark itself has too much in it. */
  small?: string;
  /** The name is the logo: show it alone, without this mark beside it. */
  nameOnly?: boolean;
}

interface Palette {
  primary: string;
  secondary: string;
  paper: string;
}

/** Faces drawn for large sizes, whose thin strokes vanish in a browser tab. Their initial is drawn heavier, in the same face. */
const THIN = /instrument serif|playfair|dm serif|bodoni|didot|cormorant/i;
/** For a typeface with no outlines at all. */
const FALLBACK = "Archivo";

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

type Command = { letter: string; values: number[] };

/** The commands of an outline from logo-fonts.generated.json: absolute M, L, Q, C and Z. */
function commandsOf(d: string): Command[] {
  return [...d.matchAll(/([MLQCZ])([^MLQCZ]*)/g)].map(([, letter, rest]) => ({ letter, values: (rest.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number) }));
}

/** The real bounds of an outline, curves sampled, so a letter is centred by what is seen and not by its side bearings. */
function boundsOf(commands: Command[]): Box {
  const box: Box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  let [x, y] = [0, 0];
  const add = (px: number, py: number) => {
    box.left = Math.min(box.left, px);
    box.right = Math.max(box.right, px);
    box.top = Math.min(box.top, py);
    box.bottom = Math.max(box.bottom, py);
  };
  for (const { letter, values } of commands) {
    if (letter === "Z") continue;
    const points = [[x, y], ...Array.from({ length: values.length / 2 }, (_, i) => [values[i * 2], values[i * 2 + 1]])];
    if (letter === "M" || letter === "L") add(values[0], values[1]);
    else
      for (let step = 1; step <= 12; step += 1) {
        // De Casteljau, for either degree.
        let level = points;
        while (level.length > 1) level = level.slice(1).map(([bx, by], i) => [level[i][0] + ((bx - level[i][0]) * step) / 12, level[i][1] + ((by - level[i][1]) * step) / 12]);
        add(level[0][0], level[0][1]);
      }
    [x, y] = values.slice(-2);
  }
  return box;
}

interface Letters {
  /** One path, already in place on the 64 grid. */
  d: string;
  box: Box;
  /** Extra weight for a thin face: a stroke in the same colour. */
  weight: number;
}

/** `text` in the brand's typeface, scaled to fill `room` and centred on it by its real bounds. */
function lettersIn(text: string, family: string, room: Box): Letters | null {
  const own = outlineText(text, family);
  const outline = own?.glyphs.length ? own : outlineText(text, FALLBACK);
  if (!outline?.glyphs.length) return null;
  const weight = own && THIN.test(family) ? 4 : 0;
  const commands = outline.glyphs.flatMap((glyph) => commandsOf(glyph.d).map(({ letter, values }) => ({ letter, values: values.map((value, i) => (i % 2 ? value : value + glyph.x)) })));
  const from = boundsOf(commands);
  const width = room.right - room.left - weight;
  const height = room.bottom - room.top - weight;
  const scale = Math.min(width / (from.right - from.left), height / (from.bottom - from.top));
  const dx = (room.left + room.right) / 2 - ((from.left + from.right) / 2) * scale;
  const dy = (room.top + room.bottom) / 2 - ((from.top + from.bottom) / 2) * scale;
  const placed = commands.map(({ letter, values }) => ({ letter, values: values.map((value, i) => Math.round((value * scale + (i % 2 ? dy : dx)) * 10) / 10) }));
  // The source repeats a point before most curves; at this size many also round together.
  let last = "";
  const d = placed
    .filter(({ letter, values }) => {
      const end = values.slice(-2).join(" ");
      const same = letter === "L" && end === last;
      if (letter !== "Z") last = end;
      return !same;
    })
    .map(({ letter, values }) => letter + values.join(" "))
    .join("");
  return { d, box: boundsOf(placed), weight };
}

const draw = (letters: Letters, fill: string) => `<path d="${letters.d}" fill="${fill}"${letters.weight ? ` stroke="${fill}" stroke-width="${letters.weight}"` : ""}/>`;

const FULL: Box = { left: 4, top: 4, right: 60, bottom: 60 };

/** Where a level cut leaves the letter readable: clear of crossbars, or through a waist. The rest take it below the middle. */
const CUT_AT: Record<string, number> = { A: 0.4, B: 0.5, C: 0.5, E: 0.63, G: 0.4, J: 0.42, S: 0.5, X: 0.5, Y: 0.6, 3: 0.5, 4: 0.36, 8: 0.5 };

/** Letters that are one upright stroke. Cut, an I is an exclamation mark; alone in a browser tab it is a line. */
const ONE_STEM = /[I1]/;

/** An I built from bars: the top one pulled to one side and the foot to the other. */
function slabI(colors: Palette): string {
  return svgDoc(64, 64, `<path d="M4 4H46V16H38V48H60V60H18V48H26V16H4Z" fill="${colors.primary}"/>`, "Slab I");
}

/** The initial with one level cut through it, from edge to edge, the way a stencil bridges a letter. */
function cut(letter: string, letters: Letters, colors: Palette): string {
  const { top, bottom } = letters.box;
  const y = top + (bottom - top) * (CUT_AT[letter] ?? 0.66) - 2.5;
  return svgDoc(64, 64, `${draw(letters, colors.primary)}<rect x="4" y="${n(y)}" width="56" height="5" fill="${colors.paper}"/>`, "Cut initial");
}

/** The initial, or both of them, standing on a bar in the second colour. */
function onRule(letters: Letters, colors: Palette): string {
  return svgDoc(64, 64, `${draw(letters, colors.primary)}<rect x="4" y="51" width="56" height="9" fill="${colors.secondary}"/>`, "Initial on a rule");
}

/**
 * Three starters for the brand. `subject` is the kind of business the brief
 * found, or "" when it could not tell; `family` is the typeface the name is set
 * in. Each is kept only if it passes every production check.
 */
export function starterMarks(brand: string, family: string, colors: Palette & { ink: string }, subject = ""): StarterMark[] {
  const seed = hashString(brand.trim().toLowerCase());
  const marks = initials(brand).replace(/[^A-Z0-9]/g, "") || ([...brand.toUpperCase().normalize("NFD")].find((char) => /[A-Z0-9]/.test(char)) ?? "A");
  const first = marks[0];
  const words = brand.trim().split(/[\s-]+/).filter(Boolean);
  // "Ir" for Iris, "IH" for Iron House: two letters say whose tab it is where a lone I cannot.
  const two = marks.length > 1 ? marks : words[0]?.slice(0, 2) ?? first;
  const stem = ONE_STEM.test(first);
  const alone = lettersIn(first, family, FULL);
  const single = stem && [...two].length > 1 ? lettersIn(two, family, FULL) ?? alone : alone;
  const found: StarterMark[] = [];

  const ideas = LOGO_IDEAS[subject];
  if (ideas) {
    const idea = ideas[seed % ideas.length];
    found.push({ id: "idea", title: idea.title, why: `${idea.why} It draws the trade, not you yet: change one thing about it that is only true of ${brand}.`, svg: svgDoc(64, 64, idea.draw(colors.primary, colors.secondary, colors.paper), idea.title) });
  } else {
    // Nothing is known about the business, so nothing is drawn about it.
    const room = { left: 4, top: 4, right: 60, bottom: 46 };
    // Two ornate initials can be too much drawing for one mark; then the first stands alone.
    const pair = marks.length > 1 ? lettersIn(marks, family, room) : null;
    const both = pair !== null && reviewMark(onRule(pair, colors), colors).passes;
    const standing = both ? pair : lettersIn(first, family, room);
    if (standing)
      found.push({
        id: "idea",
        title: `${both ? "Initials" : "Initial"} on a rule`,
        why: `${both ? marks.split("").join(" and ") : first} standing on one heavy line. Tact could not tell what ${brand} does, so this says nothing about it: send \`industry\` for a drawing of the subject.`,
        svg: onRule(standing, colors),
        // Two letters blur together in a browser tab.
        ...(both ? { small: onRule(lettersIn(first, family, room) ?? standing, colors) } : {}),
      });
  }
  if (single) {
    found.push(
      first === "I"
        ? {
            id: "letter",
            title: "I, pulled apart",
            why: "An I built from bars, with its top pulled one way and its foot the other. A plain I is only a line, so this gives it a direction. Decide what that direction means in this business, or move the bars until it does.",
            svg: slabI(colors),
          }
        : {
            id: "letter",
            title: stem ? `${[...two].length > 1 ? two : first}, set close` : `${first}, with one cut`,
            why: stem
              ? `${first} is one stroke, so a cut would only make it look broken. It is set with the character beside it, in the typeface of the name.`
              : `The ${first} from the typeface the name is set in, with a single level cut through it, like a stencil. The cut should mean something in this business: move it, tilt it or fill it until it does.`,
            svg: stem ? svgDoc(64, 64, draw(single, colors.primary), "Numerals") : cut(first, single, colors),
          },
    );
    found.push({
      id: "wordmark",
      title: "The name alone",
      why: `No symbol: ${brand} set well is the logo, and its ${stem && [...two].length > 1 ? two : first} stands in where only a square fits. The safest of the three, and the easiest to live with.`,
      svg: svgDoc(64, 64, draw(single, colors.primary), "Initial"),
      nameOnly: true,
    });
  }
  return found.filter((mark) => reviewMark(mark.svg, colors).passes);
}
