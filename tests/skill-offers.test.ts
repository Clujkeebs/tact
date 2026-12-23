import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startRun } from "../src/lib/agent/run";
import { SKILLS, searchSkills } from "../src/lib/agent/skills";
import { LocalStore } from "../src/lib/store/local";

/**
 * What start offers for everyday requests once the twelve domain packs are in
 * the library. A request inside a pack's domain gets a skill from that pack.
 * A request outside all of them gets none of the packs' skills: the packs talk
 * about plans, orders, weeks and results, and so does everyone else.
 *
 * Every request runs through startRun on an empty account, the path an agent
 * takes. The last table uses the search behind find_skills, for requests whose
 * kind of work (feature, bug fix, question) keeps other categories out of start.
 */

/** Each pack's id prefix and the category its skills carry. */
const PACKS = {
  aeo: "aeo-geo",
  blog: "blog",
  vertical: "business-types",
  biz: "business",
  crypto: "crypto",
  localai: "local-ai",
  ruleset: "rules",
  rank: "seo",
  shop: "shopping",
  web: "site-design",
  platform: "site-platforms",
  site: "site-setup",
} as const;
type Pack = keyof typeof PACKS;

const packOf = (id: string): string | undefined => {
  const prefix = id.split(".")[0];
  return Object.hasOwn(PACKS, prefix) ? prefix : undefined;
};

/** Requests that must be offered at least one skill from the named pack. */
const OFFERED: [string, Pack][] = [
  ["find me a good vacuum under 200", "shop"],
  ["compare these two tvs and tell me which to buy", "shop"],
  ["find a coupon code for nike", "shop"],
  ["find me a gift for my dad under 50 dollars", "shop"],
  ["cancel my gym subscription", "shop"],
  ["my package says delivered but it never came", "shop"],
  ["help me return these shoes and get a refund", "shop"],
  ["meal plan and grocery list for 80 dollars a week", "shop"],
  ["negotiate my internet bill", "shop"],
  ["my wallet got drained what do i do", "crypto"],
  ["backtest this crypto strategy", "crypto"],
  ["export my crypto taxes", "crypto"],
  ["what local model can i run on my 12gb gpu", "localai"],
  ["run an llm on my own computer", "localai"],
  ["transcribe my recordings locally with whisper", "localai"],
  ["connect claude code to ollama", "localai"],
  ["cuda out of memory when i load the model", "localai"],
  ["lm studio vs ollama", "localai"],
  ["write cursor rules for my repo", "ruleset"],
  ["my claude.md is too long", "ruleset"],
  ["claude keeps ignoring my rules in claude.md", "ruleset"],
  ["my organic traffic dropped 40 percent last week", "rank"],
  ["fix the redirect chains on my site", "rank"],
  ["audit my robots.txt", "rank"],
  ["set up hreflang for our french site", "rank"],
  ["get my business on google maps", "rank"],
  ["track visits that come from chatgpt and perplexity", "aeo"],
  ["get cited in ai overviews", "aeo"],
  ["turn this webinar transcript into a blog post", "blog"],
  ["refresh my old blog posts", "blog"],
  ["chase an overdue invoice", "biz"],
  ["raise my prices for existing customers", "biz"],
  ["a customer wants a discount what do i say", "biz"],
  ["write a quote for a kitchen remodel", "biz"],
  ["turn these meeting notes into action items", "biz"],
  ["supplier emailed new bank details", "biz"],
  ["make a website for my restaurant", "vertical"],
  ["i'm a plumber and need a website", "vertical"],
  ["build a site for my dental clinic", "vertical"],
  ["website for my wedding photography business", "vertical"],
  ["my church needs a website", "vertical"],
  ["website for a hair salon with booking", "vertical"],
  ["launch a site for my podcast", "vertical"],
  ["event page for our charity gala", "vertical"],
  ["add a testimonials section to my site", "web"],
  ["the footer looks empty, redesign it", "web"],
  ["make the opening hours block on our cafe site", "web"],
  ["the mobile layout of my homepage is bad", "web"],
  ["our site has a carousel nobody uses, replace it", "web"],
  ["my wordpress site has a critical error", "platform"],
  ["move my site off wix", "platform"],
  ["wordpress site got hacked", "platform"],
  ["publish my site on github pages", "platform"],
  ["make a link in bio page for my instagram", "platform"],
  ["buy a domain for my business", "site"],
  ["my domain expired and the site is down", "site"],
  ["contact form emails never arrive", "site"],
  ["point my domain to vercel without breaking email", "site"],
  ["too many redirects error on my site", "site"],
  ["website is down", "site"],
  ["make a favicon for my site", "site"],
  ["we are getting tons of form spam", "site"],
  ["find me the cheapest price on a sony camera", "shop"],
  ["help me get a refund for a jacket that never arrived", "shop"],
  ["track the price of this tv and tell me when it drops", "shop"],
  ["plan groceries for the week under 80 dollars", "shop"],
  ["find a gift for my dad who likes fishing", "shop"],
  ["set a stop loss for my btc trade", "crypto"],
  ["help me stake my sol safely", "crypto"],
  ["check this solana memecoin before i buy", "crypto"],
  ["track my crypto taxes", "crypto"],
  ["someone drained my wallet", "crypto"],
  ["pick a local model for coding on 16gb of ram", "localai"],
  ["ollama says out of memory", "localai"],
  ["generate images locally with comfyui", "localai"],
  ["transcribe audio on my own machine", "localai"],
  ["write an agents.md for this repo", "ruleset"],
  ["convert my cursor rules to agents.md", "ruleset"],
  ["the agent ignores my rules file", "ruleset"],
  ["our google traffic dropped after the redesign", "rank"],
  ["find keywords for my plumbing site", "rank"],
  ["fix duplicate title tags across the site", "rank"],
  ["submit my sitemap to google", "rank"],
  ["get my brand cited in perplexity", "aeo"],
  ["check how ai assistants describe my company", "aeo"],
  ["write an llms.txt for my site", "aeo"],
  ["see which ai bots crawl my site", "aeo"],
  ["turn this webinar into a blog post", "blog"],
  ["plan three months of blog topics", "blog"],
  ["chase a customer who has not paid their invoice", "biz"],
  ["write a quote for a bathroom remodel", "biz"],
  ["reconcile my bank statement with my bookkeeping", "biz"],
  ["plan the first week for a new employee", "biz"],
  ["cut my business expenses", "biz"],
  ["build a website for my hair salon", "vertical"],
  ["make a site for a wedding photographer", "vertical"],
  ["get my restaurant online with a menu and bookings", "vertical"],
  ["website for a small law firm", "vertical"],
  ["set up a page for our charity", "vertical"],
  ["build a site for my dog grooming business", "vertical"],
  ["improve the footer on my site", "web"],
  ["write testimonials section for my site without fake quotes", "web"],
  ["my wordpress site got hacked", "platform"],
  ["migrate from wix to webflow", "platform"],
  ["make a link in bio page", "platform"],
  ["speed up my shopify store", "platform"],
  ["buy a domain for my bakery", "site"],
];

/** Requests that must be offered nothing from these packs. */
const NOTHING: string[] = [
  "write an email to my boss asking for friday off",
  "make a landing page for my ai note taking app",
  "design a logo for my coffee brand",
  "generate an image of a dragon over a castle",
  "remove the unused imports",
  "check this over before i send it",
  "plan a trip to japan for 10 days",
  "track button clicks in posthog",
  "lock the orders table while updating",
  "write a two week notice",
  "rewrite this to sound more friendly",
  "filter orders by date",
  "remove the background from this photo",
  "merge the feature branch",
  "find where we call the payment api",
  "plan a date night",
  "find a good restaurant near me",
  "let users cancel their plan",
  "users can't upload photos from their phone",
  "the emails look bad in outlook",
  "write a birthday card for my mom",
  "write a complaint to my landlord",
  "proofread my resume",
  "write an essay about climate change",
  "build a todo app in react",
  "add dark mode",
  "fix the login bug",
  "the api returns a 500 error",
  "the button does nothing when i click it",
  "add rate limiting to the api",
  "send a welcome email when a user signs up",
  "create an orders table",
  "write a query for monthly revenue",
  "add a map to the store locator",
  "draw a chart of weekly signups",
  "make a thumbnail for my video",
  "make a pixel art sword",
  "write dialogue for my shopkeeper npc",
  "balance the prices in my game shop",
  "add an inventory system to my game",
  "write a haiku about snow",
  "write a tweet about my new feature",
  "write a product description for a candle",
  "plan the next sprint",
  "remove duplicate rows",
  "convert this csv to json",
  "set up eslint",
  "add a settings page",
  "show an empty state when there are no orders",
  "block users after five failed logins",
  "write a eulogy for my grandfather",
  "write a message to a friend asking if they want to try the app",
  "add a coupon field to checkout",
  "add a contact form to the app",
  "build a crypto price ticker component",
];

/** Requests where a skill from the named pack must be in the first three search results. */
const FOUND: [string, Pack][] = [
  ["i need a new laptop for college whats good", "shop"],
  ["is this black friday deal actually good", "shop"],
  ["is this online store legit or a scam", "shop"],
  ["whats the cheapest flight to tokyo in march", "shop"],
  ["should i buy the extended warranty", "shop"],
  ["what subscriptions am i paying for", "shop"],
  ["should i buy a used iphone off facebook marketplace", "shop"],
  ["is costco membership worth it", "shop"],
  ["should i use 10x leverage on eth", "crypto"],
  ["is this token a rug pull", "crypto"],
  ["write a trading bot for binance", "crypto"],
  ["how do i move my bitcoin to a hardware wallet", "crypto"],
  ["make a dca plan for bitcoin", "crypto"],
  ["what is my crypto portfolio worth", "crypto"],
  ["ollama is really slow", "localai"],
  ["which gguf quant should i download", "localai"],
  ["set up rag over my own pdfs locally", "localai"],
  ["stop the agent from running rm -rf", "ruleset"],
  ["set up a hook that blocks force push", "ruleset"],
  ["make a slash command for my release notes prompt", "ruleset"],
  ["what permissions should i give my coding agent", "ruleset"],
  ["why isnt my new page showing up on google", "rank"],
  ["do keyword research for my bakery site", "rank"],
  ["add product schema to my store", "rank"],
  ["plan the seo for our domain migration", "rank"],
  ["how do i get more backlinks", "rank"],
  ["how do i get chatgpt to recommend my brand", "aeo"],
  ["is chatgpt mentioning my company", "aeo"],
  ["should i add an llms.txt", "aeo"],
  ["should i block ai crawlers", "aeo"],
  ["chatgpt says the wrong price for our product", "aeo"],
  ["write a blog post about sourdough", "blog"],
  ["what should i blog about", "blog"],
  ["give me 10 headlines for my blog post", "blog"],
  ["make a content calendar for the blog", "blog"],
  ["this post sounds like ai, fix it", "blog"],
  ["add an rss feed to my blog", "blog"],
  ["build a 13 week cash flow forecast", "biz"],
  ["write a job post for a barista", "biz"],
  ["how much cash do we have and can we afford a hire", "biz"],
  ["write an sop for closing the shop", "biz"],
  ["which kpis should my agency track", "biz"],
  ["design a contact page for our clinic", "web"],
  ["my site has no photos what do i do", "web"],
  ["should i use shopify or woocommerce", "platform"],
  ["is squarespace or webflow better for my business", "platform"],
  ["set up my shopify store for launch", "platform"],
  ["set up email on my domain", "site"],
  ["my dns change is not showing up", "site"],
  ["find a coupon for this store", "shop"],
  ["run a chatbot on my laptop with no internet", "localai"],
  ["make claude always run the tests before finishing", "ruleset"],
  ["stop codex from touching the migrations folder", "ruleset"],
  ["get more google reviews for my shop", "rank"],
  ["write an outline for a blog post about home brewing", "blog"],
  ["write a guest post pitch", "blog"],
  ["reply to an unhappy customer", "biz"],
  ["make my website look less like ai made it", "web"],
  ["connect my domain to my website", "site"],
  ["my ssl certificate expired", "site"],
];

const dirs: string[] = [];

async function offeredFor(request: string): Promise<string[]> {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-offers-"));
  dirs.push(dir);
  const run = await startRun(new LocalStore(dir), "u", "pro", { request }, { appUrl: "https://tact.dev", now: new Date("2026-12-16T00:00:00.000Z") });
  return [...run.use.skills, ...run.use.more_skills].map((skill) => skill.id);
}

beforeAll(() => {
  process.env.AUTH_SECRET = "offers-test-secret-0123456789";
  process.env.API_KEY_PEPPER = "offers-test-pepper-0123456789";
});
afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("the domain packs are in the library", () => {
  it.each(Object.entries(PACKS))("%s skills are registered under %s", (prefix, category) => {
    const skills = SKILLS.filter((skill) => packOf(skill.id) === prefix);
    expect(skills.length, `add skills-pack-${category} to SKILLS in skills.ts`).toBeGreaterThanOrEqual(40);
    expect(new Set(skills.map((skill) => skill.category))).toEqual(new Set([category]));
  });
});

describe("start offers a pack's skill for its own domain", () => {
  it.each(OFFERED)("%s: %s", async (request, pack) => {
    const ids = await offeredFor(request);
    // Two older skills sit outside the packs and answer some of these better.
    const also: Record<string, string> = { ruleset: "rules.", crypto: "trading." };
    const found = ids.some((id) => packOf(id) === pack || (also[pack] && id.startsWith(also[pack])));
    expect(found, `${pack} not in: ${ids.join(", ")}`).toBe(true);
  });
});

describe("start offers none of these packs outside their domains", () => {
  it.each(NOTHING)("%s", async (request) => {
    expect((await offeredFor(request)).filter((id) => packOf(id))).toEqual([]);
  });
});

describe("search finds the pack when start's kind of work keeps it out", () => {
  it.each(FOUND)("%s: %s", (request, pack) => {
    const ids = searchSkills(request, { limit: 3 }).map((entry) => entry.skill.id);
    expect(ids.map(packOf), ids.join(", ")).toContain(pack);
  });
});
