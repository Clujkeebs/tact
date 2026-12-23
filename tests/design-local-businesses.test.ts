import { describe, expect, it } from "vitest";
import { readSubject } from "../src/lib/tools/design-subject";

/**
 * Ordinary briefs, the way people type them. Each must be read as the right kind
 * of business: a wrong kind gives a dog groomer a shop page and an undertaker a
 * mint-green sign-up button.
 */
const KINDS: Record<string, string[]> = {
  trade: [
    "A mobile bike repair service in a mid-sized city",
    "A mobile bike mechanic who comes to your home",
    "A bicycle repair shop in Leeds",
    "A plumber in Bristol",
    "An emergency locksmith",
    "An electrician covering three villages",
    "A chimney sweep",
    "A mobile knife sharpening round",
    "A stairlift installer",
    "A taxi firm in Hull",
    "A bagpiper for hire",
    "A stonemason who carves headstones",
    "A violin repair workshop",
    "A piano tuner in Fife",
    "A shoe repair shop",
    "A watch repairer in York",
    "A tailor and alterations shop",
    "A dry cleaner on the high street",
    "A window cleaner in Hove",
    "A roofing company in Cork",
    "A landscape gardener",
    "A tree surgeon in Devon",
    "A family-run garage for older cars",
    "A removals firm in Glasgow",
    "A man and van in Croydon",
    "A pest control service",
    "A painter and decorator",
    "A loft conversion builder",
    "A furniture restoration workshop",
    "An upholsterer in Norwich",
    "A blacksmith in Shropshire",
    "A house cleaning service",
    "A computer repair man in Exeter",
    "A phone repair shop",
    "A solar panel installer in Kent",
    "A thatcher in Dorset",
    "A wedding DJ",
    "A magician for children's parties",
    "A gutter cleaning business",
    "A saddler in Newmarket",
  ],
  professional: [
    "A funeral director in a market town",
    "Independent undertakers since 1920",
    "A crematorium",
    "A pet crematorium",
    "A probate solicitor",
    "An accountant for freelancers",
    "An estate agent in Bath",
    "A mortgage broker",
    "A translator in Geneva",
  ],
  venue: [
    "A neighbourhood Italian restaurant taking bookings",
    "A family-run Thai restaurant",
    "A sushi counter with twelve seats",
    "A steakhouse in Leeds",
    "A family-run bakery",
    "A coffee shop by the station",
    "A cocktail bar",
    "A fish and chip shop",
    "A taco truck",
    "A brewery with a taproom",
  ],
  shop: [
    "A neighbourhood hardware shop",
    "An online shop for wooden toys",
    "A florist in Margate",
    "A butcher in Whitby",
    "A beekeeper selling honey",
    "A beekeeping supply cooperative",
    "An independent bookshop",
    "A bike shop",
    "A taxidermist",
    "An antiques dealer",
    "A cheese shop",
    "A tool hire company",
    "A wellness brand selling bath salts",
    "A supplements brand",
    "A record shop",
    "A wool shop",
  ],
  salon: [
    "A mobile dog grooming van",
    "A dog walker in Hackney",
    "A cattery in the country",
    "A barber in Dublin",
    "A nail salon",
    "A hairdresser",
    "A tattoo studio",
  ],
  clinic: [
    "A dentist for nervous patients",
    "A vet for farm animals",
    "A physiotherapist",
    "A tattoo removal clinic",
    "A maternity nurse agency",
    "An optician",
    "A care home by the sea",
    "A counsellor in Sheffield",
  ],
  classes: [
    "A neighbourhood yoga studio with drop-in classes",
    "A boxing gym",
    "A dance school for adults",
    "A pottery studio with weekly classes",
    "A surf school in Newquay",
    "A riding school",
    "A swimming school for babies",
  ],
  education: ["A driving school", "A village nursery", "A maths tutor", "A language school in Porto"],
  group: [
    "A community choir",
    "A bell ringing guild",
    "A brass band looking for players",
    "A book club at a pub",
    "A running club",
    "An allotment society",
    "A Sunday league football team",
    "A scout group",
    "A parish church",
    "A knitting circle",
  ],
  place: ["A driving range", "A launderette", "A lighthouse museum on an island", "A soft play centre", "A coworking space", "A bowling alley"],
  stay: ["A bed and breakfast in the Lakes", "A campsite", "A holiday cottage in Wales"],
  portfolio: ["An architect in Lisbon", "A wedding photographer", "A freelance illustrator"],
  editorial: [
    "A newsletter about personal finance for nurses",
    "A newsletter for dentists",
    "A magazine about restaurants",
    "A newsletter about gardening",
    "A podcast about running",
    "A blog about coffee",
  ],
  cause: ["An animal shelter", "A food bank", "A community garden"],
  consumer_app: ["A self-custody crypto wallet app", "A fintech app", "A booking app for hairdressers", "A meditation app"],
};

describe("reading ordinary briefs", () => {
  const cases = Object.entries(KINDS).flatMap(([kind, briefs]) => briefs.map((brief) => [brief, kind] as const));

  it("covers more than a hundred everyday businesses", () => {
    expect(cases.length).toBeGreaterThan(100);
  });

  it("reads each as the right kind of business", () => {
    const wrong = cases
      .map(([brief, kind]) => ({ brief, kind, got: readSubject({ brief }) }))
      .filter(({ kind, got }) => got.archetype !== kind)
      .map(({ brief, kind, got }) => `${brief}: ${got.archetype} (${got.id}), expected ${kind}`);
    expect(wrong).toEqual([]);
  });
});
