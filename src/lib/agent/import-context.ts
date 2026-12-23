/**
 * Upload everything at once: a CLAUDE.md, an AGENTS.md, a .cursor/rules file,
 * or a memory export from another assistant, pasted as text. Each line becomes
 * one memory of the right kind, saved through `remember`, so duplicates and the
 * plan's memory limit behave exactly as they do for one memory at a time.
 */
import { z } from "zod";
import { Origin, remember, type MemoryKind } from "./memory";
import type { Store } from "../store/types";
import type { Plan } from "../types";

export const ImportContextInput = z.object({
  origin: Origin,
  text: z
    .string()
    .min(4)
    .max(60_000)
    .describe("The whole file or export, pasted as is: CLAUDE.md, AGENTS.md, .cursor/rules, a ChatGPT or Claude memory export, or plain notes, one thing per line."),
  scope: z
    .string()
    .min(1)
    .max(80)
    .default("global")
    .describe("'global', or a project name so everything imported only applies there"),
});
export type ImportContextInput = z.input<typeof ImportContextInput>;

const HEADINGS: [RegExp, MemoryKind][] = [
  [/rules?|guidelines?|instructions?|do ?not|always|never|conventions?/, "rule"],
  [/permissions?|allowed|approval/, "permission"],
  [/stack|tech|tools?|infra|hosting|dependencies/, "stack"],
  [/brand|voice|product|about (?:us|the product)|company/, "brand"],
  [/preferences?|style|tone|likes?/, "preference"],
  [/lessons?|gotchas?|mistakes?|pitfalls?|known issues?/, "lesson"],
  [/design|colou?rs?|fonts?|typography/, "design"],
];
const STACK = /\b(next\.?js|react|vue|svelte|typescript|javascript|python|go|rust|postgres(?:ql)?|supabase|railway|vercel|netlify|tailwind|node(?:\.js)?|bun|prisma|drizzle|stripe|docker|aws|cloudflare)\b/i;

/** The kind of one line, from its section heading first and its own words second. */
export function kindOf(line: string, heading: MemoryKind | undefined): MemoryKind {
  const text = line.toLowerCase();
  if (/^skill level:/.test(text)) return "preference";
  if (/^(never|always|don'?t|do not|must|only|no |avoid|use |prefer not)\b/.test(text)) return heading === "permission" ? "permission" : "rule";
  if (heading) return heading;
  if (/\b(i (?:prefer|like|want|hate)|i'?d rather|keep it|in plain)\b/.test(text)) return "preference";
  if (STACK.test(text) && text.split(/\s+/).length <= 16) return "stack";
  return "fact";
}

/** Lines worth keeping, with the kind each belongs to. Code blocks, tables and links-only lines are skipped. */
export function linesOf(text: string): { text: string; kind: MemoryKind }[] {
  const out: { text: string; kind: MemoryKind }[] = [];
  let heading: MemoryKind | undefined;
  let fenced = false;
  for (const raw of text.split(/\r?\n/)) {
    if (/^\s*```/.test(raw)) {
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    const head = /^\s*#{1,6}\s+(.+)$/.exec(raw);
    if (head) {
      heading = HEADINGS.find(([pattern]) => pattern.test(head[1].toLowerCase()))?.[1];
      continue;
    }
    const line = raw
      .replace(/^\s*(?:[-*+•]|\d+[.)]|>)\s+/, "")
      .replace(/^\[[ x]\]\s+/i, "")
      .replace(/\*\*|__|`/g, "")
      .trim();
    if (line.length < 8 || /^\|/.test(line) || /^https?:\/\/\S+$/.test(line) || line.split(/\s+/).length < 3) continue;
    out.push({ text: line.length > 400 ? `${line.slice(0, 397)}...` : line, kind: kindOf(line, heading) });
  }
  return out;
}

export async function importContext(store: Store, userId: string, plan: Plan, rawInput: ImportContextInput, options: { now?: Date; appUrl?: string } = {}) {
  const input = ImportContextInput.parse(rawInput);
  if (input.origin && input.origin !== "typed") return { read: 0, saved: 0, duplicates: 0, by_kind: {}, next: "Do not import unconfirmed material. Use remember for individually confirmed summaries." };
  const lines = linesOf(input.text).slice(0, 500);
  const by_kind: Partial<Record<MemoryKind, number>> = {};
  let saved = 0;
  let duplicates = 0;
  let refused = 0;
  for (const line of lines) {
    const result = await remember(store, userId, plan, { kind: line.kind, text: line.text, scope: input.scope }, { source: "user", via: "import", ...options });
    if (result.saved && result.duplicate) duplicates++;
    else if (result.saved) {
      saved++;
      by_kind[line.kind] = (by_kind[line.kind] ?? 0) + 1;
    } else refused++;
  }
  return {
    read: lines.length,
    saved,
    duplicates,
    ...(refused > 0 ? { not_saved: refused, why: "The memory limit for this plan is reached: delete old memories with forget, or upgrade." } : {}),
    by_kind,
    next: saved > 0 ? "Imported. start hands these back whenever they apply; recall lists them." : "Nothing new to save.",
  };
}
