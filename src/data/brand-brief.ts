/**
 * The one brief the site is designed from.
 *
 * `scripts/generate-brand.ts` feeds this to `design_page` and commits the output;
 * `tests/brand.test.ts` feeds the same brief to the same handler and proves the
 * committed tokens still match. Change the brief, run `npm run brand`, and the
 * generated type, palette, spacing, container, radii and section order change
 * with it; the self-hosted fonts, icon and OG face are applied from that spec.
 */
export const BRAND_BRIEF = {
  brief: "Tact gives coding agents design judgement: deterministic fonts, colour, copy, layout and CRO",
  page_type: "saas_landing",
  goal: "signup",
  industry: "design tools",
  audience: "AI coding agents and the developers who run them",
  vibe: "editorial, premium, confident",
  scheme: "dark",
  max_sections: 8,
  // Ranked look 2: Newsreader with Inter Tight on espresso and amber. Each
  // variation is a different deterministic pairing; change it and regenerate.
  variation: 2,
  // Pinned: better matching for other briefs must not restyle this site.
  direction: "neutral",
  font_pair: "newsreader-inter-tight",
  palette: "black-coffee",
  layout: "saas-hero-proof-cta",
} as const;
