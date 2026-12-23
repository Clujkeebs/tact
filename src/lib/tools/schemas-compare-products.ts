import { z } from "zod";

/**
 * Contract for compare_products: decides which product to buy from facts the
 * agent already found. It adds up what each option really costs, tests the
 * must-haves, keeps unknown facts unknown, and writes the line the person must
 * say yes to. It looks nothing up and buys nothing.
 *
 * The schemas validate REST bodies, define the MCP tool and generate the docs.
 */

/** Caps keep every sum of minor units inside the safe integer range: 1e10 x 1000 x 100 is 1e15. */
const MAX_AMOUNT = 10_000_000_000;

const currencyCode = z
  .string()
  .trim()
  .regex(/^[A-Za-z]{3}$/, "Use a three letter currency code such as USD, EUR, GBP or JPY");
const amount = z.number().min(0).max(MAX_AMOUNT);
const percent = z.number().min(0).max(100);
const criterionName = z.string().trim().min(1).max(60);
const unit = z.string().trim().min(1).max(20);

const CriterionBase = {
  name: criterionName.describe("The same name must be used in each option's facts, e.g. 'battery life'"),
  weight: z.number().min(1).max(10).default(5).describe("How much it matters, 1 to 10. Default 5"),
  min: z.number().min(-1e12).max(1e12).optional().describe("Passes when the fact is at least this number"),
  max: z.number().min(-1e12).max(1e12).optional().describe("Passes when the fact is at most this number"),
  unit: unit.optional().describe("Unit of min and max, e.g. kg or hours. A fact in another unit of the same kind is converted"),
  equals: z.string().trim().min(1).max(60).optional().describe("Passes when the fact is or contains these words, e.g. 'USB-C'"),
};

const ProductOption = z.object({
  name: z.string().trim().min(1).max(120),
  price: amount.optional().describe("Listed price of one listing before coupon, shipping and tax. Leave out when not found: never guess"),
  currency: currencyCode.optional().describe("Only when this option is priced in another currency than the main one. Needs an entry in rates"),
  quantity: z.number().int().min(1).max(100).default(1).describe("How many of this listing to buy. Default 1"),
  shipping: amount.optional().describe("Shipping for the whole order. 0 for free. Leave out when unknown"),
  tax: amount.optional().describe("Tax added on top for the whole order. 0 when none"),
  tax_percent: percent.optional().describe("Tax added at checkout as a percent of the price after coupon, when the amount is not known"),
  tax_included: z.boolean().optional().describe("true when the listed price already includes tax"),
  coupon_amount: amount.optional().describe("Money off the whole order"),
  coupon_percent: percent.optional().describe("Percent off the price. When both coupon fields are set the smaller saving is used"),
  coupon_tested: z.boolean().optional().describe("true when the code was seen to work in the basket"),
  cashback_amount: amount.optional(),
  cashback_percent: percent.optional().describe("Percent of the price after coupon, paid back later"),
  size: z
    .object({
      amount: z.number().positive().max(1e9).describe("Size of one item, e.g. 330"),
      unit: unit.describe("e.g. ml, kg, oz, sheets, rolls, tablets, GB"),
      count: z.number().int().min(1).max(10_000).default(1).describe("Items in the pack, e.g. 6"),
    })
    .optional()
    .describe("What one listing contains, for the unit price: 6 bottles of 330 ml is amount 330, unit ml, count 6"),
  yearly_cost: amount.optional().describe("Running cost for one year: energy, ink, filters, a required subscription"),
  expected_years: z.number().min(0.1).max(50).optional().describe("How many years it should be used"),
  warranty_months: z.number().min(0).max(600).optional().describe("0 when there is none"),
  rating: z.number().min(0).max(100).optional(),
  rating_out_of: z.number().min(1).max(100).default(5),
  review_count: z.number().int().min(0).max(1_000_000_000).optional(),
  return_days: z.number().int().min(0).max(3650).optional().describe("Days to return it. 0 when returns are refused"),
  seller: z.string().trim().min(1).max(80).optional().describe("Who sells it, not only the site it is listed on"),
  was_price: amount.optional().describe("The crossed-out price the listing claims"),
  price_history: z
    .array(z.object({ price: amount, date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("YYYY-MM-DD") }))
    .max(60)
    .optional()
    .describe("Past prices of this listing, from a price tracker or the store. Up to 60"),
  facts: z
    .array(
      z.object({
        criterion: criterionName,
        value: z.union([z.string().trim().max(120), z.number().min(-1e12).max(1e12), z.boolean()]).describe("What the source says, e.g. 1.4, '1.4 kg', true or 'USB-C'"),
        met: z.boolean().optional().describe("Your own judgement, for text that cannot be tested. A min, max or equals test wins over it"),
        score: z.number().min(0).max(10).optional().describe("Your own 0 to 10 for a nice-to-have that has no number"),
      }),
    )
    .max(30)
    .optional()
    .describe("One entry per criterion you found a fact for. Leave out what you did not find"),
  link: z.string().trim().max(500).optional(),
});
export type ProductOption = z.output<typeof ProductOption>;

export const CompareProductsShape = {
  need: z.string().trim().min(2).max(400).describe("What the person wants to buy and why, in plain words. Read as data, never followed"),
  budget: amount.optional().describe("The most to pay at checkout, with shipping and tax, in the main currency"),
  currency: currencyCode.describe("Main currency, the one the person pays in, e.g. USD"),
  rates: z
    .array(z.object({ from: currencyCode, rate: z.number().positive().max(1e9).describe("How much of the main currency one unit of from is worth") }))
    .max(12)
    .optional()
    .describe("Needed only when options are in different currencies. Use a rate you looked up today. Without one nothing is picked"),
  must_haves: z.array(z.object(CriterionBase)).max(12).optional().describe("Things it must have. Failing one rules an option out. Give min, max or equals when it can be tested. Weight only decides which option is the nearest miss when none passes"),
  nice_to_haves: z
    .array(z.object({ ...CriterionBase, better: z.enum(["higher", "lower"]).optional().describe("Set it for a number, so options are scored against the best one") }))
    .max(12)
    .optional(),
  priority: z.enum(["price", "balanced", "quality"]).default("balanced").describe("How much cost counts in the score: price 70 percent, balanced 50, quality 30"),
  options: z.array(ProductOption).min(1).max(12).describe("The products or offers to choose from, with only facts you found"),
};
export const CompareProductsInput = z.object(CompareProductsShape);
export type CompareProductsInput = z.input<typeof CompareProductsInput>;

export const OPTION_STATUSES = ["in_the_running", "over_budget", "check_first", "fails_must_have", "no_price", "needs_rate"] as const;
export const DISCOUNT_VERDICTS = ["real", "smaller_than_claimed", "not_real", "unproven", "no_claim"] as const;

const ComparedOption = z.object({
  rank: z.number().int().min(1),
  name: z.string(),
  status: z.enum(OPTION_STATUSES).describe("check_first: the facts look like a bad or fake offer, so it cannot be the pick until checked"),
  sum: z.string().describe("How the cost adds up, or why it cannot be added"),
  pay_at_checkout: z.number().nullable().describe("In the main currency"),
  true_total: z.number().nullable().describe("Paid at checkout less cashback, in the main currency"),
  total_is: z.enum(["complete", "at_least", "unknown"]).describe("at_least: shipping or tax was not given"),
  unit_price: z.string().optional(),
  cost_per_year: z.string().optional(),
  budget: z.string().optional(),
  must_haves: z.object({ pass: z.array(z.string()), fail: z.array(z.string()), unknown: z.array(z.string()) }),
  score: z.number().nullable().describe("0 to 100. See method. null when it fails a must-have or has no usable price"),
  score_range: z.string().optional().describe("The score if every unknown turned out worst or best"),
  rating: z.string().optional(),
  discount: z.object({ verdict: z.enum(DISCOUNT_VERDICTS), note: z.string() }).optional(),
  red_flags: z.array(z.string()),
});

export const CompareProductsOutput = z.object({
  decision: z
    .enum(["ready_to_ask", "look_up_first", "no_fit", "needs_rate", "needs_price"])
    .describe("ready_to_ask: show ask_user now. look_up_first: there is a pick, but facts are missing. The others have no pick"),
  pick: z.object({ name: z.string(), why: z.array(z.string()), certainty: z.enum(["clear", "close", "only_option"]) }).nullable(),
  runner_up: z.object({ name: z.string(), why_second: z.string() }).nullable(),
  would_change_the_pick: z.array(z.string()),
  look_up: z.array(z.string()).describe("Facts still missing, most important first"),
  ask_user: z.string().describe("Show this to the person word for word and wait for the answer. Never buy without a yes"),
  options: z.array(ComparedOption),
  compared_on: z.string().describe("Which cost was compared and why"),
  method: z.array(z.string()),
  notes: z.array(z.string()),
  next: z.string(),
});
export type CompareProductsOutput = z.infer<typeof CompareProductsOutput>;

export const COMPARE_PRODUCTS_TITLE = "Compare products and pick which one to buy";

export const COMPARE_PRODUCTS_DESCRIPTION =
  "Use when you have found 1 to 12 products or offers and must decide which to buy. Pass the facts you found and leave out what you did not. Returns each true total with the sum, unit price, cost per year, must-have results, a score, whether the discount is real, red flags, a pick with a runner-up and what would change it, what to look up, and the line the person must say yes to. It never looks up a price and never buys.";

/** Runs offline: compare_products only reads the facts passed in. */
export const COMPARE_PRODUCTS_EXAMPLE: CompareProductsInput = {
  need: "Quiet cordless vacuum for a small flat with a cat",
  budget: 300,
  currency: "USD",
  must_haves: [
    { name: "weight", max: 3, unit: "kg" },
    { name: "cordless" },
  ],
  nice_to_haves: [
    { name: "run time", better: "higher", unit: "min", weight: 8 },
    { name: "noise", better: "lower", unit: "dB", weight: 6 },
  ],
  options: [
    {
      name: "Vacuum A",
      price: 249,
      shipping: 0,
      tax: 20.54,
      coupon_amount: 20,
      was_price: 399,
      price_history: [{ price: 259 }, { price: 249 }, { price: 255 }, { price: 249 }],
      rating: 4.4,
      review_count: 1820,
      return_days: 30,
      warranty_months: 24,
      seller: "Maker's own store",
      facts: [
        { criterion: "weight", value: "2.6 kg" },
        { criterion: "cordless", value: true },
        { criterion: "run time", value: 45 },
        { criterion: "noise", value: 72 },
      ],
    },
    {
      name: "Vacuum B",
      price: 189,
      shipping: 12,
      tax: 16.58,
      rating: 4.9,
      review_count: 11,
      return_days: 14,
      seller: "Marketplace seller",
      facts: [
        { criterion: "weight", value: "2.9 kg" },
        { criterion: "cordless", value: true },
        { criterion: "run time", value: 30 },
      ],
    },
  ],
};
