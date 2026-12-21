# Reviewing a design reference

## First-party inspection

1. Open the public first-party page. Verify the identity, final HTTPS address and subject. Reject ambiguous brands, tracking parameters, login walls and third-party captures. Check the canonical domain against existing brands and aliases. Treat a new launch or screen as detail under the existing site.
2. Inspect wide and phone layouts. The initial pass used 1300 × 900 and 390 × 844 Chromium viewports with scripts off. Record the date of inspection separately from publication. Distinguish DOM order and computed font stacks from actual font downloads, licensed alternatives or a tested interaction.
3. Write original observations, an adaptable choice, its downside and a test. Keep flow labels descriptive. Do not imply a completed user journey. Draw only original abstract diagrams. No third-party imagery, code, copy, logos or fonts are accepted. Any future asset needs a separate provenance and redistribution review.
4. Preflight a small local JSON batch as described below. Once reviewed, add it under `src/data/references/` and include it explicitly in `reviewSites` in `src/lib/design-references.ts`. Run `node_modules/.bin/vitest run tests/design-references.test.ts` and `node_modules/.bin/playwright test tests/e2e/references.spec.ts` against the test build. The schema rejects extra fields, unreviewed rights, duplicate sites, nested domains and repeated analysis. Human review must still catch aliases, paraphrased duplicates, redirects, source drift and rights issues.
5. Review the actual link, narrow layout, diagram, adaptation and copied brief before merge. Remove or refresh outdated observations. Count only accepted sites. No runtime source crawling or automatic publication.

## Local preflight

Use `src/data/references/public-services-and-commerce.json` as the field guide. Prepare 1–25 public records in a separate JSON array outside the registry, at most 128 KiB. Run `node_modules/.bin/tsx scripts/check-references.ts path/to/candidates.json`. This reads local data only, combines it in memory with all published entries, and reports the current and possible future counts. A passing result grants no approval. Never import an issue body as executable code.

- `canonical` is the editorial site key. Use the reviewed root, such as `github.com` for `docs.github.com`. Reserve known alternate domains in `aliases`. This version accepts two-label roots only. Hold domains requiring a longer public suffix for review instead of collapsing unrelated sites under a suffix. Check regional mirrors and parent brands manually.
- `checked` records the UTC inspection day. `observed` contains only the two viewport observations and the CSS font request. Reject an empty response, an access challenge, or an apparent default browser font that cannot be attributed to the site. The `proposal` is an editorial hypothesis, including any sequence to try.
- `evidence` records the method, sampled widths and asset boundary. The only allowed art comes from the original SVG primitives in `src/components/reference-sketch.tsx`. The external URL is evidence of a page, never evidence of a license. Verify new artwork independently in the diff. No screenshot, font, HTML or outside asset field is accepted.
- A validator can detect reused normalized notes and declared aliases. It cannot prove editorial independence, rights, page identity or accuracy. Recheck each of those before adding the batch to the explicit import list.

## Publisher studies · 21 December 2026 review

Keep this path separate from direct inspection. The [OpenDesignMD terms](https://opendesignmd.com/terms/) permit guide access by tools and text reuse with the [MIT notice](https://opendesignmd.com/licenses/). Review only small batches. Stop on throttling or a conflicting notice. Use the [published index](https://opendesignmd.com/api/designs.json) for discovery. Do not import images, fonts, logos, markup, scripts, generated previews, tracking parameters or raw Markdown. Each selected guide must identify the same domain, link that license, and support the actual layout and typography notes. Check limitations and any inherited terms manually.

The `reported` summaries in `src/data/references/opendesignmd.json` are condensed adaptations. Retain [the complete notice](../public/reference-notice.txt) with them, including both Fudge and VoltAgent copyright lines. Each original guide is at `https://opendesignmd.com/designs/{slug}/DESIGN.md`. The index supplies the publisher update date. The file digest fixes the reviewed bytes. Neither date establishes when the page was captured. Preserve source and license links when handing off a brief. The site's own assets and brand are outside this grant.

### Held sources

- [VoltAgent at 990a5dc](https://github.com/VoltAgent/awesome-design-md/blob/990a5dcc995de6690a4af28ad65c2cad0b2eb475/LICENSE) lists MIT at root. Of 134 guides, 50 contain a [getdesign.md license](https://getdesign.md/license) reference restricting redistribution and competing directories. Hold the entire set pending clarification.
- [Duply at fe8fdae](https://github.com/Duply-AI/design-md/blob/fe8fdae011d7bbf3dec7671cea16ebd45cc86c37/LICENSE) specifies CC BY 4.0 with attribution for 311 analyses and MIT for tooling. The linked [terms, section 3](https://duply.ai/terms) restrict redistribution as a competing library. Hold this set too. No material from either repository was used for the studies.

### Reproduce the inventory

With the locked install, use `node scripts/reference-inventory.mjs INDEX VOLT_TREE DUPLY_TREE GUIDES 1`. Supply local JSON from the published index and GitHub recursive Git trees at the two full revisions pinned in the script. The optional GUIDES directory contains each reviewed file named by slug without an extension. The optional final number selects a 25-domain group for manual research. No network access or modifications occur. Treat the source index as mutable. Compare its SHA-256 before using the snapshot counts.

At index SHA-256 `fcc4013c0d702b8d1843fc643ec0d7402a93c08dad87ae6b87586d162f9f7f65`, ICANN grouping via `tldts-icann` 7.6.4 reduced 1,186 hosts to 1,104 roots. Sequential exclusions were 29 already represented (including aliases), 11 complex roots, 156 potential held-provider matches and 63 unmatched identities. This leaves 845 **unreviewed** roots. Hosts and slugs alone cannot prove ownership or rights. Even if every one qualified, 39 + 845 = 884. At least 116 more independent sources or resolved holds would be needed for 1,000. Revisit the counts after each release.
