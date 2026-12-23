import type { Skill } from "./skills";

/**
 * When a skill from a subject pack may be offered.
 *
 * The packs talk about plans, orders and weeks, as every request does, so a shared word or two is no
 * reason to hand one over: without this, 39 of 483 everyday requests got a skill that did not belong,
 * and with it 3 did (tests/skill-offers.test.ts, tests/domain-offers.test.ts). A skill is offered only
 * when the request uses a word of its subject. Keyed by the id prefix. find_skills is not limited by it.
 */
export const DOMAIN_WORDS: Record<string, RegExp> = {
  aeo: /\b(ai (search|answers?|overviews?|crawlers?|bots?|visibility|assistants?)|chatgpt|perplexity|gemini|copilot|llms(\.txt)?|aeo|geo|gptbot|answer engines?)\b/,
  blog: /\b(blogs?|blogging|articles?|guest posts?|content calendar)\b/,
  vertical: /^(?=.*\b(site|website|page|online|listings?|profile|bookings?|launch|google|menu|store)\b).*\b(restaurants?|cafe|bakery|bar|salon|barber|gym|studio|clinic|dentist|dental|law firm|lawyers?|accountants?|estate agent|realtor|plumber|electrician|contractor|trades|cleaning|coach|consultant|freelanc\w*|photograph(er|y)|wedding|hotel|b&b|rental|airbnb|tours?|course|newsletter|podcast|band|musician|artist|nonprofit|charity|church|club|shop|ecommerce|etsy|saas|startup|mobile app|agency|manufacturer|event|gala|conference|tutor|school|nursery|pet|dog|garage|repair)\b/,
  biz: /\b(invoices?|cash ?flow|cash forecast|raise (my|our) prices|(wants|asks for) a discount|bookkeeping|payroll|suppliers?|vendors?|quote for|estimate for|sop|operating procedure|overdue|unpaid|expenses|employees?|new hire|hiring|job (post|ad|description)|staff|clients?|(angry|unhappy|upset) customer|customer (feedback|complaints?|enquir\w+)|profit|margins?|my business|small business|bills|meeting notes|minutes)\b/,
  crypto: /\b(crypto|bitcoin|btc|ethereum|eth|solana|altcoins?|coins?|defi|wallet|airdrop|stak(e|ing)|nfts?|perps?|leverage|liquidat\w+|seed phrase|rug( pull)?|memecoins?|stablecoins?|gas fees?|dca|smart contract|metamask)\b/,
  localai: /\b(ollama|llama|lm studio|gguf|vllm|mlx|quanti[sz]\w+|vram|gpu|cuda|comfyui|stable diffusion|whisper|lora|rag|local (ai|llms?|models?)|on my own machine|(models?|llms?|ai|chatbot)\b.{0,30}\b(locally|offline|on my (own )?(machine|laptop|pc|mac|computer)))\b/,
  ruleset: /\b(claude\.?md|agents\.?md|cursor ?rules?|cursorrules|copilot instructions|windsurf|rules? files?|slash command|force push\w*|rm -rf|(agents?|ai|claude|cursor|codex|assistant)\b.{0,50}\b(rules?|always|never|stop|keeps?|permissions?|hooks?|remember|instructions|approval|ask(ing)?))\b|\b(stop|make|tell)\b.{0,12}\b(agents?|claude|cursor|codex)\b/,
  rank: /\b(seo|google|search (console|traffic|engines?|rankings?)|rank(ing|ings|s)?|keywords?|sitemap|robots\.txt|backlinks?|canonicals?|hreflang|organic|index(ed|ing)|serp|rich results|product schema|schema markup|structured data|web vitals|meta (titles?|descriptions?)|title tags?|redirects?)\b/,
  shop: /\b(buy|buying|bought|shopping|deals?|coupons?|promo codes?|discount codes?|price (drops?|match)|cheap(er|est)?|bargain|worth it|warranty|deliver(y|ed)|parcel|package|subscriptions?|grocer(y|ies)|meal plan|gifts?|flights?|hotels?|membership|phone bill|internet bill|used (car|phone|laptop)|second ?hand|scam|legit|amazon|ebay|best [\w -]{2,30} (under|for)|under \$?\d+|new laptop|refund for|price of (this|that|a|an)|online store|return (this|these|my|an?) )\b/,
  web: /\b(site|website|home ?page|landing page|web ?page|hero|footer|navbar|nav|pricing (page|section)|about page|contact page|testimonials?|cta|faq section)\b/,
  platform: /\b(wordpress|wp|shopify|woocommerce|wix|squarespace|webflow|framer|ghost|netlify|vercel|cloudflare|github pages|site builder|link in bio|linktree|carrd|hugo|cms)\b/,
  site: /\b(domains?|dns|hosting|web host|ssl|https|certificates?|nameservers?|spf|dkim|dmarc|mx|registrar|site|website|go live|cookie banner|contact form|form spam|uptime)\b/,
  img: /\b(midjourney|dall-?e|stable diffusion|flux|imagen|image (gen\w*|prompts?)|ai (images?|pictures?|art|photos?)|inpaint\w*|upscal(e|ing)|(generate|make|create|draw|design|edit|retouch|remove|cut out|need|want)\b.{0,50}\b(images?|pictures?|photos?|illustrations?|icons?|sprites?|thumbnails?|textures?|portraits?|posters?|stickers?|backgrounds? from)|(hands?|faces?|text)\b.{0,20}\b(in|on) (the|my|this) (image|picture|photo))\b/,
  git: /\b(git|github|gitlab|commits?|committed|committing|branch(es)?|merge[sd]?|merging|rebas\w+|pull requests?|prs?|push(ed|ing)?|cherry.?pick\w*|stash\w*|tags?|worktrees?|bisect|diffs?|history|repo(sitory)?|conflicts?|hooks?|revert\w*|blame|submodules?|squash\w*)\b/,
  game: /\b(?!game (?:theory|plan))(games?|gameplay|platformers?|roguelikes?|unity|godot|unreal|phaser|roblox|minecraft|obby|playtest\w*|boss fights?|npcs?|tower defen[cs]e|game ?jam)\b/,
  edit: /\b(renam(e|ing)|codemod|merge conflicts?|legacy|callers?|call sites?|(every|all) (the )?(places?|files?|usages?|references?|imports?)|across (the |my |our )?(repo|files|codebase|project)|(large|huge|long) file|notebooks?|ipynb|generated (code|files?)|config files?|revert|undo|(small|smallest|minimal) (diff|change|edit)|only change|without (touching|changing))\b/,
  write: /\b(essays?|(short |bedtime )?stor(y|ies)(?! points)|novels?|chapters?|poems?|poetry|haiku|cover letters?|resumes?|cv|speech|toast|eulogy|memoir|dialogue|screenplay|newsletters?|proofread\w*|sounds? (like|too) (ai|me|a robot|robotic|chatgpt)|(in|match|learn|copy) my (own )?(voice|style|tone)|writing style|writer'?s block|ghost ?writ\w+|grant (application|proposal)|plain (english|language)|(write|draft|rewrite|reword|polish|shorten|reply|respond|translate)\b.{0,50}\b(emails?|letters?|messages?|reports?|memos?|summar(y|ies)|bio|paragraphs?|articles?|announcements?|texts?|post))\b/,
  money: /\b(budget(ing)?|debts?|bills?|rent|lease|landlord|mortgage|insurance|refunds?|negotiat\w+|salary|pay rise|tax(es)?|side (hustles?|income|gigs?)|resell\w*|flip(ping)? (stuff|items|furniture)|savings?|save money|subscriptions?|car (deal\w*|price|loan)|buy(ing)? (a|my) (car|house)|moving (house|home|out|cost)|flights?)\b/,
  media: /\b(videos?|youtube|tik ?tok|reels?|podcasts?|songs?|lyrics|music|beats?|voice ?overs?|photograph(y|s)|camera|captions?|subtitles?|livestream\w*|streaming|twitch|blender|3d models?|animations?|slides?|slide deck|presentations?|thumbnails?)\b/,
  life: /\b(cook(ing)?|recipes?|dinner|lunch|breakfast|meals?|work ?outs?|fitness|gym|lose weight|marathon|trips?|itinerary|travel(ling|ing)?|vacation|holiday|gardens?|gardening|plants?|puppy|dogs?|cats?|baby|toddler|kids?|children|birthday|wedding|party|stud(y|ying)|exams?|flash ?cards?|homework|learn (spanish|french|german|italian|japanese|korean|english|a (new )?language|to)|job (hunt\w*|search|offers?|interviews?)|interview prep|declutter\w*|habits?|sleep|headaches?|symptoms?|doctor|leak(y|ing)|drywall|days in \w+)\b/,
  work: /\b(spreadsheets?|excel|google sheets?|formulas?|vlookup|pivot tables?|csv|messy data|charts?|meetings?|agendas?|minutes|inbox|project plans?|gantt|sops?|support (tickets?|repl(y|ies))|hiring|job (post|ad|description)s?|sales calls?|cold calls?|contracts?|nda|lesson plans?|surveys?|presentations?|repetitive|by hand every)\b/,
};

/** "A budgeting app" or "a landing page for a dog walker" is something to build, not advice on money or dogs. */
const BUILDING =
  /\b(websites?|web ?site|landing page|web ?pages?|apps?|sites?|components?|endpoints?|apis?|databases?|functions?|buttons?|css|react|next\.?js|schemas?|repo|unit tests?|pages?|forms?|checkout|cart|uploads?|player|embed|server|deploy\w*|typescript|javascript|python|sql|backend|frontend|cli|webhooks?|bug|cache|permissions)\b/;
/** The packs for everyday life and office work. None of them is about building software. */
const EVERYDAY = new Set(["money", "media", "life", "work", "write"]);

/** Words for a piece of an app: "add a coupon field to checkout" is code, not shopping. */
const APP_CODE = /\b(fields?|components?|modules?|imports?|functions?|endpoints?|apis?|class|app|carts?|checkout|docs|tests?|tables?|buttons?)\b/;
/** Packs whose subject is itself code. */
const ABOUT_CODE = new Set(["edit", "game", "git"]);

const prefixOf = (skill: Pick<Skill, "id">) => skill.id.slice(0, skill.id.indexOf("."));
const plain = (request: string) => request.toLowerCase().replace(/\s+/g, " ");

/** Whether a skill may be offered for this request. True for every skill outside the subject packs. */
export function domainFits(skill: Pick<Skill, "id">, request: string): boolean {
  const prefix = prefixOf(skill);
  if (!Object.hasOwn(DOMAIN_WORDS, prefix)) return true;
  const text = plain(request);
  return DOMAIN_WORDS[prefix].test(text) && !(EVERYDAY.has(prefix) && BUILDING.test(text));
}

/** A subject-pack skill that may join a kind of work with its own list of categories, such as a feature. */
export function domainLeads(skill: Pick<Skill, "id">, request: string): boolean {
  const prefix = prefixOf(skill);
  return Object.hasOwn(DOMAIN_WORDS, prefix) && (ABOUT_CODE.has(prefix) || !APP_CODE.test(plain(request)));
}

/** Where a job in a subject starts, when the request names the job but shares few words with the skill's title. */
const STARTERS: [RegExp, string[]][] = [
  [/\b(make|build|create|code|design|develop|write)\b.{0,50}\b(games?|platformer|obby|roguelike|tower defen[cs]e)\b(?! (?:site|website|page|landing|store|review|engine))/, ["game.first-version-scope", "game.core-loop"]],
  [/\b(unity|godot|unreal|phaser|platformer|roblox)\b.{0,60}\bjump\w*\b/, ["game.jump-feel"]],
  [/\b(dinner|lunch|meals?|cook|recipes?)\b.{0,60}\b(fridge|pantry|leftovers|what i have)\b/, ["life.cook-from-fridge"]],
  [/\b(find|get|need|want|recommend|suggest|looking for|best)\b.{0,40}\b(under|below|less than|for under|max) [$£€]?\d+\b(?!.{0,4}(?: ?(?:ms|seconds?|minutes?|mins?|words?|characters?|kb|mb|calories|kcal|followers|users)))/, ["shop.need-to-spec"]],
  [/\b(cheapest|lowest|best) price (on|for)\b/, ["shop.landed-cost"]],
  [/\b(refund|money back)\b.{0,60}\b(never|not|didn'?t|hasn'?t) (arrived?|come|came|turned up|shown up|delivered)\b/, ["shop.not-received"]],
  [/\b(lm studio|ollama|llama\.cpp|vllm)\b.{0,12}\b(vs|or|versus)\b.{0,12}\b(lm studio|ollama|llama\.cpp|vllm)\b/, ["localai.pick-runner"]],
  [/\b(claude|codex|cursor|agent|editor)\b.{0,30}\b(to|with|on)\b.{0,10}\b(ollama|lm studio|local (model|llm)s?)\b/, ["localai.coding-agent"]],
  [/\b(ollama|lm studio|vllm|local (model|llm))\b.{0,40}\b(out of (memory|vram)|oom)\b/, ["localai.out-of-memory"]],
  [/\bstak(e|ing)\b.{0,30}\b(sol|solana|eth|ethereum|crypto|coins?|tokens?)\b/, ["crypto.staking-terms"]],
  [/\b(generate|make|create|draw)\b.{0,12}\b(image|picture|illustration) of\b/, ["img.prompt-from-idea"]],
  [/\b(duplicate|missing|same)\b.{0,20}\b(title tags?|page titles?|meta (titles?|descriptions?))\b/, ["rank.heading-templates"]],
  [/\bcompare\b.{0,40}\bwhich (one )?(to|should i) (buy|get)\b|\bwhich (one )?should i buy\b/, ["shop.decision-matrix"]],
  [/\b(groceries|grocery shop|weekly shop)\b.{0,40}\b(under|budget|week)\b/, ["shop.meal-plan-budget"]],
  [/\bprice of (this|that|the|a)\b.{0,40}\b(drops?|falls?|goes down)\b/, ["shop.wishlist-tracker"]],
  [/\b(first (day|week|month)|onboard(ing)?)\b.{0,20}\b(new (employee|hire|starter|staff))\b|\bonboard(ing)? a new (employee|hire|starter)\b/, ["biz.onboard-new-hire"]],
  [/\bblog (topics|calendar|plan|schedule)\b|\bcontent (plan|calendar) for (my|our|the) blog\b/, ["blog.content-calendar"]],
  [/\bpoint\b.{0,20}\bdomain\b|\bdomain\b.{0,40}\bwithout (breaking|losing) (my |our |the )?e-?mail\b/, ["site.dns-keep-email"]],
  [/\bstop.?loss(es)?\b/, ["crypto.stop-and-target"]],
  [/\btranscrib\w+\b.{0,40}\b(locally|offline|on my (own )?(machine|laptop|computer|pc|mac)|whisper)\b/, ["localai.speech-to-text"]],
  [/\b(claude|codex|cursor|agent)\b.{0,20}\b(ignor\w+|forgets?|skips?|breaks?|won'?t follow)\b.{0,20}\b(rules?|claude\.md|agents\.md|instructions)\b/, ["rules.prune"]],
  [/\b(improve|better|rewrite|polish|tidy|update|fix|strengthen)\b.{0,20}\b(cv|resume|résumé)\b(?! (page|parser|upload|builder|screen|app|form))|\bmake my (cv|resume|résumé)\b/, ["write.resume-bullets"]],
  [/\b(find|get|any|got)\b.{0,16}\b(coupons?|promo codes?|discount codes?)\b/, ["shop.coupon-check"]],
  [/\breturn(ing)? (this|these|my|the|a)\b.{0,30}\b(refund|money back|store|shop)\b/, ["shop.return-request"]],
  [/\b(cut|lower|reduce|trim)\b.{0,12}\bbusiness (expenses|costs|spending)\b/, ["biz.expense-review-quarterly"]],
  [/\b(business|shop|store|restaurant|salon|cafe|clinic)\b.{0,20}\bgoogle (maps|business|profile)\b/, ["rank.local-profile"]],
  [/\b(plumber|electrician|builder|roofer|painter|carpenter|handyman)\b.{0,30}\b(website|site)\b|\b(website|site) for\b.{0,20}\b(plumber|electrician|builder|roofer|painter|carpenter|handyman|plumbing|roofing)\b/, ["vertical.tradesperson"]],
  [/\b(chatgpt|perplexity|gemini|ai (assistants?|chatbots?|answers?))\b.{0,20}\b(says?|describes?|mentions?|recommends?|thinks?)\b.{0,20}\b(my|our|us)\b/, ["aeo.tactic-check"]],
  [/\bcrypto\b.{0,20}\btax(es)?\b/, ["crypto.tax-lot-records"]],
  [/\b(cited|mentioned|quoted)\b.{0,20}\b(ai (overviews?|answers?|search)|chatgpt|perplexity)\b/, ["aeo.tactic-check"]],
  [/\b(find|research|pick|choose|get|suggest|which|what)\b.{0,16}\b(seo )?keywords\b.{0,30}\b(site|website|blog|shop|store|business|page|rank|target|seo)\b/, ["rank.keyword-research"]],
  [/\b(site|website|pages?|blog|shop)\b.{0,20}\b(not|isn'?t|aren'?t|never|doesn'?t|don'?t)\b.{0,16}\b(in|on|indexed by) google\b/, ["rank.index-triage"]],
  [/\b(google|search|organic|seo) traffic\b.{0,30}\b(drop(ped|s)?|fell|down|lost|tanked)\b/, ["rank.traffic-drop"]],
  [/\b(write|draft|make|send)\b.{0,12}\b(quote|estimate) for\b/, ["biz.quote-from-enquiry"]],
  [/\b(excel|sheets?|spreadsheet)\b.{0,20}\bformula\b|\bformula\b.{0,30}\b(excel|sheets?|spreadsheet)\b/, ["work.formula-from-words"]],
  [/\b(site|website)\b.{0,30}\bwedding\b.{0,20}\bbusiness\b/, ["vertical.wedding-vendor"]],
  [/\b(site|website|homepage)\b.{0,30}\bphotograph(y|er)\b/, ["vertical.photographer"]],
];

export function domainStarters(request: string): string[] {
  const text = plain(request);
  return STARTERS.find(([pattern]) => pattern.test(text))?.[1] ?? [];
}

/** Something a person reads or follows, with nothing in it to build or test. */
const EVERYDAY_PIECE =
  /\b(make|create|write|build|draft|plan|give|need|want|design)\b(?: (?:me|us|my|our|a|an|the|new|simple|short|weekly|daily|monthly|good|quick|\d+|day|week|month|minute)){0,6} (?:[\w'-]+ ){0,3}?(?:(?:work ?out|meal|study|training|diet|lesson|revision|gym|running|savings|travel|party|wedding|cleaning) (?:plan|schedule|routine|list)|(?:monthly |household |family |wedding )budget|(?:video|youtube|tiktok|podcast|film|short|reel) script|itinerary|poem|essay|speech|toast|eulogy|song|lyrics|cover letter|resume|cv|short story|bedtime story|recipe|shopping list|packing list|birthday party)\b/;

/** "Make me a workout plan" is not a feature: no code skills, no code plan. */
export function everydayPiece(request: string): boolean {
  const text = plain(request);
  return EVERYDAY_PIECE.test(text) && !BUILDING.test(text);
}
