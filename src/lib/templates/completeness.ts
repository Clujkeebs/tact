import type { PageKind } from "./types";

/**
 * What a page of each kind cannot do without. The audit reads craft and
 * markup; it gave a checkout with no expiry date an A. A template that lacks
 * one of these is not published, whatever its grade.
 */
type Need = [what: string, test: (html: string) => boolean];

const has = (pattern: RegExp) => (html: string) => pattern.test(html);
const count = (pattern: RegExp, least: number) => (html: string) => (html.match(pattern) ?? []).length >= least;

const NEEDS: Partial<Record<PageKind, Need[]>> = {
  checkout: [
    ["an email field", has(/autocomplete="email"/)],
    ["a total", has(/class="sum-row total"/)],
    // A free booking takes no card, but then it needs somewhere to go.
    ["complete card fields, or an address for a free booking", (html) => (/>To pay</.test(html) ? /autocomplete="street-address"/.test(html) : ["cc-number", "cc-exp", "cc-csc", "cc-name"].every((name) => html.includes(`autocomplete="${name}"`)))],
    ["an address when something is delivered", (html) => !/>Delivery</.test(html) || /autocomplete="postal-code"/.test(html)],
    ["no second action in the header", (html) => !/<header class="nav">(?:(?!<\/header>).)*class="btn/s.test(html)],
  ],
  dashboard: [["records", has(/class="db-table"/)], ["one thing to do now", has(/class="db-now"/)], ["a sample data mark", has(/Sample data/)]],
  ecommerce_pdp: [["a price", has(/class="price"/)], ["a buying form", has(/class="buy"/)]],
  careers: [["roles", count(/class="en-apply"/g, 2)], ["terms for each role", count(/class="en-terms"/g, 2)]],
  changelog: [["dated updates", count(/class="en-date"/g, 3)]],
  blog: [["linked, dated articles", (html) => count(/href="#article-\d/g, 3)(html) && count(/class="en-date"/g, 3)(html)]],
  pricing: [["prices", count(/class="tier/g, 3)]],
};

/** The parts a page of this kind is missing. Empty when it is complete. */
export function missingParts(kind: PageKind, html: string): string[] {
  return (NEEDS[kind] ?? []).filter(([, test]) => !test(html)).map(([what]) => what);
}
