/** Shared by the browser and finish. Only check properties that can actually
 * be measured from the answer. Never infer whether a factual claim is true. */
export type ResponseRule =
  | { type: "words" | "characters" | "bullets" | "posts"; op: "min" | "max" | "exact"; count: number; each: boolean }
  | { type: "include" | "avoid"; phrase: string }
  | { type: "json" | "links" | "hashtags" | "emoji" };

export const RESPONSE_LIMIT = 12000;
export const RESPONSE_ATTEMPTS = 3;
const numbers = ["zero","one","two","three","four","five","six","seven","eight","nine","ten","eleven","twelve"];

/** A list bounded in size and containing no text from the answer. */
export function responseRules(request: string): ResponseRule[] {
  const rules: ResponseRule[] = [];
  const withoutQuotes = request.replace(/(?:```[\s\S]*?```|["“`][^"”`\n]*["”`])/g, " ");
  if (/\b(?:edit|rewrite|optimi[zs]e|improve) (?:my|this|the|a) (?:ai )?prompt\b/i.test(withoutQuotes)) return [];
  const numeric = /\b(under|fewer than|less than|at most|no more than|up to|at least|more than|over|exactly|max(?:imum)?(?: of)?|limit(?:ed)? to|in|give me|write|return|list|provide|use)\s+(\d{1,5}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)[ -]+(words?|characters?|bullet points?|bullets?|(?:x |twitter |linkedin )?posts?|tweets?)\b(\s+(?:each|per (?:item|bullet|line|post)))?/gi;
  for (const m of withoutQuotes.matchAll(numeric)) {
    const before = withoutQuotes.slice(Math.max(0, m.index - 35), m.index);
    if (/\b(?:do not|never|don['’]t|avoid) $/i.test(before)) continue;
    const prefix = m[1].toLowerCase();
    const n = Number.isFinite(Number(m[2])) ? Number(m[2]) : numbers.indexOf(m[2].toLowerCase());
    const type = /^bullet/i.test(m[3]) ? "bullets" : /^word/i.test(m[3]) ? "words"
      : /^character/i.test(m[3]) ? "characters" : "posts";
    const less = /^(under|fewer than|less than)$/.test(prefix);
    const more = /^(more than|over)$/.test(prefix);
    const op = more || prefix === "at least" ? "min" :
      less || /^(at most|no more than|up to|max|limit)/.test(prefix) ? "max" : "exact";
    // "Write 5 words about ..." is a count. A quoted example is not.
    if (less && !n) continue;
    rules.push({ type, count: n + Number(more) - Number(less), op, each: type !== "bullets" && type !== "posts" && (!!m[4] || /\beach(?: (?:item|bullet|line|post))? $/i.test(before)) });
  }
  for (const m of request.replace(/```[\s\S]*?```/g, "").matchAll(/\b((?:don['’]t|do not|never) (?:use|mention|include)|avoid|exclude|include|mention|must contain)\s+["“`]([^"”`\n]{1,80})["”`]/gi)) {
    rules.push({ type: /^(include|mention|must contain)$/i.test(m[1]) ? "include" : "avoid", phrase:m[2] });
  }
  const positive = withoutQuotes.replace(/\b(?:don['’]t|do not|never|avoid|without|no) [^.,;!?\n]*?\bjson\b/gi, "");
  if (/\b(?:return|output|reply (?:in|with)|respond (?:in|with)|only|as) (?:valid |raw |strict )?json\b|\bjson only\b/i.test(positive)) {
    rules.push({ type: "json" });
  }
  for (const m of withoutQuotes.matchAll(/\b(?:no|without|avoid|exclude|(?:don['’]t|do not|never) (?:use|include)) (?:any )?(hashtags?|links?|urls?|emojis?)\b/gi)) {
    rules.push({type: /^emoji/i.test(m[1]) ? "emoji" : /^hash/i.test(m[1]) ? "hashtags" : "links"});
  }
  return [...new Map(rules.map(r => [JSON.stringify(r), r])).values()].slice(0, 8);
}

export function describeRule(rule: ResponseRule): string {
  switch (rule.type) {
    case "include": return `Include “${rule.phrase}”`;
    case "avoid": return `Avoid “${rule.phrase}”`;
    case "json": return "Return valid JSON only";
    case "links": return "No links";
    case "hashtags": return "No hashtags";
    case "emoji": return "No emoji";
    default: {
      const unit = rule.count === 1 ? rule.type.slice(0, -1) : rule.type;
      const op = { min:"At least", max:"At most", exact:"Exactly" }[rule.op];
      return `${op} ${rule.count} ${unit}${rule.each ? " per item" : ""}`;
    }
  }
}

type Result = { rule: string; pass: boolean; observed: string };
function inspect(rule: ResponseRule, text: string, bullets: string[]): Result {
  const check = (pass: boolean, observed: string): Result => ({ rule:describeRule(rule), pass, observed });
  if (!text) return check(false, "Empty response");
  switch (rule.type) {
    case "json":
      try { JSON.parse(text); return check(true, "Valid JSON"); }
      catch { return check(false, "Invalid JSON or extra text"); }
    case "include":
    case "avoid": {
      const found = text.toLowerCase().includes(rule.phrase.toLowerCase());
      return check(rule.type === "include" ? found : !found, found ? "Found" : "Absent");
    }
    case "links":
    case "hashtags":
    case "emoji": {
      const match = {
        links: /(?:https?:\/\/|www\.)\S+|\]\([^)]+\)/i,
        hashtags: /(?:^|\s)#[\p{L}\p{N}_]+/u,
        emoji: /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u,
      }[rule.type].test(text);
      return check(!match, match ? "Found" : "None found");
    }
    default: {
      const within = (n: number) => rule.op === "exact" ? n === rule.count : rule.op === "max" ? n <= rule.count : n >= rule.count;
      if (rule.type === "bullets") return check(within(bullets.length), `${bullets.length} found`);
      const drafts = text.split(/\n\s*\n/);
      if (rule.type === "posts") return check(within(drafts.length), `${drafts.length} found`);
      const unmarked = text.replace(/^\s*[-*+•]\s+(?=\S)/gm, "");
      const parts = rule.each ? (bullets.length ? bullets : drafts) : [rule.type === "words" ? unmarked : text];
      const sizes = parts.map(part => rule.type === "words" ? part.trim().split(/\s+/).filter(Boolean).length : Array.from(part.trim()).length);
      const misses = sizes.flatMap((n, i) => within(n) ? [] : [`#${i + 1} has ${n}`]);
      return check(!misses.length, !rule.each ? `${sizes[0]} found` : misses.length ? misses.slice(0, 5).join(", ") : `All ${parts.length} within limit`);
    }
  }
}

export function checkResponse(rules: ResponseRule[], answer: string, attempt = 1) {
  const text = answer.trim();
  const bullets = text.split(/\r?\n/).filter(line => /^\s*[-*+•]\s+\S/.test(line)).map(line => line.replace(/^\s*[-*+•]\s+/, ""));
  const results = rules.map(rule => inspect(rule, text, bullets));
  const missed = results.filter(item => !item.pass);
  const status = !rules.length ? "manual" : !missed.length ? "pass" : attempt >= RESPONSE_ATTEMPTS ? "stop" : "retry";
  const repair = missed.map(m => `- ${m.rule} (${m.observed})`).join("\n");
  const prompt = status === "retry"
    ? `Revise the previous answer. Keep the correct content and all original constraints. Fix these measured misses.\n${repair}\nReturn only the revised answer.`
    : status === "stop" ? `Stop automatic retries. Report the remaining limits and check for conflicting instructions.\n${repair}`
    : status === "manual" ? "Review the result against the original request." : "All detected format checks passed. Verify meaning and accuracy separately.";
  return { status, results, prompt, attempt };
}
