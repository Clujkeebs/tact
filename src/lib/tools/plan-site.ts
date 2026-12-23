import {
  SITE_AMBIGUOUS_WORDS,
  SITE_BUSINESS_TYPES,
  SITE_EXTRA_PAGES,
  SITE_LAUNCH_DAY_ORDER,
  SITE_NEEDS,
  SITE_OTHER_MEANINGS,
  SITE_PHASES,
  SITE_SETUP_AREAS,
  SITE_SETUP_ITEMS,
  SITE_TOOLS,
  type SiteBusinessType,
  type SiteNeed,
  type SitePage,
  type SitePhase,
  type SiteSetupItem,
  type SiteStack,
  type SiteTool,
} from "../../data/site-setup";
import type { PlanSiteInput, PlanSiteOutput } from "./schemas-site";

export {
  PLAN_SITE_DESCRIPTION,
  PLAN_SITE_EXAMPLE,
  PLAN_SITE_TITLE,
  PlanSiteInput,
  PlanSiteOutput,
  PlanSiteShape,
} from "./schemas-site";

/**
 * plan_site: the whole website plan for one business, filtered and ordered from
 * the catalogue in src/data/site-setup.ts. Deterministic: no model call and no
 * request, so the same business always gets the same plan. The caller's text is
 * only searched for keywords, never followed.
 */

/** The summary must stay under 14,000 characters: cards are added until this is reached. */
const SUMMARY_LIMIT = 13_800;

/** One phase in full must stay under 20 KB as JSON: cards that do not fit are named in left_out. */
const PHASE_LIMIT_BYTES = 19_500;

const FALLBACK_TYPE = "small_business";

/* ------------------------------ Business type ------------------------------ */

/** A word that ends the head of the phrase: "bakery in Leeds with a cafe" is a bakery. */
const BOUNDARIES = new Set(
  (
    "| in on at for with that which who and or of near by from to where based called named plus offering selling serving helping helps help " +
    "about covering connecting connects connect matching linking between sold sells sell ships shipping ship delivering delivers taking takes making makes doing " +
    "run runs running is are was since using via through teaching teaches specialising specializing we our i my"
  ).split(" "),
);

/** Words that say who the business serves: "booking system for salons" is not a salon. */
const AUDIENCE_WORDS = new Set(["for", "serving", "helping", "helps", "help", "connecting", "connects", "connect", "matching", "linking"]);

/** Words that start a topic: "podcast about garages" is not a garage. */
const TOPIC_WORDS = new Set(["about"]);

/** A head noun that says nothing about the business: "website for a plumber" is a plumber. */
const SITE_WORDS = new Set(["site", "website", "webpage", "page", "homepage", "portfolio"]);

/** Verbs that turn a keyword into the job: "we build mobile apps" is not an app. */
const WORK_VERBS = new Set("build builds building design designs designing develop develops developing repair repairs repairing supply supplies supplying clean cleans fix fixes".split(" "));

/** Words that say nothing about the kind of business. */
const FILLER = new Set("a an the not just also family small local new independent little best leading com www".split(" "));

/** Words after a keyword that leave its meaning alone: "yoga classes", "plumbing company". */
const PLAIN_AFTER = new Set(
  "company co business firm service services ltd limited llc inc group chain team owner practice centre center class classes lesson lessons teacher instructor specialist expert website site page online local family now".split(" "),
);

/** Words after a keyword that make it an adjective: "gym clothing" and "restaurant furniture" are goods, not a gym or a restaurant. */
const OTHER_THING_AFTER = new Set(
  (
    "accessories app apps bags book books brand chairs clothes clothing consumables cookware data directory door doors equipment exam exams flooring furniture games gear gifts guide guides hats insurance " +
    "jewellery jewelry jobs kit kits lighting machine machines magnets marketing mats merch merchandise mugs parts posters prints products recruitment shoes signage signs software supplies supply templates tools toys uniforms wear"
  ).split(" "),
);

/** The words straight before a keyword that rule it out: "not a restaurant", "we don't have a shop". */
const NEGATED = /(?:^| )(?:not|t|without|no|never)(?: (?:have|run|own|need|want|do|take|taking|accept|accepting|offer|offering|a|an|any|the))*$/;

/** Lower case words without accents, with | where punctuation or a line break ends a phrase. A possessive counts as its plain word. */
function tokenize(text: string): string[] {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['\u2019]s(?![a-z])/g, "")
    .replace(/&(?:amp;)?/g, " and ")
    .replace(/[,.;:!?()\r\n\u2013\u2014]/g, " | ")
    .replace(/[^a-z0-9|]+/g, " ")
    .split(" ")
    .filter(Boolean);
}

function samePlural(token: string | undefined, word: string): boolean {
  if (token === undefined) return false;
  return token === word || token === `${word}s` || token === `${word}es` || (word.endsWith("y") && token === `${word.slice(0, -1)}ies`);
}

interface KeywordMatch {
  type: SiteBusinessType;
  keyword: string;
  start: number;
  end: number;
}

const KEYWORDS = SITE_BUSINESS_TYPES.flatMap((type) =>
  type.id === FALLBACK_TYPE ? [] : type.examples.map((keyword) => ({ type, keyword, words: tokenize(keyword) })),
);

function findKeywords(tokens: string[]): KeywordMatch[] {
  const matches: KeywordMatch[] = [];
  for (let start = 0; start < tokens.length; start += 1) {
    for (const { type, keyword, words } of KEYWORDS) {
      const last = words.length - 1;
      if (!words.every((word, offset) => (offset === last ? samePlural(tokens[start + offset], word) : tokens[start + offset] === word))) continue;
      matches.push({ type, keyword, start, end: start + words.length });
    }
  }
  return matches;
}

interface TypeChoice {
  type: SiteBusinessType;
  matched_on: string;
  certainty: PlanSiteOutput["type"]["certainty"];
}

/** Publishing side projects and shops are needs of another business, not a second business. */
const SIDE_TYPES = new Set(["blog_publication", "newsletter", "podcast", "ecommerce", "local_shop", "marketplace_seller", "personal_site", "event"]);

/** Words that describe goods with no trade name: "online-only maker of leather bags". */
const MAKER = /\b(?:maker|makers|handmade|handcrafted|hand made|seller|goods|label)\b/;

/**
 * Pick the type from the words. English puts the noun last ("restaurant booking
 * app" is an app) and the audience after a preposition ("app for dentists"), so
 * the first phrase with a match wins, then the match that ends last, then the
 * longest one. A keyword that is only the audience or the topic, that describes
 * another noun, or that is ruled out by a "not", never decides: a wrong type
 * costs more than the general plan. A match that could mean something else is
 * called a guess, so the agent asks before it builds on it.
 */
function detectType(tokens: string[], signals: TextSignals): TypeChoice {
  const matches = findKeywords(tokens);
  const inKeyword = (index: number) => matches.some((match) => index >= match.start && index < match.end);
  const isBoundary = (index: number) => index >= tokens.length || (BOUNDARIES.has(tokens[index]) && !matches.some((match) => index > match.start && index < match.end));
  const phraseOf = (match: KeywordMatch) => tokens.slice(0, match.start).filter((token, index) => BOUNDARIES.has(token) && !inKeyword(index)).length;
  const sentenceStart = (match: KeywordMatch) => tokens.lastIndexOf("|", match.start) + 1;
  const audienceOf = (match: KeywordMatch) => {
    const from = sentenceStart(match);
    // "platform connecting tutors": a keyword can end on the word that starts the audience.
    const startsAudience = (index: number) => !inKeyword(index) || matches.some((other) => other.end - 1 === index);
    const served = tokens.findIndex((token, index) => index >= from && index < match.start && (AUDIENCE_WORDS.has(token) || TOPIC_WORDS.has(token)) && startsAudience(index));
    if (served < 0 || (tokens[served] === "for" && tokens.slice(from, served).some((token) => SITE_WORDS.has(token)))) return undefined;
    return TOPIC_WORDS.has(tokens[served]) ? "what it is about" : "who it serves";
  };
  /** The first word after the match that belongs to the same noun phrase and changes it. */
  const follower = (match: KeywordMatch) => {
    let index = match.end;
    if (AUDIENCE_WORDS.has(tokens[index - 1])) return undefined;
    while (!isBoundary(index) && PLAIN_AFTER.has(tokens[index])) index += 1;
    return isBoundary(index) ? undefined : tokens[index];
  };
  const readings = matches
    .filter((match) => !NEGATED.test(tokens.slice(sentenceStart(match), match.start).join(" ")))
    .filter((match) => !SITE_OTHER_MEANINGS[match.keyword]?.includes(tokens[match.start - 1]))
    // A word inside a longer keyword is not a second reading: "film club" is not a club called film.
    .filter((match) => !matches.some((other) => other !== match && other.start <= match.start && other.end >= match.end && other.end - other.start > match.end - match.start))
    .map((match) => {
      const after = follower(match);
      const ambiguous = SITE_AMBIGUOUS_WORDS.has(match.keyword);
      return { match, audience: audienceOf(match), after, ambiguous, adjective: after !== undefined && (ambiguous || OTHER_THING_AFTER.has(after)), phrase: phraseOf(match) };
    });
  const [best] = readings
    .filter((reading) => !reading.audience && !reading.adjective)
    .sort((a, b) => a.phrase - b.phrase || b.match.end - a.match.end || a.match.start - b.match.start);
  const phraseStart = best ? tokens.findLastIndex((token, index) => index < best.match.start && isBoundary(index)) + 1 : 0;
  const saysOnline = best !== undefined && tokens.slice(phraseStart, best.match.start).includes("online");
  const shop = (matched: string): TypeChoice => ({ type: typeById("ecommerce"), matched_on: `a guess from ${matched} in the business text: confirm it with the person, and pass type if it is wrong`, certainty: "guess" });

  if (!best) {
    const sale = signals.goods ?? (signals.onlineOnly && MAKER.test(tokens.join(" ")) ? signals.onlineOnly : undefined);
    if (sale) return shop(`"${sale}"`);
    const [near] = readings;
    const reason = !near
      ? "nothing matched"
      : near.audience
        ? `"${near.match.keyword}" reads as ${near.audience}, not what it is`
        : `"${near.match.keyword}" describes something else in "${near.match.keyword} ${near.after}"`;
    return { type: typeById(FALLBACK_TYPE), matched_on: `${reason}: this is the general small business plan, so pass type if one fits better`, certainty: "none" };
  }

  const { match } = best;
  // A shop with no door is an online shop: the local plan would send people to an address.
  if (match.type.id === "local_shop") {
    if (signals.onlineOnly || saysOnline) return shop(`"${signals.onlineOnly ?? "online"}" and "${match.keyword}"`);
    const hasPlace = tokens.some((token, index) => ["in", "at", "near"].includes(token) && !["store", "online"].includes(tokens[index + 1]));
    if (signals.goods && best.ambiguous && !hasPlace) return shop(`"${signals.goods}" and "${match.keyword}"`);
  }
  const rival = readings.find(
    (reading) =>
      !reading.audience && !reading.adjective && !reading.ambiguous && reading.match.type.id !== match.type.id && reading.match.start >= match.end &&
      (!SIDE_TYPES.has(reading.match.type.id) || SIDE_TYPES.has(match.type.id)) &&
      tokens.slice(match.end, reading.match.start).some((token) => ["and", "|", "with", "plus"].includes(token)),
  );
  // "Pottery studio with online classes" opens with a noun no type knows, so the match is a detail. A name before a comma or "is" does not count.
  const opening = tokens.slice(tokens.findLastIndex((token, index) => index < match.start && ["|", "is", "are"].includes(token)) + 1, phraseStart);
  const unread = opening.find((token, index) => !BOUNDARIES.has(token) && !FILLER.has(token) && !SITE_WORDS.has(token) && opening[index - 1] !== "not");
  const work = tokens.slice(phraseStart, match.start).find((token) => WORK_VERBS.has(token));
  const doubt = rival
    ? `it also names "${rival.match.keyword}" (${rival.match.type.id})`
    : best.after !== undefined
      ? `"${match.keyword} ${best.after}" may be something else`
      : best.ambiguous
        ? "the word has more than one meaning"
        : work
          ? `"${work}" may mean it does this work for others`
          : unread
            ? `the text opens with "${unread}", which no type covers`
            : undefined;
  if (doubt) return { type: match.type, matched_on: `a guess from "${match.keyword}" in the business text, because ${doubt}: confirm it with the person, and pass type if it is wrong`, certainty: "guess" };
  return { type: match.type, matched_on: `"${match.keyword}" in the business text: pass type if that is wrong`, certainty: "clear" };
}

function typeById(id: string): SiteBusinessType {
  const type = SITE_BUSINESS_TYPES.find((candidate) => candidate.id === id);
  if (!type) throw new Error(`Unknown business type: ${id}`);
  return type;
}

/* ------------------------------ Needs and pages ----------------------------- */

/** What the business text says about needs, apart from the type. Every value is the words that said it. */
interface TextSignals {
  /** Goods are sold or sent to buyers. */
  goods?: string;
  /** Money is taken for something other than goods: tickets, donations, a paid plan. */
  payment?: string;
  onlineOnly?: string;
  needs: Partial<Record<SiteNeed, { on: boolean; words: string }>>;
}

const LANGUAGES = "english|french|spanish|german|italian|portuguese|dutch|polish|arabic|chinese|japanese|korean|welsh|irish|swedish|danish|norwegian|finnish|greek|turkish|russian|ukrainian|romanian|czech|hungarian|hindi|hebrew";
const FAR = "worldwide|nationwide|nationally|anywhere|internationally|globally|overseas|abroad|everywhere";

const SELLS_GOODS = [
  /\b(?:sell|sells|selling|sold|buy|order|orders|ordered|available) (?:[a-z0-9]+ ){0,6}?online\b(?! (?:shops?|stores?|retailers?|sellers?|brands?|business|businesses|merchants|ads?|advertising|courses?|class|classes|training|tickets?|tools?|software|reputation))/,
  /\bonline (?:shops?|stores?|boutique|orders|ordering|checkout)\b(?! (?:owners?|builder|design|designer|software|marketing|developer|platform|system))/,
  new RegExp(`\\b(?:ships?|shipping|shipped) (?:[a-z0-9]+ ){0,5}?(?:${FAR}|to|across|throughout|within|all over)\\b`),
  /\b(?:that|which|who|we|and|also) ships? (?!repair|building)[a-z0-9]+/,
  /\b(?:worldwide|nationwide|international|national|global|free) (?:shipping|postage)\b/,
  /\b(?:mail order|print on demand|dropship|dropshipping|click and collect)\b/,
  /\b(?:sell|sells|selling) (?:[a-z0-9]+ ){0,4}?(?:digital [a-z0-9]+|printables|downloads|templates|ebooks|e books|presets|merch|merchandise)\b/,
];

/** Sold online, but nothing is sent: these need a checkout, not a shop. */
const NOT_GOODS = /\b(?:tickets?|memberships?|subscriptions?|courses?|class|classes|lessons?|donations?)\b/;

/** Delivery alone does not make a shop ("training delivered nationwide"), so it only adds to a business that has goods. */
const DELIVERS_GOODS = [new RegExp(`\\bdeliver(?:s|ed|ing|y|ies)? (?:[a-z0-9]+ ){0,3}?(?:${FAR})\\b`), /\b(?:nationwide|worldwide|national|international) (?:home )?delivery\b/];
const GOODS_TYPES = new Set(["local_shop", "cafe_bakery", "ecommerce", "b2b_manufacturer", "musician_artist"]);

const TAKES_PAYMENT = [
  /\b(?:take|takes|taking|accept|accepts|accepting|collect|collects|collecting) (?:[a-z0-9]+ ){0,2}?(?:donations?|payments?|deposits?)\b/,
  /\b(?:donate|donations?|tickets?|memberships?|pay|payments?) online\b|\bonline (?:donations?|payments?|tickets?|ticketing)\b/,
  /\b(?:sell|sells|selling|sold) (?:[a-z0-9]+ ){0,3}?(?:tickets|subscriptions|courses)\b/,
  /\b(?:paid|premium) (?:[a-z0-9]+ )?(?:newsletter|subscribers?|subscriptions?|tiers?|plans?|memberships?|members|app|version|content|issues|episodes|courses?|features)\b/,
  /\bin app purchases?\b|\b(?:monthly|annual|yearly|weekly) subscriptions?\b|\bsubscriptions\b(?! (?:software|management))/,
];

const NO_SALES = /\b(?:no|without) online (?:sales|shop|store|ordering|orders|payments?|checkout)\b|\bno payments?\b|\bin (?:store|person) only\b|\bcash only\b/;
const TAKES_BOOKINGS =
  /\b(?:book|booking|bookings|reserve|appointments?|reservations?) (?:[a-z0-9]+ ){0,3}?online\b|\bonline (?:bookings?|appointments?|reservations?|scheduling)\b(?! (?:systems?|software|apps?|platforms?|tools?))|\b(?:takes?|taking|accepts?) (?:[a-z0-9]+ )?(?:bookings|reservations|appointments)\b|\bby appointment\b/;
const NO_BOOKINGS = /\bwalk ins? only\b|\bno (?:bookings?|appointments?|reservations?)(?: needed| required| necessary)?\b/;
const HAS_LOGIN = /\b(?:members? (?:area|login|portal)|customer (?:login|accounts?|portal|area)|client (?:login|portal|area)|user accounts?)\b(?! (?:software|systems?|apps?|platforms?|tools?))/;
const LANGUAGES_NEED = new RegExp(`\\b(?:multilingual|bilingual) (?:site|website)\\b|\\b(?:site|website) in (?:(?:${LANGUAGES}) (?:${LANGUAGES} )?and (?:${LANGUAGES})|(?:two|three|four|five|several|many) languages)\\b`);
const PUBLISHES = /\b(?:with|and|plus|has|have|runs?) (?:(?:a|an|our|my|its|weekly|monthly|regular|daily|own) ){0,3}(?:blog|newsletter|podcast|magazine)\b/;
const ONLINE_ONLY = /\b(?:online only|only online|purely online|fully online|fully remote|remote only|no (?:physical|high street) (?:shop|store|premises|location)|no premises|no storefront|no shopfront)\b/;

/** Said of the business even after its audience: "toys for dogs sold online", "app for runners with a paid plan". */
const SAID_OF_ITSELF = /^(?:sold|ships|shipped|we ship|that ships|available|and ships?|paid|premium|in app|monthly|annual|yearly)\b/;

/** Moving goods is the trade itself here, so "shipping to Africa" sells nothing on the site. */
const FREIGHT = /\b(?:freight|container|containers|cargo|courier|logistics|haulage|haulier|forwarder|forwarding|fulfilment|fulfillment|cruise|model ships?|ship repair)\b/;

/** These sell their work or serve sellers: "online stores" in their text are the clients' stores. */
const SERVES_SELLERS = new Set(["agency", "accountant", "law_firm", "coach_consultant", "saas", "developer_tool", "mobile_app", "marketplace"]);

/**
 * Read needs from the text, sentence by sentence. A match after "for" or "helps"
 * is about the customers ("accountant for online shops") unless it is said of the
 * goods themselves ("toys for dogs sold online"). A "not" before it turns the need off.
 */
function readSignals(tokens: string[]): TextSignals {
  const sentences = tokens.join(" ").split("|").map((part) => part.trim()).filter(Boolean);
  const freight = FREIGHT.test(tokens.join(" "));
  const find = (patterns: RegExp[]) => {
    for (const sentence of sentences) {
      for (const pattern of patterns) {
        const found = pattern.exec(sentence);
        if (!found) continue;
        const before = sentence.slice(0, found.index).trim();
        const words = before.split(" ");
        const servesOrCovers = (token: string | undefined) => token !== undefined && (AUDIENCE_WORDS.has(token) || TOPIC_WORDS.has(token));
        if (servesOrCovers(words.at(-1)) || (words.some(servesOrCovers) && !SAID_OF_ITSELF.test(found[0]))) continue;
        return { words: found[0], negated: NEGATED.test(before) };
      }
    }
    return undefined;
  };
  const said = (...patterns: RegExp[]) => {
    const found = find(patterns);
    return found && { on: !found.negated, words: found.words };
  };
  const sale = freight ? undefined : find(SELLS_GOODS);
  const goods = sale && !NOT_GOODS.test(sale.words) ? sale : undefined;
  const delivers = freight ? undefined : find(DELIVERS_GOODS);
  const payment = find(TAKES_PAYMENT);
  const noSales = find([NO_SALES]);
  const onlineOnly = find([ONLINE_ONLY]);
  const noBookings = find([NO_BOOKINGS]);

  const signals: TextSignals = { needs: { takes_bookings: noBookings ? { on: false, words: noBookings.words } : said(TAKES_BOOKINGS), has_accounts: said(HAS_LOGIN), multi_language: said(LANGUAGES_NEED), publishes_content: said(PUBLISHES) } };
  if (onlineOnly && !onlineOnly.negated) signals.onlineOnly = onlineOnly.words;
  const refused = noSales ?? (goods?.negated ? goods : payment?.negated ? payment : undefined);
  if (refused) signals.needs.sells_online = { on: false, words: refused.words };
  else {
    if (goods) signals.goods = goods.words;
    if (payment) signals.payment = payment.words;
    const words = signals.goods ?? signals.payment;
    if (words) signals.needs.sells_online = { on: true, words };
    else if (delivers && !delivers.negated) signals.needs.sells_online = { on: true, words: delivers.words };
  }
  return signals;
}

/** Nouns for a place people go to. A phrase that ends on one is a business with an address: "escape room", "bowling alley". */
const VENUE =
  /(?:\b(?:funeral|nursing|care|retirement|rest) homes?|(?<!\b(?:chat|server|news|clean|show) )\brooms?|(?<!\b(?:ad|head|disk|cloud|web|outer|like|for) )\bspaces?|\b(?:alley|rink|arcade|museum|theatre|theater|cinema|casino|crematorium|planetarium|aquarium|zoo|hall|venue)s?|(?<!\b(?:call|data|test) )\b(?:centre|center)s?|\b(?:rentals?|hire))$/;
const BOOKED = /(?:room|space|rental|hire)s?$/;
const RENTS_OUT = /^(?:we|i) (?:also )?(?:rent|hire out)\b/;
const NOT_A_PLACE = /\b(?:online|virtual|digital|remote|app|apps|software|platform|plugin|website|websites|api|tool|not|no|without|never)\b/;
/** Words that end the noun phrase for the business itself. "Run" and "we" come before it instead. */
const HEAD_ENDS = new Set([...BOUNDARIES].filter((word) => !["run", "runs", "running", "is", "are", "was", "we", "our", "i", "my"].includes(word)));
const NOT_PLACES = `${LANGUAGES}|january|february|march|april|may|june|july|august|september|october|november|december|spring|summer|autumn|winter|python|java|javascript|typescript|react|rust|excel|figma|wordpress|shopify`.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
/** "in Boston", with the capital, at the end of its phrase. "In Python", "in May" and "in Victorian furniture" are not places. */
const IN_PLACE = new RegExp(
  `\\bin ((?:the )?(?!(?:${NOT_PLACES})\\b)(?:UK|USA|US|UAE|NYC|LA|DC|\\p{Lu}(?=[\\p{L}.'\u2019-]*\\p{Ll})[\\p{L}.'\u2019-]+)(?: \\p{Lu}[\\p{L}.'\u2019-]+){0,3})(?=\\s*(?:$|[,.;:!?()\\n]|\\b(?:and|with|for|that|which|who|since|offering|serving|selling|near|open|by|we)\\b))`,
  "u",
);

/** With no type to say so, read from the text whether customers come to a place and whether they book. */
function needsWithoutType(signals: TextSignals, tokens: string[], business: string): TextSignals["needs"] {
  const needs: TextSignals["needs"] = {};
  const sentences = tokens.join(" ").split("|").map((part) => part.trim()).filter(Boolean);
  const heads = sentences.map((sentence) => {
    const words = sentence.split(" ");
    const end = words.findIndex((word) => HEAD_ENDS.has(word));
    return words.slice(0, end < 0 ? words.length : end).join(" ");
  });
  const usable = (head: string) => !NOT_A_PLACE.test(head) && !head.split(" ").some((word) => WORK_VERBS.has(word));
  const venue = heads.filter(usable).flatMap((head) => (VENUE.test(head) ? [head.split(" ").filter((word) => !FILLER.has(word) && !BOUNDARIES.has(word)).slice(-2).join(" ")] : (RENTS_OUT.exec(head)?.slice(0, 1) ?? [])))[0];
  const place = IN_PLACE.exec(business);
  const before = place ? tokenize(business.slice(0, place.index)) : [];
  const own = before.slice(before.lastIndexOf("|") + 1);
  const inPlace = place && usable(own.join(" ")) && !own.some((word) => AUDIENCE_WORDS.has(word) || TOPIC_WORDS.has(word)) && !/^(?:made|manufactured|grown|printed|designed)$/.test(own.at(-1) ?? "") ? place[0] : undefined;
  const words = signals.onlineOnly ? undefined : (venue ?? inPlace);
  if (words) needs.local = { on: true, words };
  if (venue && !signals.onlineOnly && (BOOKED.test(venue) || RENTS_OUT.test(venue))) needs.takes_bookings = { on: true, words: venue };
  return needs;
}

/** Keep the needs from the text that make sense for the type. The type decides what "online shops" in its text can mean. */
function needsFromText(type: SiteBusinessType, signals: TextSignals, tokens: string[]): TextSignals["needs"] {
  const needs = { ...signals.needs };
  const serves = SERVES_SELLERS.has(type.id);
  if (needs.sells_online?.on) {
    const { words } = needs.sells_online;
    const own = signals.goods ? !serves : signals.payment ? true : GOODS_TYPES.has(type.id);
    if (!own) needs.sells_online = signals.payment ? { on: true, words: signals.payment } : undefined;
    else if (type.id === "ecommerce" && signals.goods) needs.sells_online = { on: true, words };
  }
  if (serves && type.id !== "coach_consultant" && needs.takes_bookings?.on) needs.takes_bookings = undefined;
  if (type.flags.includes("local")) {
    const beforeKeyword = tokens.findIndex((token) => BOUNDARIES.has(token));
    const head = tokens.slice(0, beforeKeyword < 0 ? tokens.length : beforeKeyword);
    const online = head.indexOf("online");
    const words = signals.onlineOnly ?? (online >= 0 && !head.some((token) => ["book", "order", "buy", "shop", "reserve"].includes(token)) && !["shop", "store", "booking", "bookings", "ordering", "orders"].includes(head[online + 1]) ? head.slice(online).join(" ") : undefined);
    if (words) needs.local = { on: false, words };
  }
  return needs;
}

/** The type's needs, changed by what the text says, then by the caller's flags. Payments, bookings and logins always take personal data. */
function resolveNeeds(type: SiteBusinessType, input: PlanSiteInput, text: TextSignals["needs"]): Set<SiteNeed> {
  const needs = new Set(SITE_NEEDS.filter((need) => input[need] ?? text[need]?.on ?? type.flags.includes(need)));
  if (input.collects_personal_data === undefined && (needs.has("sells_online") || needs.has("takes_bookings") || needs.has("has_accounts"))) {
    needs.add("collects_personal_data");
  }
  return needs;
}

/** The type's own pages, plus the ones asked for by a flag the caller turned on or by the business text. */
function planPages(type: SiteBusinessType, needs: Set<SiteNeed>, input: PlanSiteInput, signals: TextSignals, text: TextSignals["needs"]): SitePage[] {
  const pages = type.pages.filter((page) => !page.needs || needs.has(page.needs));
  for (const need of SITE_NEEDS) {
    const asked = input[need] ?? text[need]?.on;
    if (!asked || type.flags.includes(need) || type.pages.some((page) => page.needs === need)) continue;
    for (const extra of SITE_EXTRA_PAGES[need] ?? []) {
      // Donations, tickets and paid plans need a checkout, not a product page.
      if (need === "sells_online" && !input.sells_online && !signals.goods && signals.payment && extra.page_type === "ecommerce_pdp") continue;
      const covered = pages.some((page) => page.path === extra.path || (page.page_type === extra.page_type && extra.page_type === "ecommerce_pdp"));
      if (!covered) pages.push(extra);
    }
  }
  return pages;
}

/** Structured data for a page. Pages that should stay out of search get none. */
function schemaFor(page: SitePage, type: SiteBusinessType): string[] {
  if (page.page_type === "checkout" || page.page_type === "thank_you" || page.page_type === "dashboard") return [];
  if (page.path === "/") return [type.entity, "WebSite"];
  const byType: Partial<Record<SitePage["page_type"], string[]>> = {
    ecommerce_pdp: ["Product"],
    blog_post: ["Article"],
    about: [page.path === "/contact" || page.path === "/visit" ? "ContactPage" : "AboutPage"],
  };
  const own = page.schema ?? byType[page.page_type] ?? (page.path === "/services" ? ["Service"] : []);
  return page.path.split("/").length > 2 ? [...own, "BreadcrumbList"] : own;
}

/* ------------------------------- Setup items -------------------------------- */

function applies(item: SiteSetupItem, type: SiteBusinessType, needs: Set<SiteNeed>): boolean {
  const { types, needs: wanted } = item.applies;
  return (!types || types.includes(type.id)) && (!wanted || wanted.some((need) => needs.has(need)));
}

/** Working order: phase by phase, then catalogue order, except launch day which has its own. */
function inWorkingOrder(items: SiteSetupItem[]): SiteSetupItem[] {
  return SITE_PHASES.flatMap((phase) => {
    const found = items.filter((item) => item.phase === phase);
    return phase === "launch_day" ? found.sort((a, b) => SITE_LAUNCH_DAY_ORDER.indexOf(a.id) - SITE_LAUNCH_DAY_ORDER.indexOf(b.id)) : found;
  });
}

/** Split already_have into the item ids and areas it names, and the entries that name neither. */
function readAlreadyHave(entries: string[]) {
  const plain = (text: string) =>
    tokenize(text)
      .filter((token) => token !== "|")
      .join(" ");
  const ids = new Set<string>();
  const areas = new Set<string>();
  const unmatched: string[] = [];
  for (const entry of entries) {
    const area = SITE_SETUP_AREAS.find(({ id, label }) => plain(entry) === id || plain(entry) === plain(label));
    if (area) areas.add(area.id);
    else if (SITE_SETUP_ITEMS.some((item) => item.id === entry.toLowerCase())) ids.add(entry.toLowerCase());
    else if (!unmatched.includes(entry)) unmatched.push(entry);
  }
  return { isDone: (item: SiteSetupItem) => ids.has(item.id) || areas.has(item.area), unmatched };
}

type SetupCard = PlanSiteOutput["setup"][number]["items"][number];

function cardFor(item: SiteSetupItem, stack: SiteStack, full: boolean): SetupCard {
  const { id, title, why, check, who, phase, effort, tool } = item;
  return { id, title, why, check, who, phase, effort, ...(tool ? { tool } : {}), ...(full ? { how: item.how_on?.[stack] ?? item.how } : {}) };
}

function groupByArea(items: SiteSetupItem[], card: (item: SiteSetupItem) => SetupCard): PlanSiteOutput["setup"] {
  return SITE_SETUP_AREAS.flatMap(({ id, label }) => {
    const found = items.filter((item) => item.area === id);
    return found.length > 0 ? [{ area: label, items: found.map(card) }] : [];
  });
}

/* ------------------------------ Guidance text ------------------------------- */

const THEN: Record<SitePhase, string> = {
  before_build: "Build once the owner approves the page list and the look.",
  build: "Run each check on the preview, with its address in place of DOMAIN, and fix what fails.",
  before_launch: "Check on the preview. Launch only on the owner's written go.",
  launch_day: "Check on the live domain. If the primary action fails, roll back.",
  after_launch: "Spread these over the first month, then agree who keeps the site current.",
};

/** Caller text on its way back out: no quotes, backslashes, control characters or half emoji, so escaping cannot grow the reply. */
function plainEcho(text: string): string {
  return text.replace(/["\\\p{Cc}\p{Cs}\u2028-\u202e\u2066-\u2069]/gu, " ").replace(/ +/g, " ").trim();
}

/** How to call each tool, with the arguments that carry this plan into it. */
const CALLS: Record<SiteTool, string> = {
  design_logo: "design_logo with brand, unless the owner has a logo",
  pick_colors: "pick_colors with mood, and the logo colour as base_color",
  pick_fonts: "pick_fonts with vibe",
  design_page: "design_page per page: page_type from design_with, a vibe, and the business and purpose as brief, 300 characters at most",
  optimize_copy: "optimize_copy with product, per headline",
  choose_images: "choose_images with niche and section, per empty slot",
  make_seo_files: "make_seo_files with site, pages, business and ai_crawlers",
  audit_seo: "audit_seo with url or html, one page of each type",
  audit_page: "audit_page with url or html, one page of each type",
  verify_fix: "verify_fix with each page before and after its fixes",
  make_creatives: "make_creatives with product and formats",
  plan_post: "plan_post with topic, once per article",
  grade_post: "grade_post with draft, once per article",
};

function toolCalls(items: SiteSetupItem[]): PlanSiteOutput["tools"] {
  const used = SITE_TOOLS.flatMap((tool) => {
    const first = items.findIndex((item) => item.tool === tool);
    return first < 0 ? [] : [{ tool, first }];
  });
  return used.sort((a, b) => a.first - b.first).map(({ tool, first }) => ({ when: `${items[first].phase}: ${items[first].id}`, call: CALLS[tool] }));
}

const HOSTED_BUILDER = "The platform runs hosting, deploys and the certificate. Run every check anyway, and note any that needs a repository, server or header it does not expose.";

const STACK_NOTES: Record<SiteStack, string[]> = {
  nextjs: [
    "Use the metadata export for titles, canonical links and share tags, and app/robots.ts and app/sitemap.ts for the crawler files.",
    "Use next/image for photos and next/font for fonts.",
    "Read the guide in node_modules/next/dist/docs before using an API: names change between major versions.",
  ],
  astro: [
    "Pages ship as HTML with little script: add a client directive only to the parts that need it.",
    "Use the official sitemap integration and set site in astro.config, or its addresses cannot be built.",
    "Forms, bookings and payments need a server route with an adapter, or an outside service.",
  ],
  static: [
    "Forms, bookings and payments need an outside service or a serverless function: a static host cannot receive a post.",
    "Set redirects, headers and the 404 page in the host's own config file.",
    "Write robots.txt and sitemap.xml with make_seo_files and place them at the root.",
  ],
  wordpress: [
    "Update core, the theme and every plugin before launch, and delete the ones not in use.",
    "WordPress makes its own sitemap at /wp-sitemap.xml. If an SEO plugin makes one too, submit only the plugin's.",
    "Settings, Reading has a box that discourages search engines: untick it on launch day.",
    "Back up both the database and the uploads folder: the code alone does not restore the site.",
  ],
  shopify: [
    "Checkout, card handling and the sitemap come with it: configure and test them, do not build them.",
    "Remove the store password on launch day, or visitors see only the password page.",
    "Addresses follow fixed patterns such as /products/: use those instead of the paths in pages.",
    HOSTED_BUILDER,
  ],
  webflow: [
    "Turn on the automatic sitemap in the SEO settings, and turn off indexing of the webflow.io staging address.",
    "Use a CMS collection for any page path with brackets, such as projects or articles.",
    HOSTED_BUILDER,
  ],
  framer: [
    "Set the title, description and share image in each page's settings.",
    "Use a CMS collection for any page path with brackets, such as projects or articles.",
    HOSTED_BUILDER,
  ],
  wix: [
    "Use the platform's own apps for bookings, payments and forms, then run the checks in this plan on them.",
    "Set titles, descriptions and redirects in the SEO settings. The platform makes the sitemap.",
    HOSTED_BUILDER,
  ],
  squarespace: [
    "The platform writes robots.txt and the sitemap. Set the AI crawler choice in its crawler settings, not in a file.",
    "Use its own commerce, scheduling and form blocks, then run the checks in this plan on them.",
    HOSTED_BUILDER,
  ],
  unknown: [
    "Pick the stack before the build. A site builder suits an owner who will edit alone; code suits custom features or a developer on hand.",
    "Call plan_site again with stack once it is chosen, to get the notes for it.",
  ],
};

/** What to do with this reply, most urgent first. Owner requests go out phase by phase: a request about a draft makes no sense before there is one. */
function nextStep(items: SiteSetupItem[], detailed: number, input: PlanSiteInput, unmatched: number, choice: TypeChoice): string {
  const confirm =
    choice.certainty === "guess"
      ? `The type (${choice.type.id}) is a guess: confirm it with the person before you build, and call plan_site again with type if it is wrong.`
      : choice.certainty === "none"
        ? "No business type fits the text: call plan_site again with type if one does. Pass local, takes_bookings or sells_online if they apply."
        : "";
  const badEntries = unmatched > 0 ? "The entries under unmatched name no item: pass an id from order or an area name." : "";
  if (items.length === 0) return ["Every item that applies is marked done. Run the checks you have not run yet, then build each page with design_page.", confirm, badEntries].filter(Boolean).join(" ");
  const asks = items.filter((item) => item.who !== "agent");
  const asksNow = asks.filter((item) => item.phase === "before_build").length;
  const later = asks.length > asksNow ? "Send each later one when its phase starts." : "";
  const rest = items.length - detailed;
  return [
    confirm,
    asksNow > 0 ? `Send the first ${asksNow} owner_actions to the person now, in one message, and keep them under waiting_on_user.` : "",
    later,
    (input.stack ?? "unknown") === "unknown" ? "Agree the stack with them." : "",
    "Then build each page with design_page and work through order, running each check.",
    rest > 0 ? `${rest} items are listed by id only: at the start of each phase, call plan_site with detail full and that phase for their checks and steps.` : "",
    badEntries,
    input.eu_visitors === undefined ? "If the site serves the EU or the UK, pass eu_visitors true to add the consent items." : "",
    input.detail === "full" ? "This is the whole plan in full, which is a long reply: pass phase next time to get one phase at a time." : "",
    "This is not legal advice: a lawyer checks the legal drafts.",
  ]
    .filter(Boolean)
    .join(" ");
}

/** What to do with the cards of one phase. The plan as a whole was in the summary, so this says only what this phase needs. */
function nextInPhase(phase: SitePhase, items: SiteSetupItem[], rest: SiteSetupItem[], input: PlanSiteInput, unmatched: number, startedOver: boolean): string {
  const asks = items.filter((item) => item.who !== "agent").length;
  return [
    items.length === 0 ? `Nothing is left to do in ${phase}: move on to the next phase.` : "",
    startedOver ? "from names no open item of this phase, so the cards start at the first one." : "",
    asks > 0 ? `Send the owner_actions here to the person now, in one message, and keep them under waiting_on_user.` : "",
    items.length > 0 ? "Work through order and run each check." : "",
    rest.length > 0 ? `${rest.length} cards of this phase did not fit: call plan_site again with the same input and from ${rest[0].id} for the next ones.` : "",
    unmatched > 0 ? "The entries under unmatched name no item: pass an id from order or an area name." : "",
    input.eu_visitors === undefined ? "If the site serves the EU or the UK, pass eu_visitors true to add the consent items." : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/* ----------------------------------- Run ------------------------------------ */

export function planSite(input: PlanSiteInput): PlanSiteOutput {
  const full = input.detail === "full";
  const stack = input.stack ?? "unknown";
  const tokens = tokenize(input.business);
  const signals = readSignals(tokens);
  const choice: TypeChoice = input.type ? { type: typeById(input.type), matched_on: "the type argument", certainty: "given" } : detectType(tokens, signals);
  const { type, matched_on, certainty } = choice;
  const read = needsFromText(type, signals, tokens);
  const text = type.id === FALLBACK_TYPE ? { ...needsWithoutType(signals, tokens, input.business), ...Object.fromEntries(Object.entries(read).filter(([, need]) => need)) } : read;
  const needs = resolveNeeds(type, input, text);
  const fromText = SITE_NEEDS.flatMap((need) => {
    const said = text[need];
    return said && input[need] === undefined && said.on !== type.flags.includes(need) ? [`${need} ${said.on ? "on" : "off"}, from "${said.words}"`] : [];
  });
  const { isDone, unmatched } = readAlreadyHave(input.already_have ?? []);
  const fitting = inWorkingOrder(SITE_SETUP_ITEMS.filter((item) => applies(item, type, needs)));
  const items = fitting.filter((item) => !isDone(item));
  const pages = planPages(type, needs, input, signals, text);
  const inPhase = (phase: SitePhase) => items.filter((item) => item.phase === phase);

  const build = (carded: SiteSetupItem[]): PlanSiteOutput => ({
    type: { id: type.id, label: type.label, matched_on, certainty },
    needs: SITE_NEEDS.filter((need) => needs.has(need)),
    ...(fromText.length > 0 ? { needs_from_text: fromText } : {}),
    primary_action: plainEcho(input.goal ?? "") || type.primary_action,
    pages: pages.map((page) => ({
      path: page.path,
      page_type: page.page_type,
      title: page.title,
      purpose: page.purpose,
      must_have: page.must_have,
      design_with: { tool: "design_page", page_type: page.page_type },
      schema: schemaFor(page, type),
    })),
    setup: groupByArea(carded, (item) => cardFor(item, stack, full)),
    done: fitting.filter(isDone).map((item) => item.id),
    ...(unmatched.length > 0 ? { unmatched: unmatched.slice(0, 3).map((entry) => [...plainEcho(entry)].slice(0, 30).join("")) } : {}),
    owner_actions: ownerActions(items),
    order: SITE_PHASES.flatMap((phase) => {
      const ids = inPhase(phase).map((item) => item.id);
      return ids.length > 0 ? [{ phase, do: ids, then: THEN[phase] }] : [];
    }),
    tools: toolCalls(items),
    listings: type.listings,
    counts: {
      pages: pages.length,
      items: items.length,
      detailed: carded.length,
      agent_items: items.filter((item) => item.who === "agent").length,
      owner_items: items.filter((item) => item.who !== "agent").length,
      by_phase: {
        before_build: inPhase("before_build").length,
        build: inPhase("build").length,
        before_launch: inPhase("before_launch").length,
        launch_day: inPhase("launch_day").length,
        after_launch: inPhase("after_launch").length,
      },
    },
    stack_notes: STACK_NOTES[stack],
    next: nextStep(items, carded.length, input, unmatched.length, choice),
  });

  const wanted = input.phase ? inPhase(input.phase) : items;
  if (full && input.phase) return phaseReply(input.phase, wanted, fitting.filter((item) => item.phase === input.phase && isDone(item)), build, input, unmatched.length);
  if (full) return build(wanted);

  // Owner items already carry their request and reason in owner_actions, so the agent's core items get a card first.
  const ranked = [...wanted].sort((a, b) => rank(a) - rank(b));
  let carded: SiteSetupItem[] = [];
  for (const item of ranked) {
    const more = [...carded, item];
    if (JSON.stringify(build(more)).length > SUMMARY_LIMIT) break;
    carded = more;
  }
  return build(carded);
}

/**
 * One phase in full. The cards and their steps are what was asked for, so what
 * the summary already gave (the pages, the other phases) stays out, and cards
 * that still do not fit wait for the next call. left_out names every omission.
 */
function phaseReply(phase: SitePhase, open: SiteSetupItem[], done: SiteSetupItem[], build: (carded: SiteSetupItem[]) => PlanSiteOutput, input: PlanSiteInput, unmatched: number): PlanSiteOutput {
  const from = input.from?.toLowerCase();
  const found = from === undefined ? 0 : open.findIndex((item) => item.id === from);
  const start = Math.max(found, 0);
  const reply = (end: number): PlanSiteOutput => {
    const carded = open.slice(start, end);
    const rest = open.slice(end);
    const whole = build(carded);
    return {
      ...whole,
      pages: [],
      done: done.map((item) => item.id),
      owner_actions: ownerActions(open),
      order: whole.order.filter((step) => step.phase === phase),
      tools: toolCalls(open),
      left_out: [
        `pages: ${whole.counts.pages} planned. Call plan_site without detail for each one and what it must contain.`,
        `done, owner_actions, order and tools of the other phases: ${whole.counts.items - open.length} open items. The summary lists them all.`,
        ...(start > 0 ? [`${start} earlier cards of this phase, because from is ${open[start].id}.`] : []),
        ...(rest.length > 0 ? [`${rest.length} later cards of this phase, starting at ${rest[0].id}. Pass that id as from to get them.`] : []),
      ],
      next: nextInPhase(phase, open, rest, input, unmatched, found < 0),
    };
  };
  let end = start;
  while (end < open.length && Buffer.byteLength(JSON.stringify(reply(end + 1))) <= PHASE_LIMIT_BYTES) end += 1;
  return reply(end);
}

function ownerActions(items: SiteSetupItem[]): PlanSiteOutput["owner_actions"] {
  return items.flatMap((item) => (item.who === "agent" ? [] : [{ id: item.id, what: item.ask, why: item.why }]));
}

function rank(item: SiteSetupItem): number {
  if (item.core) return 0;
  return item.who === "agent" ? 1 : 2;
}
