import type { DesignDirectionId, FontVoice } from "./design-directions";
import type { Archetype, ActionGoal } from "./design-subjects";

/**
 * What makes one restaurant not the next one.
 *
 * A subject says "a restaurant"; a modifier says "Thai" or "late at night". Each
 * one found in the brief changes the vocabulary, the photograph, the palette
 * moods, the type voices and the order of the art directions, so two places of
 * the same kind do not get the same four designs. No cuisine is dressed as a
 * costume: these set mood and form, never flags or motifs.
 */
export interface ModifierSeed {
  id: string;
  label: string;
  keys: string[];
  /** Where it applies. Omitted: any page about a place, a trade or a shop. */
  archetypes?: Archetype[];
  world: string[];
  scene?: string;
  shot?: string;
  directions?: DesignDirectionId[];
  families?: string[];
  voices?: FontVoice[];
  actions?: Partial<Record<ActionGoal, string>>;
}

const FOOD: Archetype[] = ["venue"];
const m = (id: string, label: string, keys: string[], world: string[], rest: Omit<ModifierSeed, "id" | "label" | "keys" | "world"> = {}): ModifierSeed => ({ id, label, keys, world, ...rest });

export const MODIFIERS: ModifierSeed[] = [
  m("italian", "Italian", ["italian", "trattoria", "osteria", "pizzeria", "pizza", "neapolitan", "pasta"], ["antipasti", "wood oven", "dough", "by the carafe"], { archetypes: FOOD, scene: "the oven mouth with a dish coming out of it, flour on the peel", shot: "trattoria wood oven pizza peel", directions: ["heritage", "atelier", "poster", "editorial"], families: ["convivial", "family", "classic"], voices: ["oldstyle", "slab"] }),
  m("japanese", "Japanese", ["japanese", "sushi", "omakase", "izakaya", "ramen", "udon", "tonkatsu"], ["counter", "nigiri", "today's fish", "seating"], { archetypes: FOOD, scene: "the counter from a stool: the cook's hands, one piece being set down", shot: "sushi counter chef hands", directions: ["gallery", "editorial", "cinematic", "poster"], families: ["minimal", "neutral", "refined"], voices: ["grotesk", "didone"], actions: { signup: "Book a seat", purchase: "Book a seat" } }),
  m("thai", "Thai", ["thai", "vietnamese", "pho", "malaysian", "indonesian", "laksa", "filipino"], ["wok", "herbs", "heat, one to five", "sharing"], { archetypes: FOOD, scene: "a wok over flame, or a table of small dishes seen from one seat", shot: "thai food sharing table herbs", directions: ["poster", "signage", "atelier", "organic"], families: ["bright", "energetic", "fresh"], voices: ["condensed", "display", "humanist"] }),
  m("steak", "steakhouse", ["steakhouse", "steak", "grill", "barbecue", "bbq", "smokehouse", "chophouse"], ["cut", "aged", "by weight", "over coals"], { archetypes: FOOD, scene: "a cut over coals, seen close, smoke and salt", shot: "steak grill coals close", directions: ["cinematic", "signage", "heritage", "poster"], families: ["dramatic", "bold", "premium"], voices: ["didone", "slab", "condensed"] }),
  m("indian", "South Asian", ["indian", "pakistani", "bangladeshi", "curry", "tandoori", "sri lankan", "dosa"], ["tandoor", "thali", "spice level", "bread"], { archetypes: FOOD, scene: "bread coming off the tandoor wall, or a thali set down", shot: "indian thali tandoor bread", directions: ["atelier", "poster", "editorial", "signage"], families: ["bright", "warm", "bold"], voices: ["soft-serif", "display", "slab"] }),
  m("mexican", "Mexican", ["mexican", "taqueria", "tacos", "burrito", "mezcal"], ["masa", "salsa", "by the taco", "agave"], { archetypes: FOOD, scene: "tortillas on the plancha and a hand reaching for one", shot: "tacos plancha hands", directions: ["poster", "playroom", "signage", "atelier"], families: ["bright", "loud", "playful"], voices: ["condensed", "display", "slab"] }),
  m("chinese", "Chinese", ["chinese", "dim sum", "dumplings", "cantonese", "sichuan", "szechuan", "hot pot", "korean", "bibimbap", "taiwanese"], ["steamer", "to share", "hand-pulled", "table for eight"], { archetypes: FOOD, scene: "steamers stacked and opened at a full table", shot: "dim sum steamers table", directions: ["signage", "poster", "editorial", "cinematic"], families: ["bold", "confident", "energetic"], voices: ["grotesk", "condensed", "slab"] }),
  m("french", "French", ["french", "bistro", "brasserie", "creperie", "parisian"], ["plat du jour", "carafe", "set lunch", "zinc"], { archetypes: FOOD, scene: "a zinc bar or a set table at lunch, paper cloth, real wear", shot: "bistro table lunch window", directions: ["editorial", "heritage", "atelier", "cinematic"], families: ["classic", "elegant", "traditional"], voices: ["didone", "oldstyle"] }),
  m("seafood", "seafood", ["seafood", "fish restaurant", "oyster", "oysters", "fish and chips", "chippy", "crab"], ["today's catch", "boat", "shucked", "lemon"], { archetypes: FOOD, scene: "the day's fish on ice, or shells and lemon on a paper cloth", shot: "oysters ice lemon table", directions: ["organic", "signage", "editorial", "poster"], families: ["fresh", "natural", "travel"], voices: ["slab", "grotesk", "soft-serif"] }),
  m("mediterranean", "Mediterranean", ["greek", "turkish", "lebanese", "mezze", "meze", "middle eastern", "persian", "mediterranean", "tapas", "spanish", "moroccan", "portuguese"], ["to share", "charcoal", "flatbread", "small plates"], { archetypes: FOOD, scene: "small plates filling a table, hands across it", shot: "mezze table sharing plates", directions: ["atelier", "signage", "organic", "poster"], families: ["warm", "bright", "natural"], voices: ["humanist", "slab", "soft-serif"] }),
  m("plants", "plant-based", ["vegan", "vegetarian", "plant-based", "plant based", "salad bar", "juice bar", "smoothie"], ["season", "grower", "raw", "pickled"], { archetypes: FOOD, scene: "vegetables mid-preparation on the real board", shot: "vegetables kitchen preparation board", directions: ["organic", "poster", "atelier", "playroom"], families: ["natural", "fresh", "friendly"], voices: ["humanist", "rounded", "soft-serif"] }),
  m("late", "late at night", ["late-night", "late night", "after hours", "open late", "midnight", "all night"], ["last orders", "after ten", "kitchen till late"], { archetypes: ["venue", "event"], scene: "the place at eleven at night, lit from inside, seen from the street", directions: ["cinematic", "poster", "kinetic"], families: ["dramatic", "bold", "premium"], voices: ["condensed", "display"] }),
  m("counter", "counter service", ["counter", "standing bar", "no bookings", "walk-in only", "walk-ins only", "hole in the wall"], ["stool", "queue", "no bookings", "order at the counter"], { archetypes: FOOD, directions: ["signage", "poster"], families: ["bold", "practical"], actions: { signup: "See the menu", purchase: "See the menu", visit: "Find the counter" } }),
  m("fine", "fine dining", ["fine dining", "tasting menu", "michelin", "chef's table", "private dining"], ["courses", "pairing", "one sitting", "larder"], { archetypes: FOOD, scene: "one plate in the room's own low light, set down and not styled", directions: ["cinematic", "gallery", "editorial"], families: ["premium", "elegant", "luxury"], voices: ["didone", "oldstyle"] }),
  m("family", "family-run", ["family-run", "family run", "family owned", "family-owned", "third generation", "second generation", "and sons", "& sons", "and daughters", "& daughters"], ["our family", "since", "by name"], { directions: ["heritage"], families: ["family", "warm", "established"], voices: ["oldstyle", "slab"] }),
  m("emergency", "urgent call-outs", ["emergency", "24 hour", "24-hour", "24/7", "out of hours", "call-out", "same day", "same-day"], ["tonight", "on call", "on the way"], { archetypes: ["trade", "clinic"], directions: ["signage", "poster"], families: ["bold", "direct"], voices: ["condensed", "grotesk"], actions: { signup: "Call now", contact: "Call now", demo: "Call now" } }),
  m("mobile", "a service that comes to you", ["mobile", "comes to you", "comes to your home", "at your door", "home visits", "in your home"], ["at your door", "your street", "the van"], { archetypes: ["trade", "salon", "clinic"] }),
  m("coast", "a place by the sea", ["island", "coast", "coastal", "seaside", "harbour", "harbor", "lighthouse", "beach", "tide", "tidal", "cliff", "fishing village"], ["tide", "harbour", "weather", "boat"], { families: ["travel", "natural", "fresh"], voices: ["slab", "soft-serif"] }),
  m("country", "a place in the country", ["farm", "farmhouse", "countryside", "village", "orchard", "woodland", "moor", "valley"], ["season", "lane", "field"], { families: ["natural", "earthy", "handcrafted"], voices: ["slab", "oldstyle"] }),
  m("luxury", "the top of the market", ["luxury", "high-end", "bespoke", "exclusive", "five star"], ["by appointment", "made to measure"], { directions: ["cinematic", "gallery"], families: ["premium", "elegant", "luxury"], voices: ["didone", "oldstyle"] }),
  m("children", "for children", ["for kids", "for children", "kids", "children's", "toddlers", "babies"], ["ages", "grown-ups", "play"], { archetypes: ["classes", "salon", "clinic", "place", "event"], directions: ["playroom"], families: ["playful", "bright", "friendly"], voices: ["rounded"] }),
];

/**
 * What everyday and place words in a vibe mean in the tables' own mood words.
 * "Weathered" is not a palette tag; "handcrafted" and "earthy" are.
 */
export const VIBE_MEANS: Record<string, string[]> = {
  island: ["natural", "travel"], coast: ["natural", "travel"], coastal: ["natural", "travel", "fresh"], sea: ["natural", "travel"], seaside: ["travel", "bright"],
  tide: ["natural", "calm"], tidal: ["natural", "calm"], harbour: ["natural", "travel"], harbor: ["natural", "travel"], lighthouse: ["natural", "travel"], nautical: ["travel", "classic"], salt: ["natural", "fresh"], salty: ["natural", "fresh"], windswept: ["natural", "dramatic"],
  weathered: ["handcrafted", "natural", "rustic"], worn: ["handcrafted", "retro"], rugged: ["natural", "industrial"], stone: ["natural", "neutral"], wood: ["handcrafted", "natural"], linen: ["soft", "natural"], paper: ["editorial", "quiet"],
  unfussy: ["simple", "plain", "honest"], unpretentious: ["simple", "honest"], down: [], humble: ["honest", "plain"], neighbourly: ["friendly", "local"], homely: ["cosy", "warm"], cozy: ["cosy", "warm"], cosy: ["warm", "soft"],
  sombre: ["sober", "quiet"], somber: ["sober", "quiet"], respectful: ["dignified", "quiet"], solemn: ["dignified", "quiet"], kind: ["gentle", "caring"], compassionate: ["gentle", "caring"], discreet: ["quiet", "understated"],
  cheeky: ["playful", "bold"], witty: ["playful", "confident"], happy: ["cheerful", "bright"], uplifting: ["bright", "optimistic"], welcoming: ["friendly", "warm"], inviting: ["friendly", "warm"],
  sleek: ["modern", "minimal"], slick: ["modern", "confident"], chic: ["elegant", "refined"], posh: ["premium", "elegant"], opulent: ["luxury", "premium"], timeless: ["classic", "elegant"], heritage: ["traditional", "classic"], nostalgic: ["retro", "warm"], vintage: ["retro", "classic"],
  smart: ["professional", "confident"], expert: ["professional", "trustworthy"], credible: ["trustworthy", "professional"], safe: ["trustworthy", "calm"], secure: ["trustworthy", "precise"], urgent: ["direct", "bold"], gritty: ["raw", "industrial"], fresh: ["clean", "bright"], green: ["natural"], organic: ["natural", "earthy"], sustainable: ["natural", "honest"],
};
