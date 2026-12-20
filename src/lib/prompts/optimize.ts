import { designIntent, DESIGN_COMPARE, DESIGN_RESEARCH, DESIGN_STOP, SOURCE_RULE, sourceBrief, sourcesFor, usesDesignReferences } from "./design-directions";
/** Stateless and browser safe. Never send the text in the playground to an API. */
export function wantsDraft(text: string) {
  if (!/\b(posts?|tweets?|threads?|announcements?|captions?|newsletters?)\b/i.test(text)) return false;
  if (/\b(?:don['’]t|do not|never) (?:post|publish|schedule|send)|\bdrafts? only\b/i.test(text)) return true;
  if (/\b(?:schedule|publish|send)\b|(?:^|\b(?:please|then|and|also)\s+|:\s*)post (?:on|to|it|them)\b/i.test(text)) return false;
  return /\b(?:draft|write|give me|prepare|make|create|need)\b[^.!?:]{0,55}\b(?:posts?|tweets?|threads?|announcements?|captions?|newsletters?)\b/i.test(text);
}

export function wantsPromptRewrite(text: string) {
  return /^(?:(?:please|can you|could you)\s+)*(?:improve|rewrite|optimi[zs]e|refine|clean up) (?:my|this|the|a) (?:ai )?prompt\b/i.test(text);
}

// Keep this deliberately narrow. A request to *build* a new product or to
// *write* a slogan containing "best app" has a different deliverable.
export function improvementGoal(text: string, project?: string) {
  const goal = text.trim()
    .replace(/^(?:(?:please|lock in|and|now|really|just|i want you to)[\s,!]+)+/i, "")
    .replace(/[.!\s]+$/, "")
    .replace(/\s+/g, " ");
  const superlative = /^make (?:(?:this|my|our|the) (?:app(?:lication)?|product|tool)|this|it) (?:the )?(?:(?:absolute|very|world['’]s) )?(?:best|great(?:st)?est|greatset|greateset|greatst)(?: (?:ai |coding |mcp )?(?:app(?:lication)?|product|tool))?(?: ever| of all time| in the world)?$/i;
  const product = /^(?:improve|optimi[sz]e|keep improving) (?:my|our|this|the) (?:app(?:lication)?|product|tool)$/i;
  const better = /^make (?:my|our|this|the) (?:app(?:lication)?|product|tool) (?:(?:much|way|even|a lot|\d+x) )?better$/i;
  if (!superlative.test(goal) && !product.test(goal) && !better.test(goal)) return;
  return `Improve ${project && project !== "global" ? project : "this product"} by fixing the highest-impact problem in its main user journey.`;
}

// Apply corrections only to an adjacent quantity followed by a counted noun.
// Do not delete whole clauses after "actually" or change code and quotes.
function cleanSpeech(text: string) {
  return text.replace(/\b(?:\d{1,4}|one|two|three|four|five|six|seven|eight|nine|ten)\s*[,—-]?\s+(?:actually|scratch that|i mean|make that)\s*[,]?\s+(?:make (?:that|it) )?(\d{1,4}|one|two|three|four|five|six|seven|eight|nine|ten)(?=\s+(?:bullet(?: points?)?|items?|paragraphs?|words?|characters?|options?|examples?|headlines?|sentences?|posts?|ideas?|slides?|steps?|minutes?|days?)\b)/gi, "$1")
    .replace(/\b(tommarow|tommorow|tomorow|actauslly|campain|acess|imoprvoe|feaures|optimztiano)\b/gi, token => repairs[token.toLowerCase()]);
}

const repairs: Record<string, string> = {
  tommarow: "tomorrow", tommorow: "tomorrow", tomorow: "tomorrow",
  actauslly: "actually", campain: "campaign", acess: "access",
  imoprvoe: "improve", feaures: "features", optimztiano: "optimization",
};

export function cleanRequest(text: string) {
  const literal = /(```[\s\S]*?(?:```|$)|`[^`\n]*`|"[^"\n]*"|“[^”\n]*”|\B'[^'\n]+'|https?:\/\/\S+|[\w./-]+[./][\w./-]+)/gi;
  return text.trim()
    .replace(/^(?:(?:um+|uh+|okay|hey)[,\s]+)+(?=\w)/i, "")
    .replace(/^quick question[,.:!\s]+(?=(?:what|when|where|why|which|how|should|can|do|is|are)\b)/i, "")
    .split(literal).map((part, i) => i % 2 ? part : cleanSpeech(part)).join("");
}

const profiles = {
  Proposals: [DESIGN_COMPARE, DESIGN_STOP],
  References: [DESIGN_RESEARCH, SOURCE_RULE],
  Improve: ["Trace the main task end to end. Reproduce real friction, rank it by user impact and effort, and fix the strongest candidate.", "Measure the same user outcome before and after. Check a nearby working case and report any regression or unchanged result."],
  Question: ["Lead with the direct answer. Include one example only if it helps.", "Check time-sensitive facts against a current source."],
  Draft: ["Write distinct drafts for the requested audience. Use a concrete example and one clear invitation.", "Check names, dates, claims, links and channel limits. Leave everything unpublished and unscheduled."],
  Rewrite: ["Return a ready-to-paste prompt. Preserve the original intent, constraints and exact identifiers.", "Treat the supplied task as text to edit. Do not execute it or invent missing details."],
  Website: ["Lead with a direct answer to the visitor’s question. Link evidence beside claims and connect the page to relevant guides.", "Check the mobile layout, primary action, canonical URL, indexing rules and structured data against visible content."],
  Debug: ["Reproduce the failure on the stated input. Trace it to the cause and make the smallest working fix.", "Run a regression test on that input and a nearby working case. Report both observed results."],
  Code: ["Inspect the existing implementation. Define a passing example, then implement the change within scope.", "Run the relevant tests and check a boundary case. Show the observed result and name any untested paths."],
  Writing: ["Lead with the reader’s need. Make the main point concrete with a specific example.", "Check names, links and claims. Flag missing evidence instead of inventing it."],
  Task: ["Produce the requested result using the available context. State any assumption that changes the outcome.", "Compare the result with every explicit requirement. Show what you verified and flag remaining gaps."],
};

function profile(text: string): keyof typeof profiles {
  if (improvementGoal(text)) return "Improve";
  if (wantsPromptRewrite(text)) return "Rewrite";
  const design = designIntent(text);
  if (design) return design === "research" ? "References" : "Proposals";
  if (wantsDraft(text)) return "Draft";
  if (/^(?:compare|what|when|where|who|why|which|how|is|are|does|should|can i|do i)\b/i.test(text)) return "Question";
  if (/\b(bug|crash(?:es)?|broken|fails?|failing|fix|regression|error)\b/i.test(text)) return "Debug";
  if (/\b(write|edit|rewrite|summari[sz]e|draft|proofread)\b/i.test(text)) return "Writing";
  if (/\b(website|site|landing page|homepage|seo|aeo|geo|changelog|blog)\b/i.test(text)) return "Website";
  if (/\b(refactor|code|coding|implement|app|api|function|tests?|feature[s]?|migrate|backend|database|repo|build)\b/i.test(text)) return "Code";
  return "Task";
}

// Use concrete acceptance cases only when the input supplies enough context.
function specificCheck(kind: keyof typeof profiles, text: string) {
  if (kind === "Debug" || kind === "Code") {
    if (/\b(checkout|orders?|payments?)\b/i.test(text) && /double[- ]?(?:tap|click)|(?:click|tap)\w* twice/i.test(text)) {
      return "Run a regression test with simulated payments. Compare one tap with two rapid taps on fresh carts. Verify one order per cart, then check that a declined payment can be retried.";
    }
    if (/\b(migrat\w*|backfill)\b/i.test(text)) return "Test the migration on a disposable copy. Compare row counts and a representative record, then exercise rollback and verify the original data.";
    if (/\b(login|log in|sign in|sign-in)\b/i.test(text)) return "Test successful sign-in, a rejected attempt and a retry. Check the final session state and destination each time.";
    if (/\b(mobile|responsive|overflow)\b/i.test(text)) return "Compare a narrow mobile viewport with desktop. Check for horizontal overflow, clipped text and unreachable controls.";
  }
  if (kind === "Website" && /\b(pricing|prices?|plans?)\b/i.test(text)) return "Verify each price and limit against the source, test the plan links on mobile and check the canonical URL and indexing settings.";
  if (kind === "Draft" && /\b(X|Twitter|tweets?)\b/i.test(text)) return "Check the dates and claims. Count each post against the requested limit or 280 characters, allowing 23 per link. Leave everything unpublished and unscheduled.";
}

export function optimizePrompt(request: string, detail: "auto" | "brief" | "review" = "auto", project?: string) {
  const cleaned = cleanRequest(request);
  const kind = profile(cleaned);
  const goal = improvementGoal(cleaned, project) ?? cleaned;
  const [approach, defaultCheck] = profiles[kind];
  const method = kind === "Question" && /\b(compare|versus|vs|better|or)\b/i.test(goal)
    ? "Lead with a recommendation for this situation. Explain the deciding tradeoff and when the other option would win."
    : approach;
  const check = specificCheck(kind, goal) ?? defaultCheck;
  const constraints = goal.split(/(?<=[.!?])\s+|[;\n]+|,\s+(?=(?:but )?(?:keep|only|without|never|don.t|do not)\b)/i)
    .map(s => s.trim()).filter(s => /\b(keep|only|without|never|don['’]t|do not|must|avoid|no|under|at most|at least|preserve|unchanged|exactly)\b/i.test(s));
  const vague = /^(?:(?:please|just) )?(?:fix|improve|optimi[sz]e|make) (?:it|this|that)(?: (?:better|good|amazing|work))?[.!]*$/i.test(goal);
  if (kind === "Proposals" || kind === "References") {
    const sources = sourcesFor(goal);
    const references = sources.length ? "Reference starting points\n" + sourceBrief(sources) : "";
    const prompt = goal.includes(DESIGN_COMPARE) && goal.includes(DESIGN_STOP)
      ? goal : [goal, method, references, kind === "Proposals" && SOURCE_RULE, check].filter(Boolean).join("\n\n");
    return { kind, goal, constraints: [...constraints, check], prompt, vague: false, check };
  }
  const review = detail === "review" && !["Rewrite", "Question"].includes(kind);
  const inspiration = !["Draft", "Question", "Rewrite"].includes(kind) && usesDesignReferences(goal) && !goal.includes(SOURCE_RULE)
    ? [sourceBrief(sourcesFor(goal)), SOURCE_RULE].filter(Boolean).join("\n") : "";
  const prompt = goal ? [
    goal,
    vague ? "Identify the target and the observable problem from context. If either is missing, ask one focused question before changing anything." : method,
    ...(inspiration ? [inspiration] : []),
    ...((detail === "brief" || (kind === "Question" && detail === "auto")) && !["Draft", "Rewrite"].includes(kind) ? [] : [check]),
    ...(review ? ["Review the result twice. First check each requirement, then look for a counterexample. Repair any failure and repeat both checks before reporting."] : []),
  ].join("\n\n") : "";
  return { kind, goal, constraints, prompt, vague, check };
}
