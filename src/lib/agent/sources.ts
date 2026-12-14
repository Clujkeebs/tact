import { z } from "zod";
import { safeFetchHtml, UnsafeUrlError } from "../fetch-safe";
import { cleanText, cutText } from "./memory";

/**
 * Source checking: before an agent states an outside fact, it fetches the page
 * the fact came from and confirms the quoted words are really there.
 *
 * Uses the same SSRF-safe fetcher as audit_page (public hosts only, redirects
 * re-checked, size and time capped, HTML only). Matching is on normalised text,
 * so whitespace, case and curly quotes do not cause false misses.
 */

export const CheckSourcesInput = z.object({
  sources: z
    .array(
      z.object({
        url: z.string().url().max(2048),
        quote: z.string().trim().min(3).max(500).optional().describe("Exact words the claim relies on"),
      }),
    )
    .min(1)
    .max(5),
});
export type CheckSourcesInput = z.input<typeof CheckSourcesInput>;

export function normaliseText(value: string): string {
  return value
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”‟]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/&nbsp;| /g, " ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " };

export function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (_, name: string) => ENTITIES[name] ?? " ");
}

function titleOf(html: string): string | null {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  // A stranger's page title: control and direction characters go, and the cut never lands inside a character.
  return match ? cutText(cleanText(normaliseText(htmlToText(match[1]))), 160) || null : null;
}

export type SourceVerdict = "confirmed" | "quote_not_found" | "reachable" | "unreachable" | "blocked";

export interface SourceCheck {
  url: string;
  final_url: string | null;
  status: number | null;
  title: string | null;
  verdict: SourceVerdict;
  quote_found: boolean | null;
  note: string;
}

type Fetcher = typeof safeFetchHtml;

export async function checkSources(rawInput: CheckSourcesInput, options: { fetcher?: Fetcher; now?: Date } = {}) {
  const input = CheckSourcesInput.parse(rawInput);
  const fetcher = options.fetcher ?? safeFetchHtml;
  const checks: SourceCheck[] = await Promise.all(
    input.sources.map(async ({ url, quote }): Promise<SourceCheck> => {
      try {
        const page = await fetcher(url, { timeoutMs: 8000, maxBytes: 1_500_000, userAgent: "TactSourceCheck/1.0" });
        const ok = page.status >= 200 && page.status < 400;
        const text = normaliseText(htmlToText(page.html));
        const found = quote ? text.includes(normaliseText(quote)) : null;
        const verdict: SourceVerdict = !ok ? "unreachable" : found === null ? "reachable" : found ? "confirmed" : "quote_not_found";
        return {
          url,
          final_url: page.finalUrl,
          status: page.status,
          title: titleOf(page.html),
          verdict,
          quote_found: found,
          note:
            verdict === "confirmed"
              ? "The quote appears on the page. Cite this URL next to the claim."
              : verdict === "quote_not_found"
                ? "The page loads but the quote is not in its HTML. It may be paraphrased, rendered by JavaScript, or wrong: do not state it as fact until you find the exact source."
                : verdict === "reachable"
                  ? "The page loads. Pass a quote to confirm a specific claim."
                  : `The page answered ${page.status}. Find another source.`,
        };
      } catch (error) {
        const blocked = error instanceof UnsafeUrlError;
        return {
          url,
          final_url: null,
          status: null,
          title: null,
          verdict: blocked ? "blocked" : "unreachable",
          quote_found: null,
          note: blocked ? `Refused: ${(error as Error).message}` : "The page could not be fetched (timeout, not HTML, or network error). Find another source.",
        };
      }
    }),
  );
  return {
    checked_at: (options.now ?? new Date()).toISOString(),
    confirmed: checks.filter((check) => check.verdict === "confirmed").length,
    total: checks.length,
    sources: checks,
    rule: "Only state an outside fact as true when its source is confirmed. Otherwise say it is unverified or leave it out.",
  };
}
