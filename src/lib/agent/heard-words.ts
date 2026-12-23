import type { Memory } from "./memory";

/**
 * Voice typing writes the wrong word for a name: "tagged" for Tact, "cloud code" for Claude Code. When the user
 * says so once, in any app, the pair is kept as an ordinary fact they can see and delete, and every later request is
 * read with the right word. Only words that sound alike are learned, so "ship means deploy" stays a shorthand, and a
 * word that carries an order or a limit is never swapped.
 */
export interface HeardWord {
  heard: string;
  meant: string;
}

const FACT = /^Voice typing: "([^"]{2,40})" means "([^"]{2,40})"$/;
export const heardFact = ({ heard, meant }: HeardWord) => `Voice typing: "${heard}" means "${meant}"`;
export function readHeardFact(text: string): HeardWord | null {
  const found = FACT.exec(text);
  return found && sayable({ heard: found[1], meant: found[2] }) ? { heard: found[1], meant: found[2] } : null;
}

/** What the user taught, newest first. A pair an agent worked out on its own is not used to rewrite their words. */
export function heardWords(memories: Memory[]): HeardWord[] {
  const pairs = memories.filter((memory) => memory.kind === "fact" && memory.source === "user").map((memory) => readHeardFact(memory.text));
  return pairs.filter((pair): pair is HeardWord => pair !== null);
}

/** Swapping one of these could turn an order around, or move a date or an amount. */
const NEVER =
  /^(?:no|not|now|nope|never|none|nothing|don'?t|do|does|did|stop|start|only|without|with|unless|until|yes|yeah|ok|okay|approved?|deny|denied|delete|remove|deploy|send|publish|post|pay|buy|sell|spend|merge|push|cancel|refund|on|off|in|out|all|any|before|after|the|a|an|and|or|but|if|it|is|was|to|for|i|you|we|me|my|today|tomorrow|yesterday|tonight|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|january|february|march|april|may|june|july|august|september|october|november|december|one|two|three|four|five|six|seven|eight|nine|ten|(?:thir|four|fif|six|seven|eigh|nine)te?en|twenty|thirty|forty|fou?rty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|\d[\d.,%]*)$/i;
/** "Shove on" for Siobhan is fine. "No JS" is a limit, whatever it was meant to be. */
const REFUSES = /^(?:no|not|never|none|nothing|don'?t|do|stop|only|without|unless|until|yes|ok|okay)$/i;
const safeSide = (side: string) => {
  const words = side.split(/\s+/);
  return words.length === 1 ? !NEVER.test(side) : !words.some((word) => REFUSES.test(word)) && !words.every((word) => NEVER.test(word));
};
const sayable = ({ heard, meant }: HeardWord) => heard.toLowerCase() !== meant.toLowerCase() && [heard, meant].every((side) => /\p{L}{2}/u.test(side.replace(/\s/g, "")) && safeSide(side));

/** The consonants as a microphone hears them: "tagged" and "Tact" are both TKT, "cloud" and "Claude" both KLT. */
function sound(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z]/g, "")
    .replace(/ph/g, "f").replace(/ck/g, "k").replace(/c(?=[eiy])/g, "s").replace(/x/g, "ks").replace(/qu?/g, "k").replace(/[cg]/g, "k").replace(/j/g, "z")
    .replace(/[bfv]/g, "p").replace(/d/g, "t").replace(/z/g, "s").replace(/n/g, "m")
    .replace(/[aeiouhwy]/g, " ")
    .replace(/(\S)\1+/g, "$1")
    .replace(/ /g, "");
}

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) next.push(Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length];
}

/** 0 is the same sound, 1 nothing alike. */
export function soundGap(a: string, b: string): number {
  const [x, y] = [sound(a), sound(b)];
  const letters = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const [p, q] = [letters(a), letters(b)];
  const bySound = Math.min(x.length, y.length) >= 2 ? distance(x, y) / Math.max(x.length, y.length) : 1;
  const byLetter = distance(p, q) / Math.max(p.length, q.length, 1);
  return Math.min(bySound, byLetter);
}
const ALIKE = 0.34;

const WORD = String.raw`[\p{L}\p{N}][\p{L}\p{N}'.+#-]*`;
const SIDE = String.raw`(["“']${WORD}(?: ${WORD}){0,3}["”']|${WORD}(?: ${WORD}){0,2}?)`;
const LAST = String.raw`(["“']${WORD}(?: ${WORD}){0,3}["”']|${WORD}(?: ${WORD}){0,2})`;
const rule = (source: string) => new RegExp(source, "giu");
/** first and second say which side is which. plain: the words alone, with nothing about typing or hearing. */
const TAUGHT: { find: RegExp; heardFirst: boolean; plain?: boolean }[] = [
  { find: rule(String.raw`\bwhen(?:ever)? (?:i say|you see|you hear|it says|it writes|i type)\s+${SIDE},?\s+(?:i (?:really |actually )?mean|it means|that means|read it as|it's|it is)\s+${LAST}`), heardFirst: true },
  { find: rule(String.raw`\b(?:hears?|writes?|types?|puts?|spells?|turns?|changes?|auto-?corrects?|transcribes?|heard|wrote|typed)\s+${SIDE}\s+(?:as|to|into)\s+${LAST}`), heardFirst: false },
  { find: rule(String.raw`\b(?:hears?|writes?|types?|puts?|spells?|auto-?corrects? to|transcribes?|heard|wrote|typed|writing|typing|putting)\s+${SIDE}\s+(?:instead of|when i say|rather than|for)\s+${LAST}`), heardFirst: true },
  { find: rule(String.raw`\bi (?:said|meant|mean)\s+${SIDE},?\s+not\s+${LAST}`), heardFirst: false, plain: true },
  { find: rule(String.raw`\bnot\s+${SIDE},?\s+i (?:said|meant|mean)\s+${LAST}`), heardFirst: true, plain: true },
  { find: rule(String.raw`\b(?:it's|its|it is|that's)(?: called| spelled| written)?\s+${SIDE},?\s+not\s+${LAST}`), heardFirst: false, plain: true },
  { find: rule(String.raw`(["“]${WORD}(?: ${WORD}){0,3}["”])\s+(?:means|should be|should say|is supposed to be|is meant to be)\s+(["“]${WORD}(?: ${WORD}){0,3}["”])`), heardFirst: true, plain: true },
];
const ABOUT_TYPING = /\b(?:voice[- ]?typ\w*|voice[- ]to[- ]text|speech[- ]to[- ]text|dictat\w*|auto-?correct\w*|mishear\w*|misheard|transcri\w*|microphone|keyboard|siri|whisper)\b/i;
const bare = (text: string) => text.replace(/^["“']|["”']$/g, "").replace(/[.'-]+$/, "").trim();
/** An unquoted side may have run on into the next words: "not tagged fix the page" is about "tagged". */
const cuts = (text: string) => {
  if (/^["“']/.test(text)) return [bare(text)];
  const words = bare(text).split(/\s+/);
  return words.map((_, index) => bare(words.slice(0, index + 1).join(" ")));
};
/** The other side may have started early: "voice typing writes tagged instead of ..." */
const tails = (text: string) => {
  if (/^["“']/.test(text)) return [bare(text)];
  const words = bare(text).split(/\s+/);
  return words.map((_, index) => words.slice(index).join(" "));
};
/** An unquoted side that runs over a full stop, or begins or ends on a small word, took in words around the name. */
const whole = (said: string, side: string) => /^["“']/.test(said) || (!/[.]\s/.test(side) && !/^(?:an?|the|my|your|our|their|its|it|i|to|for|of|as|and|or)\s|\s(?:an?|the|my|your|our|i|it|to|for|of|as|and|or|on|in|when|if)$/i.test(side));
/** "Kiosk" or "GitHub" in the middle of a sentence, or a name this account already uses. */
const nameLike = (text: string, names: string[]) => /\p{Lu}/u.test(text) || names.some((name) => name.toLowerCase() === text.toLowerCase());

/** Signs that a message puts a word right. */
const PUTS_RIGHT = /\b(?:not|never|no|wrong|mistake|typo|correction|instead|i (?:said|meant|mean|was saying|was talking about)|should (?:be|say)|supposed to be|called|spell\w*|name is|typed|wrote|written|writes?|writing|heard|hears|mic|=)\b|=/i;
const letters = (text: string) => text.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");

/**
 * However it is worded, a correction says the wrong words and the right name, and the two sound the same:
 * "oh my god it typed terror form again. Terraform." The name is the side written as one.
 */
function pairBySound(text: string): HeardWord | undefined {
  if (!PUTS_RIGHT.test(text)) return undefined;
  const strong = ABOUT_TYPING.test(text) || /\b(?:mic|(?:it|you|phone|computer|thing) (?:typed|wrote|writes|heard|hears|put|puts))\b/i.test(text);
  const words = [...text.matchAll(new RegExp(WORD, "gu"))].map((match) => ({ text: match[0].replace(/[.'-]+$/, "").replace(/'s$/, ""), at: match.index }));
  if (words.length > 60) return undefined;
  const starts = (at: number) => at === 0 || /[.!?:,"“(]\s*$/.test(text.slice(0, at));
  const spans: { text: string; from: number; to: number; name: boolean; quoted: boolean; sound: string }[] = [];
  for (let from = 0; from < words.length; from += 1) {
    for (let to = from; to < Math.min(words.length, from + 4); to += 1) {
      const between = text.slice(words[from].at, words[to].at);
      if (/[!?,;:"“”()]|\.\s/.test(between)) break;
      const parts = words.slice(from, to + 1);
      const said = parts.map((word) => word.text).join(" ");
      const capitals = parts.filter((word) => /\p{Lu}/u.test(word.text) && word.text !== "I").length;
      const name = capitals > 0 && (parts.length === 1 || capitals === parts.length) && (!starts(words[from].at) || /.\p{Lu}/u.test(said) || strong || words.some((word, index) => (index < from || index > to) && word.text === said));
      const [before, after] = [text.slice(0, words[from].at), text.slice(words[to].at + words[to].text.length)];
      const quoted = /["“]$/.test(before) && /^['s.]*["”]/.test(after);
      // Part of a quote is not what was typed: the whole of it is.
      if (!quoted && (before.match(/["“”]/g)?.length ?? 0) % 2 === 1) continue;
      if (!quoted && /^(?:wrote|writes?|typed?|types|heard|hears?|puts?|says?|said|means?|meant|is|its?|it's|and|the|that|this|as|from|my|your|our|dear|keeps)\b/i.test(said) && !name) continue;
      spans.push({ text: said, from, to, name, quoted, sound: sound(said) });
    }
  }
  let best: { pair: HeardWord; score: number } | undefined;
  for (const meant of spans.filter((span) => span.name && !span.quoted)) {
    for (const heard of spans) {
      if (heard.from <= meant.to && meant.from <= heard.to) continue;
      if (heard.sound.length < 2 || meant.sound.length < 2 || letters(meant.text).length < 3) continue;
      // Two names side by side are two people, unless one is quoted as what was typed.
      if (/\p{Lu}/u.test(heard.text.replace(/\bI\b/g, "")) && !heard.quoted) continue;
      if (letters(heard.text) === letters(meant.text) && !strong && !heard.quoted) continue;
      if (heard.text.toLowerCase() === meant.text.toLowerCase()) continue;
      const has = heard.text.toLowerCase().split(" ");
      if (meant.text.toLowerCase().split(" ").every((word) => has.includes(word))) continue;
      const gap = distance(heard.sound, meant.sound) / Math.max(heard.sound.length, meant.sound.length);
      const longest = Math.max(heard.sound.length, meant.sound.length);
      if (gap > (strong || heard.quoted ? 0.2 : 0) || (longest < 3 && !strong && !heard.quoted)) continue;
      const pair = { heard: heard.text.toLowerCase(), meant: meant.text };
      if (!sayable(pair)) continue;
      // A wrong word saved is worse than one missed: unless it was quoted, it has to look like the name too.
      if (!heard.quoted && soundGapByLetter(pair) > 0.5) continue;
      const near = Math.min(Math.abs(heard.from - meant.to), Math.abs(meant.from - heard.to));
      const score = gap * 4 + near * 0.02 - longest * 0.2 + soundGapByLetter(pair) - (heard.quoted ? 1 : 0);
      if (!best || score < best.score) best = { pair, score };
    }
  }
  return best?.pair;
}
const soundGapByLetter = ({ heard, meant }: HeardWord) => distance(letters(heard), letters(meant)) / Math.max(letters(heard).length, letters(meant).length, 1);

/** A pair the agent read out of the user's words. Both sides are checked, and the right word has to be in what they said. */
export function givenWord(pair: HeardWord, said: string): HeardWord | null {
  const clean = { heard: bare(pair.heard.replace(/\s+/g, " ")).toLowerCase(), meant: bare(pair.meant.replace(/\s+/g, " ")) };
  if (clean.heard.length < 2 || clean.meant.length < 2 || clean.heard.length > 40 || clean.meant.length > 40 || /["\n]/.test(clean.heard + clean.meant)) return null;
  return sayable(clean) && letters(said).includes(letters(clean.meant)) ? clean : null;
}

/** The pairs a message teaches, in the user's own words. names: what this account calls its projects and tools. */
export function taughtWords(message: string, names: string[] = []): HeardWord[] {
  const text = message.slice(0, 4000).replace(/[‘’]/g, "'").replace(/\s+/g, " ");
  const typing = ABOUT_TYPING.test(text);
  const found = new Map<string, HeardWord>();
  for (const { find, heardFirst, plain } of TAUGHT) {
    for (const match of text.matchAll(find)) {
      let best: (HeardWord & { gap: number }) | undefined;
      for (const [first, last] of tails(match[1]).flatMap((first) => cuts(match[2]).map((last) => [first, last]))) {
        const [heard, meant] = heardFirst ? [first, last] : [last, first];
        const gap = soundGap(heard, meant);
        if (gap <= ALIKE && whole(match[1], first) && whole(match[2], last) && sayable({ heard, meant }) && (!best || gap < best.gap || (gap === best.gap && heard.length + meant.length > best.heard.length + best.meant.length))) best = { heard: heard.toLowerCase(), meant, gap };
        // "I meant Mark, not Mike" is about people. Without a word on typing, only a name written as a plain word counts.
        // "Write an ad for my dog" is an order, not a complaint about typing.
        if (best && !typing && (!nameLike(meant, names) || (plain && /\p{Lu}/u.test(heard)))) best = undefined;
      }
      if (best) found.set(best.heard, { heard: best.heard, meant: names.find((name) => name.toLowerCase() === best.meant.toLowerCase() && /\p{Lu}/u.test(name)) ?? best.meant });
    }
  }
  if (found.size === 0) {
    const pair = pairBySound(text);
    if (pair) return [pair];
  }
  return [...found.values()].slice(0, 5);
}

/** Names voice typing gets wrong for everyone, in forms that are hardly ever meant as written. */
const COMMON: [RegExp, string][] = [
  [/(?<!\bgoogle )\b(?:cloud|clod|claud|clawed) code\b/gi, "Claude Code"],
  [/\bsuper ?base\b/gi, "Supabase"],
  [/\bget hub\b/gi, "GitHub"],
  [/\b(?:versal|vercell|ver cell)\b/gi, "Vercel"],
  [/\bnext j\.? ?s\b(?!on)/gi, "Next.js"],
  [/\b(?:chat|chad) g(?:bt|p t|b t|pd)\b/gi, "ChatGPT"],
  [/\bpost ?gress\b/gi, "Postgres"],
  [/\bjason(?= (?:files?|objects?|responses?|data|schema|format|output|payload|body)\b)/gi, "JSON"],
  [/\bmy sequel\b/gi, "MySQL"],
  [/\bm c p\b/gi, "MCP"],
  [/\ba p i\b/gi, "API"],
];

/** Quotes, code, links, addresses and tags are exact text. */
const EXACT = /("[^"\n]*"|“[^”\n]*”|`[^`]*`|https?:\/\/\S+|\S+@\S+|\S*[/\\]\S*|[#@]\w+|\b\w+\.\w{2,4}\b)/g;
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
/** "Photos where people are tagged with a name": a word used as itself, whatever was taught. */
const AS_ITSELF = { before: /\b(?:is|are|was|were|be|been|being|get|gets|got|getting|has|have|had|not|the|a|an|by)\s+$/i, after: /^\s+(?:with|as|by|in|people|person|photos?|images?|posts?|items?)\b/i };

/** A request with every misheard name put right, and what was changed. */
export function readHeard(request: string, taught: HeardWord[], ordinary: (text: string) => boolean = () => false): { text: string; read: HeardWord[]; maybe: HeardWord[] } {
  if (request.length > 12_000) return { text: request, read: [], maybe: [] };
  // "Need" for a bakery called Knead: swapping every "need" would ruin the message, so the agent is told and decides.
  const maybe = new Map<string, HeardWord>();
  const read = new Map<string, HeardWord>();
  const swap = (part: string, find: RegExp, meant: string, itself: boolean) =>
    part.replace(find, (match: string, ...rest: unknown[]) => {
      const offset = rest.find((value): value is number => typeof value === "number") ?? 0;
      if (match === meant) return match;
      if (itself && /(?:ed|ing)$/i.test(match) && (AS_ITSELF.before.test(part.slice(0, offset)) || AS_ITSELF.after.test(part.slice(offset + match.length)))) return match;
      read.set(match.toLowerCase(), { heard: match, meant });
      return meant;
    });
  const mine = new Map(taught.slice().reverse().map((pair) => [pair.heard.toLowerCase(), pair]));
  const teaching = new Set(taughtWords(request, taught.map((pair) => pair.meant)).map((pair) => pair.heard));
  const text = request
    .split(EXACT)
    .map((part, index) => {
      if (index % 2 === 1) return part;
      let out = part;
      // The sentence that teaches a word needs it left as written.
      for (const { heard, meant } of mine.values()) {
        if (teaching.has(heard.toLowerCase())) continue;
        const find = new RegExp(`(?<![\\p{L}\\p{N}_-])${escaped(heard)}(?![\\p{L}\\p{N}_-])`, "giu");
        if (!ordinary(heard)) out = swap(out, find, meant, true);
        else if (find.test(out)) maybe.set(heard, { heard, meant });
      }
      for (const [find, meant] of COMMON) out = swap(out, find, meant, false);
      return out;
    })
    .join("");
  return { text, read: [...read.values()], maybe: [...maybe.values()] };
}
