import { CompareProductsInput, type CompareProductsOutput, type OPTION_STATUSES, type ProductOption } from "./schemas-compare-products";

export {
  COMPARE_PRODUCTS_DESCRIPTION,
  COMPARE_PRODUCTS_EXAMPLE,
  COMPARE_PRODUCTS_TITLE,
  CompareProductsInput,
  CompareProductsOutput,
  CompareProductsShape,
} from "./schemas-compare-products";

/**
 * compare_products: decides which product to buy from the facts passed in.
 * Deterministic: no model call and no request. Every amount is held as whole
 * minor units (cents, or fils, or whole yen). What was not given stays unknown
 * and is listed to look up: nothing here guesses a price, a rating or a fact.
 */

type Input = ReturnType<typeof CompareProductsInput.parse>;
type Criterion = NonNullable<Input["must_haves"]>[number] & {
  better?: "higher" | "lower";
  /** No unit was set and the facts use several: unit is then the first one found, for conversion only. */
  mixed?: boolean;
};
type Fact = NonNullable<ProductOption["facts"]>[number];
type Status = (typeof OPTION_STATUSES)[number];
type Basis = "total" | "unit" | "year";

/** The reply must stay under 14,000 characters: detail is dropped from the lowest ranks first. */
const REPLY_LIMIT = 13_500;

/** The rating method: act as if this many more reviews sat at the middle score. */
const PRIOR_REVIEWS = 30;
const PRIOR_RATING = 3.5;
const RATING_WEIGHT = 5;
const FLAG_POINTS = 3;
const CLOSE_POINTS = 3;
const COST_SHARE = { price: 0.7, balanced: 0.5, quality: 0.3 } as const;

/* ---------------------------------- Money ---------------------------------- */

const NO_DECIMALS = new Set("BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX UYI VND VUV XAF XOF XPF".split(" "));
const THREE_DECIMALS = new Set("BHD IQD JOD KWD LYD OMR TND".split(" "));
const TWO_DECIMALS = new Set(
  (
    "AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CNY COP CRC CUP CVE CZK DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GTQ GYD HKD HNL HTG HUF " +
    "IDR ILS INR IRR JMD KES KGS KHR KPW KYD KZT LAK LBP LKR LRD LSL MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD PAB PEN PGK PHP PKR PLN QAR RON RSD RUB SAR SBD SCR SDG SEK SGD SHP " +
    "SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TOP TRY TTD TWD TZS UAH USD UYU UZS VES WST XCD XCG YER ZAR ZMW ZWG"
  ).split(" "),
);

const KNOWN_CODES = new Set([...NO_DECIMALS, ...THREE_DECIMALS, ...TWO_DECIMALS]);

const decimalsOf = (code: string) => (NO_DECIMALS.has(code) ? 0 : THREE_DECIMALS.has(code) ? 3 : 2);
const scaleOf = (code: string) => 10 ** decimalsOf(code);

/** A decimal amount as whole minor units, half up. toPrecision removes the binary tail, so 1.005 becomes 1.01. */
const toMinor = (value: number, code: string) => Math.round(Number((value * scaleOf(code)).toPrecision(14)));

/** A share of whole minor units, half up, in whole number arithmetic. Percent keeps four decimals. */
function percentOf(minor: number, percent: number): number {
  const parts = BigInt(Math.round(percent * 10_000));
  return Number((BigInt(minor) * parts + BigInt(500_000)) / BigInt(1_000_000));
}

const group = (digits: string) => digits.replace(/\B(?=(?:\d{3})+$)/g, ",");

/** Whole minor units as text without the code. extra adds decimals for a unit price below one minor unit. */
function plain(minor: number, code: string, extra = 0): string {
  const text = (Math.abs(minor) / scaleOf(code)).toFixed(decimalsOf(code) + extra);
  const [whole, rest] = text.split(".");
  return `${minor < 0 ? "-" : ""}${group(whole)}${rest ? `.${rest}` : ""}`;
}
const money = (minor: number, code: string) => `${plain(Math.round(minor), code)} ${code}`;
const major = (minor: number, code: string) => minor / scaleOf(code);

/* ---------------------------------- Units ---------------------------------- */

interface UnitKind {
  kind: string;
  /** Size in the kind's base unit. */
  size: number;
  imperial?: boolean;
}

const UNITS = new Map<string, UnitKind>();
function addUnit(kind: string, size: number, names: string, imperial = false) {
  for (const name of names.split(",")) UNITS.set(name, { kind, size, imperial });
}
addUnit("mass", 0.001, "mg,milligram");
addUnit("mass", 1, "g,gram,gramme,gr");
addUnit("mass", 1000, "kg,kilo,kilogram,kilogramme");
addUnit("mass", 28.349523125, "oz,ounce", true);
addUnit("mass", 453.59237, "lb,pound", true);
addUnit("volume", 1, "ml,millilitre,milliliter");
addUnit("volume", 10, "cl,centilitre,centiliter");
addUnit("volume", 1000, "l,litre,liter,ltr");
addUnit("volume", 29.5735295625, "fl oz,floz,fluid ounce,us fl oz", true);
addUnit("volume", 28.4130625, "uk fl oz,imperial fl oz", true);
addUnit("volume", 473.176473, "pint,pt,us pint", true);
addUnit("volume", 568.26125, "uk pint,imperial pint", true);
addUnit("volume", 946.352946, "quart,qt", true);
addUnit("volume", 3785.411784, "gallon,gal,us gallon", true);
addUnit("volume", 4546.09, "uk gallon,imperial gallon", true);
addUnit("length", 1, "mm,millimetre,millimeter");
addUnit("length", 10, "cm,centimetre,centimeter");
addUnit("length", 1000, "m,metre,meter");
addUnit("length", 25.4, 'in,inch,inche,"', true);
addUnit("length", 304.8, "ft,foot,feet,'", true);
addUnit("length", 914.4, "yd,yard", true);
addUnit("length", 1_000_000, "km,kilometre,kilometer");
addUnit("length", 1_609_344, "mi,mile", true);
addUnit("area", 1, "m2,sqm,sq m,square metre,square meter");
addUnit("area", 0.09290304, "ft2,sqft,sq ft,square foot,square feet", true);
addUnit("data", 0.001, "mb,megabyte");
addUnit("data", 1, "gb,gigabyte,gig");
addUnit("data", 1000, "tb,terabyte");
addUnit("time", 1, "sec,second");
addUnit("time", 60, "min,minute,mins");
addUnit("time", 3600, "h,hr,hour");
addUnit("time", 86_400, "day");
addUnit("time", 604_800, "week,wk");
addUnit("time", 2_629_800, "month,mo");
addUnit("time", 31_557_600, "year,yr");
addUnit("power", 1, "w,watt");
addUnit("power", 1000, "kw,kilowatt");
addUnit("energy", 1, "wh,watt hour");
addUnit("energy", 1000, "kwh,kilowatt hour");
addUnit("item", 1, "item,each,ea,piece,pc,pcs,unit,ct,count,pack");

/** Any other word is its own kind, so rolls only compare with rolls. */
function readUnit(text: string): UnitKind {
  const name = text.toLowerCase().replace(/\./g, "").replace(/²/g, "2").replace(/[\s_-]+/g, " ").trim();
  const known = UNITS.get(name) ?? UNITS.get(name.replace(/s$/, ""));
  return known ?? { kind: `word:${name.replace(/s$/, "")}`, size: 1 };
}
const kindWord = (kind: string) => kind.replace(/^word:/, "");

/** The unit prices are shown in: metric unless every size is imperial, and large enough to give a readable price. */
function displayUnit(kind: string, units: UnitKind[], sizes: number[]): { label: string; size: number } {
  const imperial = units.every((entry) => entry.imperial);
  const largest = Math.max(...sizes);
  if (kind === "mass") return imperial ? (largest >= 453 ? { label: "lb", size: 453.59237 } : { label: "oz", size: 28.349523125 }) : largest >= 1000 ? { label: "kg", size: 1000 } : { label: "100 g", size: 100 };
  if (kind === "volume") return imperial ? { label: "fl oz", size: 29.5735295625 } : largest >= 1000 ? { label: "l", size: 1000 } : { label: "100 ml", size: 100 };
  if (kind === "length") return imperial ? { label: "ft", size: 304.8 } : { label: "m", size: 1000 };
  if (kind === "area") return imperial ? { label: "sq ft", size: 0.09290304 } : { label: "sq m", size: 1 };
  if (kind === "data") return largest >= 1000 ? { label: "TB", size: 1000 } : { label: "GB", size: 1 };
  if (kind === "time") return { label: "hour", size: 3600 };
  if (kind === "power") return { label: "W", size: 1 };
  if (kind === "energy") return { label: "kWh", size: 1000 };
  return { label: kindWord(kind), size: 1 };
}

/* ---------------------------------- Text ----------------------------------- */

const oneLine = (text: string) => text.replace(/[\s\u0000-\u001f\u007f\u2028\u2029]+/g, " ").trim();
const clip = (text: string, length: number) => (text.length <= length ? text : `${text.slice(0, length - 3).trimEnd()}...`);
const words = (text: string) => text.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** Names match on the same words in any order, so "Battery life" and "life, battery" are one criterion. */
const nameKey = (text: string) => words(text).split(" ").map((word) => (word.length > 3 ? word.replace(/s$/, "") : word)).sort().join(" ");
const list = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);
const some = (items: string[], limit: number) => (items.length <= limit ? list(items) : `${items.slice(0, limit).join(", ")} and ${items.length - limit} more`);
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/* ---------------------------------- Facts ---------------------------------- */

const NOT_FOUND = new Set(["", "unknown", "n a", "na", "not listed", "not stated", "not specified", "not found", "not given", "none given", "tbc", "tbd", "unsure", "not sure", "no info", "no information"]);

interface Reading {
  number?: number;
  unit?: string;
  yes?: boolean;
  text?: string;
  /** Why the text cannot be tested as a number. */
  vague?: "range" | "up_to" | "from";
  missing?: boolean;
}

function readNumber(text: string): number {
  // 1,299.50 and 1,299 are thousands; 1,5 is a decimal comma.
  return Number(/^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(text) ? text.replace(/,/g, "") : text.replace(",", "."));
}

/** The known unit that starts this text, else its first word. */
function unitAfter(text: string): string | undefined {
  const [first, second] = text.toLowerCase().split(/[^\p{L}\p{N}"'²]+/u).filter(Boolean);
  return [second ? `${first} ${second}` : first, first].find((entry) => entry && (UNITS.has(entry) || UNITS.has(entry.replace(/s$/, "")))) ?? first;
}

/** "up to 10" and "over 5" give a limit, not the amount. */
function boundBefore(text: string, digits: string): "up_to" | "from" | undefined {
  const before = text.slice(0, text.indexOf(digits)).toLowerCase().trim();
  if (/(?:^|\W)(?:up to|max|maximum|as much as|less than|under|below|<)$/.test(before)) return "up_to";
  return /(?:^|\W)(?:from|over|more than|at least|above|starting at|min|minimum|>)$/.test(before) ? "from" : undefined;
}

/** Two amounts that are one measurement: "3 lb 2 oz" adds up, "3.1 lb (1.4 kg)" is the same weight twice. */
function oneMeasure(text: string, numbers: string[]): { number: number; unit: string } | null {
  if (numbers.length !== 2) return null;
  const from = text.indexOf(numbers[0]) + numbers[0].length;
  const to = text.indexOf(numbers[1], from);
  const between = text.slice(from, to).trim();
  const rest = text.slice(to + numbers[1].length).trim();
  const units = [unitAfter(between), unitAfter(rest)];
  if (!units[0] || !units[1]) return null;
  const [a, b] = [readUnit(units[0]), readUnit(units[1])];
  if (a.kind !== b.kind || a.size === b.size || a.kind.startsWith("word:")) return null;
  const [first, second] = [readNumber(numbers[0]), readNumber(numbers[1])];
  const same = Math.abs(first * a.size - second * b.size) <= 0.04 * Math.abs(first * a.size);
  if (same) return { number: first, unit: units[0] };
  const joined = /^[\p{L}"']+\.?,?(?: and)?$/u.test(between) && /^[\p{L}"']+\.?$/u.test(rest);
  return joined && a.size > b.size && second * b.size < a.size ? { number: first + (second * b.size) / a.size, unit: units[0] } : null;
}

/** A refusal said in words. "no added sugar" is not one: for "sugar free" it means yes. */
const REFUSAL = /^(?:not (?:compatible|supported|included|available|possible|allowed)|(?:does|do|is|can) ?n[o']?t (?:support|include|have|come with|fit|work))\b/i;

/** A yes that takes something back: "yes, sold separately". */
const CATCH = /^yes\b.{0,60}\b(?:but|only|except|unless|if|optional|extra|separately|adapter|adaptor)\b/i;

function readFact(value: Fact["value"]): Reading {
  if (typeof value === "number") return { number: value };
  if (typeof value === "boolean") return { yes: value };
  const typed = oneLine(value).replace(/\u2212/g, "-").replace(/[\u201c\u201d\u2033]|''/g, '"').replace(/[\u2018\u2019\u2032]/g, "'");
  if (/^[\u2713\u2714\u2705]\ufe0f?$/.test(typed)) return { yes: true, text: typed };
  if (/^[\u2717\u2718\u274c]\ufe0f?$/.test(typed)) return { yes: false, text: typed };
  const text = typed.replace(/(^|\s)(\d{1,4})[ -](\d{1,2})\/([1-9]\d?)(?!\d)/, (_, lead: string, whole: string, top: string, bottom: string) => `${lead}${Number(whole) + Number(top) / Number(bottom)}`);
  const plainText = words(text);
  // Stars and other marks hold a fact that words() cannot see, so they are not "missing".
  if (NOT_FOUND.has(plainText) && !/[^\s\p{L}\p{N}\p{P}]/u.test(text)) return { missing: true };
  if (CATCH.test(text)) return { text };
  if (/^(?:yes|true|y|yeah|yep|yup|included|supported)$/.test(plainText) || /^yes[,.;:(\s]/i.test(text)) return { yes: true, text };
  if (/^(?:no|false|n|none|nope|nah)$/.test(plainText) || /^no[,.;:(]/i.test(text) || REFUSAL.test(text)) return { yes: false, text };
  const numbers: string[] = text.match(/-?\d[\d,]*(?:\.\d+)?/g) ?? [];
  const [digits] = numbers;
  if (digits === undefined) return { text };
  if (numbers.length > 1) {
    const one = oneMeasure(text, numbers);
    if (!one) return { text, vague: "range" };
    return { text, ...one, vague: boundBefore(text, digits) };
  }
  const start = text.indexOf(digits);
  const after = text.slice(start + digits.length).trim();
  // A number inside a word is a name, not an amount: "USB3", "X100".
  if (start > 0 && /[\p{L}]/u.test(text[start - 1])) return { text };
  // "130k miles" is 130,000 miles. A lone k is settled in numberFor, because it can be the unit itself, as in 4K.
  const thousands = /^k\s+(?=\p{L})/iu.exec(after);
  if (thousands) return { text, number: readNumber(digits) * 1000, unit: unitAfter(after.slice(thousands[0].length)), vague: boundBefore(text, digits) };
  return { text, number: readNumber(digits), unit: unitAfter(after), vague: boundBefore(text, digits) };
}

type Verdict = { state: "pass" | "fail" | "unknown"; note: string; number?: number };

/** The fact's number in the criterion's unit, or why it cannot be read. */
function numberFor(criterion: Criterion, reading: Reading): { number: number } | { problem: string } {
  if (reading.number === undefined) return { problem: reading.vague === "range" ? "gives more than one number" : "has no number to test" };
  if (criterion.mixed && !reading.unit) return { problem: "has no unit" };
  if (!reading.unit) return { number: reading.number };
  const got = readUnit(reading.unit);
  const thousands = got.kind === "word:k" ? 1000 : 1;
  if (!criterion.unit) return { number: reading.number * thousands };
  const want = readUnit(criterion.unit);
  if (thousands > 1 && want.kind !== got.kind) return { number: reading.number * thousands };
  if (want.kind === got.kind) return { number: (reading.number * got.size) / want.size };
  return { problem: `is in ${reading.unit}, not ${criterion.unit}` };
}

const NOTHING = /^(?:none|zero|non-? ?stop)$/i;

function judge(criterion: Criterion, fact: Fact | undefined): Verdict {
  const name = clip(oneLine(criterion.name), 60);
  const unknown = (why: string): Verdict => ({ state: "unknown", note: `${name}: ${why}` });
  if (!fact) return unknown("not given");
  const reading = readFact(fact.value);
  const said = clip(oneLine(String(fact.value === true ? "yes" : fact.value === false ? "no" : fact.value)), 40);
  const own = (why: string): Verdict => (fact.met === undefined ? unknown(why) : { state: fact.met ? "pass" : "fail", note: `${name}: ${said || "no fact"} (your judgement)` });
  if (reading.missing) return own("not found by the source");

  if (criterion.min !== undefined || criterion.max !== undefined) {
    const unit = criterion.unit ? ` ${oneLine(criterion.unit)}` : "";
    const limits = [criterion.min !== undefined ? `at least ${criterion.min}${unit}` : "", criterion.max !== undefined ? `at most ${criterion.max}${unit}` : ""].filter(Boolean).join(" and ");
    // "No warranty" is a warranty of 0, so it cannot meet a minimum.
    if (reading.yes === false && reading.number === undefined && criterion.min !== undefined && criterion.min > 0) return { state: "fail", note: `${name}: ${said}, need ${limits}` };
    if (criterion.mixed) return own(`"${said}" cannot be tested, because the options use different units: set unit on ${name}`);
    if (reading.number === undefined && NOTHING.test(said)) reading.number = 0;
    const found = numberFor(criterion, reading);
    if ("problem" in found) return own(`"${said}" ${found.problem}, need ${limits}`);
    const { number } = found;
    // A hair of tolerance, so a converted 1500 g still meets 1.5 kg.
    const slack = Math.abs(number) * 1e-9;
    const low = criterion.min !== undefined && number + slack < criterion.min;
    const high = criterion.max !== undefined && number - slack > criterion.max;
    if (reading.vague === "up_to" && (high || (criterion.min !== undefined && !low))) return own(`"${said}" is a best case, need ${limits}`);
    if (reading.vague === "from" && (low || (criterion.max !== undefined && !high))) return own(`"${said}" is only a starting point, need ${limits}`);
    return { state: low || high ? "fail" : "pass", note: `${name}: ${reading.unit || !unit ? said : `${said}${unit}`}, need ${limits}`, number };
  }
  if (criterion.equals !== undefined) {
    const wanted = words(criterion.equals);
    const text = words(String(fact.value));
    if (typeof fact.value === "boolean") return own(`"${said}" does not say whether it is ${oneLine(criterion.equals)}`);
    // "ip 68" is IP68 and "128 GB" is 128GB, so a space between a letter and a digit does not count.
    const joined = (entry: string) => entry.replace(/\busb (?:type )?c\b/g, "usbc").replace(/(\p{L}) (?=\p{N})|(\p{N}) (?=\p{L})/gu, "$1$2");
    if (!` ${text} `.includes(` ${wanted} `) && !` ${joined(text)} `.includes(` ${joined(wanted)} `)) return fact.met ? own("") : { state: "fail", note: `${name}: ${said}, need ${oneLine(criterion.equals)}` };
    if (/(?:^| )(?:no|not|without|except|never|optional|sold out|out of stock|unavailable|discontinued)(?: |$)/.test(text) && text !== wanted) return own(`"${said}" may rule ${oneLine(criterion.equals)} out, so read it again`);
    return { state: "pass", note: `${name}: ${said}` };
  }
  if (reading.yes !== undefined) return { state: reading.yes ? "pass" : "fail", note: `${name}: ${said}` };
  if (typeof fact.value === "string" && fact.met === undefined && nameKey(fact.value) === nameKey(criterion.name)) return { state: "pass", note: `${name}: ${said}` };
  if (reading.number !== undefined && fact.met === undefined) return { state: "unknown", note: `${name}: ${said}, but there is no min or max to test it with`, number: numberIn(criterion, reading) };
  return { ...own(`"${said}" needs your judgement: set met to true or false`), number: numberIn(criterion, reading) };
}
function numberIn(criterion: Criterion, reading: Reading): number | undefined {
  const found = numberFor(criterion, reading);
  return "number" in found && !reading.vague ? found.number : undefined;
}

/** Facts already sent as their own field, so a must-have called "warranty" or "rating" finds them. */
function builtInFacts(option: ProductOption): Map<string, Fact> {
  const facts = new Map<string, Fact>();
  const add = (names: string[], value: number | string | undefined) => {
    if (value !== undefined) for (const name of names) facts.set(nameKey(name), { criterion: name, value });
  };
  add(["warranty", "warranty months", "guarantee"], option.warranty_months === undefined ? undefined : option.warranty_months === 0 ? "no" : `${option.warranty_months} months`);
  add(["returns", "return days", "return window"], option.return_days === undefined ? undefined : option.return_days === 0 ? "no" : `${option.return_days} days`);
  add(["rating"], option.rating);
  add(["reviews", "review count"], option.review_count);
  add(["seller"], option.seller);
  return facts;
}

/* --------------------------------- Options --------------------------------- */

interface Row {
  index: number;
  name: string;
  option: ProductOption;
  /** Currency the listing is priced in. */
  code: string;
  /** How the cost adds up, and the same for the question to the person. */
  sum: string;
  asked: string;
  pay: number | null;
  total: number | null;
  /** The total without the coupon, when a coupon was used and not tested. */
  totalWithoutCoupon?: number;
  missing: string[];
  noRate: boolean;
  yearly: number | null;
  size?: { kind: string; amount: number; unit: UnitKind };
  must: Verdict[];
  mustMissed: number;
  nice: (number | null)[];
  niceNotes: Verdict[];
  rating: number | null;
  ratingText?: string;
  discount?: CompareProductsOutput["options"][number]["discount"];
  flags: string[];
  held: string | null;
  status: Status;
}

function convert(minor: number, from: string, to: string, rate: number | undefined): number | null {
  if (from === to) return minor;
  if (rate === undefined) return null;
  return Math.round(Number(((minor / scaleOf(from)) * rate * scaleOf(to)).toPrecision(14)));
}

function readMoney(option: ProductOption, main: string, rates: Map<string, number>, notes: string[], name: string) {
  const code = option.currency?.toUpperCase() ?? main;
  const rate = rates.get(code);
  const noRate = code !== main && rate === undefined;
  const missing: string[] = [];
  if (option.shipping === undefined) missing.push("shipping");
  if (option.tax === undefined && option.tax_percent === undefined && !option.tax_included) missing.push("tax");
  if (option.price === undefined) return { code, noRate, missing, sum: "No price given, so there is no total", asked: "", pay: null, total: null, yearly: null };

  const each = toMinor(option.price, code);
  const goods = each * option.quantity;
  const byAmount = option.coupon_amount === undefined ? undefined : toMinor(option.coupon_amount, code);
  const byPercent = option.coupon_percent === undefined ? undefined : percentOf(goods, option.coupon_percent);
  const offers = [byAmount, byPercent].filter((entry): entry is number => entry !== undefined);
  if (offers.length === 2 && Math.abs(offers[0] - offers[1]) > 1) notes.push(`${name}: the coupon amount and percent differ, so the smaller saving was used. Coupons were not added together.`);
  const coupon = Math.min(goods, ...(offers.length ? offers : [0]));
  if (offers.length && Math.min(...offers) > goods) notes.push(`${name}: the coupon is worth more than the price, so it was capped at the price. Check its terms.`);
  const shipping = option.shipping === undefined ? 0 : toMinor(option.shipping, code);

  if (option.tax !== undefined && option.tax_percent !== undefined && !option.tax_included && Math.abs(toMinor(option.tax, code) - percentOf(goods - coupon, option.tax_percent)) > 1) {
    notes.push(`${name}: tax and tax_percent do not agree, so the tax amount of ${money(toMinor(option.tax, code), code)} was used. Check which one is right.`);
  }
  if (option.tax_included && ((option.tax ?? 0) > 0 || (option.tax_percent ?? 0) > 0)) notes.push(`${name}: tax_included is set, so the tax figure was not added on top. Check which one is right.`);
  const checkout = (off: number) => {
    const net = goods - off;
    const tax = option.tax_included ? 0 : option.tax !== undefined ? toMinor(option.tax, code) : option.tax_percent !== undefined ? percentOf(net, option.tax_percent) : 0;
    const wanted = option.cashback_amount !== undefined ? toMinor(option.cashback_amount, code) : option.cashback_percent !== undefined ? percentOf(net, option.cashback_percent) : 0;
    const pay = net + shipping + tax;
    return { tax, pay, cashback: Math.min(wanted, pay) };
  };
  const { tax, pay, cashback } = checkout(coupon);
  const parts = [option.quantity > 1 ? `${option.quantity} x ${plain(each, code)}` : plain(each, code)];
  if (coupon) parts.push(`- ${plain(coupon, code)} coupon`);
  if (shipping) parts.push(`+ ${plain(shipping, code)} shipping`);
  if (tax) parts.push(`+ ${plain(tax, code)} tax`);
  const remarks = [
    option.shipping === 0 ? "free shipping" : "",
    option.tax_included ? "tax included" : option.tax === 0 || (option.tax === undefined && option.tax_percent === 0) ? "no tax added" : "",
    missing.length ? `${list(missing)} not given, so this is the least it can cost` : "",
  ].filter(Boolean);
  let sum = `${parts.join(" ")}${parts.length > 1 || option.quantity > 1 ? " =" : ""}`;
  sum = parts.length > 1 || option.quantity > 1 ? `${sum} ${money(pay, code)}` : `${sum} ${code}`;
  if (cashback) sum += ` at checkout, - ${plain(cashback, code)} cashback later = ${money(pay - cashback, code)}`;
  if (code !== main && rate !== undefined) sum += ` x ${rate} = ${money(convert(pay - cashback, code, main, rate)!, main)}`;
  const settled = remarks.slice(0, remarks.length - (missing.length ? 1 : 0)).join(", ");
  const asked = sum.includes(" = ") || cashback ? `That is ${sum}${settled ? `, ${settled}` : ""}.` : settled ? `${settled[0].toUpperCase()}${settled.slice(1)}.` : "";
  if (remarks.length) sum += ` (${remarks.join(", ")})`;

  const without = checkout(0);
  return {
    code,
    noRate,
    missing,
    sum,
    asked,
    pay: convert(pay, code, main, rate),
    total: convert(pay - cashback, code, main, rate),
    totalWithoutCoupon: coupon && !option.coupon_tested ? (convert(without.pay - without.cashback, code, main, rate) ?? undefined) : undefined,
    yearly: option.yearly_cost === undefined ? null : convert(toMinor(option.yearly_cost, code) * option.quantity, code, main, rate),
  };
}

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

/** The price before coupon against the median of the past prices, so one spike does not make a sale look real. */
function readDiscount(option: ProductOption, code: string): Row["discount"] {
  const history = option.price_history ?? [];
  if (option.price === undefined || (option.was_price === undefined && history.length === 0)) return undefined;
  const price = toMinor(option.price, code);
  const was = option.was_price === undefined ? null : toMinor(option.was_price, code);
  const claimed = was !== null && was > price ? ((was - price) / was) * 100 : null;
  const claim = claimed === null ? "" : `Claims ${Math.round(claimed)}% off ${money(was!, code)}. `;
  if (was !== null && claimed === null) return { verdict: "not_real", note: `The crossed-out price ${money(was, code)} is not above the price asked, so nothing is off.` };
  if (history.length < 3) {
    const got = history.length === 0 ? "No past prices were given" : `Only ${count(history.length, "past price")} given`;
    return { verdict: claimed === null ? "no_claim" : "unproven", note: `${claim}${got}, so it cannot be checked. Find at least 3 from a price tracker.` };
  }
  const past = history.map((entry) => toMinor(entry.price, code));
  const typical = median(past);
  const lowest = Math.min(...past);
  const real = typical > 0 ? ((typical - price) / typical) * 100 : 0;
  const dates = history.every((entry) => entry.date) ? history.map((entry) => entry.date!).sort() : [];
  const span = dates.length && dates[0] !== dates[dates.length - 1] ? ` from ${dates[0]} to ${dates[dates.length - 1]}` : "";
  const against = Math.abs(real) < 0.5 ? "the same as" : `${Math.abs(real) < 1 ? 1 : Math.round(Math.abs(real))}% ${real > 0 ? "under" : "over"}`;
  const facts = `Today is ${against} the typical ${money(typical, code)} over ${past.length} past prices${span}; the lowest was ${money(lowest, code)}.`;
  if (claimed === null) return { verdict: "no_claim", note: real <= -5 ? `${facts} Waiting may be cheaper.` : facts };
  const seen = past.filter((entry) => entry >= was! * 0.98).length;
  const charged = seen === 0 ? " The crossed-out price never appears in them." : seen * 3 < past.length ? ` The crossed-out price appears in only ${seen} of them.` : "";
  const verdict = real < 3 ? "not_real" : real >= claimed - 5 ? "real" : "smaller_than_claimed";
  return { verdict, note: `${claim}${facts}${charged}` };
}

function readRating(option: ProductOption, notes: string[], name: string): { rating: number | null; text?: string } {
  if (option.rating === undefined) return { rating: null };
  if (option.rating > option.rating_out_of) {
    notes.push(`${name}: a rating of ${option.rating} out of ${option.rating_out_of} cannot be right, so it was left out. Set rating_out_of.`);
    return { rating: null };
  }
  const outOf = option.rating_out_of;
  const shown = `${option.rating} out of ${outOf}`;
  if (option.review_count === undefined) return { rating: null, text: `${shown}, review count not given, so it is not scored` };
  if (option.review_count === 0) return { rating: null, text: `${shown} with 0 reviews means nothing, so it is not scored` };
  const five = (option.rating / outOf) * 5;
  const adjusted = (five * option.review_count + PRIOR_RATING * PRIOR_REVIEWS) / (option.review_count + PRIOR_REVIEWS);
  return { rating: adjusted, text: `${shown} from ${group(String(option.review_count))} ${option.review_count === 1 ? "review" : "reviews"}, counted as ${adjusted.toFixed(1)} out of 5` };
}

const PAYMENT_TRAP =
  /\b(?:pay(?:ment|s|able)?|paid|deposit)\b.{0,40}\b(?:gift cards?|wire|western union|moneygram|crypto|bitcoin|zelle|cash ?app|friends and family)\b|\b(?:gift cards?|wire(?: transfer)?|western union|moneygram|crypto|bitcoin|zelle|cash ?app|bank transfer|friends and family)\W{1,3}(?:payments?\W{1,3})?(?:only|preferred|required)\b/i;

const PAYMENT_HOLD = "the payment it asks for cannot be reversed";

/** A shop that also takes cards or PayPal is not a trap for listing crypto beside them. */
const SAFE_PAYMENT = /(?<!gift )\bcards?\b|\b(?:credit|debit|visa|mastercard|amex|paypal|apple pay|google pay)\b/i;

function readFlags(row: Row, medianCost: { value: number; others: number; own: number; per: string } | null): void {
  const { option, flags } = row;
  const thin = option.review_count !== undefined && option.review_count < 20;
  const top = option.rating !== undefined && option.rating <= option.rating_out_of && option.rating / option.rating_out_of >= 0.96;
  const text = oneLine([option.seller ?? "", ...(option.facts ?? []).map((fact) => `${fact.criterion}: ${String(fact.value)}`)].join(" | "));
  if (PAYMENT_TRAP.test(text) && !SAFE_PAYMENT.test(text)) {
    flags.push("Asks for a payment that cannot be reversed. Treat it as a scam until proven otherwise");
    row.held = PAYMENT_HOLD;
  }
  const proven = option.review_count !== undefined && option.review_count >= 200 && option.return_days !== 0;
  if (medianCost && !proven && medianCost.own < medianCost.value * (medianCost.others >= 2 ? 0.55 : 0.4)) {
    const under = Math.round((1 - medianCost.own / medianCost.value) * 100);
    flags.push(`Costs ${under}% less${medianCost.per} than ${medianCost.others >= 2 ? "the middle of the others" : "the other option"}: check it is the same item, new and genuine`);
    const doubts = [option.return_days === 0 ? "it takes no returns" : "", option.seller === undefined ? "the seller is not known" : "", thin ? `it has only ${count(option.review_count!, "review")}` : ""].filter(Boolean);
    if (doubts.length) row.held ??= list([`it is ${under}% cheaper than the rest`, ...doubts]);
  }
  if (option.price === 0) flags.push("The price is 0: check the listing");
  if (option.return_days === 0) flags.push("No returns");
  if (top && thin) flags.push(`Near perfect rating from only ${count(option.review_count!, "review")}`);
  if (row.rating !== null && !thin && (option.rating! / option.rating_out_of) * 5 < 3.5) flags.push(`Low rating: ${option.rating} out of ${option.rating_out_of} from ${group(String(option.review_count))} reviews`);
  if (option.warranty_months === 0) flags.push("No warranty");
  if (row.discount?.verdict === "not_real") flags.push("The discount claimed is not real");
  if (option.shipping && option.price && option.shipping > option.price * option.quantity * 0.3) flags.push(`Shipping adds ${Math.round((option.shipping / (option.price * option.quantity)) * 100)}% to the price`);
  if (option.link) {
    const host = /^http:\/\//i.test(option.link) ? "The link is not secure (http)" : /^https:\/\/[^/]*@/i.test(option.link) || /^https:\/\/[^/]*xn--/i.test(option.link) ? "The link hides its real address" : "";
    if (host) flags.push(`${host}: open the store yourself instead`);
  }
}

/* --------------------------------- Scoring --------------------------------- */

interface Scoring {
  rows: Row[];
  running: Row[];
  nice: Criterion[];
  basis: Basis;
  hasRatings: boolean;
}

/** What is compared: the total, the price per unit or the cost per year. */
function costFor(row: Row, total: number, basis: Basis): number {
  if (basis === "unit") return total / row.size!.amount;
  if (basis === "year") return total / row.option.expected_years! + (row.yearly ?? 0);
  return total;
}

interface Score {
  row: Row;
  score: number;
  low: number;
  high: number;
  cost: number;
}

/** Scores for the options in the running, best first. totals replaces an option's total, to test a change. */
function rank(scoring: Scoring, share: number, totals: Map<number, number> = new Map(), rows = scoring.running): Score[] {
  const costs = rows.map((row) => costFor(row, totals.get(row.index) ?? row.total!, scoring.basis));
  const cheapest = Math.min(...costs);
  const weight = scoring.nice.reduce((sum, entry) => sum + entry.weight, 0) + (scoring.hasRatings ? RATING_WEIGHT : 0);
  const costShare = weight === 0 ? 1 : share;
  const scores = rows.map((row, at) => {
    let known = 0;
    let unknown = 0;
    scoring.nice.forEach((criterion, index) => {
      const value = row.nice[index];
      if (value === null) unknown += criterion.weight;
      else known += value * criterion.weight;
    });
    if (scoring.hasRatings) {
      if (row.rating === null) unknown += RATING_WEIGHT;
      else known += Math.max(0, (row.rating - 3) / 2) * RATING_WEIGHT;
    }
    const cost = costs[at] <= 0 ? 1 : cheapest / costs[at];
    const points = (quality: number) => Math.max(0, 100 * (costShare * cost + (weight === 0 ? 0 : ((1 - costShare) * quality) / weight)) - FLAG_POINTS * row.flags.length);
    return { row, score: points(known + unknown / 2), low: points(known), high: points(known + unknown), cost: costs[at] };
  });
  const open = (row: Row) => (row.must.some((entry) => entry.state === "unknown") ? 1 : 0);
  return scores.sort((a, b) => open(a.row) - open(b.row) || b.score - a.score || a.cost - b.cost || a.row.index - b.row.index);
}

/** Nice-to-haves as 0 to 1: a number against the best one, a yes or no, or the caller's own score. */
function scoreNice(rows: Row[], nice: Criterion[], facts: Map<string, Fact>[]): void {
  nice.forEach((criterion, at) => {
    const verdicts = rows.map((row) => row.niceNotes[at]);
    const numbers = rows.map((row, index) => {
      const fact = facts[index].get(nameKey(criterion.name));
      if (!fact || !criterion.better) return undefined;
      const number = numberIn(criterion, readFact(fact.value));
      return number;
    });
    const real = numbers.filter((entry): entry is number => entry !== undefined);
    const [least, most] = [Math.min(...real), Math.max(...real)];
    rows.forEach((row, index) => {
      const fact = facts[index].get(nameKey(criterion.name));
      const number = numbers[index];
      let value: number | null = null;
      if (number !== undefined) {
        // 2019 against 2009 is ten years, not half a percent, so years are scored across their range.
        const years = real.every((entry) => entry >= 1900 && entry <= 2100) && /\b(?:year|model|built|released?)\b/i.test(criterion.name);
        if (most === least) value = 1;
        else if (least < 0 || years) value = criterion.better === "higher" ? (number - least) / (most - least) : (most - number) / (most - least);
        else if (criterion.better === "higher") value = number / most;
        else value = number === 0 ? 1 : least / number;
        if (verdicts[index].state === "fail") value = 0;
      } else if (fact?.score !== undefined) value = fact.score / 10;
      else if (verdicts[index].state !== "unknown") value = verdicts[index].state === "pass" ? 1 : 0;
      row.nice[at] = value;
    });
  });
}

/* --------------------------------- The tool -------------------------------- */

/** An amount the need mentions when budget was not set: "under 800", "no more than 1,200". */
function budgetInNeed(need: string): string | null {
  const match = /\b(?:under|below|less than|max|maximum|no more than|up to|budget(?: is| of)?|spend)(?: (?:like|about|around|maybe|roughly))?\s{0,2}[$£€]?\s?(\d[\d,]{0,12}k?)\b(?!\s?(?:%|"|(?:inch|inches|in|cm|mm|m|kg|g|lb|lbs|pounds of|oz|hours?|days?|weeks?|years?|months?|minutes?|db|w|watts?|people|litres?|liters?|miles|km)\b))/i.exec(need);
  return match ? match[1] : null;
}

export function compareProducts(input: Input): CompareProductsOutput {
  const main = input.currency.toUpperCase();
  const notes: string[] = [];
  const withUnit = (entry: Criterion): Criterion => {
    if (entry.unit) return entry;
    const key = nameKey(entry.name);
    const found = input.options.flatMap((option) => (option.facts ?? []).filter((fact) => nameKey(fact.criterion) === key).map((fact) => readFact(fact.value).unit)).filter((unit): unit is string => unit !== undefined && !readUnit(unit).kind.startsWith("word:"));
    return new Set(found.map((unit) => `${readUnit(unit).kind} ${readUnit(unit).size}`)).size > 1 ? { ...entry, unit: found[0], mixed: true } : entry;
  };
  const must: Criterion[] = (input.must_haves ?? []).map(withUnit);
  const nice: Criterion[] = (input.nice_to_haves ?? []).map(withUnit);
  const budget = input.budget === undefined ? null : toMinor(input.budget, main);
  const share = COST_SHARE[input.priority];

  const rates = new Map((input.rates ?? []).map((entry) => [entry.from.toUpperCase(), entry.rate]));
  for (const code of new Set([main, ...input.options.map((entry) => entry.currency?.toUpperCase() ?? main)])) {
    if (!KNOWN_CODES.has(code)) notes.push(`${code} is not a currency code in the list used here. Check it: amounts were read with 2 decimals.`);
  }

  /* Names, kept apart when two are the same. */
  const used = new Map<string, number>();
  const names = input.options.map((option) => {
    const base = clip(oneLine(option.name), 120);
    const seen = (used.get(base.toLowerCase()) ?? 0) + 1;
    used.set(base.toLowerCase(), seen);
    return seen === 1 ? base : `${clip(base, 112)} (${seen})`;
  });

  /* Facts by criterion. */
  const wanted = new Set([...must, ...nice].map((entry) => nameKey(entry.name)));
  const strays = new Map<string, string>();
  const facts = input.options.map((option) => {
    const found = builtInFacts(option);
    for (const fact of option.facts ?? []) {
      const key = nameKey(fact.criterion);
      found.set(key, fact);
      if (!wanted.has(key)) strays.set(key, clip(oneLine(fact.criterion), 40));
    }
    return found;
  });
  if (strays.size && wanted.size) notes.push(`These facts match no must-have or nice-to-have by name, so they were not used: ${some([...strays.values()], 5)}. Use the same name in both.`);

  const rows: Row[] = input.options.map((option, index) => {
    const name = names[index];
    const cash = readMoney(option, main, rates, notes, name);
    const rated = readRating(option, notes, name);
    const verdicts = must.map((entry) => judge(entry, facts[index].get(nameKey(entry.name))));
    const unit = option.size ? readUnit(option.size.unit) : null;
    return {
      index,
      name,
      option,
      ...cash,
      size: unit ? { kind: unit.kind, amount: option.size!.amount * option.size!.count * option.quantity * unit.size, unit } : undefined,
      must: verdicts,
      mustMissed: must.reduce((sum, entry, at) => sum + (verdicts[at].state === "fail" ? entry.weight : 0), 0),
      nice: nice.map(() => null),
      niceNotes: nice.map((entry) => judge(entry, facts[index].get(nameKey(entry.name)))),
      rating: rated.rating,
      ratingText: rated.text,
      discount: readDiscount(option, cash.code),
      flags: [],
      held: null,
      status: "in_the_running",
    };
  });

  /* The basis: cost per year, then price per unit, then the total. */
  const priced = rows.filter((row) => row.total !== null);
  const kinds = new Set(priced.map((row) => row.size?.kind));
  const sized = priced.length > 0 && kinds.size === 1 && !kinds.has(undefined);
  const yearsGiven = priced.filter((row) => row.option.expected_years !== undefined).length;
  const running = priced.filter((row) => row.yearly !== null).length;
  let basis: Basis = "total";
  let why = "";
  if (priced.length && yearsGiven === priced.length && (running === 0 || running === priced.length)) {
    basis = "year";
    why = `Cost per year of use, ${running ? "with running costs, " : ""}because every option has expected years.`;
  } else if (sized && new Set(priced.map((row) => row.size!.amount)).size > 1) {
    basis = "unit";
    why = "Price per unit on the true total, because every option has a size and the sizes differ. Check you will use the larger pack.";
  } else {
    why = "True total.";
    if (yearsGiven || running) why += ` Not cost per year, because ${yearsGiven < priced.length ? "expected years are missing for some options" : "running costs are missing for some options"}.`;
    else if (!sized && priced.some((row) => row.size)) why += kinds.has(undefined) ? " Not unit price, because some options have no size." : ` Not unit price, because the sizes are in different kinds of unit (${list([...kinds].map((kind) => kindWord(kind!)))}).`;
  }

  const sizeGap = basis === "total" && !sized && priced.length > 1 && priced.some((row) => row.size);
  for (const row of rows) {
    if (row.total === null) {
      readFlags(row, null);
      continue;
    }
    // Judge "too cheap" on like for like: a small pack or a cheap printer with dear ink is not a trap.
    const measure = (entry: Row) => (entry.size ? entry.total! / entry.size.amount : entry.total!);
    const peers = priced.filter((entry) => entry !== row && entry.size?.kind === row.size?.kind);
    const middle = (read: (entry: Row) => number) => median(peers.map(read));
    const own = measure(row);
    // Cheap to run is not cheap to buy, and a bulk pack is cheaper per unit: neither is a warning on its own.
    const normal =
      !peers.length ||
      (basis === "year" && costFor(row, row.total, "year") >= middle((entry) => costFor(entry, entry.total!, "year")) * 0.55) ||
      (row.size !== undefined && row.total >= middle((entry) => entry.total!) && own >= middle(measure) * 0.25);
    const per = row.size && peers.some((entry) => entry.size!.amount !== row.size!.amount) ? ` per ${displayUnit(row.size.kind, [row.size.unit], [row.size.amount]).label}` : "";
    readFlags(row, normal ? null : { value: middle(measure), others: peers.length, own, per });
  }
  for (const row of rows) {
    row.status = row.noRate
      ? "needs_rate"
      : row.must.some((entry) => entry.state === "fail")
        ? "fails_must_have"
        : row.total === null
          ? "no_price"
          : budget !== null && row.pay! > budget
            ? "over_budget"
            : row.held
              ? "check_first"
              : "in_the_running";
  }
  const missingRates = [...new Set(rows.filter((row) => row.noRate).map((row) => row.code))];
  const inRunning = missingRates.length ? [] : rows.filter((row) => row.status === "in_the_running");
  scoreNice(rows, nice, facts);
  const scoring: Scoring = { rows, running: inRunning, nice, basis, hasRatings: priced.some((row) => row.rating !== null) };

  const ranked = inRunning.length ? rank(scoring, share) : [];
  const all = new Map((missingRates.length || !priced.length ? [] : rank(scoring, share, new Map(), priced)).map((entry) => [entry.row.index, entry]));
  for (const entry of ranked) all.set(entry.row.index, entry);

  /* Everything else, nearest to a fit first. */
  const place: Record<Status, number> = { in_the_running: 0, check_first: 1, over_budget: 2, no_price: 3, fails_must_have: 4, needs_rate: 5 };
  const rest = rows
    .filter((row) => !ranked.some((entry) => entry.row === row))
    .sort((a, b) => place[a.status] - place[b.status] || a.mustMissed - b.mustMissed || (a.status === "over_budget" ? a.pay! - b.pay! : 0) || (all.get(b.index)?.score ?? -1) - (all.get(a.index)?.score ?? -1) || a.index - b.index);
  const order = [...ranked.map((entry) => entry.row), ...rest];

  /* Unit price text. */
  const unitText = new Map<number, string>();
  for (const kind of kinds) {
    if (kind === undefined) continue;
    const same = priced.filter((row) => row.size?.kind === kind);
    const shown = displayUnit(kind, same.map((row) => row.size!.unit), same.map((row) => row.option.size!.amount * row.option.size!.count * row.size!.unit.size));
    for (const row of same) {
      const minor = (row.total! / row.size!.amount) * shown.size;
      unitText.set(row.index, `${plain(minor, main, minor < 1000 && !Number.isInteger(Number(minor.toPrecision(12))) ? 2 : 0)} ${main} per ${shown.label}`);
    }
  }
  const yearText = (row: Row): string | undefined => {
    const years = row.option.expected_years;
    if (row.total === null || years === undefined) return undefined;
    const each = money(costFor(row, row.total, "year"), main);
    if (row.yearly === null) return `${plain(row.total, main)} / ${count(years, "year")} = ${each} a year${running ? ", running cost not given" : ""}`;
    return `${plain(row.total, main)} / ${count(years, "year")} + ${plain(row.yearly, main)} running = ${each} a year`;
  };
  const costText = (row: Row) => (basis === "year" ? `${money(costFor(row, row.total!, "year"), main)} a year` : basis === "unit" ? unitText.get(row.index)! : `${row.missing.length ? "at least " : ""}${money(row.total!, main)}`);
  const mustNames = (row: Row, state: Verdict["state"]) => must.filter((_, at) => row.must[at].state === state).map((entry) => clip(oneLine(entry.name), 40));

  /* The pick, the runner-up and what would change it. */
  const first = ranked[0];
  const second = ranked[1];
  const changes: string[] = [];
  let pick: CompareProductsOutput["pick"] = null;
  let runnerUp: CompareProductsOutput["runner_up"] = null;
  const open = (row: Row) => mustNames(row, "unknown");
  /** Offers that would beat the pick once their must-haves are confirmed. */
  const rivals = first && !open(first.row).length ? ranked.slice(1).filter((entry) => open(entry.row).length && entry.score > first.score).map((entry) => entry.row.name) : [];

  /** Nice-to-haves and rating where one option is ahead of the other, strongest first. */
  const ahead = (a: Row, b: Row): string[] => {
    const gains = nice.flatMap((criterion, at) => {
      const [mine, theirs] = [a.nice[at], b.nice[at]];
      if (mine === null || theirs === null || mine <= theirs) return [];
      const say = (index: number) => {
        const fact = facts[index].get(nameKey(criterion.name))!;
        const unit = typeof fact.value === "number" && criterion.unit && !criterion.mixed ? ` ${criterion.unit}` : "";
        return clip(typeof fact.value === "boolean" ? (fact.value ? "yes" : "no") : `${oneLine(String(fact.value))}${unit}`, 30);
      };
      return [{ gain: (mine - theirs) * criterion.weight, text: `${clip(oneLine(criterion.name), 40)} (${say(a.index)} against ${say(b.index)})` }];
    });
    if (a.rating !== null && b.rating !== null && a.rating - b.rating >= 0.1) gains.push({ gain: ((a.rating - b.rating) / 2) * RATING_WEIGHT, text: `adjusted rating (${a.rating.toFixed(1)} against ${b.rating.toFixed(1)})` });
    return gains.sort((x, y) => y.gain - x.gain).map((entry) => entry.text);
  };

  if (first) {
    const row = first.row;
    const reasons: string[] = [];
    if (must.length) {
      const unknown = open(row);
      reasons.push(unknown.length ? `Fails no must-have, but ${some(unknown, 4)} ${unknown.length === 1 ? "is" : "are"} not confirmed.` : `Passes ${must.length === 1 ? "the must-have" : `${must.length === 2 ? "both" : `all ${must.length}`} must-haves`}: ${some(mustNames(row, "pass"), 5)}.`);
    }
    if (!second) {
      const out = rows.length - 1;
      reasons.push(out ? `It is the only one left of ${rows.length}: ${[...new Set(rest.map((entry) => entry.status))].map((status) => `${rest.filter((entry) => entry.status === status).length} ${STATUS_WORDS[status]}`).join(", ")}.` : `It is the only option, so this checks it but does not compare it: ${costText(row)}. Find 2 more before buying.`);
    } else {
      const cheapest = ranked.reduce((best, entry) => (entry.cost < best.cost ? entry : best));
      if (cheapest.cost === first.cost) {
        const next = ranked.filter((entry) => entry !== first).reduce((best, entry) => (entry.cost < best.cost ? entry : best));
        reasons.push(next.cost === first.cost ? `Costs the same as ${next.row.name}: ${costText(row)}.` : `Cheapest in the running: ${costText(row)} against ${costText(next.row)} for ${next.row.name}.`);
      } else reasons.push(`Not the cheapest: ${costText(row)} against ${costText(cheapest.row)} for ${cheapest.row.name}.`);
      const against = cheapest.cost === first.cost ? second.row : cheapest.row;
      const better = ahead(row, against);
      if (better.length) reasons.push(`Better than ${against.name} on ${some(better, 3)}.`);
      else if (cheapest.cost !== first.cost && open(against).length > open(row).length) reasons.push(`${against.name} has must-haves nobody has confirmed: ${some(open(against), 3)}.`);
      else if (against.flags.length > row.flags.length) reasons.push(`${against.name} has more red flags: ${against.flags[0]}.`);
    }
    if (budget !== null) reasons.push(`Leaves ${money(budget - row.pay!, main)} of the ${money(budget, main)} budget${row.missing.length ? ` for the ${list(row.missing)} not yet known` : ""}.`);
    if (row.discount && row.discount.verdict === "real") reasons.push("The discount holds up against the price history.");
    const sameTier = second && open(row).length > 0 === open(second.row).length > 0;
    const isClose = Boolean(second && sameTier && first.score - second.score < CLOSE_POINTS);
    pick = { name: row.name, why: reasons, certainty: !second && rows.length === 1 ? "only_option" : isClose || sizeGap || rivals.length ? "close" : "clear" };

    if (second) {
      const rival = second.row;
      const wins = ahead(rival, row);
      const gap = first.score - second.score;
      const parts = [sameTier ? `Scores ${second.score.toFixed(1)} against ${first.score.toFixed(1)}${isClose ? ", a close call" : ""}` : `Kept second because ${some(open(rival), 3)} ${open(rival).length === 1 ? "is" : "are"} not confirmed${gap < 0 ? `, though it scores ${second.score.toFixed(1)} against ${first.score.toFixed(1)}` : ""}`];
      parts.push(`costs ${costText(rival)} against ${costText(row)}`);
      if (wins.length) parts.push(`but is better on ${some(wins, 2)}`);
      runnerUp = { name: rival.name, why_second: `${parts.join(", ")}.` };
    }
  }

  if (first) {
    const row = first.row;
    const leaderWith = (totals: Map<number, number>, withShare = share, from = scoring) => rank(from, withShare, totals)[0].row;
    const without = row.totalWithoutCoupon;
    if (without !== undefined) {
      const leader = budget !== null && without + (row.pay! - row.total!) > budget ? null : leaderWith(new Map([[row.index, without]]));
      const result = leader === row ? `${row.name} still leads` : leader ? `${leader.name} leads` : `${row.name} is over budget${second ? `, so take ${second.row.name}` : ""}`;
      changes.push(`If the coupon on ${row.name} does not work, it costs ${money(without, main)} and ${result}.`);
    }
    if (open(row).length) changes.push(`If ${row.name} turns out to miss ${some(open(row), 3)}, ${second ? `take ${second.row.name}` : "there is no pick"}.`);
    if (second && open(row).length > 0 === open(second.row).length > 0) {
      const rival = second.row;
      // "Too cheap" is judged against the other prices, so a new price can let a held offer back in.
      const doubted = rest.filter((entry) => entry.status === "check_first" && entry.held !== PAYMENT_HOLD).map((entry) => entry.name);
      const stillHeld = doubted.length ? `, while ${some(doubted, 3)} ${doubted.length === 1 ? "stays" : "stay"} held back` : "";
      // Largest total at which the runner-up leads, in whole minor units.
      let [low, high] = [0, rival.total!];
      const rivalLeads = (total: number) => rank(scoring, share, new Map([[rival.index, total]]))[0].row === rival;
      if (rival.total! > 0 && rivalLeads(0)) {
        while (high - low > 1) {
          const middle = Math.floor((low + high) / 2);
          if (rivalLeads(middle)) low = middle;
          else high = middle;
        }
        if (low > 0) changes.push(`${rival.name} takes the lead if its true total drops from ${money(rival.total!, main)} to ${money(low, main)} or less${stillHeld}.`);
      }
      let [under, over] = [row.total!, Math.max(1, row.total!) * 16];
      const loses = (total: number) => rank(scoring, share, new Map([[row.index, total]]))[0].row !== row;
      // With cost alone in the score, the line above already says it.
      const costOnly = nice.length === 0 && !scoring.hasRatings && !row.missing.length;
      if (!costOnly && loses(over)) {
        while (over - under > 1) {
          const middle = Math.floor((under + over) / 2);
          if (loses(middle)) over = middle;
          else under = middle;
        }
        const extra = over - row.total!;
        const leader = leaderWith(new Map([[row.index, over]]));
        if (budget === null || row.pay! + extra <= budget) changes.push(row.missing.length ? `If ${list(row.missing)} on ${row.name} adds ${money(extra, main)} or more, ${leader.name} leads.` : `${row.name} loses the lead to ${leader.name} if its true total rises to ${money(over, main)}${stillHeld}.`);
      }
    }
    for (const entry of ranked.slice(1)) {
      if (open(entry.row).length && !open(row).length && entry.score > first.score) changes.push(`If ${entry.row.name} is confirmed to pass ${some(open(entry.row), 3)}, it takes the lead (${entry.score.toFixed(1)} against ${first.score.toFixed(1)}${entry.row.missing.length ? `, before its ${list(entry.row.missing)} is added` : ""}).`);
      else if ((!open(entry.row).length || open(row).length === 0) && entry.score <= first.score && entry.high > first.score && entry.high - entry.score > 0.05) {
        const gaps = nice.filter((_, at) => entry.row.nice[at] === null).map((criterion) => clip(oneLine(criterion.name), 40));
        if (entry.row.rating === null && scoring.hasRatings) gaps.push("rating and review count");
        const tests = open(row).length ? [] : open(entry.row);
        changes.push(`${entry.row.name} could lead if ${tests.length ? `it is confirmed to pass ${some(tests, 3)} and ` : ""}${some(gaps, 3)}, not known yet, ${gaps.length === 1 ? "turns" : "turn"} out well.`);
      }
    }
    for (const entry of rest) {
      if (entry.status === "check_first") changes.push(entry.held === PAYMENT_HOLD ? `${entry.name} stays out unless the seller takes a payment you can reverse, such as a card.` : `${entry.name} is held back because ${entry.held}. Costing ${costText(entry)}, it could win if that checks out.`);
      else if (entry.status === "over_budget") {
        const over = entry.pay! - budget!;
        const wider = { ...scoring, running: [...scoring.running, entry] };
        if (leaderWith(new Map(), share, wider) === entry) changes.push(`${entry.name} would lead if the budget went up by ${money(over, main)}.`);
      } else if (entry.status === "no_price") changes.push(`${entry.name} has no price, so it was not ranked. It could still win.`);
    }
    if (second) {
      for (const other of ["price", "quality"] as const) {
        if (other === input.priority) continue;
        const leader = leaderWith(new Map(), COST_SHARE[other]);
        if (leader !== row) changes.push(`If ${other === "price" ? "price matters most" : "quality matters more than price"} (priority ${other}), ${leader.name} leads.`);
      }
    }
  }

  if (first && changes.length === 0) {
    changes.push(
      second
        ? open(second.row).length
          ? `Nothing given here flips it. ${second.row.name} still needs ${some(open(second.row), 3)} confirmed, and would score ${second.score.toFixed(1)} against ${first.score.toFixed(1)} even then.`
          : `Nothing given here flips it: no lower price puts ${second.row.name} ahead.`
        : `Another offer that passes the must-haves for less than ${money(first.row.total!, main)}.`,
    );
  }

  /* What to look up: the pick first, then the options that could still win. */
  const lookUp: string[] = [];
  const oddCodes = [...new Set(rows.map((row) => row.code).concat(main))].filter((code) => !KNOWN_CODES.has(code));
  if (oddCodes.length) lookUp.push(`Which currency ${list(oddCodes)} means: it is not a currency code in the list used here`);
  if (sizeGap) lookUp.push("The size of every option in the same unit (all in sheets, or all in g): until then a smaller pack can look cheaper than it is");
  const lookUpRates = missingRates.map((code) => `Today's rate from ${code} to ${main}: pass it in rates and call again`);
  lookUp.push(...lookUpRates);
  const gapsOf = (row: Row): string[] => {
    const { option } = row;
    return [
      option.price === undefined ? "its price" : "",
      ...(option.price === undefined ? [] : row.missing),
      row.code !== main && option.price !== undefined ? "import duty and customs fees, if it ships from abroad" : "",
      ...open(row),
      row.totalWithoutCoupon !== undefined ? "whether the coupon works in the basket" : "",
      row.held && option.seller === undefined ? "" : option.seller === undefined ? "who sells it" : "",
      row.held ? (row.held === PAYMENT_HOLD ? "whether it takes a card or another payment you can reverse" : `whether the offer is genuine (${row.held})`) : "",
      option.return_days === undefined ? "the return policy" : "",
      option.rating !== undefined && option.review_count === undefined ? "the review count" : "",
      row.discount?.verdict === "unproven" ? "past prices (to test the discount)" : "",
    ].filter(Boolean);
  };
  const extraGaps = (row: Row) => nice.filter((_, at) => row.nice[at] === null).map((entry) => clip(oneLine(entry.name), 40));
  const alive = order.filter((row) => row.status !== "fails_must_have" && row.status !== "needs_rate" && (row.status !== "over_budget" || !first));
  const grouped = new Map<string, string[]>();
  for (const row of alive) {
    const gaps = [...gapsOf(row), ...(row === first?.row || row === second?.row ? extraGaps(row) : [])];
    if (!gaps.length) continue;
    const text = some(gaps, 8);
    grouped.set(text, [...(grouped.get(text) ?? []), row.name]);
  }
  for (const [text, who] of grouped) lookUp.push(`${some(who, 6)}: ${text}`);
  if (first) lookUp.push(`${first.row.name}: the price and stock again on the day, because both can change`);

  /* Notes on the input. */
  if (budget === null) {
    const said = budgetInNeed(oneLine(input.need));
    notes.push(said ? `The need mentions ${said} but budget was not set, so nothing was checked against it. If that is the limit, call again with budget.` : "No budget was given, so nothing was checked against one. Ask the person.");
  }
  if (must.length === 0) notes.push(`No must-haves were given, so nothing was ruled out on fit${nice.length === 0 ? " and only cost, ratings and red flags count" : ""}. Ask the person what it must have.`);
  for (const criterion of nice) {
    const at = nice.indexOf(criterion);
    if (rows.every((row) => row.nice[at] === null)) notes.push(`${clip(oneLine(criterion.name), 40)} could not be scored for any option${!criterion.better && rows.some((row) => row.niceNotes[at].number !== undefined) ? ": set better to higher or lower" : ""}.`);
  }
  if (budget !== null && must.length === 0 && rows.length === 1) notes.push("One option is not a comparison. Two more offers would show whether the price is fair.");
  for (const [from, rate] of rates) if (rows.some((row) => row.code === from && from !== main)) notes.push(`1 ${from} was counted as ${rate} ${main}, the rate you gave. A card may add its own fee.`);

  if (basis === "total" && !sized && new Set(priced.map((row) => row.option.quantity)).size > 1) notes.push("The quantities differ and not every option has a size, so the totals may cover different amounts. Add size to compare the price per unit.");

  /* The line for the person. */
  let decision: CompareProductsOutput["decision"];
  let ask: string;
  let next: string;
  if (missingRates.length) {
    decision = "needs_rate";
    ask = `I have not picked one yet: some prices are in ${list(missingRates)} and I need today's rate to ${main} to compare them fairly.`;
    next = "Look up the rate from a current source, pass it in rates and call compare_products again.";
  } else if (first) {
    const { row } = first;
    const unsure = [...row.missing, ...open(row)];
    if (row.code !== main) unsure.push("import duty");
    if (row.option.return_days === undefined) unsure.push("the return policy");
    decision = unsure.length || rivals.length || oddCodes.length || sizeGap || row.totalWithoutCoupon !== undefined ? "look_up_first" : "ready_to_ask";
    const parts = [
      `Buy ${row.option.quantity} x "${row.name}"${row.option.seller ? ` from ${clip(oneLine(row.option.seller), 80)}` : ""} for ${row.missing.length ? "at least " : ""}${money(row.pay!, main)} at checkout?`,
      row.asked,
      unsure.length ? `Not confirmed yet: ${some(unsure, 6)}.` : "",
      row.totalWithoutCoupon !== undefined ? `If the coupon fails, the total is ${money(row.totalWithoutCoupon, main)}.` : "",
      row.option.return_days === undefined ? "" : row.option.return_days === 0 ? "It cannot be returned." : `It can be returned within ${count(row.option.return_days, "day")}.`,
      row.flags.length ? `Take care: ${row.flags.slice(0, 3).join(". ")}.` : "",
      row.option.link ? clip(oneLine(row.option.link), 300) : "",
      row.missing.length || row.code !== main ? "Reply yes to go on with this one. I will show you the full total and ask again before anything is paid." : "Reply yes to approve this exact item and total. Nothing is bought without your yes.",
    ];
    ask = parts.filter(Boolean).join(" ");
    next =
      decision === "ready_to_ask"
        ? "Check the price and stock once more, then show ask_user word for word and wait. If the total at checkout differs, stop and ask again."
        : `Find what look_up lists for ${unsure.length || !rivals.length ? some([row.name, ...rivals], 4) : some(rivals, 4)}, pass it in and call again, so the person approves ${rivals.length ? "the right offer and a full total" : "a full total"}. If it cannot be found, show ask_user as it is.`;
  } else if (priced.length === 0) {
    decision = "needs_price";
    ask = "I have not picked one yet: I still need a price for at least one option.";
    next = "Find the prices look_up names and call compare_products again. Do not fill one in from memory.";
  } else {
    decision = "no_fit";
    const nearest = order[0];
    const problem =
      nearest.status === "over_budget"
        ? `${nearest.name} comes nearest at ${money(nearest.pay!, main)}, which is ${money(nearest.pay! - budget!, main)} over the budget. Raise the budget to ${money(nearest.pay!, main)}, or should I keep looking?`
        : nearest.status === "check_first"
          ? `${nearest.name} is held back because ${nearest.held}. Should I check it further, or keep looking?`
          : nearest.status === "no_price"
            ? `${nearest.name} may fit but has no price yet. Should I find it, or keep looking?`
            : `${nearest.name} comes nearest but misses ${some(mustNames(nearest, "fail"), 3)}. Can you do without that, or should I keep looking?`;
    ask = `${rows.length === 1 ? "The only option given does not fit." : `None of the ${rows.length} options fits.`} ${problem}`;
    next = "Show ask_user and wait. Then search again with the answer, or call again with the changed budget or must-haves.";
  }

  const output: CompareProductsOutput = {
    decision,
    pick,
    runner_up: runnerUp,
    would_change_the_pick: changes.slice(0, 8),
    look_up: lookUp,
    ask_user: ask,
    options: order.map((row, at) => {
      const scored = row.status === "fails_must_have" ? undefined : all.get(row.index);
      const list = (state: Verdict["state"]) => row.must.filter((entry) => entry.state === state).map((entry) => entry.note);
      return {
        rank: at + 1,
        name: row.name,
        status: row.status,
        sum: row.noRate ? `${row.sum}. No rate from ${row.code} to ${main} was given` : row.sum,
        pay_at_checkout: row.pay === null ? null : major(row.pay, main),
        true_total: row.total === null ? null : major(row.total, main),
        total_is: row.total === null ? "unknown" : row.missing.length ? "at_least" : "complete",
        unit_price: unitText.get(row.index),
        cost_per_year: yearText(row),
        budget: budget === null || row.pay === null ? undefined : row.pay > budget ? `Over by ${money(row.pay - budget, main)}` : `${row.missing.length ? "Fits before " + row.missing.join(" and ") : "Fits"}, ${money(budget - row.pay, main)} left`,
        must_haves: { pass: list("pass"), fail: list("fail"), unknown: list("unknown") },
        score: scored ? Math.round(scored.score * 10) / 10 : null,
        score_range: scored && scored.high - scored.low > 0.05 ? `${scored.low.toFixed(1)} to ${scored.high.toFixed(1)}` : undefined,
        rating: row.ratingText,
        discount: row.discount,
        red_flags: row.flags,
      };
    }),
    compared_on: why,
    method: methodLines(input.priority, share, nice.length > 0 || scoring.hasRatings, scoring.hasRatings, rows.some((row) => row.discount)),
    notes,
    next,
  };
  return fit(output);
}

const STATUS_WORDS: Record<Status, string> = {
  in_the_running: "in the running",
  over_budget: "over budget",
  check_first: "held back until checked",
  fails_must_have: "missing a must-have",
  no_price: "without a price",
  needs_rate: "without an exchange rate",
};

function methodLines(priority: Input["priority"], share: number, hasQuality: boolean, hasRatings: boolean, hasDiscount: boolean): string[] {
  const cost = Math.round(share * 100);
  return [
    hasQuality
      ? `Score: ${cost} points for cost (cheapest in the running divided by this cost) and ${100 - cost} for nice-to-haves${hasRatings ? " and rating" : ""} by weight, for priority ${priority}. An unknown counts as half. Each red flag takes off ${FLAG_POINTS}.`
      : `Score: 100 points for cost (cheapest in the running divided by this cost), less ${FLAG_POINTS} for each red flag.`,
    "Must-haves are pass or fail and add no points. An option with every must-have confirmed ranks above one with an unknown.",
    ...(hasRatings ? [`Rating: counted as if ${PRIOR_REVIEWS} more reviews sat at ${PRIOR_RATING} out of 5, so a few reviews cannot beat many. ${PRIOR_RATING} is a neutral starting point, not a fact. In the score, 3 counts as 0 and 5 as full, with weight ${RATING_WEIGHT}.`] : []),
    ...(hasDiscount ? ["Discount: the price before coupon against the median of the past prices given."] : []),
  ];
}

/** The same value with every text cut to a length. */
function clipAll<T>(value: T, longest: number): T {
  if (typeof value === "string") return clip(value, longest) as T;
  if (Array.isArray(value)) return value.map((entry) => clipAll(entry, longest)) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, clipAll(entry, longest)])) as T;
  return value;
}

/** Drop detail from the lowest ranks, then shorten lists, until the reply fits. Totals, status and the pick always stay. */
function fit(output: CompareProductsOutput): CompareProductsOutput {
  const size = () => JSON.stringify(output).length;
  if (size() <= REPLY_LIMIT) return output;
  const names = (notes: string[]) => (notes.length > 1 ? [notes.map((note) => clip(note.split(": ")[0], 24)).join(", ")] : notes.map((note) => clip(note, 60)));
  let trimmed = 0;
  const trims: ((option: CompareProductsOutput["options"][number]) => void)[] = [
    (option) => {
      option.must_haves = { pass: option.must_haves.pass.length ? [`${option.must_haves.pass.length} passed`] : [], fail: names(option.must_haves.fail), unknown: names(option.must_haves.unknown) };
      delete option.score_range;
    },
    (option) => {
      if (option.discount) option.discount = { verdict: option.discount.verdict, note: clip(option.discount.note, 60) };
      option.red_flags = option.red_flags.slice(0, 3).map((flag) => clip(flag, 70));
      option.must_haves.fail = option.must_haves.fail.map((note) => clip(note, 80));
      option.must_haves.unknown = option.must_haves.unknown.map((note) => clip(note, 80));
    },
  ];
  for (const trim of trims) {
    for (let at = output.options.length - 1; at >= 0; at -= 1) {
      trim(output.options[at]);
      trimmed = Math.max(trimmed, output.options.length - at);
      if (size() <= REPLY_LIMIT - 120) break;
    }
    if (size() <= REPLY_LIMIT - 120) break;
  }
  output.notes.push(`Detail was shortened for the last ${count(trimmed, "option")}. Call again with fewer options to see it in full.`);
  if (size() > REPLY_LIMIT) {
    output.look_up = [...output.look_up.slice(0, 6).map((entry) => clip(entry, 300)), ...(output.look_up.length > 6 ? [`${output.look_up.length - 6} more: call again with fewer options`] : [])];
    output.would_change_the_pick = output.would_change_the_pick.slice(0, 5).map((entry) => clip(entry, 360));
    output.notes = output.notes.slice(-6).map((entry) => clip(entry, 300));
  }
  // Only names packed with quote marks get here, because each one doubles in JSON. The question to the person stays whole.
  let short = output;
  for (const longest of [240, 160, 110, 70, 45]) {
    if (JSON.stringify(short).length <= REPLY_LIMIT) break;
    short = { ...clipAll(output, longest), ask_user: output.ask_user, next: output.next };
  }
  return short;
}
