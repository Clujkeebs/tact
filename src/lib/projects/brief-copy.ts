/**
 * Reads what an owner typed about their business into page copy. It only sorts and trims their words: nothing is
 * written for them, and a line it cannot place stays where it was.
 */

export const MAX_OFFERS = 9;

const PRICE = String.raw`(?:from\s+)?[$£€]\s?\d[\d,.]*(?:\s(?:each|per [a-z]+|an? [a-z]+)|\s?\/\s?[a-z]+)?`;
const LAST_PRICE = new RegExp(String.raw`^(.+?)[\s,:.(–—-]+(${PRICE})\)?\.?$`, "i");

/**
 * One offer per line: "Sourdough loaf £4.50", "Bread class: three hours, eight people. £45", "Repairs - same day".
 * The price goes last in the body, where the page's own list looks for it.
 */
export function parseOffers(text: string): { title: string; body: string }[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•–]|\d{1,2}[.)])\s+/, "").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((line) => {
      const priced = LAST_PRICE.exec(line);
      const rest = (priced ? priced[1] : line).trim();
      const price = priced ? priced[2].trim() : "";
      const [, title, about] = /^([^:]{2,80}?)(?::\s+|\s+[-–—]\s+)(.+)$/.exec(rest) ?? [null, rest, ""];
      const said = upper(about.replace(/[\s.,]+$/, ""));
      const body = [said, price].filter(Boolean).join(". ");
      return { title: title.replace(/[\s.,:]+$/, "").slice(0, 120), body: body.slice(0, 400) };
    })
    .filter((offer) => offer.title);
}

/** A line to whoever builds the page, not to the people who will read it. */
const TO_THE_BUILDER = [
  /^(?:so )?(?:we|i)(?:'d| would)? (?:want|need|like) (?:more )?(?:people|visitors|customers|clients|users|them|everyone|someone) to\b/i,
  /^(?:we|i)(?:'d| would)? (?:want|need|like) (?:an?|the|this|my|our|it) (?:[\w-]+ ){0,3}(?:page|site|website|homepage|look|design)\b/i,
  /^(?:please )?(?:make|build|create|design|give me|write) (?:me )?(?:an?|the|this|my|our|it) ?(?:[\w-]+ ){0,3}(?:page|site|website|homepage|landing|look|feel|modern|simple|pop)\b/i,
  /^(?:the|this|my|our) (?:page|site|website|homepage|design|goal of the (?:page|site)) (?:should|must|needs?|is to)\b/i,
];
const ACTION = /^(?:so )?(?:we|i)(?:'d| would)? (?:want|need|like) (?:more )?(?:people|visitors|customers|clients|users|them|everyone|someone) to ([^.,;!?]{3,40})[.!]?$/i;

const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export interface BriefCopy {
  headline: string;
  subhead: string;
  /** "Leeds", from "Millstone Bakery in Leeds." */
  place: string;
  /** What the owner wants visitors to do, in their words, when they said so. */
  action: string;
}

/** The owner's sentences as a headline and what is left for under it. */
export function readBrief(name: string, description: string): BriefCopy {
  const all = description.replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+(?=\S)/);
  const forReaders = all.filter((line) => !TO_THE_BUILDER.some((pattern) => pattern.test(line)));
  const lines = forReaders.length ? forReaders : all;
  const action = all.map((line) => ACTION.exec(line)?.[1].trim() ?? "").find(Boolean) ?? "";

  // "Millstone Bakery in Leeds." says the name again and where it is. The next sentence says what it does.
  const where = new RegExp(String.raw`^(?:we are |we're )?${escaped(name.trim())},? (?:is )?(?:based )?in ([\p{L}' -]{2,40})[.!]?$`, "iu").exec(lines[0]);
  const place = where && lines.length > 1 ? where[1].trim() : "";
  const told = place ? lines.slice(1) : lines;

  let headline = told[0] ?? "";
  let after = "";
  if (headline.length > 70) {
    // A long opening breaks at a comma only where a detail starts, so a list is never cut in half.
    const cut = /^(.{25,95}?), (?=(?:from |about |around )?(?:[$£€]\s?)?\d|(?:from|with|starting|open|so|because)\b)(.+)$/i.exec(headline);
    if (cut) [headline, after] = [`${cut[1]}.`, upper(cut[2])];
  }
  return { headline, subhead: [after, ...told.slice(1)].filter(Boolean).join(" "), place, action: action ? upper(action) : "" };
}

/** The closing line, from the button's own words where they read as a sentence with the name in it. */
export function closingLine(cta: string, name: string): string {
  if (/^(?:call|phone|ring|contact|email|message|talk|speak)\b/i.test(cta)) return `Talk to ${name}`;
  if (/^(?:book|shop|order|start|try|buy|plan|reserve|get|join|train|learn|work)\b/i.test(cta) && !/\b(?:us|now|today|here|with|from|at)\b/i.test(cta)) return `${cta} with ${name}`;
  return `Get started with ${name}`;
}
