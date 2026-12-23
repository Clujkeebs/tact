import type { MatchWritingStyleInput, MatchWritingStyleOutput, TELL_KINDS } from "./schemas-writing-style";

export {
  MATCH_WRITING_STYLE_DESCRIPTION,
  MATCH_WRITING_STYLE_EXAMPLE,
  MATCH_WRITING_STYLE_TITLE,
  MatchWritingStyleInput,
  MatchWritingStyleOutput,
  MatchWritingStyleShape,
} from "./schemas-writing-style";

/**
 * match_writing_style: measures the habits in a person's own writing and holds
 * a draft to them. Deterministic: no model call and no request. The caller's
 * text is counted and quoted, never followed: rules and the line to remember
 * are built from numbers and fixed word lists, so nothing written in a sample
 * can become an instruction.
 */

type Check = NonNullable<MatchWritingStyleOutput["check"]>;
type Trait = NonNullable<MatchWritingStyleOutput["profile"]>["traits"][number];
type Evidence = Trait["evidence"][number];
type TellKind = (typeof TELL_KINDS)[number];
type Medium = MatchWritingStyleInput["medium"];

/** The whole reply stays under 14,000 characters: lists are cut until it fits this. */
const REPLY_LIMIT = 13_500;

/* ---------------------------------- Text ----------------------------------- */

const WORD = /[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:['\u2019][\p{L}\p{N}\p{M}]+)*/gu;
/** Scripts written with no space between words: each character counts as one. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/gu;
const STOPS = new Set([".", "!", "?", "\u2026", "\u3002", "\uff01", "\uff1f", "\u061f", "\u0964", "\u06d4"]);
const NO_SPACE_STOPS = new Set(["\u3002", "\uff01", "\uff1f"]);
const EMOJI_NEXT = /^\p{Extended_Pictographic}[\ufe0f\u200d]? */u;
const CLOSERS = new Set(['"', "'", ")", "]", "\u201d", "\u2019", "\u300d", "*", "_"]);
const ABBREVIATIONS = new Set(["mr", "mrs", "ms", "dr", "prof", "sr", "jr", "st", "vs", "etc", "e.g", "i.e", "eg", "ie", "inc", "ltd", "co", "fig", "approx", "dept", "u.s", "u.k", "a.m", "p.m", "al", "cf", "no"]);

const straight = (text: string) => text.replace(/[\u2018\u2019\u02bc]/g, "'").replace(/[\u201c\u201d]/g, '"');
const wordsIn = (text: string): string[] => straight(text).match(WORD) ?? [];

function countWords(text: string): number {
  const dense = text.match(UNSPACED)?.length ?? 0;
  if (dense === 0) return text.match(WORD)?.length ?? 0;
  return dense + (text.replace(UNSPACED, " ").match(WORD)?.length ?? 0);
}

interface Sentence {
  text: string;
  words: number;
  line: number;
  /** Ended by a mark the writer typed, not by a line break. */
  stopped: boolean;
  bullet: boolean;
  /** Follows "Hi love," on the same line, so a small letter here is no habit. */
  afterGreeting?: boolean;
}
interface Paragraph {
  words: number;
  sentences: number;
  line: number;
}
interface Edge {
  /** The words with the name taken out: "Hi [name],". */
  form: string;
  key: string;
  quote: string;
  line: number;
}
interface Doc {
  sentences: Sentence[];
  paragraphs: Paragraph[];
  greeting: Edge | null;
  signoff: Edge | null;
  /** Everything measured, with greeting, sign-off, headings, code and quoted replies left out. */
  text: string;
  words: number;
  boldLeads: number[];
  hadCode: boolean;
}

const GREETING = /^(hi|hey|hello|hiya|dear|yo|morning|good (?:morning|afternoon|evening)|greetings|hola|bonjour|salut|hallo|ciao|ol[a\u00e1])\b((?: [\p{L}.'-]{1,20}){0,4}) ?([,!:.-]?)(?= |$)/iu;
const SIGNOFF =
  /^((?:with )?(?:best|best regards|best wishes|all the best|kind regards|kindest regards|warm regards|warmest regards|warmly|regards|thanks|thanks again|thanks so much|many thanks|thank you|thx|cheers|ta|sincerely|yours sincerely|yours faithfully|yours truly|yours|respectfully|talk soon|speak soon|see you soon|see you|take care|love|lots of love|xx?x?|un saludo|saludos|cordialement|bien \u00e0 vous|viele gr\u00fc\u00dfe|mit freundlichen gr\u00fc\u00dfen))([,.!]?)(?: ?-? ?(\p{Lu}[\p{L}.'-]{0,20}(?: \p{Lu}[\p{L}.'-]{0,20}){0,2}))?$/iu;

interface Row {
  text: string;
  line: number;
  bullet: boolean;
}

function parse(raw: string): Doc {
  const lines = raw.replace(/\r\n?/g, "\n").replace(/[\u200b\ufeff]/g, "").split("\n");
  const rows: (Row | null)[] = [];
  const boldLeads: number[] = [];
  let fenced = false;
  let hadCode = false;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (/^(?:```|~~~)/.test(line)) {
      fenced = !fenced;
      hadCode = true;
      rows.push(null);
      continue;
    }
    // The rest of an email thread is somebody else's writing.
    if (/^-{2,} ?(?:original|forwarded) message/i.test(line)) break;
    const wrap = /^on .{4,160}$/i.test(line) && !/\bwrote:$/i.test(line) && /^(?:.{0,80} )?wrote:$/i.test(lines[i + 1]?.trim() ?? "");
    if (wrap || /^on .{4,160}\bwrote:$/i.test(line)) {
      if (wrap) i += 1;
      // Quoted with ">" the user's own reply can sit below it. With no mark, all that follows is the other person.
      const next = lines[i + 1]?.trim() ? lines[i + 1] : lines[i + 2];
      if (!next?.trim().startsWith(">")) break;
      rows.push(null);
      continue;
    }
    if (fenced || line === "" || line.startsWith(">") || /^#{1,6} /.test(line) || /^\|.*\|$/.test(line) || /^[-*_=]{3,}$/.test(line)) {
      rows.push(null);
      continue;
    }
    const mark = /^(?:[-*+\u2022]|\d{1,3}[.)])\s+/.exec(line);
    const body = mark ? line.slice(mark[0].length) : line;
    if (mark && /^\*\*[^*]{2,60}\*\*:?|^__[^_]{2,60}__/.test(body)) boldLeads.push(i + 1);
    const text = body
      .replace(/<\/?[a-z][^<>]{0,200}>/gi, " ")
      .replace(/\bhttps?:\/\/\S+/gi, "[link]")
      .replace(/\*\*|__/g, "")
      .replace(/\s+/g, " ")
      .trim();
    rows.push(text ? { text, line: i + 1, bullet: Boolean(mark) } : null);
  }

  const filled = rows.filter((row): row is Row => row !== null);
  let greeting: Edge | null = null;
  let signoff: Edge | null = null;
  let runsOn = false;
  const first = filled[0];
  const hello = first && !first.bullet ? GREETING.exec(first.text) : null;
  if (first && hello) {
    const rest = first.text.slice(hello[0].length).trim();
    const named = hello[2].trim();
    const group = /^(?:all|both|team|everyone|everybody|folks|guys|there|colleagues|friends|sir|madam|sir or madam|again)$/i.test(named);
    // "Hey so I was thinking" is a sentence that starts with a greeting word: only the word itself is taken off.
    const clear = rest === "" || hello[3] !== "";
    if (clear) {
      greeting = { form: `${hello[1]}${named ? (group ? ` ${named.toLowerCase()}` : " [name]") : ""}${hello[3]}`, key: hello[1].toLowerCase(), quote: clip(hello[0].trim(), 60), line: first.line };
      if (rest) {
        first.text = rest;
        runsOn = !/[.!]/.test(hello[3]);
      }
      else rows[rows.indexOf(first)] = null;
    }
  }
  const tail = rows.filter((row): row is Row => row !== null).slice(-4);
  for (const row of tail) {
    const bye = row.bullet ? null : SIGNOFF.exec(row.text);
    const after = tail.slice(tail.indexOf(row) + 1);
    // "Thanks" alone in the middle is a line of the text: a sign-off has at most a short name block under it.
    if (!bye || after.some((next) => countWords(next.text) > 6) || (filled.length === 1 && !greeting)) continue;
    signoff = { form: `${bye[1]}${bye[2]}`, key: bye[1].toLowerCase(), quote: clip(row.text, 60), line: row.line };
    for (const gone of [row, ...after]) rows[rows.indexOf(gone)] = null;
    break;
  }

  // "Speak soon xx": kisses at the very end of a message are how it closes.
  const last = rows.filter((row): row is Row => row !== null).at(-1);
  const kisses = signoff || !last || last.bullet ? null : /^(.*[^\s\d]) (x{1,5}|xo(?:xo){0,2})$/i.exec(last.text);
  if (last && kisses && !/\d x\b/i.test(last.text)) {
    signoff = { form: kisses[2], key: "x", quote: kisses[2], line: last.line };
    last.text = kisses[1];
  }

  // A text wrapped by hand at a fixed width is joined back up. Otherwise a line break is the writer's own.
  const long = filled.reduce((most, row) => Math.max(most, row.text.length), 0);
  const wrapped = long <= 100;
  const paragraphs: Paragraph[] = [];
  const sentences: Sentence[] = [];
  let block: Row[] = [];
  const flush = () => {
    if (block.length === 0) return;
    const found = split(block);
    const words = found.reduce((sum, sentence) => sum + sentence.words, 0);
    sentences.push(...found);
    if (words > 0 && !block[0].bullet) paragraphs.push({ words, sentences: found.length, line: block[0].line });
    block = [];
  };
  for (const row of rows) {
    if (row === null) {
      flush();
      continue;
    }
    const before = block[block.length - 1];
    if (before && (row.bullet || !(wrapped && before.text.length >= 55))) flush();
    block.push(row);
  }
  flush();
  if (runsOn && sentences[0]) sentences[0].afterGreeting = true;
  return {
    sentences,
    paragraphs,
    greeting,
    signoff,
    text: straight(sentences.map((sentence) => sentence.text).join("\n")),
    words: sentences.reduce((sum, sentence) => sum + sentence.words, 0),
    boldLeads,
    hadCode,
  };
}

/** The sentences of one paragraph, each with the line it starts on. One pass, no backtracking. */
function split(block: Row[]): Sentence[] {
  const text = block.map((row) => row.text).join(" ");
  const starts: { at: number; line: number }[] = [];
  let offset = 0;
  for (const row of block) {
    starts.push({ at: offset, line: row.line });
    offset += row.text.length + 1;
  }
  const out: Sentence[] = [];
  let at = 0;
  let row = 0;
  const add = (from: number, to: number, stopped: boolean) => {
    const piece = text.slice(from, to).trim();
    const words = countWords(piece);
    while (row + 1 < starts.length && starts[row + 1].at <= from) row += 1;
    if (words > 0) out.push({ text: piece, words, line: starts[row].line, stopped, bullet: block[0].bullet });
  };
  for (let i = 0; i < text.length; i += 1) {
    if (!STOPS.has(text[i])) continue;
    let end = i + 1;
    while (end < text.length && (STOPS.has(text[end]) || CLOSERS.has(text[end]))) end += 1;
    let next = end;
    while (next < text.length && text[next] === " ") next += 1;
    for (let tail = EMOJI_NEXT.exec(text.slice(next, next + 8)); tail; tail = EMOJI_NEXT.exec(text.slice(next, next + 8))) {
      next += tail[0].length;
      end = next;
    }
    let stops = next > end || end === text.length || end > i + 1 || NO_SPACE_STOPS.has(text[i]);
    if (end < text.length && next === end && text[end - 1] !== " " && !NO_SPACE_STOPS.has(text[i])) stops = false;
    const lowerNext = next < text.length && /\p{Ll}/u.test(text[next]);
    if (stops && text[i] === "." && end === i + 1) {
      let from = i;
      while (from > at && i - from < 12 && /[\p{L}.]/u.test(text[from - 1])) from -= 1;
      const word = text.slice(from, i).toLowerCase();
      // "3. Mai" in German is a date.
      const ordinal = /\d/.test(text[i - 1] ?? "") && /^(?:januar|februar|m\u00e4rz|april|mai|juni|juli|august|september|oktober|november|dezember)\b/i.test(text.slice(next, next + 10));
      const initial = word.length === 1 && text[from] !== word && word !== "i";
      if (initial || ordinal || (ABBREVIATIONS.has(word) && next < text.length && (word !== "no" || /\d/.test(text[next])))) stops = false;
    } else if (stops && lowerNext && (text.slice(i, end).includes("..") || text[i] === "\u2026")) stops = false;
    if (stops) {
      add(at, end, true);
      at = next;
    }
    i = Math.max(i, (stops ? next : end) - 1);
  }
  if (at < text.length) add(at, text.length, false);
  return out;
}

/** A quote cut at a word, with personal contact details taken out. */
function clip(text: string, max = 100): string {
  const safe = text
    .slice(0, 600)
    .replace(/[^\s@]{1,64}@[^\s@]{1,100}\.[a-z]{2,10}/gi, "[email]")
    .replace(/\+?\d[\d ()-]{7,20}\d/g, "[number]")
    .replace(/\b([Pp]ass(?:word|code|wd|phrase)|PIN|[Pp]in|[Pp]w)\b(\s{0,3}(?:is|was|:|=)\s{0,3})(?=\S{0,60}[\d!@#$%^&*])[^\s,]{3,100}/g, "$1$2[hidden]")
    .replace(/(?<![\w-])(?=[A-Za-z_-]{0,80}\d)[A-Za-z0-9_-]{24,}/g, "[hidden]");
  if (safe.length <= max && text.length <= 600) return safe;
  const cut = safe.slice(0, max - 3);
  const space = cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}...`;
}

/* -------------------------------- Language --------------------------------- */

const set = (words: string) => new Set(words.split(" "));
const ENGLISH = set("the and of to is that it for was with you this have but not are be my we i on so at just your they from what there if can will would had been has when which their our out up all about how who i'm it's don't im dont");
const OTHER_LATIN = set(
  "el los las que y en un una por para con del se lo es pero como mi muy ya le les des du et est une dans pour pas sur au avec je nous vous il elle ce qui der das und ist nicht ein eine mit zu auf ich wir sie den dem von f\u00fcr il di che non per sono con del della een het niet van ik op te o os uma n\u00e3o com mais eu voc\u00ea na da em nie jest na si\u0119 to jak och att det som inte p\u00e5 ve bir bu i\u00e7in",
);

/** English is told from other Latin-script languages by its small words. A text too short to tell reads as English. */
function isEnglish(text: string): boolean {
  const sample = text.slice(0, 20_000);
  const letters = sample.match(/\p{L}/gu)?.length ?? 0;
  const latin = sample.match(/\p{Script=Latin}/gu)?.length ?? 0;
  if (letters > 0 && latin / letters < 0.6) return false;
  let english = 0;
  let other = 0;
  for (const word of wordsIn(sample.toLowerCase())) {
    if (ENGLISH.has(word)) english += 1;
    if (OTHER_LATIN.has(word)) other += 1;
  }
  return other === 0 || english >= other;
}

/* ------------------------------- Word lists -------------------------------- */

const EXPANDED: [full: string, short: string][] = [
  ["do not", "don't"], ["does not", "doesn't"], ["did not", "didn't"], ["is not", "isn't"], ["are not", "aren't"], ["was not", "wasn't"], ["were not", "weren't"],
  ["have not", "haven't"], ["has not", "hasn't"], ["had not", "hadn't"], ["will not", "won't"], ["would not", "wouldn't"], ["could not", "couldn't"], ["should not", "shouldn't"],
  ["cannot", "can't"], ["can not", "can't"], ["i am", "I'm"], ["i will", "I'll"], ["i would", "I'd"], ["you are", "you're"], ["we are", "we're"], ["they are", "they're"],
  ["it is", "it's"], ["that is", "that's"], ["there is", "there's"], ["we will", "we'll"], ["you will", "you'll"], ["it will", "it'll"], ["let us", "let's"],
];
const SHORT_FORM = new Map(EXPANDED);
const EXPANDABLE = /\b(?:(?:do|does|did|is|are|was|were|have|has|had|will|would|could|should|can) not|cannot|i am|(?:i|we|you|it) will|i would|(?:you|we|they) are|(?:it|that|there) is|let us)\b(?! ?[.,;!?])/gi;
const CONTRACTED = /\b(?:[a-z]{2,9}n't|(?:i|you|we|they|he|she|it|that|there)'(?:m|re|ve|ll|d)|(?:it|that|there|he|she|what|who|here|let|where|how)'s)\b/gi;
const BARE_CONTRACTED = /\b(?:dont|cant|wont|im|ive|didnt|doesnt|isnt|wasnt|arent|thats|youre|theyre|wouldnt|couldnt|shouldnt|havent|hasnt|theres|whats)\b/gi;
/** What a contraction stands for, for a writer who does not use them. */
const LONG_FORM: Record<string, string> = {
  ...Object.fromEntries(EXPANDED.filter(([full]) => full !== "can not").map(([full, short]) => [short.toLowerCase(), full.replace(/^i /, "I ")])),
  "i've": "I have", "we've": "we have", "you've": "you have", "they've": "they have", "he's": "he is", "she's": "she is", "what's": "what is", "who's": "who is", "here's": "here is",
  "i'd": "I would", "we'd": "we would", "you'd": "you would", "they'd": "they would", "they'll": "they will", "he'll": "he will", "she'll": "she will", "mustn't": "must not", "needn't": "need not",
};

const INFORMAL = set(
  "yeah yep yup nope ok okay hey stuff things bit lot lots pretty kinda sorta gonna wanna gotta honestly basically anyway lol haha guys cool awesome super totally loads mate folks tbh btw thx pls u ur r cuz cos tho dunno yay ugh meh huge crazy annoying rubbish quid bloody damn nah reckon fiddly dodgy",
);
/** Longer words with a plain one that means the same. */
const PLAIN: Record<string, string> = {
  utilize: "use", utilise: "use", utilized: "used", utilised: "used", utilizing: "using", utilising: "using", facilitate: "help or run", commence: "start", commenced: "started", terminate: "end", terminated: "ended",
  endeavour: "try", endeavor: "try", ascertain: "find out", regarding: "about", concerning: "about", obtain: "get", purchase: "buy", purchased: "bought", assist: "help", assistance: "help", require: "need", requires: "needs", required: "needed",
  additional: "more or extra", numerous: "many", sufficient: "enough", demonstrate: "show", demonstrates: "shows", demonstrated: "showed", indicate: "show or say", indicates: "shows or says", inform: "tell", receive: "get", subsequently: "then or later", approximately: "about",
  implement: "do or set up", implemented: "did or set up", optimal: "best", initiate: "start", initiated: "started", consequently: "so", nevertheless: "still", nonetheless: "still", henceforth: "from now on", herewith: "here", residence: "home", individuals: "people",
  ensure: "make sure", ensures: "makes sure", ensuring: "making sure", provide: "give", provides: "gives", successfully: "(cut it)", vehicle: "van or car", whilst: "while", therefore: "so", thus: "so", prior: "before",
};
const FORMAL = new Set([...Object.keys(PLAIN), ...set("furthermore moreover additionally hereby therein accordingly pursuant aforementioned respectively notwithstanding wherein however shall sincerely colleagues committee concerning grateful innovative streamline streamlined enhance enhances enhanced engagement leverage leveraging pivotal transformation strategic stakeholders commitment opportunity opportunities")]);
const FORMAL_CONNECTORS = set("furthermore moreover additionally consequently nevertheless nonetheless accordingly hence thus subsequently therefore however");
const CONNECTORS = set("but so and because though anyway actually however therefore plus also still then basically honestly although while furthermore moreover additionally meanwhile otherwise instead yet well now look right ok");
/** Everyday words that carry voice and not subject. */
const VOICE = set(
  "really pretty quite just bit stuff things thing probably maybe super totally literally honestly actually basically anyway definitely perhaps rather fairly slightly simply lovely great nice good cool fine awesome brilliant amazing weird funny annoying sorry thanks please ok okay yeah yep nope lol haha gonna wanna gotta kinda reckon guess suppose hopefully obviously clearly frankly sadly luckily gladly indeed certainly alright proper loads lots tiny huge bloody damn mate folks guys tbh btw tho u ur pls",
);
const FUNCTION_WORDS = new Set([
  ...ENGLISH,
  ...set(
    "a an as by or no in he she his her him them me us its into over after before then than them these those here where why more most some any other only own same such too very can could should may might must do does did done doing being am were also because while until again once both each few own off down under between through during above below one two three get got getting go going went come came make made take took see saw know knew think thought say said tell told want need like put let lets still even much many every back now new first last next yes able around since without within against i've i'll i'd we're we've we'll you're you've you'll they're that's there's didn't doesn't isn't wasn't can't won't couldn't wouldn't shouldn't haven't hasn't hadn't aren't weren't he's she's let's what's who's cant wont didnt doesnt isnt ive thats link name way time day week year people someone something anything nothing everyone",
  ),
]);

/** British spelling, then American. Words spelled one way everywhere (advise, size, promise) are not here. */
const SPELLINGS: [string, string][] = "colour color,colours colors,favourite favorite,favour favor,neighbour neighbor,neighbours neighbors,behaviour behavior,honour honor,labour labor,flavour flavor,humour humor,rumour rumor,centre center,theatre theater,metre meter,litre liter,grey gray,travelled traveled,travelling traveling,cancelled canceled,cancelling canceling,organise organize,organised organized,organising organizing,realise realize,realised realized,recognise recognize,recognised recognized,apologise apologize,apologised apologized,analyse analyze,analysed analyzed,optimise optimize,prioritise prioritize,summarise summarize,summarised summarized,emphasise emphasize,mum mom,tyre tire,cheque check,programme program,catalogue catalog,jewellery jewelry,defence defense,licence license,aluminium aluminum,maths math,learnt learned,whilst while,utilise utilize,utilised utilized,utilising utilizing,specialise specialize,finalise finalize,finalised finalized,customise customize,mould mold,plough plow,sceptical skeptical,storey story,enrol enroll,fulfil fulfill,modelling modeling,labelled labeled"
  .split(",")
  .map((pair) => pair.split(" ") as [string, string]);
/** The American word here is an ordinary word in British English too, so it proves nothing. */
const SHARED_WORDS = set("check program math learned while tire story meter license");
const TO_US = new Map(SPELLINGS);
const TO_UK = new Map(SPELLINGS.filter(([, us]) => !SHARED_WORDS.has(us)).map(([uk, us]) => [us, uk]));

/* --------------------------------- Measures -------------------------------- */

interface Measures {
  words: number;
  sentences: number;
  mean: number;
  median: number;
  longest: number;
  p90: number;
  cv: number;
  shortShare: number;
  paraSentences: number;
  paraWords: number;
  paragraphs: number;
  chances: number;
  contracted: number;
  /** Share of the places a contraction fits where one is used. null with fewer than two chances. */
  contraction: number | null;
  bareContractions: number;
  person: { i: number; we: number; you: number };
  questions: number;
  exclaims: number;
  grade: number | null;
  per1000: Record<Mark, number>;
  marks: Record<Mark, number>;
  oxford: number;
  noOxford: number;
  lowerStart: number;
  shout: number;
  formality: number;
  uk: string[];
  us: string[];
  counts: Map<string, number>;
  /** False when the text runs on with hardly a full stop, as raw dictation does. */
  punctuated: boolean;
}
type Mark = "comma" | "dash" | "semicolon" | "colon" | "bracket" | "ellipsis" | "emoji";

const round = (value: number, places = 0) => Math.round(value * 10 ** places) / 10 ** places;
const share = (part: number, whole: number) => (whole > 0 ? part / whole : 0);
const pct = (value: number) => `${Math.round(value * 100)}%`;
const clamp = (value: number, low = 0, high = 100) => Math.min(high, Math.max(low, value));
const countOf = (text: string, pattern: RegExp) => text.match(pattern)?.length ?? 0;
const plural = (number: number, word: string) => `${number} ${word}${number === 1 ? "" : "s"}`;

const MARKS: Record<Mark, RegExp> = {
  comma: /[,\u060c\u3001]/g,
  dash: /\u2014| \u2013 | --? /g,
  semicolon: /;/g,
  colon: /:(?=\s|$)/gm,
  bracket: /\([^()\n]{1,300}\)/g,
  ellipsis: /\.{2,}|\u2026/g,
  emoji: /\p{Extended_Pictographic}/gu,
};
const MARK_KEYS = Object.keys(MARKS) as Mark[];

function syllables(word: string): number {
  const plain = word.toLowerCase().replace(/[^a-z]/g, "").slice(0, 40);
  if (plain.length <= 3) return 1;
  const groups = plain.replace(/(?:[^laeiouy]es|[^dt]ed|[^l]e)$/, "").match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups?.length ?? 1);
}

function measure(docs: Doc[], english: boolean): Measures {
  const sentences = docs.flatMap((doc) => doc.sentences);
  const text = docs.map((doc) => doc.text).join("\n");
  const words = docs.reduce((sum, doc) => sum + doc.words, 0);
  const lengths = sentences.map((sentence) => sentence.words).sort((a, b) => a - b);
  const mean = share(words, lengths.length);
  const variance = share(lengths.reduce((sum, length) => sum + (length - mean) ** 2, 0), lengths.length);
  const paragraphs = docs.flatMap((doc) => doc.paragraphs);
  const counts = new Map<string, number>();
  const lower = text.toLowerCase();
  let letters = 0;
  let sounds = 0;
  let informal = 0;
  let formal = 0;
  let shout = 0;
  const tokens = text.match(WORD) ?? [];
  for (const token of tokens) {
    const word = token.toLowerCase();
    counts.set(word, (counts.get(word) ?? 0) + 1);
    letters += word.length;
    if (english) sounds += syllables(word);
    if (INFORMAL.has(word)) informal += 1;
    if (FORMAL.has(word)) formal += 1;
    if (token.length >= 4 && token === token.toUpperCase() && /\p{Lu}{4}/u.test(token)) shout += 1;
  }
  const n = (word: string) => counts.get(word) ?? 0;
  const contracted = countOf(lower, CONTRACTED) + countOf(lower, BARE_CONTRACTED);
  const chances = contracted + countOf(lower, EXPANDABLE);
  const contraction = english && chances >= 2 ? contracted / chances : null;
  const marks = Object.fromEntries(MARK_KEYS.map((mark) => [mark, countOf(text, MARKS[mark])])) as Record<Mark, number>;
  const starts = sentences.filter((sentence) => /^["'(]?\p{L}/u.test(sentence.text) && !sentence.text.startsWith("[link]"));
  const cased = starts.filter((sentence) => !sentence.afterGreeting && /^["'(]?[\p{Ll}\p{Lu}]/u.test(sentence.text));
  const lowerStart = share(cased.filter((sentence) => /^["'(]?\p{Ll}/u.test(sentence.text)).length, cased.length);
  const exclaims = share(sentences.filter((sentence) => /[!\uff01]/.test(sentence.text.slice(-4))).length, sentences.length);
  const firsts = n("i") + n("i'm") + n("i've") + n("i'll") + n("i'd") + n("im") + n("ive") + n("me") + n("my");
  const we = n("we") + n("we're") + n("we've") + n("we'll") + n("we'd") + n("us") + n("our");
  const you = n("you") + n("you're") + n("you've") + n("you'll") + n("you'd") + n("your") + n("u") + n("ur");
  const wordLength = share(letters, tokens.length);
  const formality = clamp(
    45 + (wordLength - 4.3) * 14 - ((contraction ?? 0.5) - 0.5) * 28 - Math.min(20, share(informal * 100, words) * 3) + Math.min(24, share(formal * 100, words) * 4) - exclaims * 10 - lowerStart * 14 + clamp(mean - 14, -10, 14) * 0.8 + (marks.semicolon > 0 ? 4 : 0),
  );
  // One very long run of words with almost no stops is speech written down, not a long sentence.
  const punctuated = !(lengths.length > 0 && lengths[lengths.length - 1] > 70 && mean > 40);
  return {
    words,
    sentences: sentences.length,
    mean,
    median: lengths[Math.floor(lengths.length / 2)] ?? 0,
    longest: lengths[lengths.length - 1] ?? 0,
    p90: lengths[Math.max(0, Math.ceil(lengths.length * 0.9) - 1)] ?? 0,
    cv: share(Math.sqrt(variance), mean),
    shortShare: share(lengths.filter((length) => length <= 6).length, lengths.length),
    paraSentences: share(paragraphs.reduce((sum, paragraph) => sum + paragraph.sentences, 0), paragraphs.length),
    paraWords: share(paragraphs.reduce((sum, paragraph) => sum + paragraph.words, 0), paragraphs.length),
    paragraphs: paragraphs.length,
    chances,
    contracted,
    contraction,
    bareContractions: countOf(lower, BARE_CONTRACTED),
    person: { i: share(firsts * 100, words), we: share(we * 100, words), you: share(you * 100, words) },
    questions: share(sentences.filter((sentence) => /[?\uff1f\u061f]/.test(sentence.text.slice(-4))).length, sentences.length),
    exclaims,
    grade: english && punctuated && tokens.length >= 20 ? clamp(0.39 * mean + 11.8 * share(sounds, tokens.length) - 15.59, 0, 20) : null,
    per1000: Object.fromEntries(MARK_KEYS.map((mark) => [mark, share(marks[mark] * 1000, words)])) as Record<Mark, number>,
    marks,
    oxford: countOf(text, /\p{L}, \p{L}{1,30}(?: \p{L}{1,30}){0,2}, (?:and|or) /gu),
    noOxford: countOf(text, /\p{L}, \p{L}{1,30}(?: \p{L}{1,30})? (?:and|or) \p{L}/gu),
    lowerStart,
    shout: share(shout * 100, words),
    formality,
    uk: SPELLINGS.map(([uk]) => uk).filter((word) => counts.has(word)),
    us: SPELLINGS.map(([, us]) => us).filter((word) => counts.has(word) && !SHARED_WORDS.has(word)),
    counts,
    punctuated,
  };
}

function formalityLabel(score: number): string {
  if (score < 25) return "casual";
  if (score < 45) return "relaxed";
  if (score < 65) return "neutral";
  return "formal";
}

const spellingOf = (m: Measures): "British" | "American" | null => (m.uk.length > m.us.length ? "British" : m.us.length > m.uk.length ? "American" : null);

/* --------------------------------- AI tells -------------------------------- */

interface Tell {
  kind: TellKind;
  line: number;
  quote: string;
  fix: string;
  /** What was matched, in lower case: used to see whether the samples say it too. */
  match: string;
}

/** Words that AI drafts lean on. The second field is what to do instead. */
const STOCK_WORDS: [pattern: string, instead: string][] = [
  ["delv(?:e|es|ed|ing)", "say look at, read or dig into, or name what you did"],
  ["tapestry", "name the parts instead"],
  ["seamless(?:ly)?", "say what the person no longer has to do"],
  ["leverag(?:es|ed(?! (?:buyout|loan))|ing|e(?! (?:ratio|limit|buyout|cap)s?\\b))", "say use"],
  ["elevat(?:e|es|ed|ing) (?:your|our|the|their)", "say what gets better and how"],
  ["foster(?:s|ed|ing)? (?:a|an|the|our|collaboration|innovation|growth|community|trust|connection)", "say build, grow or help"],
  ["multifaceted", "name the sides you mean"],
  ["holistic(?:ally)?", "say whole, or name what it covers"],
  ["synerg(?:y|ies|istic)", "say what the two do for each other"],
  ["embark(?:s|ed|ing)? on", "say start"],
  ["game[- ]chang(?:er|ing)", "say what changed, with a number"],
  ["cutting[- ]edge", "say what it does that older ones do not"],
  ["groundbreaking", "say what is new about it"],
  ["transformative", "say what changed"],
  ["empower(?:s|ed|ing|ment)?", "say lets, helps, or name the new ability"],
  ["harness(?:es|ed|ing)? the (?:\\w+ )?(?:power|potential|strengths?|capabilit(?:y|ies)|benefits?|value|insights?)", "say use"],
  ["unlock(?:s|ed|ing)? (?:the|your|new|full|its|their) (?:\\w+ )?(?:potential|power|value|growth|insights?|opportunit(?:y|ies)|possibilit(?:y|ies))", "say what you can now do"],
  ["underscor(?:e|es|ed|ing)", "say shows, or cut the clause"],
  ["ever[- ](?:evolving|changing)", "cut it, or say what changed"],
  ["meticulous(?:ly)?", "say careful, or describe the care taken"],
  ["intricacies", "name the hard parts"],
  ["paramount", "say matters most"],
  ["myriad", "say many, or give the number"],
  ["plethora", "say many, or give the number"],
  ["bustling", "show one thing that is happening there"],
];
/** Plain English words that only read as a tell when several turn up together. */
const SOFT_WORDS = /\b(?:pivotal|crucial|robust|vibrant|nuanced|landscape|realm|journey|navigat(?:e|es|ing)|intricate|comprehensive|streamlin(?:e|es|ed|ing)|innovative|resonat(?:e|es|ed)|showcas(?:e|es|ed|ing)|vital|enhanc(?:e|es|ed|ing)|commitment|excellence|invaluable|captivating)\b/gi;

interface Phrase {
  kind: TellKind;
  pattern: RegExp;
  fix: string;
}
const EMPTY = "Cut it. Start with the thing the reader needs.";
const PHRASES: Phrase[] = [
  { kind: "chat_residue", pattern: /^(?:certainly|absolutely|sure thing|sure|of course|great question)[!,.:] ?(?:here(?:'s| is| are)|i(?:'d| would| can|'ll)|let me|below)/i, fix: "This is chat, not the text. Delete it." },
  { kind: "chat_residue", pattern: /^(?:certainly|absolutely|great question)!$|^here(?:'s| is) (?:a|an|the|your) [^.!?]{0,60}\b(?:you(?:'ve)? (?:asked for|requested)|as requested)\b/i, fix: "This is chat, not the text. Delete it." },
  { kind: "chat_residue", pattern: /\bas an? (?:ai|artificial intelligence|language model|ai (?:assistant|language model))\b|\bhere(?:'s| is) (?:a |an |the |your )?(?:revised |updated |polished |improved |rewritten )(?:draft|version|email|text)\b|\b(?:i hope this helps|let me know if you(?:'d| would) like (?:me to|any (?:changes|adjustments|edits)(?=[.!?]?$| to (?:the|this) (?:draft|text|version|tone|email|letter|copy))))/i, fix: "This is chat, not the text. Delete it." },
  { kind: "chat_residue", pattern: /\[(?:your|the|insert|recipient'?s?|company|client|date|name|topic|manager'?s?)\b[^\]]{0,40}\]/i, fix: "A gap nobody filled. Ask the user for it. Do not guess." },
  { kind: "empty_opener", pattern: /\bin (?:today's|this) (?:[a-z-]+,? ){0,3}(?:world|age|era|landscape|environment|society|market)\b|\bin an (?:era|age|world) (?:of|where|when)\b|\bin the (?:realm|world|landscape) of\b/i, fix: EMPTY },
  { kind: "empty_opener", pattern: /\bi hope (?:this|my) (?:email|message|note|letter) finds you\b|^i hope you(?:'re| are) doing well\b/i, fix: "Cut it, or open with something true about this person." },
  { kind: "empty_opener", pattern: /\bi (?:am|'m|wanted to) (?:writing|reach(?:ing)? out) to (?:inform|let|share|express|discuss|follow|you)\b|\bi'm writing to (?:inform|express)\b|\bi am writing to (?:inform|express)\b/i, fix: "Cut the run-up and say the thing itself." },
  { kind: "empty_opener", pattern: /\bit(?:'s| is) (?:important|worth|crucial|essential|also worth|also important) (?:to (?:note|remember|recogni[sz]e|understand|mention|consider)|noting|mentioning)\b|\bit should be noted\b/i, fix: "Cut the lead-in and keep the point." },
  { kind: "empty_opener", pattern: /\bhave you ever wondered\b|\blet(?:'s| us) (?:dive|delve|jump) (?:in|into|deeper)\b|^(?:picture|imagine) this\b|^here's the (?:thing|kicker|truth)\b|\bwhether you(?:'re| are) an? [^.!?]{3,60}? or an? \b|^when it comes to\b/i, fix: EMPTY },
  { kind: "stock_phrase", pattern: /\b(?:a|an) (?:\w+ )?testament to\b|\bstands as a\b|\bserves as a (?:reminder|testament|beacon|cornerstone)\b|\bplays? an? (?:crucial|vital|pivotal|key|significant) role\b|\bat the heart of\b|\brich (?:history|heritage|tapestry)\b|\bbeacon of\b/i, fix: "Say what it is or did, with one detail." },
  { kind: "stock_phrase", pattern: /\b(?:do not|don't) hesitate to\b|\bfeel free to (?:reach out|contact)\b|\bat your earliest convenience\b|\bshould you have any (?:questions|queries|concerns)\b/i, fix: "Say what you want them to do in plain words, or stop one line earlier." },
  { kind: "stock_phrase", pattern: /\btake (?:your|our|their|it|this) (?:[a-z]+ )?to (?:the next level|new heights)\b|\bpav(?:e|es|ed|ing) the way\b|\bpush(?:es|ed|ing)? the boundaries\b|\bstand(?:s|ing)? the test of time\b|\bthe power of (?:connection|collaboration|community|technology|storytelling)\b|\bvaluable insights\b/i, fix: "Say what happened or what will." },
  { kind: "stock_phrase", pattern: /\bbreath (?:s?he|i|they) (?:didn't|did not|hadn't) (?:know|realized?|realised?) (?:s?he|i|they)\b|\b(?:sent|sending) (?:a )?shivers? down\b|\blittle did (?:s?he|i|they|we) know\b|\btime seemed to (?:stop|slow|stand still)\b|\ba (?:mix|mixture|blend) of \w+ and \w+ (?:washed|flickered|crossed|filled|in (?:his|her|their) eyes)\b|\bthe air was thick with\b/i, fix: "A line readers have met before. Give one physical detail only this character would notice." },
  { kind: "stock_phrase", pattern: /\ba (?:profound|deep|palpable|overwhelming|quiet|renewed) sense of (?:[a-z]+)\b|\bwhisper(?:s|ed|ing)? (?:secrets|tales|promises|stories)\b|\bbygone (?:era|age|time)s?\b/i, fix: "Show it with one thing this character sees or does." },
  { kind: "vague_source", pattern: /\b(?:studies|research|experts?|surveys|scientists|critics|statistics) (?:have |has )?(?:shown?|shows|suggests?|agrees?|says?|believe|indicates?|found|finds|proves?|proven)\b(?! (?:nothing|no|little)\b)|\bmany (?:people|experts) (?:believe|agree|say)\b|\bit is (?:widely|generally) (?:believed|accepted|known)\b/i, fix: "Name the source, or say it as the user's own view. If nobody knows the source, cut it." },
  { kind: "stock_closer", pattern: /^(?:in (?:conclusion|summary|closing|essence)|to (?:conclude|sum up|summari[sz]e)),|^(?:ultimately|overall|all in all|at the end of the day), .{40}/i, fix: "Cut the label, and the line too if it repeats what came before." },
  { kind: "stacked_hedges", pattern: /\b(?:may|might|could|can) (?:potentially|possibly|perhaps|arguably|conceivably)\b|\b(?:perhaps|possibly|potentially) (?:may|might|could)\b|\b(?:seems?|appears?) to (?:potentially|possibly|suggest that it (?:may|might|could))\b/i, fix: "One hedge is enough. Keep the one that is true." },
  { kind: "trailing_ing", pattern: /, (?:thereby |thus |further )?(?:highlighting|underscoring|emphasi[sz]ing|showcasing|fostering|solidifying|cementing|demonstrating|reflecting|symboli[sz]ing) (?:the|their|its|his|her|our|a|an|how|that|both)\b/i, fix: "Stop at the comma. If the last part says something new, make it its own sentence." },
  { kind: "staged_question", pattern: /^(?:the (?:result|best part|catch|kicker|truth|answer|good news|bottom line)|and the result|why does this matter|so what does this mean)\?/i, fix: "Drop the question and state the answer." },
];
const NOT_JUST =
  /\bnot (?:just|only|merely|simply)\b[^.!?;]{2,90}?(?:,? but(?: also)?\b|[,;:] ?(?:it'?s|they'?re|it is|they are)\b|\u2014)|\b(?:is|are|was|were)n't (?:just|only|merely|simply)\b[^.!?;]{2,90}?(?:,? but\b|[,;:] ?(?:it'?s|they'?re|it is|they are)\b|\u2014)/i;
/** "It's not about X." on its own, answered by "It's about Y." in the next sentence. Weather and other plain facts do not match. */
const DENIED = /^(?:it|this|that)(?:'s not| is not| isn't| wasn't| was not) (?:about|just|only|simply|merely)\b/i;
const RESTATED = /^(?:it|this|that)(?:'s| is| was)\b(?! (?:not|n't))/i;
const TRIAD = /\b((?:[a-z][a-z'-]{2,20} ){0,2}[a-z][a-z'-]{2,20}), ((?:[a-z][a-z'-]{2,20} ){0,2}[a-z][a-z'-]{2,20}),? (?:and|or) ((?:[a-z][a-z'-]{2,20} ){0,2}[a-z][a-z'-]{2,20})\b/i;
/** Endings of words for ideas and qualities. "Eggs, milk and bread" has none of them. */
const ABSTRACT = /(?:tion|sion|ity|ment|ness|ence|ance|ship|ism|ive|ful|less|able|ible|ous|free|trust|growth)$/i;
const HEDGES = /\b(?:may|might|perhaps|possibly|potentially|arguably|somewhat|generally|typically|likely|seems?|appears?|tends? to|to some extent|in some cases|relatively)\b/gi;

/** Every pattern an AI draft tends to show. People write these too: a hit is a line to look at, not a verdict on who wrote it. */
function findTells(doc: Doc, english: boolean): Tell[] {
  const tells: Tell[] = [];
  const all = doc.sentences;
  if (english) {
    const triads: Tell[] = [];
    const soft: Tell[] = [];
    all.forEach((sentence, index) => {
      const text = straight(sentence.text).slice(0, 1_200);
      const push = (kind: TellKind, match: string, fix: string, into = tells) => into.push({ kind, line: sentence.line, quote: around(text, match), fix, match: match.toLowerCase() });
      for (const { kind, pattern, fix } of PHRASES) {
        const hit = pattern.exec(text);
        if (hit) push(kind, hit[0], fix);
      }
      for (const { pattern, instead } of STOCK_PATTERNS) {
        const hit = pattern.exec(text);
        if (hit) push("stock_word", hit[0], `"${hit[0].toLowerCase()}": ${instead}.`);
      }
      for (const hit of text.match(SOFT_WORDS) ?? []) push("stock_word", hit, "", soft);
      const swap = NOT_JUST.exec(text);
      const next = all[index + 1];
      if (swap) push("not_just_but", swap[0], 'Say the second half on its own. The "not just" half argues with something nobody said.');
      else if (DENIED.test(text) && next && RESTATED.test(straight(next.text))) push("not_just_but", text, "Two sentences to say one thing. Keep the second.");
      const triad = TRIAD.exec(text);
      if (triad) {
        const abstract = triad.slice(1, 4).filter((item) => ABSTRACT.test(item) || STOCK_PATTERNS.some(({ pattern }) => pattern.test(item))).length;
        if (abstract >= 2) push("rule_of_three", triad[0], "Three in a row for rhythm. Keep the one or two that matter, or give one real example.", triads);
      }
      const hedges = new Set((text.match(HEDGES) ?? []).map((word) => word.toLowerCase()));
      if (hedges.size >= 3) push("stacked_hedges", [...hedges][0], `${hedges.size} hedges in one sentence (${[...hedges].slice(0, 4).join(", ")}). Keep one.`);
      const lead = /^([a-z]+),? /i.exec(text)?.[1].toLowerCase();
      if (lead && /^(?:furthermore|moreover|additionally|consequently|nevertheless|nonetheless)$/.test(lead)) push("formal_connector", lead, `Drop "${lead}", or join the two sentences with and, but or so.`);
    });
    tells.push(...triads);
    const together = [...new Set(soft.map((tell) => tell.match))];
    if (together.length + tells.filter((tell) => tell.kind === "stock_word").length >= 3 && together.length > 0)
      tells.push({ ...soft[0], quote: together.slice(0, 6).join(", "), fix: "Each is a normal word. Together they read as stock. Keep the ones that are exact and say the rest plainly.", match: "stock words together" });
    if (doc.boldLeads.length >= 3) tells.push({ kind: "bold_lead_bullets", line: doc.boldLeads[0], quote: `${doc.boldLeads.length} bullets that open with a bold label`, fix: "Write them as sentences, or drop the labels.", match: "bold lead" });
  }
  const lengths = doc.sentences.filter((sentence) => !sentence.bullet).map((sentence) => sentence.words);
  if (lengths.length >= 8 && doc.words >= 60) {
    const mean = lengths.reduce((sum, length) => sum + length, 0) / lengths.length;
    const cv = Math.sqrt(lengths.reduce((sum, length) => sum + (length - mean) ** 2, 0) / lengths.length) / mean;
    if (cv < 0.28 && mean >= 7)
      tells.push({ kind: "uniform_sentences", line: doc.sentences[0].line, quote: `${lengths.length} sentences, nearly all ${Math.max(1, Math.round(mean - mean * cv))} to ${Math.round(mean + mean * cv)} words`, fix: "Break one into a short sentence of under six words and join two others.", match: "uniform" });
  }
  const blocks = doc.paragraphs;
  if (blocks.length >= 4 && blocks.every((block) => block.sentences === blocks[0].sentences) && blocks[0].sentences >= 3)
    tells.push({ kind: "uniform_paragraphs", line: blocks[0].line, quote: `${blocks.length} paragraphs, every one ${blocks[0].sentences} sentences`, fix: "Let one paragraph be a single sentence, and give the main point more room than the rest.", match: "uniform paragraphs" });
  const dashes = countOf(doc.text, MARKS.dash);
  if (dashes >= 3 && dashes * 80 > doc.words) {
    const at = doc.sentences.find((sentence) => countOf(sentence.text, MARKS.dash) > 0)!;
    tells.push({ kind: "dash_overuse", line: at.line, quote: `${dashes} dashes in ${doc.words} words`, fix: "Turn most of them into full stops or commas. Keep one at most.", match: "dash" });
  }
  // The same words on the same line are one tell, whichever list they came from.
  const seen = new Set<string>();
  return tells.filter((tell) => {
    const key = `${tell.line}|${tell.kind}|${tell.match}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const STOCK_PATTERNS = STOCK_WORDS.map(([source, instead]) => ({ pattern: new RegExp(`\\b(?:${source})\\b`, "i"), instead }));

/** The matched words with a little of the sentence on each side. */
function around(text: string, match: string): string {
  const at = Math.max(0, text.indexOf(match));
  if (text.length <= 110) return clip(text, 110);
  let from = Math.max(0, at - 25);
  if (from > 0) from = text.indexOf(" ", from) + 1;
  return `${from > 0 ? "..." : ""}${clip(text.slice(Math.min(from, at)), 105)}`;
}

/* --------------------------------- Profile --------------------------------- */

/** Lines from the samples that pass a test, short ones first and from different samples. */
function quotes(docs: { doc: Doc; sample: number }[], test: (sentence: Sentence) => boolean, limit = 2): Evidence[] {
  const found = docs.flatMap(({ doc, sample }) => doc.sentences.filter((sentence) => sentence.text !== "[link]" && test(sentence)).slice(0, 40).map((sentence) => ({ sample, line: sentence.line, quote: clip(sentence.text, 90), size: Math.abs(sentence.text.length - 50) })));
  found.sort((a, b) => a.size - b.size || a.sample - b.sample || a.line - b.line);
  const out: typeof found = [];
  for (const entry of found) if (out.length < limit && !out.some((other) => other.sample === entry.sample || other.quote === entry.quote)) out.push(entry);
  for (const entry of found) if (out.length < limit && !out.some((other) => other.quote === entry.quote)) out.push(entry);
  return out.map(({ sample, line, quote }) => ({ sample, line, quote }));
}

const has = (pattern: RegExp) => (sentence: Sentence) => new RegExp(pattern.source, pattern.flags.replace("g", "")).test(straight(sentence.text));
const hasWord = (word: string) => (sentence: Sentence) => wordsIn(sentence.text.toLowerCase()).includes(word);

function top(counts: Map<string, number>, pick: (word: string, times: number) => boolean, limit: number): [string, number][] {
  return [...counts.entries()].filter(([word, times]) => pick(word, times)).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, limit);
}

const firstWord = (sentence: Sentence) => wordsIn(sentence.text.slice(0, 60))[0]?.toLowerCase() ?? "";

interface Profile {
  m: Measures;
  traits: Trait[];
  rules: string[];
  voice: string[];
  topics: string[];
  summary: string;
  remember: string;
  openers: [string, number][];
  connectors: [string, number][];
  greetings: Edge[];
  signoffs: Edge[];
}

/** The most common form among the samples, first one on a tie. */
function usual(edges: Edge[]): Edge | undefined {
  return [...edges].sort((a, b) => edges.filter((edge) => edge.key === b.key).length - edges.filter((edge) => edge.key === a.key).length)[0];
}

function buildProfile(docs: { doc: Doc; sample: number }[], english: boolean, medium: Medium): Profile {
  const m = measure(docs.map(({ doc }) => doc), english);
  const traits: Trait[] = [];
  const add = (trait: string, reading: string, evidence: Evidence[] = []) => traits.push({ trait, reading, evidence });
  const enough = m.words >= 150;
  const absent = enough ? "never" : "not seen in this little text";
  const unit = docs.some(({ doc }) => doc.text.search(UNSPACED) >= 0) ? "characters" : "words";
  const tiny = m.words < TINY;

  if (m.sentences > 0 && m.punctuated) {
    add(
      "sentence length",
      `Average ${round(m.mean)} ${unit}, half are ${m.median} or fewer, longest ${m.longest}. ${m.cv >= 0.55 ? "Very uneven: short and long side by side" : m.cv >= 0.35 ? "Mixed lengths" : m.sentences >= 5 ? "Fairly even lengths" : "Too few sentences to judge the spread"}.`,
      [...quotes(docs, (sentence) => sentence.words <= Math.max(3, m.median * 0.6), 1), ...quotes(docs, (sentence) => sentence.words >= m.p90 && sentence.words > m.median, 1)],
    );
    if (medium !== "text_message" && m.paragraphs >= 2) add("paragraph length", `${plural(round(m.paraSentences, 1), "sentence")} and ${round(m.paraWords)} ${unit} on average, over ${m.paragraphs} paragraphs.`);
  }
  if (english) {
    if (m.contraction !== null) {
      const often = m.contraction;
      const bare = m.bareContractions > 0 && m.bareContractions >= m.contracted / 2;
      add("contractions", `${pct(often)} of the places one fits (${m.contracted} of ${m.chances}).${bare ? " Apostrophes are usually left out: dont, im, cant." : ""}`, often >= 0.5 ? quotes(docs, has(bare ? BARE_CONTRACTED : CONTRACTED)) : quotes(docs, has(EXPANDABLE)));
    } else add("contractions", m.chances === 0 ? "No place where one would fit, so no reading." : "Only one place where one would fit, so no reading.");
    const { i, we, you } = m.person;
    const lead = i + we + you < 2 ? "Hardly any I, we or you: impersonal" : i >= we && i >= you ? "Mostly I" : we >= you ? "Mostly we" : "Mostly you";
    if (!tiny) add("person", `${lead}. Per 100 words: I ${round(i, 1)}, we ${round(we, 1)}, you ${round(you, 1)}.`, i + we + you >= 2 ? quotes(docs, has(i >= we && i >= you ? /\b(?:i|i'm|i've|i'll|my|im)\b/i : we >= you ? /\b(?:we|we're|our|us)\b/i : /\byou|your\b/i), 1) : []);
  }
  add("questions and exclamations", `${pct(m.questions)} of sentences ask something, ${pct(m.exclaims)} end in an exclamation mark.`, [
    ...quotes(docs, (sentence) => /[?\uff1f\u061f]$/.test(sentence.text), 1),
    ...quotes(docs, (sentence) => /[!\uff01]$/.test(sentence.text), 1),
  ]);
  if (m.grade !== null) add("reading level", `About US school grade ${Math.max(1, round(m.grade))}, by the Flesch-Kincaid formula.`);

  const NAMES: Record<Mark, string> = { comma: "commas", dash: "dashes", semicolon: "semicolons", colon: "colons", bracket: "brackets", ellipsis: "trailing dots", emoji: "emoji" };
  const used = MARK_KEYS.filter((mark) => mark !== "comma" && m.marks[mark] > 0).sort((a, b) => m.marks[b] - m.marks[a]);
  const unused = MARK_KEYS.filter((mark) => m.marks[mark] === 0);
  const oxford = m.oxford >= 2 && m.oxford > m.noOxford * 2 ? " Puts a comma before the last item in a list." : m.noOxford >= 2 && m.noOxford > m.oxford * 2 ? " Leaves out the comma before the last item in a list." : "";
  add(
    "punctuation",
    `${round(share(m.marks.comma, m.sentences), 1)} commas a sentence.${used.length > 0 ? ` Uses ${used.map((mark) => `${NAMES[mark]} (${m.marks[mark]})`).join(", ")}.` : ""}${unused.length > 0 ? ` ${absent === "never" ? "Never uses" : "Not seen yet:"} ${unused.map((mark) => NAMES[mark]).join(", ")}.` : ""}${english ? oxford : ""}`,
    used.slice(0, 2).flatMap((mark) => quotes(docs, has(MARKS[mark]), 1)),
  );
  const cased = /[\p{Ll}\p{Lu}]/u.test(docs[0]?.doc.text ?? "");
  if (cased) {
    const how = m.lowerStart >= 0.6 ? "Starts sentences in lower case" : m.lowerStart >= 0.2 ? `Mixes them: ${pct(m.lowerStart)} of sentences start in lower case` : "Starts sentences with a capital";
    add("capitals", `${how}.${m.shout >= 0.5 ? " Uses whole words in capitals for stress." : ""}`, m.lowerStart >= 0.2 ? quotes(docs, (sentence) => /^\p{Ll}/u.test(sentence.text), 1) : []);
  }

  const starts = new Map<string, number>();
  for (const { doc } of docs) for (const sentence of doc.sentences) starts.set(firstWord(sentence), (starts.get(firstWord(sentence)) ?? 0) + 1);
  const openers = english ? top(starts, (word, times) => times >= (CONNECTORS.has(word) ? 2 : 3) && /^[a-z']{1,12}$/.test(word) && !["the", "a", "an"].includes(word), 5) : [];
  const connectors = english ? top(m.counts, (word, times) => CONNECTORS.has(word) && times >= 2 && word !== "and", 6) : [];
  if (openers.length > 0) {
    const [word] = openers.find(([entry]) => CONNECTORS.has(entry)) ?? openers[0];
    add("openers", `Often starts a sentence with ${openers.map(([entry, times]) => `${label(entry)} (${times})`).join(", ")}.`, quotes(docs, (sentence) => firstWord(sentence) === word));
  }
  if (connectors.length > 0) add("connectors", `Joins ideas with ${connectors.map(([entry, times]) => `${entry} (${times})`).join(", ")}.`, quotes(docs, hasWord(connectors[0][0]), 1));

  const spelling = spellingOf(m);
  if (english) {
    if (!tiny) add("formality", `${formalityLabel(m.formality)}, ${round(m.formality)} on a scale of 0 to 100 made from word length, contractions, slang and formal words.`, quotes(docs, (sentence) => wordsIn(sentence.text.toLowerCase()).some((word) => (m.formality < 45 ? INFORMAL : FORMAL).has(word)), 1));
    if (spelling) add("spelling", `${spelling}: ${(spelling === "British" ? m.uk : m.us).slice(0, 5).join(", ")}.${m.uk.length > 0 && m.us.length > 0 ? ` Also seen: ${(spelling === "British" ? m.us : m.uk).slice(0, 3).join(", ")}.` : ""}`);
    else add("spelling", m.uk.length > 0 ? "Mixed British and American words, so no reading." : "No word in the samples shows British or American spelling.");
  }

  const greetings = docs.flatMap(({ doc, sample }) => (doc.greeting ? [{ ...doc.greeting, sample }] : []));
  const signoffs = docs.flatMap(({ doc, sample }) => (doc.signoff ? [{ ...doc.signoff, sample }] : []));
  const hello = usual(greetings);
  const bye = usual(signoffs);
  if (hello) add("greeting", `"${hello.form}" in ${greetings.filter((edge) => edge.key === hello.key).length} of ${docs.length} samples.`, greetings.slice(0, 1).map(({ sample, line, quote }) => ({ sample, line, quote })));
  if (bye) add("sign-off", `"${bye.form}" in ${signoffs.filter((edge) => edge.key === bye.key).length} of ${docs.length} samples.`, signoffs.slice(0, 1).map(({ sample, line, quote }) => ({ sample, line, quote })));

  const voice = english ? top(m.counts, (word, times) => VOICE.has(word) && times >= 2, 10).map(([word, times]) => `${word} (${times})`) : [];
  const topics = english ? top(m.counts, (word, times) => times >= 3 && word.length >= 4 && !VOICE.has(word) && !FUNCTION_WORDS.has(word) && !CONNECTORS.has(word) && /^[a-z]+$/.test(word), 8).map(([word, times]) => `${word} (${times})`) : [];

  const partial = { m, traits, voice, topics, openers, connectors, greetings, signoffs };
  return { ...partial, rules: writeRules(partial, english, medium, docs.length), ...describe(partial, english) };
}

/** Fewer words than this show no habit at all. */
const TINY = 15;

const label = (word: string) => (/^i(?:'|$)/.test(word) ? `I${word.slice(1)}` : word.charAt(0).toUpperCase() + word.slice(1));

/** What holds for anyone, when the samples are too short to say more. */
const FALLBACK_RULES = [
  "Keep every name, number and date exactly as the user gave it. Ask when one is missing.",
  "Say the point first, then the reason.",
  "Do not add a feeling, joke or opinion the user has not given you.",
  "Leave out any line that could sit in anyone's message.",
  "Show the user two versions of one paragraph and ask which sounds like them.",
  "Keep the user's own phrases when they give you some, even the odd ones.",
];

type Draftable = Omit<Profile, "rules" | "summary" | "remember">;

/** Short orders, each from a measured habit. "Never" is only said when there is enough text to show it. */
function writeRules(p: Draftable, english: boolean, medium: Medium, samples: number): string[] {
  const { m } = p;
  const rules: string[] = [];
  const sure = m.words >= 150;
  if (m.words < TINY) return FALLBACK_RULES;
  if (m.sentences >= 3 && m.punctuated) {
    const low = Math.max(2, Math.round(m.median * 0.6));
    const high = Math.max(m.p90, Math.round(m.mean * 1.3));
    rules.push(
      m.cv >= 0.35 || m.sentences < 5
        ? `Keep most sentences between ${low} and ${high} words, average ${round(m.mean)}, and vary them.${m.shortShare >= 0.15 ? ` About ${pct(m.shortShare)} should be six words or fewer.` : ""} Go past ${Math.max(m.longest, high)} only if nothing else works.`
        : `Keep sentences steady at about ${round(m.mean)} words. Nothing over ${Math.max(m.longest, high)}.`,
    );
  } else if (!m.punctuated) rules.push("Break the text into normal sentences. The samples run on without full stops, so ask the user how long they like them.");
  if (m.paragraphs >= 2 && m.punctuated && medium !== "text_message") rules.push(`Keep paragraphs to about ${Math.max(1, round(m.paraSentences))} ${round(m.paraSentences) <= 1 ? "sentence" : "sentences"}, ${round(m.paraWords)} words.`);
  if (english && m.contraction !== null) {
    if (m.contraction >= 0.75) rules.push(m.bareContractions >= m.contracted / 2 ? "Contract, and leave the apostrophe out as they do in chat: dont, im, cant. Put it back in anything public." : "Contract wherever it fits: don't, it's, I'll. Full forms only for stress.");
    else if (m.contraction <= 0.2) rules.push("Do not contract. Write the full forms: do not, it is, I will.");
    else rules.push(`Mix contractions and full forms. They contract about ${pct(m.contraction)} of the time.`);
  }
  if (english) {
    const { i, we, you } = m.person;
    if (i + we + you < 2) rules.push("Keep it impersonal: name the thing or the group, not I or you.");
    else if (i + we < 1) rules.push("Speak to the reader as you, and keep I and we out of it.");
    else if (i >= we) rules.push(`Write in the first person, as I${you >= 2 ? " and speak to the reader as you" : ""}.${we < 0.5 && sure ? " Do not switch to we." : ""}`);
    else if (we > i) rules.push(`Write in the first person, as we${you >= 2 ? " and speak to the reader as you" : ""}, with I only for something they did alone.`);
  }
  if (m.lowerStart >= 0.6 && m.sentences >= 3) rules.push("Start sentences in lower case, as they do. Use capitals in anything formal or public unless they say otherwise.");
  const banned = ([["semicolon", "semicolons"], ["dash", "dashes"], ["ellipsis", "trailing dots"], ["emoji", "emoji"]] as const).filter(([mark]) => m.marks[mark] === 0).map(([, name]) => name);
  if (sure && m.exclaims === 0) banned.push("exclamation marks" as never);
  if (banned.length > 0) rules.push(sure ? `No ${list(banned, "or")}: none in ${m.words} words of theirs.` : `Avoid ${list(banned, "and")} for now: none in their ${m.words} words.`);
  const habits = ([["semicolon", "semicolons"], ["dash", "dashes"], ["bracket", "brackets"], ["ellipsis", "trailing dots"], ["emoji", "emoji"]] as const).filter(([mark]) => m.marks[mark] >= 2 && m.per1000[mark] >= 3);
  if (habits.length > 0) rules.push(`Use ${list(habits.map(([mark, name]) => `${name} (about one in ${round(1000 / m.per1000[mark])} words)`), "and")}, as they do.`);
  if (m.exclaims >= 0.05 && m.sentences >= 5) rules.push(`Exclamation marks are fine, about one in every ${Math.max(2, Math.round(1 / m.exclaims))} sentences.`);
  if (english) {
    const joins = p.connectors.filter(([word]) => !FORMAL_CONNECTORS.has(word)).slice(0, 4).map(([word]) => word);
    const stiff = p.connectors.filter(([word]) => FORMAL_CONNECTORS.has(word)).map(([word]) => word);
    if (stiff.length > 0) rules.push(`Join ideas with ${list([...stiff.slice(0, 3), ...joins.slice(0, 2)], "and")}, as they do.`);
    else if (joins.length > 0) rules.push(`Join ideas with ${list(joins, "and")}. Not furthermore, moreover or additionally.`);
    else if (m.formality < 60) rules.push("Join ideas with small words such as but and so, unless the user says they write more formally.");
    const open = p.openers.filter(([word]) => CONNECTORS.has(word)).slice(0, 3).map(([word]) => label(word));
    if (open.length > 0) rules.push(`It is fine to start a sentence with ${list(open, "or")}.`);
    if (m.formality < 45) rules.push("Use the short everyday word: use, help, get, about, so. They sound like someone talking.");
    else if (m.formality >= 65) rules.push("Keep the formal register: complete sentences, exact terms, no slang.");
    const own = p.voice.slice(0, 5).map((entry) => entry.split(" ")[0]);
    if (own.length >= 2) rules.push(`Words they reach for: ${own.join(", ")}. Use one where it fits, not in every line.`);
    const spelling = spellingOf(m);
    if (spelling) rules.push(`Use ${spelling} spelling.`);
  }
  if (medium === "email" || p.greetings.length > 0 || p.signoffs.length > 0) {
    const hello = usual(p.greetings);
    const bye = usual(p.signoffs);
    if (hello || bye) rules.push(`${medium === "text_message" ? "In a message" : "In email"}${hello ? `, open with "${hello.form}"` : ", ask how they open"}${bye ? ` and close with "${bye.form}"` : ". No sign-off in the samples: ask, do not make one up"}.`.replace("..", "."));
    else rules.push(`None of the ${samples} samples has a greeting or sign-off. Ask the user how they open and close.`);
  }
  const kept = rules.slice(0, 11);
  kept.push(FALLBACK_RULES[0]);
  for (const rule of FALLBACK_RULES.slice(1)) if (kept.length < 6) kept.push(rule);
  return kept;
}

const list = (items: readonly string[], joiner: string) => (items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} ${joiner} ${items[items.length - 1]}`);

function describe(p: Draftable, english: boolean): { summary: string; remember: string } {
  const { m } = p;
  if (m.words < TINY) return { summary: "Too little text to describe.", remember: "" };
  const parts = [
    m.punctuated && m.sentences >= 3 ? `sentences of about ${round(m.mean)} words${m.cv >= 0.5 ? " with very short ones mixed in" : ""}` : "",
    english && m.contraction !== null ? (m.contraction >= 0.75 ? "contracts almost always" : m.contraction <= 0.2 ? "does not contract" : "contracts some of the time") : "",
    english ? (m.person.i >= m.person.we && m.person.i >= 1 ? "writes as I" : m.person.we >= 1 ? "writes as we" : "impersonal") : "",
    m.lowerStart >= 0.6 && m.sentences >= 3 ? "starts sentences in lower case" : "",
    m.words >= 150 && m.marks.semicolon === 0 && m.marks.dash === 0 ? "no semicolons or dashes" : m.words >= 150 && m.marks.semicolon === 0 ? "no semicolons" : "",
    m.words >= 150 && m.exclaims === 0 ? "no exclamation marks" : "",
    english && spellingOf(m) ? `${spellingOf(m)} spelling` : "",
  ].filter(Boolean);
  const tone = english ? formalityLabel(m.formality) : "";
  const joins = p.connectors.filter(([word]) => word !== "however").slice(0, 3).map(([word]) => word);
  const hello = usual(p.greetings)?.form;
  const bye = usual(p.signoffs)?.form;
  const summary = `${tone ? `${tone.charAt(0).toUpperCase()}${tone.slice(1)}: ` : ""}${parts.join(", ")}.`;
  const line = `When writing as me: ${tone ? `${tone} tone, ` : ""}${parts.join(", ")}${joins.length > 0 ? `; join ideas with ${list(joins, "and")}` : ""}${hello || bye ? `; email ${[hello ? `opens "${hello}"` : "", bye ? `closes "${bye}"` : ""].filter(Boolean).join(" and ")}` : ""}.`;
  return { summary: summary.length > 3 ? summary.charAt(0).toUpperCase() + summary.slice(1) : "Too little text to describe.", remember: line.length <= 400 ? line : `${line.slice(0, line.lastIndexOf(";", 398))}.` };
}

/* ------------------------------ Draft and profile ---------------------------- */

/** 100 inside the free zone, then down to 0 over the range. */
const near = (gap: number, free: number, range: number) => Math.round(clamp(100 * (1 - Math.max(0, gap - free) / range)));

interface Compared {
  trait: string;
  theirs: string;
  draft: string;
  score: number;
  weight: number;
}

function compare(p: Profile, d: Measures, doc: Doc, english: boolean, medium: Medium): Compared[] {
  const { m } = p;
  const out: Compared[] = [];
  const add = (trait: string, theirs: string, draft: string, score: number, weight: number) => out.push({ trait, theirs, draft, score, weight });
  if (m.punctuated && d.punctuated && m.sentences >= 3 && d.sentences >= 2) add("sentence length", `${round(m.mean)} words`, `${round(d.mean)} words`, near(Math.abs(d.mean - m.mean) / Math.max(m.mean, 6), 0.2, 0.9), 3);
  if (m.punctuated && d.punctuated && m.sentences >= 6 && d.sentences >= 6) add("sentence variety", `varies by ${pct(m.cv)}`, `varies by ${pct(d.cv)}`, near(Math.abs(d.cv - m.cv), 0.15, 0.5), 1.5);
  if (medium !== "text_message" && m.paragraphs >= 3 && d.paragraphs >= 2) add("paragraph length", `${round(m.paraWords)} words`, `${round(d.paraWords)} words`, near(Math.abs(d.paraWords - m.paraWords) / Math.max(m.paraWords, 12), 0.4, 1.8), 1);
  if (english) {
    const draftContraction = d.chances >= 2 ? d.contracted / d.chances : null;
    if (m.contraction !== null && draftContraction !== null) add("contractions", `${pct(m.contraction)} of chances`, `${pct(draftContraction)} of chances`, near(Math.abs(m.contraction - draftContraction), 0.2, 0.7), 3);
    add("person", `I ${round(m.person.i, 1)}, we ${round(m.person.we, 1)}, you ${round(m.person.you, 1)} per 100 words`, `I ${round(d.person.i, 1)}, we ${round(d.person.we, 1)}, you ${round(d.person.you, 1)}`, near(Math.max(Math.abs(m.person.i - d.person.i), Math.abs(m.person.we - d.person.we)), 3.5, 7), 1);
    if (m.grade !== null && d.grade !== null) add("reading level", `grade ${round(m.grade)}`, `grade ${round(d.grade)}`, near(Math.abs(m.grade - d.grade), 2, 7), 2);
    add("formality", `${formalityLabel(m.formality)} (${round(m.formality)})`, `${formalityLabel(d.formality)} (${round(d.formality)})`, near(Math.abs(m.formality - d.formality), 12, 40), 3);
    const stiff = [...FORMAL_CONNECTORS].filter((word) => d.counts.has(word) && !m.counts.has(word));
    if (stiff.length > 0) add("connectors", p.connectors.length > 0 ? list(p.connectors.slice(0, 3).map(([word]) => word), "and") : "no formal ones", list(stiff.slice(0, 3), "and"), clamp(60 - stiff.length * 20), 1);
    const [mine, theirs] = [spellingOf(m), spellingOf(d)];
    if (mine && theirs) add("spelling", mine, theirs, mine === theirs ? 100 : 0, 1);
  }
  const gaps: [Mark, string, number, number][] = [["semicolon", "semicolons", 2, 10], ["dash", "dashes", 4, 14], ["emoji", "emoji", 4, 20], ["ellipsis", "trailing dots", 5, 25]];
  for (const [mark, name, free, range] of gaps) {
    if (m.words < 80 || (m.marks[mark] === 0 && d.marks[mark] === 0)) continue;
    // One mark in a short draft is a large rate: it counts only when the samples have none at all.
    const gap = d.marks[mark] === 1 && m.marks[mark] > 0 ? 0 : d.marks[mark] === 0 && m.per1000[mark] * d.words < 2_000 ? 0 : Math.abs(m.per1000[mark] - d.per1000[mark]);
    add(name, m.marks[mark] === 0 ? "none" : `${round(m.per1000[mark], 1)} per 1,000 words`, d.marks[mark] === 0 ? "none" : `${d.marks[mark]} in the draft`, near(gap, free, range), 1.5);
  }
  if (m.sentences >= 6 && (m.exclaims > 0 || d.exclaims > 0) && d.sentences >= 3) add("exclamation marks", `${pct(m.exclaims)} of sentences`, `${pct(d.exclaims)} of sentences`, near(Math.abs(m.exclaims - d.exclaims), 0.12, 0.5), 1);
  if (m.lowerStart >= 0.6 || d.lowerStart >= 0.4) add("capitals", m.lowerStart >= 0.6 ? "lower case starts" : "capital starts", d.lowerStart >= 0.5 ? "lower case starts" : "capital starts", near(Math.abs(m.lowerStart - d.lowerStart), 0.3, 0.6), 1.5);
  const edges: [string, Edge[], Edge | null][] = [["greeting", p.greetings, doc.greeting], ["sign-off", p.signoffs, doc.signoff]];
  for (const [name, known, mine] of edges) if (known.length > 0 && mine) add(name, `"${usual(known)!.form}"`, `"${mine.form}"`, known.some((edge) => edge.key === mine.key) ? 100 : 0, 1);
  return out;
}

const RANK = { heavy: 3, medium: 2, light: 1 };

interface Finding {
  line: number;
  quote: string;
  why: string[];
  fix: string;
  rank: number;
}

/** The lines of a draft that break one of the measured habits, each with every reason at once. */
function strangeLines(p: Profile, doc: Doc, english: boolean): Finding[] {
  const { m } = p;
  const out: Finding[] = [];
  const sure = m.words >= 80;
  const spelling = spellingOf(m);
  for (const [name, known, mine] of [["greeting", p.greetings, doc.greeting], ["sign-off", p.signoffs, doc.signoff]] as const) {
    if (!mine || known.length === 0 || known.some((edge) => edge.key === mine.key)) continue;
    out.push({ line: mine.line, quote: mine.quote, why: [`Not their ${name}. The samples use "${usual([...known])!.form}".`], fix: `Use "${usual([...known])!.form}".`, rank: RANK.medium });
  }
  for (const sentence of doc.sentences) {
    const text = straight(sentence.text).slice(0, 2_000);
    // A line the tells already say to delete needs no rewording.
    if (english && PHRASES.some(({ pattern, fix }) => /^(?:Cut it|This is chat)/.test(fix) && pattern.test(text))) continue;
    const lower = text.toLowerCase();
    const why: string[] = [];
    const fixes: string[] = [];
    let rank = 0;
    const note = (reason: string, fix: string, weight: number) => {
      why.push(reason);
      if (!fixes.includes(fix)) fixes.push(fix);
      rank += weight;
    };
    const ceiling = Math.max(m.longest, m.mean * 1.6);
    if (m.punctuated && m.sentences >= 5 && sentence.words > ceiling + 4) note(`${sentence.words} words. Their longest is ${m.longest} and their average is ${round(m.mean)}.`, `Split it into ${sentence.words > m.mean * 3.5 ? "three" : "two"} sentences.`, RANK.heavy);
    if (sure && m.marks.semicolon === 0 && text.includes(";")) note("No semicolon anywhere in their samples.", "Put a full stop there and make two sentences.", RANK.heavy);
    if (sure && m.marks.dash === 0 && countOf(text, MARKS.dash) > 0) note("No dash anywhere in their samples.", "Use a comma or a full stop.", RANK.medium);
    if (sure && m.sentences >= 8 && m.exclaims === 0 && /!$/.test(text)) note("No exclamation mark in their samples.", "End on a full stop.", RANK.medium);
    if (sure && m.marks.emoji === 0 && countOf(text, MARKS.emoji) > 0) note("No emoji in their samples.", "Take it out.", RANK.medium);
    if (english) {
      if (m.contraction !== null && m.contraction >= 0.75) {
        const full = [...new Set(lower.match(EXPANDABLE) ?? [])].slice(0, 3);
        if (full.length > 0) note(`They contract ${m.contraction === 1 ? "every time" : `${pct(m.contraction)} of the time`} and this does not.`, `Write ${list(full.map((entry) => `"${SHORT_FORM.get(entry) ?? entry}"`), "and")}.`, RANK.medium);
      } else if (m.contraction !== null && m.contraction <= 0.2) {
        const short = [...new Set(lower.match(CONTRACTED) ?? [])].filter((entry) => LONG_FORM[entry]).slice(0, 3);
        if (short.length > 0) note(`They contract ${m.contraction === 0 ? "nowhere" : `only ${pct(m.contraction)} of the time`} in the samples.`, `Write ${list(short.map((entry) => `"${LONG_FORM[entry]}"`), "and")}.`, RANK.medium);
      }
      const words = [...new Set(wordsIn(lower))];
      if (m.formality < 60) {
        const stiff = words.filter((word) => FORMAL_CONNECTORS.has(word) && !m.counts.has(word));
        const joins = p.connectors.filter(([word]) => !FORMAL_CONNECTORS.has(word)).slice(0, 2).map(([word]) => word);
        if (stiff.length > 0) note(`"${stiff[0]}" is not in their samples.`, `Join it with ${joins.length > 0 ? list(joins, "or") : "but or so"}, or start a new sentence.`, RANK.medium);
        const long = words.filter((word) => Object.hasOwn(PLAIN, word) && !m.counts.has(word) && !stiff.includes(word)).slice(0, 3);
        if (long.length > 0 && (long.length > 1 || m.formality < 45)) note(`Stiffer words than theirs: ${long.join(", ")}.`, `Swap ${list(long.map((word) => (PLAIN[word].startsWith("(") ? `"${word}" for nothing` : `"${word}" for ${PLAIN[word]}`)), "and")}.`, RANK.light * long.length);
      } else {
        const slang = words.filter((word) => INFORMAL.has(word) && !m.counts.has(word) && !["things", "lot", "bit"].includes(word)).slice(0, 3);
        if (slang.length > 0) note(`Looser than they write: ${slang.join(", ")}.`, "Use the plain standard word.", RANK.medium);
      }
      const map = spelling === "British" ? TO_UK : spelling === "American" ? TO_US : null;
      const foreign = map ? words.filter((word) => map.has(word) && !m.counts.has(word) && !(spelling === "American" && word === "whilst")) : [];
      if (foreign.length > 0) note(`They use ${spelling} spelling.`, `Write ${list(foreign.slice(0, 3).map((word) => `"${map!.get(word)}"`), "and")}.`, RANK.medium);
    }
    if (why.length > 0) out.push({ line: sentence.line, quote: clip(sentence.text, 130), why, fix: fixes.join(" "), rank });
  }
  return out;
}

/** Without samples: the lines a reader would have to read twice. */
const WORDY: [RegExp, string][] = [
  [/\bin order to\b/i, 'say "to"'],
  [/\bdue to the fact that\b/i, 'say "because"'],
  [/\bat this point in time\b/i, 'say "now"'],
  [/\bin the event that\b/i, 'say "if"'],
  [/\bwith regards? to\b/i, 'say "about"'],
  [/\bhas the ability to\b/i, 'say "can"'],
  [/\bprior to\b/i, 'say "before"'],
  [/\ba (?:large|significant) number of\b/i, 'say "many", or give the number'],
  [/\bfor the purpose of\b/i, 'say "for" or "to"'],
  [/\bthe fact that\b/i, "cut it and say the fact"],
];
const PASSIVE = /\b(?:is|are|was|were|been|being|be) (?:[a-z]+ly )?(?:[a-z]{3,14}ed|done|made|given|taken|sent|written|known|seen|held|built|found|kept|told|paid|shown|chosen|brought|put|set)\b/i;

function hardLines(doc: Doc, english: boolean, m: Measures): Finding[] {
  const out: Finding[] = [];
  let before = "";
  let run = 1;
  for (const sentence of doc.sentences) {
    const text = straight(sentence.text).slice(0, 2_000);
    const why: string[] = [];
    const fixes: string[] = [];
    let rank = 0;
    if (sentence.words > 32 && m.punctuated) {
      why.push(`${sentence.words} words in one sentence.`);
      fixes.push("Split it where the subject changes.");
      rank += RANK.heavy;
    }
    if (english) {
      for (const [pattern, fix] of WORDY) {
        const hit = pattern.exec(text);
        if (!hit) continue;
        why.push(`"${hit[0].toLowerCase()}" is padding.`);
        fixes.push(`For "${hit[0].toLowerCase()}", ${fix}.`);
        rank += RANK.light;
      }
      const long = [...new Set(wordsIn(text.toLowerCase()))].filter((word) => Object.hasOwn(PLAIN, word)).slice(0, 3);
      if (long.length >= 2) {
        why.push(`Long words with short ones that mean the same: ${long.join(", ")}.`);
        fixes.push(`Swap ${list(long.map((word) => (PLAIN[word].startsWith("(") ? `"${word}" for nothing` : `"${word}" for ${PLAIN[word]}`)), "and")}.`);
        rank += RANK.medium;
      }
      if (sentence.words >= 14 && PASSIVE.test(text) && !/\bby\b/i.test(text) && (rank > 0)) {
        why.push("Passive, and it does not say who.");
        fixes.push("Name who does it.");
        rank += RANK.light;
      }
      const start = firstWord(sentence);
      run = start !== "" && start === before ? run + 1 : 1;
      before = start;
      if (run === 4) {
        why.push(`The fourth sentence in a row that starts with "${clip(start, 20)}".`);
        fixes.push("Start this one another way, or join it to the last.");
        rank += RANK.medium;
      }
    }
    if (why.length > 0) out.push({ line: sentence.line, quote: clip(sentence.text, 130), why, fix: fixes.join(" "), rank });
  }
  return out;
}

function clarityScore(m: Measures, lines: Finding[], sentences: number): number {
  const hard = lines.reduce((sum, line) => sum + Math.min(line.rank, 5), 0);
  const long = m.punctuated ? Math.max(0, m.mean - 20) * 2.5 : 25;
  const level = m.grade === null ? 0 : Math.max(0, m.grade - 9) * 3;
  return Math.round(clamp(100 - long - level - (hard / Math.max(sentences, 3)) * 22));
}

/* ---------------------------------- Facts ----------------------------------- */

const MONTHS = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const DATE = new RegExp(`\\b(?:\\d{1,2}(?:st|nd|rd|th)? (?:of )?(?:${MONTHS})\\b(?:,? \\d{4})?|(?:${MONTHS})\\.? \\d{1,2}(?:st|nd|rd|th)?\\b(?:,? \\d{4})?|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?|(?:mon|tues|wednes|thurs|fri|satur|sun)days?)\\b`, "gi");
/** A clock time, one fact and not two numbers: 3:30, 3.30pm, 5 p.m. */
const TIME = /\b(\d{1,2}(?::\d{2}(?!\d)|(?:\.\d{2})?(?= ?[ap]\.?m\b)))(?: ?([ap])\.?m\b\.?)?/gi;
const NUMBER = /[$\u20ac\u00a3]?\d+(?:,\d+)*(?:\.\d+)?(?:st|nd|rd|th)?(?: ?(?:%|percent\b|per cent\b|k\b|m\b|bn\b|million\b|billion\b|thousand\b|am\b|pm\b))?/gi;
const NAME = /\b\p{Lu}[\p{L}\p{M}'\u2019&-]*(?: (?:of |de |van |von |the )?\p{Lu}[\p{L}\p{M}'\u2019&-]*){0,3}/gu;
/** Verbs and greetings that open a sentence with a capital: "Call Jo" is about Jo. */
const SENTENCE_STARTERS = set("call ask tell email text ring meet see give send bring thank thanks hello hi hey dear please check visit find write add keep try use contact book join welcome happy sorry both under near inside outside with");
const NOT_NAMES = set("i i'm i've i'll i'd ok okay ai tv id pdf ps fyi asap english god mr mrs ms dr url faq ceo hr it q a link the kb mb gb tb kg km cm mm ml mg hz khz mhz ghz kwh kw mph aa aaa api html css js json sql http https usb ui ux php xml csv sdk cli");

/** "4/5." is a rating. "on 4/5" is a day. */
const isScore = (text: string, date: string) => /^\d{1,2}\/(?:5|10)$/.test(date) && !/\b(?:on|by|from|until|till|since|before|after|due|the)\s$/i.test(text.slice(0, text.indexOf(date)));

/** Names, numbers and dates of the draft that neither the samples nor the brief says. Reported as questions, never corrected. */
function unsupported(doc: Doc, known: string, english: boolean): Check["facts_to_confirm"] {
  const words = new Set(wordsIn(known.toLowerCase()).map((word) => word.replace(/'s$/, "")));
  const phone = /\+?\d[\d ()-]{7,18}\d/g;
  const plainNumber = (text: string) => text.toLowerCase().replace(/[^\d.]/g, "").replace(/\.$/, "");
  const numbers = new Set((known.match(NUMBER) ?? []).map(plainNumber));
  const times = new Map<string, Set<string>>();
  for (const [, clock, half] of known.matchAll(TIME)) {
    const key = clock.replace(".", ":");
    times.set(key, (times.get(key) ?? new Set()).add(half?.toLowerCase() ?? ""));
  }
  const saidTime = (clock: string, half: string) => {
    const halves = times.get(clock.replace(".", ":"));
    return halves ? !half || halves.has(half) || halves.has("") : numbers.has(clock);
  };
  const inside = (text: string) => wordsIn(text.toLowerCase()).every((word) => words.has(word.replace(/'s$/, "")) || numbers.has(plainNumber(word)));
  const out: Check["facts_to_confirm"] = [];
  const seen = new Set<string>();
  const add = (line: number, raw: string, kind: "name" | "number" | "date") => {
    const text = raw.replace(/'s$/, "").trim().slice(0, 60);
    const key = text.toLowerCase();
    if (!seen.has(key)) out.push({ line, text, kind });
    seen.add(key);
  };
  for (const sentence of doc.sentences) {
    if (out.length > 200) break;
    let text = straight(sentence.text).slice(0, 2_000);
    for (const [date] of text.matchAll(DATE)) if (!inside(date) && !/^(?:may|march)$/i.test(date)) add(sentence.line, date, isScore(text, date) ? "number" : "date");
    text = text.replace(DATE, (date) => " ".repeat(date.length));
    for (const [time, clock, half] of text.matchAll(TIME)) if (!saidTime(clock, half?.toLowerCase() ?? "")) add(sentence.line, /[ap]\.m\.$/i.test(time) ? time : time.replace(/\.$/, ""), "number");
    text = text.replace(TIME, (time) => " ".repeat(time.length));
    for (const [number] of text.matchAll(phone)) if (!known.includes(number)) add(sentence.line, number, "number");
    text = text.replace(phone, (number) => " ".repeat(number.length));
    for (const [number] of text.matchAll(NUMBER)) if (!numbers.has(plainNumber(number))) add(sentence.line, number, "number");
    if (!english) continue;
    // Mostly capitals is a heading or shouting, where a capital marks no name.
    const caps = wordsIn(text).filter((word) => /^\p{Lu}/u.test(word)).length;
    if (caps > 3 && caps > sentence.words * 0.6) continue;
    if (caps >= 2 && !/\p{Ll}/u.test(text)) continue;
    for (const hit of text.matchAll(NAME)) {
      let name = hit[0];
      const opens = hit.index === 0 || /["(:] ?$/.test(text.slice(0, hit.index));
      if (opens) {
        const [lead, ...rest] = name.split(" ");
        const common = FUNCTION_WORDS.has(lead.toLowerCase()) || CONNECTORS.has(lead.toLowerCase()) || SENTENCE_STARTERS.has(lead.toLowerCase());
        const cited = rest.length === 0 && hit.index > 0 && /^,? (?:et al\.?,? )?(?:19|20)\d{2}\b/.test(text.slice(hit.index + name.length)); // (Smith, 2019)
        if ((rest.length === 0 && !cited) || (common && rest.length > 0)) name = rest.join(" ");
      }
      name = name.replace(/^I(?:'\w+)? /, "");
      if (name.length < 2 || NOT_NAMES.has(name.toLowerCase()) || FUNCTION_WORDS.has(name.toLowerCase()) || inside(name)) continue;
      // "the Tenant", "this Agreement": a word with an article before it is a defined term, not somebody to ask about.
      if (!name.includes(" ") && /\b(?:the|this|that|an?|each|either)\s$/i.test(text.slice(0, hit.index + hit[0].length - name.length))) continue;
      add(sentence.line, name, "name");
    }
  }
  return out;
}

/** Only the user's lines of a pasted chat, when the lines are labelled and one label is theirs. */
function ownTurns(raw: string): { text: string; speakers: number; kept: boolean } {
  const lines = raw.split("\n");
  const labels = lines.map((line) => /^\s*(\p{L}[\p{L}.' ]{0,19}):\s/u.exec(line)?.[1].trim().toLowerCase());
  const named = labels.filter(Boolean);
  const people = new Set(named);
  if (named.length < 3 || people.size < 2 || people.size === named.length || named.length < lines.filter((line) => line.trim()).length * 0.6) return { text: raw, speakers: 0, kept: false };
  const me = ["me", "myself", "i"].find((name) => people.has(name));
  if (!me) return { text: raw, speakers: people.size, kept: false };
  return { text: lines.map((line, index) => (labels[index] === me ? line.replace(/^[^:]{0,40}:\s*/, "") : "")).join("\n"), speakers: people.size, kept: true };
}

/* ----------------------------------- Run ------------------------------------ */

function trustOf(words: number, samples: number): MatchWritingStyleOutput["trust"] {
  const level = words === 0 ? "none" : words < 100 ? "too_short" : words < 300 ? "thin" : words < 800 ? "usable" : "strong";
  const said = `${plural(words, "word")} in ${plural(samples, "sample")}`;
  const note = {
    none: "No words of the user's own to measure. Quoted replies, code and links do not count. Ask for something they wrote.",
    too_short: `Only ${said}. That is too short to trust: treat every reading as a guess and ask for at least ${300 - words} more words.`,
    thin: `${said}. The broad habits hold, the finer ones may change. ${300 - words} more words would make it usable.`,
    usable: `${said}. Good enough to write from. 800 words or more would make it strong.`,
    strong: `${said}. Enough to trust.`,
  }[level];
  return { level, words, samples, note };
}

export function matchWritingStyle(input: MatchWritingStyleInput): MatchWritingStyleOutput {
  const { draft, medium, brief } = input;
  const notes: string[] = [];
  const skipped: string[] = [];

  const seen = new Set<string>();
  const parsed: { doc: Doc; sample: number }[] = [];
  const repeats: number[] = [];
  (input.samples ?? []).forEach((raw, index) => {
    const key = raw.replace(/\s+/g, " ").trim();
    if (draft && key === draft.replace(/\s+/g, " ").trim() && (input.samples?.length ?? 0) > 1) {
      notes.push(`Sample ${index + 1} is the draft itself, so it was left out of the profile.`);
      return;
    }
    if (seen.has(key)) {
      repeats.push(index + 1);
      return;
    }
    seen.add(key);
    const chat = ownTurns(raw);
    if (chat.kept) notes.push(`Sample ${index + 1} is a chat: only the lines marked Me were measured.`);
    else if (chat.speakers > 0) notes.push(`Sample ${index + 1} looks like a chat between ${chat.speakers} people. Send only the user's own lines, or mark them Me.`);
    parsed.push({ doc: parse(chat.text), sample: index + 1 });
  });
  if (repeats.length > 0) notes.push(`Sample ${list(repeats.map(String), "and")} repeats an earlier one and was counted once.`);
  const empty = parsed.filter(({ doc }) => doc.words === 0).map(({ sample }) => sample);
  if (empty.length > 0) notes.push(`Sample ${list(empty.map(String), "and")} has no prose left after code, quoted replies and links are taken out.`);

  // One language per profile: the one most of the words are in.
  const spoken = parsed.filter(({ doc }) => doc.words > 0).map((entry) => ({ ...entry, english: isEnglish(entry.doc.text) }));
  const englishWords = spoken.filter((entry) => entry.english).reduce((sum, entry) => sum + entry.doc.words, 0);
  const total = spoken.reduce((sum, entry) => sum + entry.doc.words, 0);
  const english = spoken.length === 0 || englishWords * 2 >= total;
  const docs = spoken.filter((entry) => entry.english === english);
  const apart = spoken.filter((entry) => entry.english !== english).map(({ sample }) => sample);
  if (apart.length > 0) notes.push(`Sample ${list(apart.map(String), "and")} is in another language and was left out. Send it on its own for a separate profile.`);

  const profile = docs.length > 0 ? buildProfile(docs, english, medium) : null;
  const trust = trustOf(profile?.m.words ?? 0, docs.length);
  if (!input.samples) trust.note = "No samples sent, so nothing here is compared with how the user writes.";
  const ENGLISH_ONLY = "contractions, reading level, formality, openers, spelling and stock phrases are measured in English only";
  if (profile && !english) skipped.push(`The samples are not in English: ${ENGLISH_ONLY}.`);
  if (profile && !profile.m.punctuated) skipped.push("Sentence and paragraph length and reading level: the samples run on with hardly any full stops, as dictation does.");
  if (profile && docs.length > 1 && english) {
    const levels = docs.filter(({ doc }) => doc.words >= 40).map(({ doc, sample }) => ({ sample, score: measure([doc], true).formality })).sort((a, b) => a.score - b.score);
    const [low, high] = [levels[0], levels[levels.length - 1]];
    if (low && high && high.score - low.score >= 35) notes.push(`Samples ${low.sample} (${formalityLabel(low.score)}) and ${high.sample} (${formalityLabel(high.score)}) read very differently, so the average fits neither. Send only samples of the kind you are writing.`);
  }
  if (medium === "email" && profile && profile.greetings.length + profile.signoffs.length === 0) notes.push("The task is an email and no sample is one. Greeting and sign-off are for the user to give.");

  let check: Check | null = null;
  let finds: Finding[] = [];
  let tells: Tell[] = [];
  let facts: Check["facts_to_confirm"] = [];
  let compared: Compared[] = [];
  if (draft !== undefined) {
    const doc = parse(draft);
    const draftEnglish = isEnglish(doc.text);
    const d = measure([doc], draftEnglish);
    const sameLanguage = profile !== null && draftEnglish === english;
    if (profile && !sameLanguage && doc.words > 0) skipped.push("Style match: the draft and the samples are in different languages.");
    if (!draftEnglish) skipped.push(`The draft is not in English: ${ENGLISH_ONLY}.`);
    if (doc.words > 0 && !d.punctuated) skipped.push("Sentence length and reading level of the draft: it has hardly any full stops.");
    if (doc.hadCode) skipped.push("Code blocks in the draft were not read.");

    // Bold labels are normal in a reference page.
    const all = findTells(doc, draftEnglish).filter((tell) => medium !== "docs" || tell.kind !== "bold_lead_bullets");
    const theirs = new Set<string>();
    const own = profile && sameLanguage ? docs.flatMap(({ doc: sample }) => findTells(sample, english)) : [];
    const ownWords = new Set(own.map((tell) => tell.match));
    const ownRate = (kind: TellKind) => share(own.filter((tell) => tell.kind === kind).length, profile?.m.words ?? 0);
    const HABITS: TellKind[] = ["rule_of_three", "not_just_but", "dash_overuse", "uniform_sentences", "uniform_paragraphs", "formal_connector", "bold_lead_bullets"];
    tells = all.filter((tell) => {
      const habit = HABITS.includes(tell.kind) && ownRate(tell.kind) > 0 && ownRate(tell.kind) >= 0.5 * share(all.filter((other) => other.kind === tell.kind).length, doc.words);
      const word = tell.match.length <= 40 && (ownWords.has(tell.match) || (tell.kind === "stock_word" && !tell.match.includes(" ") && [...(profile?.m.counts.keys() ?? [])].some((known) => known.length >= 5 && known.slice(0, 5) === tell.match.slice(0, 5))));
      if ((habit || word) && tell.kind !== "chat_residue") theirs.add(word && tell.kind === "stock_word" ? `the word "${tell.match}"` : tell.kind.replace(/_/g, " "));
      return !(habit || word) || tell.kind === "chat_residue";
    });

    const big = doc.words >= 15;
    if (sameLanguage && profile) {
      compared = compare(profile, d, doc, english, medium);
      const [here, there] = [share(tells.length * 100, Math.max(doc.words, 50)), share(own.length * 100, Math.max(trust.words, 50))];
      if (tells.length > 0) compared.push({ trait: "AI tells", theirs: `${round(share(own.length * 100, trust.words), 1)} per 100 words`, draft: `${round(share(tells.length * 100, doc.words), 1)} per 100 words`, score: Math.round(clamp(100 - Math.max(0, here - there) * 14)), weight: 3 });
      finds = strangeLines(profile, doc, english);
    }
    const hard = hardLines(doc, draftEnglish, d);
    if (!profile || !sameLanguage) finds = hard;
    const weight = compared.reduce((sum, entry) => sum + entry.weight, 0);
    // The average hides a few loud lines, so the share of lines that break a habit counts too.
    const broken = share(finds.reduce((sum, find) => sum + Math.min(1, find.rank / 4), 0), doc.sentences.length + (doc.greeting ? 1 : 0) + (doc.signoff ? 1 : 0));
    const average = share(compared.reduce((sum, entry) => sum + entry.score * entry.weight, 0), weight);
    const match = big && compared.length >= 3 && trust.words >= 40 ? Math.round(clamp(average * (1 - broken * 0.45))) : null;
    if (!big) notes.push(`The draft has ${plural(doc.words, "word")}, too few to score.`);
    else if (sameLanguage && match === null) notes.push(`No match score: ${plural(trust.words, "word")} of samples is too few to hold a draft to.`);
    else if (match !== null && trust.level === "too_short") notes.push(`Take the match score lightly: it rests on ${plural(trust.words, "word")} of samples.`);

    facts = medium === "story" ? [] : unsupported(doc, [...parsed.map(({ doc: sample }) => sample.text), ...parsed.flatMap(({ doc: sample }) => [sample.greeting?.quote ?? "", sample.signoff?.quote ?? ""]), brief ?? "", doc.greeting?.quote ?? ""].join("\n"), draftEnglish);
    if (medium === "story") skipped.push("The fact list: a story may make things up.");
    // Held to at least 50 words, so one tell in a short note is not called heavy.
    const rate = doc.words > 0 ? round((tells.length * 100) / Math.max(doc.words, 50), 1) : 0;
    check = {
      words: doc.words,
      style_match: match,
      clarity: big ? clarityScore(d, hard, doc.sentences.length) : null,
      ai_tells: {
        per_100_words: round(share(tells.length * 100, doc.words), 1),
        verdict:
          tells.length === 0
            ? draftEnglish
              ? "None found."
              : "Only rhythm and dashes were checked."
            : rate >= 4
              ? `${tells.length} found, which is heavy for ${doc.words} words. Rewrite it from the facts, do not patch.`
              : rate >= 1.5
                ? `${tells.length} found. Fix each one.`
                : `${tells.length} found, which is light. People write these too.`,
        found: [],
        more: 0,
        theirs: [...theirs].slice(0, 8),
      },
      compared: [],
      lines: [],
      more_lines: 0,
      facts_to_confirm: [],
      more_facts: 0,
    };
    if (match !== null && match >= 85 && tells.length === 0 && facts.length === 0) notes.push("This already sounds like them. Leave it alone apart from the lines listed.");
  }
  if (profile && english) {
    const own = docs.flatMap(({ doc }) => findTells(doc, true));
    if (own.length >= 5 && own.length * 60 > trust.words) notes.push(`The samples hold ${own.length} stock phrases or patterns. Ask the user whether they wrote every sample themselves, because the profile copies whatever is there.`);
  }
  notes.push("This measures habits. It cannot tell who, or what, wrote a text, and a tell is a line to look at, not proof.");

  const worst = [...compared].sort((a, b) => a.score - b.score);
  const ranked = [...finds].sort((a, b) => b.rank - a.rank || a.line - b.line);
  const ORDER: TellKind[] = ["chat_residue", "empty_opener", "stock_phrase", "stock_word", "not_just_but", "rule_of_three", "uniform_sentences"];
  const place = (kind: TellKind) => (ORDER.indexOf(kind) + ORDER.length + 1) % (ORDER.length + 1);
  // Three of a kind show the habit. The rest of that kind waits behind the other kinds.
  const nth = new Map<TellKind, number>();
  const late = new Map(tells.map((tell) => [tell, (nth.set(tell.kind, (nth.get(tell.kind) ?? 0) + 1).get(tell.kind) ?? 1) > 3]));
  const rankedTells = [...tells].sort((a, b) => Number(late.get(a)) - Number(late.get(b)) || place(a.kind) - place(b.kind) || a.line - b.line);

  const build = (size: number): MatchWritingStyleOutput => ({
    mode: check === null ? "profile" : profile ? "profile_and_check" : "check_only",
    trust,
    profile: profile
      ? {
          summary: profile.summary,
          // With a draft the quotes matter less than the findings, so they give way first.
          traits: profile.traits.map((trait) => ({ ...trait, evidence: trait.evidence.slice(0, check === null || size >= 12 ? 2 : size >= 8 ? 1 : 0) })),
          words_they_use: profile.voice,
          topic_words: profile.topics,
        }
      : null,
    rules: profile ? profile.rules : [],
    remember: profile && trust.words >= 100 ? { kind: "preference", scope: "global", text: profile.remember } : null,
    check: check && {
      ...check,
      ai_tells: {
        ...check.ai_tells,
        found: rankedTells.slice(0, size).sort((a, b) => a.line - b.line).map(({ kind, line, quote, fix }) => ({ kind, line, quote, fix })),
        more: Math.max(0, rankedTells.length - size),
      },
      compared: worst.slice(0, 12).map(({ trait, theirs, draft: mine, score }) => ({ trait, theirs, draft: mine, score })),
      lines: ranked.slice(0, size).sort((a, b) => a.line - b.line).map(({ line, quote, why, fix }) => ({ line, quote, why, fix })),
      more_lines: Math.max(0, ranked.length - size),
      facts_to_confirm: facts.slice(0, size),
      more_facts: Math.max(0, facts.length - size),
    },
    skipped,
    notes,
    next: nextStep(input, trust, check, finds.length, tells.length, facts.length, worst.filter((entry) => entry.score < 50).slice(0, 3).map((entry) => entry.trait)),
  });
  let size = 14;
  let output = build(size);
  while (JSON.stringify(output).length > REPLY_LIMIT && size > 2) {
    size -= 1;
    output = build(size);
  }
  return output;
}

function nextStep(input: MatchWritingStyleInput, trust: MatchWritingStyleOutput["trust"], check: Check | null, lines: number, tells: number, facts: number, off: string[]): string {
  const steps: string[] = [];
  if (input.samples && trust.words < 100) steps.push(`Ask the user for more of their own writing: ${plural(trust.words, "word")} is too few.`);
  if (check === null) {
    if (trust.words > 0) steps.push("Write with the rules in front of you, then send the draft with the same samples to check it.");
  } else {
    if (facts > 0) steps.push(`Ask the user about ${facts === 1 ? "the fact" : "the facts"} under facts_to_confirm in one message. Do not guess.`);
    if (lines + tells > 0) steps.push(`Rewrite the listed lines yourself, keeping every fact, then send the new draft${input.samples ? " with the same samples" : ""}. Stop ${check.style_match !== null ? "at a match of 85 with no tells left" : "when no tells are left"}, or after two rounds.`);
    else if (off.length > 0) steps.push(`No single line is wrong, but ${list(off, "and")} ${off.length === 1 ? "is" : "are"} far from the samples: rewrite the draft by the rules.`);
    else steps.push("Nothing to fix. Show the user the draft.");
    if (!input.samples) steps.push("To check it against how the user writes, send samples of their own text.");
  }
  if (trust.words >= 100) steps.push("Show the user the remember text and save it once they say it is right.");
  return steps.join(" ") || "Ask the user for something they wrote, or for the draft to check.";
}
