import { captureFor } from "./reference-captures";
import { sites } from "./design-references";
import { referenceOrder } from "./reference-order";

// The first group rotates through the opening slots. Choose by the product decision
// a visitor can examine, never by domain availability or directory membership.
export const picks = [
  "commits", "oss", "comments",
  "tact", "tcg", "semver", "choose", "flutter-dev", "gleam-run", "dlang-org", "buildkite",
  // Hardware launches, developer onboarding, search and local shopping.
  "teenage-engineering", "railway", "apple", "groq", "nothing-tech", "github-docs",
  "typst-app", "raspberrypi", "tella", "tldraw-dev", "ikea", "kagi",
  // Product comparison, pricing and trust.
  "fairphone", "browserless-io", "deepnote", "ouraring", "mux", "lemonsqueezy",
  "brave", "rabbit-tech", "fastmail", "protolabs",
  // Developer navigation, editors, AI evaluation and documentation.
  "base-ui", "tiptap-dev", "redis-io", "modal", "firefox", "marimo-io", "deepwiki",
  "mockdown-design", "coderabbit-ai", "heroui", "artificialanalysis-ai", "yaak-app",
  "affine-pro", "openwebui", "nango-dev", "producthunt", "evilmartians", "python",
  "surrealdb", "builder-io", "braintrust-dev", "jsfiddle-net",
  // Product discovery, pre-purchase decisions and configuration.
  "allbirds", "xometry", "sendcutsend", "gymshark", "brooklinen", "lecreuset",
  "kleankanteen", "stickergiant", "article", "rains", "tentree", "biritemarket",
];

const bySlug = new Map(sites.map(site => [site.slug, site]));
export const featured = picks.flatMap(slug => bySlug.get(slug) ?? []);
export function landingOrder(seed: string) {
  const lead = referenceOrder(featured.filter(captureFor), seed);
  return [...lead, ...referenceOrder(featured.filter(site => !lead.includes(site)), seed)];
}
