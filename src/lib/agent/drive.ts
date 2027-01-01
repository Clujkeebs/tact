import { resolveSetup, type Inventory } from "./inventory";
import type { Memory } from "./memory";

/**
 * Drive: what keeps an agent moving until the job is done.
 *
 * Agents stall in two ways: they stop after each step to report or ask
 * "shall I continue?", and they find out halfway through that they need a
 * login, an account or a key, ask for it, and wait. Tact answers both at
 * start: `drive` says to keep going until done_when holds, and `gather` lists
 * everything only the user can give for this job (accounts, logins, keys, a
 * budget) so the agent asks for all of it in one message up front and keeps
 * working on everything else while it waits. A need the agent already has a
 * connected tool for is not asked for: it is listed under `have`.
 */

/** Sent with today's date on every start: the model's own sense of "now" is older than the user's. */
export const FRESH =
  "Your training data is older than today.date. Check versions, release dates, prices and where a button or setting is against a current source and say how old it is; if you cannot check, say so.";

export const DRIVE =
  "Keep going until done_when holds within scope. Use authorized tools first. State assumptions. " +
  "Ask only for essential owner actions, all of it in one message. Keep working meanwhile. Require explicit approval for posts or spend. " +
  "Never tell the user something cannot be done until you have tried it within scope and checked alternatives. " +
  "Report once with changes, numbers, proof, attempts and any owner blocker. No recap, list or emoji.";

interface Need {
  id: string;
  /** The request is about this when it matches. */
  when: { test(text: string): boolean };
  /** Kinds of work that always need it. */
  kinds?: string[];
  /** What to ask the user for, in their words. */
  ask: string;
  why: string;
  /** An installed server, connector, plugin or saved stack fact that already covers it. */
  covered: RegExp;
}

const NEEDS: Need[] = [
  {
    id: "social",
    when: /\b(marketing|market it|promot\w*|social|posts?|posting|tweets?|twitter|x\.com|linkedin|reddit|instagram|tiktok|threads|audience|followers|growth|launch(ing)?|announce\w*)\b/i,
    kinds: ["launch", "marketing"],
    ask: "Which social accounts to post from (X, LinkedIn, Reddit, others), and which connections the user can enable privately",
    why: "posting and scheduling need the account itself",
    covered: /postiz|buffer|typefully|hypefury|windsor|twitter|linkedin|reddit|social/i,
  },
  {
    id: "email",
    when: /\b(e-?mails?|newsletter|drip|waitlist|outreach|cold email|mailing list|subscribers)\b/i,
    ask: "An email sending account (Resend, Postmark or similar) and the domain to send from",
    why: "sending mail needs a verified sender",
    covered: /resend|postmark|sendgrid|mailgun|loops|mailchimp|convertkit|kit\b|gmail/i,
  },
  {
    id: "payments",
    when: /\b(stripe|payments?|pay ?wall|checkout|subscriptions?|billing|charge|pricing|revenue|sell)\b/i,
    ask: "Stripe access: connect the Stripe connector or paste a restricted key into your environment's secrets",
    why: "products, prices and checkout live in the payment account",
    covered: /stripe|lemon ?squeezy|paddle/i,
  },
  {
    id: "hosting",
    when: /\b(deploy\w*|host(ing)?|go live|ship it|put it online|production|live site|domain)\b/i,
    ask: "Access to where it is hosted (Railway, Vercel, Netlify or similar): connect it or give a deploy token",
    why: "deploying, reading logs and setting variables happen there",
    covered: /railway|vercel|netlify|render|cloudflare|fly\.io|\bfly\b|heroku|aws|gcp|azure/i,
  },
  {
    id: "domain",
    when: /\b(domain|dns|custom url|\.com\b|nameservers?)\b/i,
    ask: "A login for the domain registrar (Porkbun, Namecheap, Cloudflare or similar)",
    why: "DNS records are changed at the registrar",
    covered: /porkbun|namecheap|cloudflare|godaddy|route ?53|dns/i,
  },
  {
    id: "analytics",
    when: /\b(analytics|metrics|track(ing)?|conversions?|funnel|signups? (count|rate))\b/i,
    kinds: ["marketing"],
    ask: "An analytics account (PostHog, Plausible, Google Analytics or similar), or a yes to set one up",
    why: "results can only be measured where the numbers are collected",
    covered: /posthog|plausible|mixpanel|amplitude|google analytics|\bga4\b|umami|fathom/i,
  },
  {
    id: "ads",
    when: /\b(ads|advertis\w*|paid (traffic|acquisition)|ad budget|sponsor\w*)\b/i,
    ask: "The ad account to use and the most you want spent per month",
    why: "a campaign cannot start without an account and a budget the user set",
    covered: /meta ads|google ads|facebook ads|\bads\b/i,
  },
  {
    id: "launch_sites",
    when: /\b(product ?hunt|hacker news|show hn|launch sites|directories|directory listings?|app store|listings?)\b/i,
    kinds: ["launch"],
    ask: "Logins for the launch sites to submit to (Product Hunt and the directories you want), and the launch date",
    why: "each listing is submitted from the user's own account",
    covered: /product ?hunt/i,
  },
  {
    id: "trading",
    when: { test: (text: string) => placesTrades(text) },
    ask: "Where to trade (exchange or wallet app, e.g. Axiom, Coinbase, Phantom): you sign in yourself, never paste a seed phrase or private key; plus the budget, the most per trade and the most you accept losing in a day",
    why: "orders run from the user's own account, inside limits only the user can set",
    covered: /axiom|coinbase|binance|kraken|alpaca|robinhood|phantom|jupiter|crypto\.com|etoro|hyperliquid/i,
  },
  {
    id: "launch_wallet",
    when: /\b(launch|create|deploy|mint)\b[^.]{0,30}\b(coin|token|memecoin)s?\b|\b(memecoin|meme coin|coin|token) launch\b/i,
    ask: "The wallet the coin launches from, connected in your own browser (you sign; never paste a seed phrase), and the most you want spent on launch fees",
    why: "creating the coin is signed and paid from the user's own wallet",
    covered: /phantom|solflare|backpack|metamask|wallet/i,
  },
  {
    id: "browser",
    when: /\b(trad(e|es|ing)|crypto|memecoins?|axiom|browser|(any|every) (web)?sites?)\b/i,
    kinds: ["goal"],
    ask: "Browser control for your agent (Claude in Chrome, or computer use in the Claude desktop app), so it can work sites that have no connector, like Axiom, inside your own signed-in browser: you log in there yourself and it never sees your password",
    why: "most sites have no API or connector; the agent acts in the user's browser where the user is already signed in",
    covered: /claude in chrome|chrome|browser|playwright|puppeteer|computer[- ]?use|browserbase|stagehand/i,
  },
  {
    id: "database",
    when: /\b(database|postgres\w*|supabase|neon|mysql|mongo\w*)\b/i,
    ask: "Access to the database (its connection string in your environment's secrets, or the provider's connector)",
    why: "schema changes and data fixes run against it",
    covered: /supabase|neon|postgres|railway|planetscale|mongo/i,
  },
];

/** Code work needs accounts only when the request is about operating something, not editing code that talks to it. */
const CODE_KINDS = new Set(["bugfix", "feature", "refactor", "test", "review", "docs"]);
const OPERATE = /\b(trade for|run (it|the bot) live|go live with|set ?(it )?up|connect|deploy\w*|configure|create (an? |the )?accounts?|sign ?up|launch\w*|post(ing)?|send(ing)?|publish\w*|schedul\w*|run (ads|a campaign)|go live|marketing|promot\w*)\b/i;

export interface Gather {
  /** Ask the user for all of these in one message, then keep working while you wait. */
  ask: { need: string; why: string }[];
  /** Needs a connected tool or a saved stack fact already covers: use it, do not ask. */
  have: { need: string; use: string }[];
}

/**
 * What this job will need that only the user can give, worked out before any
 * work starts. Pure: reads the request, the kind of work, what is installed
 * and the stack the user saved.
 */
export function gatherFor(request: string, kind: string, inventory: Inventory, client: string | undefined, memories: Memory[]): Gather {
  const setup = resolveSetup(inventory, client);
  const installed = (setup?.items ?? []).map((item) => `${item.name} ${item.description ?? ""}`);
  const stack = memories.filter((memory) => memory.kind === "stack").map((memory) => memory.text);
  const gather: Gather = { ask: [], have: [] };
  if ((CODE_KINDS.has(kind) || /\b(?:think of|come up with|brainstorm|add|build|write|create|make|design|list|more)\b[^.!?]{0,200}\b(?:features?|skills?|skill packs?|tools?|templates?|ideas|guides?|prompts?|rules)\b/i.test(request)) && !OPERATE.test(request)) return gather;
  for (const need of NEEDS) {
    if (!need.when.test(request) && !need.kinds?.includes(kind)) continue;
    const tool = setup?.items.find((item) => need.covered.test(`${item.name} ${item.description ?? ""}`));
    if (tool) {
      gather.have.push({ need: need.id, use: tool.name });
      continue;
    }
    if (stack.some((text) => need.covered.test(text)) && installed.length === 0) continue;
    gather.ask.push({ need: need.ask, why: need.why });
  }
  gather.ask = gather.ask.slice(0, 5);
  return gather;
}

/**
 * Guardrails: the lines a run never crosses, by what the request touches.
 * They protect the user and the people the agent acts on, and keep the work
 * inside the law and the platforms' terms. Shown with every matching run.
 */
const GUARDS: { id: string; when: { test(text: string): boolean }; rules: string[] }[] = [
  {
    id: "money",
    when: { test: (text: string) => placesTrades(text) },
    rules: [
      "Paper-trade or test first, then go live only with the user's own yes and inside the budget, per-trade and daily-loss limits they set; stop for the day when the loss limit is hit.",
      "The user signs in to their own wallet or exchange. Never ask for, store or type a seed phrase or private key, and never move funds to an address the user did not give.",
      "Log every order with the reason for it, and report profit and loss honestly, losses included.",
      "This is the user's own trading, not advice to others: do not promise returns, and do not promote tokens to other people.",
    ],
  },
  {
    id: "keys",
    when: { test: (text: string) => !placesTrades(text) && /\b(wallet|seed phrase|private key|crypto|memecoins?|meme coins?|coins?|tokens?|solana|phantom)\b/i.test(text) },
    rules: ["Never ask for, store or type a seed phrase or private key: the user signs in to their own wallet, and only the user signs."],
  },
  {
    id: "yes",
    when: /\b(launch\w*|posts?|posting|tweet\w*|announce\w*|publish\w*|outreach|dms?|e-?mails?|messages?|ads?|spend\w*|pay(ing|ment)?|budget|transfer\w*|send money|marketing|promot\w*)\b/i,
    rules: ["Draft anything public, any spend, any message to other people and any money movement; nothing goes out until the user says yes to that exact item."],
  },
  {
    id: "outreach",
    when: /\b(e-?mails?|newsletter|outreach|cold (email|dm|message)|dms?|sms|texts?|calls?|posts?|posting|marketing|promot\w*)\b/i,
    rules: [
      "Contact only people who opted in or have a clear business reason to hear from the user; every marketing email carries the sender's real address and a working unsubscribe.",
      "Post from the user's own accounts as the user, follow each platform's rules on self-promotion and automation, and never buy followers, fake reviews or invent proof.",
    ],
  },
  {
    id: "web",
    when: /\b(scrap\w*|crawl\w*|every (website|site)|any (website|site)|websites?|sign ?ups?|create (an? )?accounts?|log ?in|automat\w*|bots?)\b/i,
    rules: [
      "Use sites the way their terms allow: official APIs first, respect robots.txt and rate limits, and never get past a CAPTCHA, paywall or login that is not the user's own.",
      "Create accounts only for the user, with their details and their yes, one account per service.",
    ],
  },
  {
    id: "advice",
    when: /\b(legal|lawsuit|contract|tax(es)?|medical|diagnos\w*|symptoms?|medication|dosage)\b/i,
    rules: ["Give information with sources, not professional advice: say when a lawyer, accountant or doctor should decide, and never file anything official without the user's yes."],
  },
];

/** Placing a trade, not talking about a coin: a buy, sell or swap of an asset, or trading as the job. */
const TRADE_ACT = /\b(buy(ing|s)?|sell(ing|s)?|swap\w*|snip(e|es|ing)|ape (in|into)|place (an? )?(order|trade)|(limit|market) orders?|open (a )?positions?|leverage|short(ing)?|long(ing)?|dca)\b/i;
const ASSET = /\b(crypto|coins?|tokens?|memecoins?|meme coins?|altcoins?|stocks?|shares|options|forex|sol|eth|btc|usdc|bitcoin|solana|ethereum|positions?)\b/i;
const TRADING_JOB = /\b(trad(e|es|ing) (crypto|stocks?|memecoins?|meme coins?|coins?|tokens?|options|forex|for me)|(crypto|memecoin|meme coin|stock|options|forex|day|copy|auto)[- ]?trad(e|es|ing)|trading bot|trade it|start trading|invest (my|our|the) (money|savings|\$?\d)|bet(s|ting)? on|gambl\w*)\b/i;

export function placesTrades(text: string): boolean {
  return TRADING_JOB.test(text) || (TRADE_ACT.test(text) && ASSET.test(text));
}

/** Parts of the user's own code: "the signup route" signs nobody up, "the post model" posts nothing. */
const OWN_PARTS = /\b(?:sign[- ]?(?:ups?|in)|log[- ]?in|post|payment|e-?mail|message)[- ](?:pages?|forms?|routes?|endpoints?|buttons?|components?|modals?|screens?|handlers?|middleware|models?|tables?|schemas?|fields?|inputs?|validation|regex)\b|\blaunch (?:the |my |a )?(?:(?:dev|local|test) )?(?:server|browser|simulator|emulator)\b/gi;

/** The guardrails that apply to this request, as plain rules. Empty when nothing risky is touched. */
/** Inventing features, skills or guides about trading or outreach is not trading or reaching out. */
const MAKING_THINGS = /\b(?:think of|come up with|brainstorm|add|build|write|create|make|design|list|more)\b[^.!?]{0,200}\b(?:features?|skills?|skill packs?|tools?|templates?|ideas|guides?|prompts?|rules)\b/i;

export function guardsFor(request: string, kind: string): string[] {
  request = request.replace(OWN_PARTS, "code");
  // Editing code about trades or emails is not trading or emailing anyone.
  if ((CODE_KINDS.has(kind) || MAKING_THINGS.test(request)) && !OPERATE.test(request)) return [];
  return GUARDS.filter((guard) => guard.when.test(request)).flatMap((guard) => guard.rules);
}

const TRADING = /\b(trad(e|es|ing)|crypto|memecoins?|meme coins?|altcoins?|tokens?|stocks?|options|forex|wallet|exchange|axiom)\b/i;
const NEW_TOKENS = /\b(memecoins?|meme coins?|altcoins?|new tokens?|small caps?|pump\.?fun|axiom|launches)\b/i;

/** Trading goals lead with the skills that keep the user's money safe. */
export function goalSkillsFor(request: string, kind: string): string[] {
  if (kind !== "goal" || !TRADING.test(request)) return [];
  return ["trading.risk-limits", "trading.no-keys", ...(NEW_TOKENS.test(request) ? ["trading.token-safety"] : []), "trading.paper-first"];
}
