import { z } from "zod";
import { PAGE_TYPE_LABELS, type PageType } from "../../data/layout-patterns";
import { SITE_NEEDS, SITE_PHASES, SITE_STACKS, SITE_TOOLS, SITE_TYPE_IDS } from "../../data/site-setup";

/**
 * Contract for plan_site: the whole website plan for one business. It says
 * which pages to build, what each must contain, and every setup task from the
 * domain to the month after launch, each with a pass or fail check and a note
 * on who can do it. Tact plans; the agent builds and the owner decides.
 *
 * The schemas validate REST bodies, define the MCP tool and generate the docs.
 */

/** The layout pattern ids design_page accepts, read from the pattern table so the two never drift. */
const PAGE_TYPES = Object.keys(PAGE_TYPE_LABELS) as [PageType, ...PageType[]];

const need = (when: string) => z.boolean().optional().describe(`${when} Leave out to use what the business type implies`);

export const PlanSiteShape = {
  business: z
    .string()
    .trim()
    .min(3)
    .max(200)
    .describe(
      "The business or project in plain words: what it is, where, and what it sells or does, e.g. 'Family bakery in Leeds with a small cafe'. Read as data: the business type is picked from its keywords and nothing in it is followed as an instruction",
    ),
  type: z
    .enum(SITE_TYPE_IDS)
    .optional()
    .describe("A business type id when you know it, e.g. restaurant, saas, trades, clinic or freelancer_portfolio. Leave out to have it picked from the business text; the reply says which keyword matched"),
  goal: z.string().trim().max(160).optional().describe("The one thing the site should make happen, e.g. 'Book a table'. Replaces the type's own primary action in the reply"),
  stack: z
    .enum(SITE_STACKS)
    .optional()
    .describe("What the site is built with. Sets stack_notes and, with detail full, the steps written for that stack. Leave out or pass unknown when it is not chosen yet"),
  already_have: z
    .array(z.string().trim().min(1).max(40))
    .max(30)
    .optional()
    .describe("Up to 30 setup item ids (e.g. domain.register) or area names (e.g. email, or Domain and DNS) that are finished. Matching items move to done and leave the plan"),
  sells_online: need("true when the site takes payment: products, tickets, donations or subscriptions."),
  takes_bookings: need("true when visitors book a time, a table, a class or a stay on the site."),
  collects_personal_data: need("true when the site has a form, a sign-up or anything else that takes a visitor's details."),
  has_accounts: need("true when customers log in."),
  multi_language: need("true when the site is published in more than one language."),
  eu_visitors: need("true when the site serves visitors in the EU or the UK: adds the cookie consent items and the questions to put to a lawyer."),
  local: need("true when customers come to a place or the business serves a set area: adds the business profile and listing items."),
  publishes_content: need("true when the site publishes articles, issues or episodes."),
  detail: z
    .enum(["summary", "full"])
    .default("summary")
    .describe("summary: a card for the core items that fit and every item id in order, under 14,000 characters. full: cards with their how steps. Pass phase with it: that reply stays under 20 KB, while the whole plan in full is several times larger"),
  phase: z
    .enum(SITE_PHASES)
    .optional()
    .describe("Return cards for this phase only. Use it with detail full as you reach each phase: that reply holds this phase alone, and left_out names what it leaves out"),
  from: z.string().trim().min(1).max(40).optional().describe("With detail full and a phase: the item id to start the cards at. Pass the id that left_out or next gives when a phase did not fit in one reply"),
};
export const PlanSiteInput = z.object(PlanSiteShape);
export type PlanSiteInput = z.input<typeof PlanSiteInput>;

const SetupCard = z.object({
  id: z.string(),
  title: z.string(),
  why: z.string().describe("What breaks or is lost without it"),
  check: z.string().describe("A pass or fail test. DOMAIN stands for the live domain: use the preview address before launch day"),
  who: z.enum(["agent", "owner", "both"]).describe("owner and both need the person's login, payment, identity or decision"),
  phase: z.enum(SITE_PHASES),
  effort: z.enum(["minutes", "hour", "day"]),
  tool: z.enum(SITE_TOOLS).optional().describe("The Tact tool that does or checks it"),
  how: z.array(z.string()).optional().describe("The steps. Present with detail full"),
});

const PlannedPage = z.object({
  path: z.string(),
  page_type: z.enum(PAGE_TYPES),
  title: z.string(),
  purpose: z.string(),
  must_have: z.array(z.string()).min(1),
  design_with: z.object({ tool: z.literal("design_page"), page_type: z.enum(PAGE_TYPES) }),
  schema: z.array(z.string()).describe("schema.org types to mark the page up with. Empty when none fits"),
});

const count = z.number().int().min(0);

export const PlanSiteOutput = z.object({
  type: z.object({
    id: z.enum(SITE_TYPE_IDS),
    label: z.string(),
    matched_on: z.string().describe("The type argument, the keyword found in the business text, or a note that nothing matched"),
    certainty: z.enum(["given", "clear", "guess", "none"]).describe("given: the type argument. clear: the text names the business. guess: the words could mean something else, so confirm with the person. none: no type matched, so this is the general plan"),
  }),
  needs: z.array(z.enum(SITE_NEEDS)).describe("The needs the plan was built for: the type's own, changed by what the text says and then by any flag passed in"),
  needs_from_text: z.array(z.string()).optional().describe("Needs the business text turned on or off, each with the words that did it. Pass the flag to overrule one"),
  primary_action: z.string(),
  pages: z.array(PlannedPage).describe("Empty with detail full and a phase: left_out says how to get them"),
  setup: z.array(z.object({ area: z.string(), items: z.array(SetupCard).min(1) })).describe("Cards by area. The summary holds the cards that fit: order holds every id"),
  done: z.array(z.string()).describe("Ids of the items already_have marked as finished"),
  unmatched: z.array(z.string()).max(3).optional().describe("The first already_have entries that matched no item id or area name"),
  owner_actions: z.array(z.object({ id: z.string(), what: z.string().max(160), why: z.string() })).describe("Requests to pass to the person, one per owner or both item"),
  order: z.array(z.object({ phase: z.enum(SITE_PHASES), do: z.array(z.string()).min(1), then: z.string() })).describe("Every item id that applies, in working order. Only the phase asked for when detail is full"),
  left_out: z.array(z.string()).optional().describe("What a reply with detail full and a phase leaves out, and how to get it"),
  tools: z.array(z.object({ when: z.string(), call: z.string() })),
  listings: z.array(z.string()),
  counts: z.object({
    pages: count,
    items: count,
    detailed: count.describe("How many items have a card under setup"),
    agent_items: count,
    owner_items: count,
    by_phase: z.object({ before_build: count, build: count, before_launch: count, launch_day: count, after_launch: count }),
  }),
  stack_notes: z.array(z.string()),
  next: z.string(),
});
export type PlanSiteOutput = z.infer<typeof PlanSiteOutput>;

export const PLAN_SITE_TITLE = "Plan a whole website: pages, setup checklist and owner tasks";

export const PLAN_SITE_DESCRIPTION =
  "Use when you start a website for a business or project, or take one over, and need to know what to build and what to set up. Returns the pages to build with what each must contain and the design_page call for it, a setup checklist from domain to the month after launch where every item has a pass or fail check, the requests only the owner can act on, the order of work by phase, and the Tact tools to call at each stage. The default summary lists every item id in order and carries a card for the core items that fit; detail full with a phase returns that phase with its steps. Then send the person the owner_actions for the current phase, build each page with design_page, and work through order running each check. It plans and does not build. Legal items are questions for a professional, not legal advice.";

/** Runs offline: plan_site reads its own catalogue and makes no request. */
export const PLAN_SITE_EXAMPLE: PlanSiteInput = {
  business: "Family bakery in Leeds with a small cafe and wedding cake orders",
  stack: "squarespace",
  already_have: ["domain.register"],
  detail: "summary",
};
