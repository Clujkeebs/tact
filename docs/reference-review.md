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

### December 22 inventory update

The same index now overlaps 374 published roots. The complex, held and ambiguous groups remain at 11, 156 and 63 respectively. The other 500 roots remain outside this edition. Of 845 candidates, 427 passed initial text and destination screening. Further exclusions for attribution ambiguity, related products, unavailable sites, unusable excerpts or inadequate palettes left 345 additions in studies.json. Three additional direct reviews cover US weather, energy and archive services. The resulting registry has 17 direct inspections and 370 guide adaptations. Even accepting all 500 remaining candidates would leave 9,113 more distinct sites to source for 10,000.

**Repeatable review**

1. Use the offline inventory above to screen roots before looking at guide content. Check current terms separately. Never render a guide as Markdown. For the automated group, select short sentences about structure and typography, three component labels and a pair of suggestions from Preserve and Avoid. Exclude script fragments, commands, copied brand requirements, access challenges and conflicting providers. Select three numeric color values from the guide for an original study. Retain the complete notice. No third-party asset rights follow from these text checks.
2. Verify the public destination separately. This batch used bounded public HTTPS reads of root HTML with a 64 KiB title window, same-root or www redirects only, public IPv4 checks, a pinned resolution per hop and no cookies or scripts. Reject parking, shutdown, error or challenge pages. Review related organizations even if the root differs. Keep receipts local. A title match establishes neither ownership nor rendered appearance.
3. For independent entries, inspect the exact first-party URL at 1300px and 390px with scripts off and limited CSS. Record original observations and uncertainty. Keep proposals and tradeoffs separate. Preflight each local group of at most 25 with scripts/check-references.ts before approving any registry changes. No server fetch, scheduler or public import endpoint is needed.
4. For a full offline replay after staging, append a local receipt file after the page number in the inventory command. Each JSON line is a pair of root and [final HTTPS URL, title]. Failed candidates may have an error string instead. The verifier checks destination identity for the new studies and matches excerpt text, palette and SHA-256 to the local guide. Run registry, sitemap and browser tests. Confirm the deployed count, last page, filters, seeded Shuffle, mobile study dimensions, credit links and handoff before counting anything live.

### Independent discovery, December 22

Two public metadata sources provide leads for independent review. Neither licenses content from the sites it lists.

* [ROR data dump terms](https://ror.readme.io/docs/data-dump) dedicate registry metadata to CC0 1.0. Use the [official 2.17 release, December 14](https://github.com/ror-community/ror-data/blob/a63a96024ffd0f20fb3c8495ca88a36464b29979/v2.17-2026-12-14-ror-data.zip). Select active organizations with a single simple HTTPS homepage and country code.
* [CISA dotgov-data](https://github.com/cisagov/dotgov-data/blob/d8bc4d68dc88e7e146975069f8f49a77910c4d74/README.md) publishes [current-full.csv](https://github.com/cisagov/dotgov-data/blob/d8bc4d68dc88e7e146975069f8f49a77910c4d74/current-full.csv) under [CC0 1.0](https://github.com/cisagov/dotgov-data/blob/d8bc4d68dc88e7e146975069f8f49a77910c4d74/LICENSE). A registration may have no public page. The script ignores contacts. Never commit the source files or forward them to a client.
* Excluded [CNCF generated landscape](https://github.com/cncf/landscape/blob/d90a116a2263315b11e11f950784360db12c30fe/README.md#license) from this intake. Its license distinguishes third-party data and logos.

After the locked Node install, run the following locally with the two pinned files. Python 3 uses only standard libraries. No network access, automatic publishing or task scheduling is involved.

```sh
python3 scripts/test-discover-references.py
python3 scripts/discover-references.py /path/to/ror.zip /path/to/current-full.csv --country FI --sector nonprofit --page 1
```

Reports contain at most 25 unverified roots with their source, country code, classification and record ID. Drop filters for global counts. Both SHA-256 checks must pass. Keep the same snapshots and gallery revision while paging. Recalculate after publication. Use the first-party inspection procedure above before drafting any public entry. A pool match is never a license, a screenshot, a verified page, or permission to crawl.

At the 387-site baseline the two snapshots contained 153,858 ROR and 17,294 CISA records. Screening excluded 3,955 inactive, 111,018 complex or incomplete, 6 suffix-only, 238 overlapping the current gallery and 5,534 duplicate records. That left 50,401 discovery candidates across 217 country or territory codes (37,075 ROR and 13,326 CISA). The screen uses the ICANN root plus normalized root labels and organization names. It deliberately skips nested hosts, complex suffixes and ambiguous fields. This biases geographic coverage. Unrelated namesakes can be excluded and aliases or common ownership can still escape detection. Inspect each destination independently. No acceptance rate is implied.

For the first pilot, 24 deliberately selected public homepages from the registry files were considered. Eleven had usable material for original studies. Thirteen were held for blocked or moved pages, uncertain static rendering, canonical differences or organization overlap. Only a small, nonrandom sample was checked. After adding these studies, 50,390 discovery groups remain, including 37,064 from ROR and 13,326 from CISA. Matching propagates across shared labels and organization names before selecting a representative. For example, USA.gov and usa.edu are unrelated, but the first label rule conservatively suppresses the latter. A group is a review bucket, never proof that two institutions are related.

| First-party domain | Discovery record |
| --- | --- |
| moma.org | https://ror.org/05d6hsa78 |
| redcross.fi | https://ror.org/045thge14 |
| wwf.se | https://ror.org/043798m03 |
| caltech.edu | https://ror.org/05dxps055 |
| esa.int | https://ror.org/03wd9za21 |
| mcgill.ca | https://ror.org/01pxwe438 |
| harvard.edu | https://ror.org/03vek6s52 |
| berkeley.edu | https://ror.org/01an7q238 |
| usa.gov, fda.gov, sba.gov | Respective domain keys in the pinned CISA CSV |

### Batch review pilot

Use the pinned discovery process to select 2–25 entries in at least two groups. The [December 22 decision sheet](reference-pilot.json) records four deliberately chosen groups of six. The eight study fields to review together are the three observations, adaptation, tradeoff and three inspection steps in [institutions.json](../src/data/references/institutions.json). Join on canonical root. Only approved direct studies belong there. [Explore real sites](../src/data/explore-sites.json) is a separate list of at most 25 approved destinations. It contributes no study, page, image, brief or sitemap entry. Links disappear 30 days after the UTC check date unless independently rechecked. Remove invalid entries and retire their discovery reservations when appropriate.

1. Check first-party identity and applicable terms. For this pilot an operator checked only the selected HTTPS www roots, with public IPv4 screening, pinned resolution, three concurrent reads at most, 9 seconds and 1.8 MB per response. No cookies or redirects. Do not bypass refusals. Keep only permitted temporary snapshots in a private local folder and discard after review. Never commit HTML, CSS, screenshots, customer data or raw measurements.
2. Supply a local JSON list with root, group, record (ROR link or CISA key) and observed integer HTTP status. Use note "missing-title" for a 200 response with no title. Cache HTML under each successful root name. The optional CSS map maps an exact first-party stylesheet URL to the SHA-256 hex of that URL, used as a local filename. Save at most four permitted stylesheets per site at the same size bound.
3. Run the quick check first. Supplying a recorded sha256 binds the HTML bytes, not stylesheets or future page state. A review result means eligible for inspection only. The optional Chromium pass replays local files offline with scripts and service workers disabled and measures heading styles, offsets, navigation and document widths. Treat its output as untrusted local data. Never paste source text into a handoff.

```sh
node scripts/review-tranche.mjs manifest.json /path/to/cache
node scripts/review-tranche.mjs manifest.json /path/to/cache styles.json
```

4. Check the actual evidence before writing original observations. Record uncertainty or hold the entry. Verify link-only identities separately. Run check-references.ts before adding studies, then the pilot, registry and gallery browser tests. Confirm the production count independently of any link count.

The 24-root preflight took 7.9 seconds. Eight redirects, one missing title and one denial were held. Fourteen destinations progressed to a limited two-width render. Nine supported a full study, five only a directory link. Initial capture through study preflight took about 142 seconds of elapsed time, with rendering and editing overlapping. This excludes selection, tooling, replay, CI and deployment. The sample deliberately favors known institutions and cannot predict the yield of the full registry. Keep future batches stratified, time each step and reuse unchanged local receipts within a review. Merge multiple reviewed groups into a single release to amortize CI. Preserve evidence gates on each group.

## Combined field review, 22 December 2026

[Decision log](reference-edition.json) · [Published notes](../src/data/references/field.json)

Eleven supervised groups of 24 public institutional roots yielded 113 studies from 264 candidates. Education is overrepresented. The directory remains separate with five links at review time. A hold never becomes a directory link automatically.

Each row identifies the discovery record and group. Status 0 means no usable response within limits. For selected rows the hash covers the original HTML only. Widths and rounded CSS heading sizes are ordered desktop then phone. Heading indexes are zero-based within each viewport's visible heading sample. Navigation observations refer to sampled document order. Static captures omit scripts, external styles, fonts and media, so even a measured overflow is a reason to recheck, not a conclusion about the interactive page. The diagrams use editorial colors. No source pages or styles ship.

The 11 bounded capture runs took 394.3 seconds summed, including 134.6 seconds for initial preflights. Two isolated contexts replay cached pages at a time. Groups 7–11 took 97, 99, 32, 107 and 78 seconds respectively for offline measurement including browser start. Two additional offline groups retried 11 incomplete measurements without repeating network requests. One later incomplete render stayed on hold. Timings exclude authoring, selection, CI and deployment. Reuse the decision log to skip unchanged holds and prioritize reviewing destination changes and incomplete styles separately before requesting another capture.

## Regional review, 22 December 2026

[Decisions for every candidate](reference-regional.json) · [109 original studies](../src/data/references/regional.json)

Sixteen groups of 24 produced studies from 30 registry countries. Country denotes the discovery record's location. It makes no claim about an audience, language or hosting region. The five directory links remain separate. Before selection, exclude the prior decision logs as well as published and reserved roots. Recheck canonical host, identity, content and aliases before accepting any study.

- The supervised capture used up to three workers, only one request at a time per origin and a 350 ms delay before each request. No redirects were followed. Public HTTPS homepages and up to four local stylesheets per site were size limited. The capture steps summed to 804.1 seconds including 360.6 for initial checks. They overlapped offline review.
- 211 pages with titles reached local preflight. Among all 384 candidates, 111 redirected. Review those destinations separately before adding any new approved root. Never follow arbitrary redirects into the cache.
- A missing static heading now rules out a scripts-off study before opening Chromium. Nine of the 211 snapshots had no heading candidate, including four measured before the filter was introduced. A match alone earns no credit. Confirm desktop and phone headings, document widths, navigation and actual subject. Check the title even on HTTP success. An invalid-address response in Japanese returned 200.
- Groups 12–16 took 47, 44, 84, 105 and 88 seconds for sequential offline replay with up to two contexts each. Of four incomplete renders across the edition, local retry recovered three measurements. Two still exceeded the width limit and one passed. No second source request was made.
- The log includes 275 holds. Width and type holds describe the limited cache. Rendering with site scripts and full external resources may differ. No screenshots, source HTML, page scripts, remote fonts or third-party styles ship in the registry.

## Reviewing a held redirect, 22 December 2026

Use the [destination log](reference-routes.json) alongside [the studies](../src/data/references/routes.json). Batch zero holds addresses excluded before destination replay. A previously held redirect can enter review only after checking the identity and approving the final public HTTPS URL. Reserve the root against all published names and aliases. Never treat locale paths or removing www as extra sites.

The optional manifest field `destination` is the exact approved address for local replay. The reviewer accepts only the bare root or its www host and a simple path up to three segments. It rejects userinfo, query strings, fragments, other hosts, explicit ports and normalized path tricks. During offline measurement only that document and up to four pinned styles from the same origin can load. No network resolver or redirect follower was added to Tact. Check the publisher identity again at the destination. Hold uncertain cases, even on HTTP success.

The supervised first pass checked 111 prior redirects without following them. Of these, 22 changed host beyond the approved pair, five paths were held, and two were unavailable. The other 82 addresses were checked separately alongside 144 fresh selections. Each batch used up to three workers and a 350 ms delay before each request, with one request at a time per origin. The first pass took 66.84 seconds. The next ten preflights summed to 186.9 seconds, included in 461.3 seconds of capture with styles. Offline replay and editorial review overlapped capture. Keep these timings separate.

The resulting [82 studies](../src/data/references/routes.json) include 32 recovered destinations and 50 fresh sites. Across the 226 destination and fresh checks, 170 pages reached static review. Eight had no heading candidate. Ten offline batches took 770 seconds combined, with two isolated contexts drawing from a shared local queue. A 15-second cached retry paired one incomplete measurement with a control, yielding 162 two-width measurements in total. Of those, 46 had excessive horizontal overflow and 26 had uncertain fallback type. Investigate incomplete styles first on a cached sample before widening collection.

The sampler stops after five visible headings and eight visible navigation labels. On synthetic documents with one heading, every fourth link hidden starting with the second, and 8, 180 or 1,062 links, the old and new outputs matched at 1300 and 390 pixels. Calls to getBoundingClientRect per width fell from 16 to 9, 317 to 12 and 1,860 to 12 respectively. These counts measure DOM work only. Browser startup, CSS layout and editorial effort still matter.

### Navigation and stylesheet checks

[Decisions](reference-navigation.json) cover 224 fresh roots in ten supervised groups and four cached rechecks. [Published studies](../src/data/references/navigation.json) include 63 fresh selections and three recoveries. All 66 measured 1300 and 390 pixels wide at those respective viewport widths. Five directory links remain separate. The headings and link order describe limited scripts-off renders. They do not certify a live workflow, fonts loaded, or accessibility.

Of the 46 prior overflow holds, 13 had missing local styles, six had external gaps, 23 had both, and four had neither in the declared non-print stylesheet links. This classification cannot diagnose live source defects. Three targeted replays kept the HTML digest fixed and changed the same-origin style selection within four slots. MACBA went from 3900 to 390 pixels, Grantmakers in the Arts from 908 to 390, and Illinois Action for Children from 640 to 390. The unchanged Connecticut Children's control stayed at 546 and remains held. Keep all prior receipts intact. Cached style digests identify the available file bodies, without implying every stylesheet was applied.

Use the offline shortlist in scripts/reference-styles.py on already screened paths before collecting CSS. Review layout, base and theme candidates ahead of plugin and icon sheets. It only ranks candidates. Independently validate origin, destination and file size. Retain the four-sheet budget and isolated offline contexts. Hold verification interstitials even on HTTP 200.

Fresh preflights took 172 seconds within 413.7 seconds of capture. Offline replay summed to approximately 696 seconds across 11 groups including 36 seconds for the rechecks. Work overlapped. The 134 fresh measurements plus four rechecks averaged about five seconds per page across both widths. Disabling GPU and software rasterization for two fresh groups showed no reliable speed advantage across different sites. Avoid drawing a speedup conclusion from fewer samples. Compare identical cached pages before changing runner defaults.

### Customer entry points

[Commerce decisions](reference-commerce.json) use the first-party domain as the discovery record. Each selected site counts once by the principal task studied in `entry`. The intake group is independent. A reservation link beside a takeaway action does not earn a second record. A limited render can establish where a choice appears. It does not establish that a quote was returned, a table reserved or an order completed.

For an approved offline batch, run `node scripts/review-tranche.mjs MANIFEST CACHE STYLE_MAP --actions`. The last argument adds a local sample of up to 16 labeled links and buttons per width. Treat matches only as leads. Inspect the label, context and requested page before matching controls across widths. CSS boxes may include occluded links or inactive interfaces. No clicks or form requests are part of this check.

The [action comparisons](../src/data/action-studies.json) contain original labels and rounded CSS boxes in left, top, width, height order. Desktop is 1300px wide and phone is 390px. Bars show horizontal position and relative width only. Vertical spacing is editorial. Keep copied source labels, markup, screenshots and style files out of the published records. Cached style hashes describe candidate styles, without certifying application or font loading.

The first 10 supervised groups yielded 36 studies from 208 screened roots. Among 127 paired measurements, selections covered 18 purchase entries, 10 reservation routes, four group ordering comparisons and four quotation paths. The 58 control pairs include every selected study. Selection required measured widths of 1300 and 390, readable headings on both screens, a matching first-party identity and comparable task controls. Hold uncertainty even when a source returns HTTP success. The offline test at exactly 1,000 entries uses isolated fixtures for ordering, page counts and sitemap membership only.

### Service navigation and recovered sources

[Service decisions](reference-services.json) separate four paths. Start with the exact root from the earlier decision and check it against current domains, aliases and directory links.

- `excluded` records the prior HTTP status. The redirect required a different host, path review or an unavailable check. No destination was approved.
- `same-root` uses an individually checked HTTPS destination on the bare root or www. Approve the final URL separately, fetch without redirect following, and confirm the content still represents the intended organization. One food candidate now served an unrelated product.
- `stylesheet` requires the same HTML digest as the earlier hold. Select missing first-party theme styles from that document, cache only bounded same-origin CSS, then repeat the offline review with at most four stylesheets. A cached digest alone cannot establish a corrected layout.
- `fresh` uses the previously documented discovery pool, with earlier decisions excluded.

For all selections require matching identity, readable content and a 1300px and 390px document at the corresponding viewport widths. Review the heading and link order at both sizes. The proposed steps are adaptations to test. No order, booking or other transaction was submitted. Published visuals are original style studies.

This pass screened 99 prior redirects, 13 earlier pages with additional styles and 105 fresh roots. Of the redirects, 23 stopped before destination replay. The 194 inputs yielded 152 paired measurements and 74 selections (37 same-root, seven stylesheet and 30 fresh). The ten local replay groups took 838 seconds combined, overlapping source preflight and editorial work. The largest hold was overflow on 63 pages. Diagnose missing layout styles before retrying those pages. Keep the 19 new redirects in the fresh queue for separate destination checks.

### Beyond the first thousand

[Journey decisions](reference-journeys.json) extend the same desktop and phone checks. Nineteen earlier redirects yielded 13 eligible destinations and five selected studies. Six host changes were excluded. Fourteen prior pages with additional same-origin CSS yielded eight more studies against their original HTML digests. Of 399 fresh domains, 109 qualified. Named first-party candidates use the domain as their discovery identifier. Registry-sourced candidates retain the source record ID. A discovery category or country is not proof of the service area.

In total, 426 inputs across 19 offline groups yielded 260 paired measurements and 122 studies. The isolated replays took 1,565 seconds combined on this runner, overlapping editorial review. The largest remaining groups are 100 overflowing layouts and 98 fresh redirects. Recheck destination identity or missing first-party styles before spending more render time on those holds. No screenshots, site code or cached assets are distributed.

Check the live registry count against the sitemap and traverse the final two shuffled pages in both directions. At a page size of 24, entry 1,000 is the sixteenth card on page 42. An additional page begins at 1,009.

## Use reviewed evidence in a redesign

Start at a study and choose **Use in redesign**. Compare up to two reviewed sites. Only public IDs travel in the URL. The design prompts and DESIGN.md include bounded local observations or attributed guide excerpts. The sample layouts are separate exercises. The brand, goals and application behavior still come from the project.

Choose a Studio project and review the evidence before saving it to an approved brief. The account, project and approved revision scope the cached IDs for up to 30 days. Remove them from the brief or stop sharing. Replacing or revoking a brief makes earlier picks unavailable through the project. Already delivered copies cannot be retracted. A compatible agent reads the approved goal and the selected evidence with `get_project` and `brief_only: true`. This grants no authority to edit or publish.

For a private staging pass use the official [index](https://opendesignmd.com/api/designs.json), pinned trees and existing first-party title receipts described above. Replace the numeric page in the inventory command with `--stage`. It rechecks published guide bytes when the cache path is supplied, strips remote assets and prose from the index, and returns up to 25 unreviewed metadata rows prioritized by product category. No catalog changes follow automatically. Check individual rights, source, identity, evidence, currency and attribution before admitting new records. Retain [the full MIT notice](../public/reference-notice.txt). No screenshots, brand files or font licenses transfer with these notes.

### Browser captures · 2026-12-22

The notes registry covers the prose only. A separate permission list in
`reference-captures.ts` binds each exact source and date to two local WebPs.
Check both file digests against `tests/captures.sha256` and review rights again
before replacing any file. No gallery imagery or OpenDesignMD image rights are used.

- [Tact](https://www.tactmcp.com/) and [TCG Speed Shipper](https://tcgspeedshipper.com/) are owner-authorized public homepages.
- [Semantic Versioning 2.0.0](https://semver.org/#license) by Tom Preston-Werner and
  [Choose a License](https://choosealicense.com/) by GitHub, Inc. and contributors
  identify [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) in the specification and site footer respectively.
  Attribution accompanies the captures. No endorsement or trademark rights implied.

Chromium rendered public HTML with scripts disabled and first-party resources only,
at 1300 × 900 and 390 × 844, scale 1. Screenshots are unedited viewport captures.
These views cannot establish that interactions work. No orders, uploads or sign-ins.

The separate tech-guides batch adapts only layout and typography from the Flutter,
Gleam, D and Buildkite guides. The [index](https://opendesignmd.com/api/designs.json)
SHA-256 was fcc4013c0d702b8d1843fc643ec0d7402a93c08dad87ae6b87586d162f9f7f65.
The per-file hashes and update dates are in tech-guides.json. Retain
[the MIT notice](../public/reference-notice.txt) and the individual source links.

### Public permission review · 2026-12-22

The second batch uses the same two Chromium viewports and capture restrictions.
These are unmodified screenshots of the named pages for design review. No standalone
logos, brand licenses or affiliations are included.

| Page | Authority for display and redistribution | Visible material checked |
| --- | --- | --- |
| [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/) | Footer, Conventional Commits contributors, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | Title, branching diagram and specification links |
| [Conventional Comments](https://conventionalcomments.org/) | Footer, Conventional Comments contributors, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | Example reviews with fictional characters. The page credits Lewis Carroll and illustrator John Tenniel. |
| [Open Source Guides](https://opensource.guide/) | [Project notices](https://github.com/github/opensource.guide/blob/main/notices.md), © Open Source Guides authors, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | The first two illustrated guide cards. No GitHub marks or third-party screenshots from the individual articles. |

For the next batch, use the [public reference form](https://github.com/Clujkeebs/tact/issues/new?template=reference.yml).
A partner can link an offer on their own site granting Tact permission to capture and display
the specified public page at phone and desktop sizes. Ask for credit and exclusions in the
same field. An issue alone cannot establish authority. Never ingest attachments or follow
contributor URLs automatically. Check control of the source, license scope, embedded
material, exact final URL and both rendered views before approval. Hold ambiguous cases.

Add the exact URL, credit, license, date and any separate terms link in reference-captures.ts
and an independently reviewed study in captures.json. Add its slug to the curated picks.
Keep each viewport under 120 KiB. Run `sha256sum public/captures/*.webp > tests/captures.sha256`
and inspect the diff for unexpected replacements. Run the design-references test and
references browser suite. The gallery ranks approved captures without a fixed opening quota.

## Visual library admission · 2026-12-24

The screenshot gallery, Shuffle, project picker and agent library share an editorial
allowlist. Text research stays in the separate notes archive. A guide is never
an image grant. The 1,020 historical site records include seven with approved
captures. Two more screens of Tact add no domains.

1. Check the exact first-party URL, author, grant and exclusions. Record those
   in reference-captures.ts. For owner-authorized Tact display, the new public
   https://www.tactmcp.com/pricing and https://www.tactmcp.com/prompts
   captures used Chromium on 2026-12-24 with scripts off, no login and
   first-party resources only. Keep attribution with both views.
2. Inspect the 1300×900 and 390×844 WebPs side by side. Reject gates, blank
   states, personal data, clipped targets and unrelated material. Describe
   what each shows, a reusable interaction and its tradeoff. Add child screens
   to reference-screens.ts. Only admit a specific useful task in visual-library.ts
   after human review. Update tests/captures.sha256 and expected counts together.
3. Run npx --no-install vitest run tests/visual-library.test.ts tests/design-references.test.ts
   and the references Playwright suite. Missing evidence excludes a row.
   Broken assets block release. A browser delivery failure removes the card
   and reports it to the viewer. To withdraw a screen remove the editorial
   entry and adjust tests. Withdraw display permission separately if necessary.

Query GET /api/v1/references?q=phone%20upload or call list_templates with
`{"q":"phone upload","page":1}`. On lean call use with
`{"tool":"list_templates","input":{"q":"phone upload"}}`. Read library.items
in MCP (items in HTTP), at most three per page. Inspect the actual image.
Compare two studies in redesign, preserve the project's own assets and goal,
then verify the new interaction at both sizes. Only owner-approved project
selections are shared through the existing brief.

### Offline publisher queue

Review https://opendesignmd.com/terms/ and https://opendesignmd.com/licenses/
before refresh. Save https://opendesignmd.com/api/designs.json locally and run
`node scripts/stage-visual-guides.mjs /tmp/designs.json > /tmp/queue.json`.
Do not serve the queue. The 2026-12-24 index SHA-256 was
fcc4013c0d702b8d1843fc643ec0d7402a93c08dad87ae6b87586d162f9f7f65.
All 374 credited adaptations matched host, slug and update date among
1,186 hosts. This checks metadata only. Keep public/reference-notice.txt
with adaptations. The conservative slug and identity filter staged 631
unreviewed candidates. Check domain ownership, actual page, terms, relevance
and both captures separately. No remote Markdown, scripts or images are imported.

## Product screen intake · 2026-12-24

The reviewed batch adds nine screens, zero new domains. Tact and TCG Speed
Shipper are owner-operated. The owner's display approval covers first-party
captures of public product pages in Tact. It does not grant downstream reuse of
a brand or assets. Each URL, author, capture date and permission is pinned in
reference-captures.ts independently of the editorial rows in product-flows.json.
Screens sharing a domain do not count as separate products.

- Tact client setup, account entry, palette controls, instructions checker
  and audit example. The displayed score is the page's example.
- TCG Speed Shipper margin calculator, delivery choice, message builder
  and partner program. Terms visible on the program screen apply to that
  product only. No forms were submitted.
- Held out the static status check, support contact, catalog, second
  calculator layout and similar type generator. No dashboard session or
  customer record is needed for this review.

For a new batch, verify authority before capture. Use the exact final URL in
a clean Chromium context, scripts disabled, first-party GET requests only,
no analytics consent, scale 1. Wait for fonts. Capture the 1300×900 and
390×844 viewports as WebP quality 85 in a private staging directory.
Review both views for exclusions. Add the exact grant and editorial record
on a working branch. Test staged files before copying them into public.

    npx --no-install tsx scripts/review-frames.ts /tmp/review tact-connect tcg-profit

Use one to 24 approved IDs. Name files ID-1300.webp and ID-390.webp.
The offline command emits a proposed receipt only after all pairs pass.
It never publishes files. Inspect side by side, check attribution and task
utility, compare hashes to the review receipt, then update tests/captures.sha256.
Reject an unexpected byte change until reviewed again. Apply the visual
library tests above and check live hashes after deployment.

**Partner path.** The existing GitHub reference form accepts a link to
a first-party public grant. Verify the rights holder, exact URL, permitted
display and resizing, attribution, duration, exclusions and withdrawal
contact before capturing. Unknown rights stay outside the gallery.
Keep uploads off public issues. A future owner-file intake would require
private quarantine, file-specific permission and hashes, metadata and
personal-data checks, explicit publication review and a takedown process.

**Guide links.** Never publish the raw staging queue. To reproduce the
separate metadata directory from the pinned index use
`node scripts/stage-visual-guides.mjs /tmp/designs.json --links > /tmp/links.json`
and compare with src/data/guide-links.json. Only host, slug, publisher
category and update date are retained under the OpenDesignMD MIT notice.
Links are constructed on the fixed publisher origin. This directory
confers no capture rights and cannot supply a project selection.

## Published desktop software · 2026-12-24

These are separately licensed screenshots, not Tact browser captures or
templates. Keep the original files byte-for-byte, independent of the code
license. Source pages, revision IDs, credits and exact license texts ship in
public/app-screens. Dates are the publisher's image dates. File dimensions
do not establish a CSS viewport. No phone image is generated, inferred or
included in phone search. Review again before any substitution.

| File and original download | File-level evidence on Wikimedia Commons | Review |
| --- | --- | --- |
| [wordpress.png](https://upload.wikimedia.org/wikipedia/commons/e/e0/WordPress_7.0_Dashboard.png) | [WordPress Foundation, uploaded by Schuer, GPL-2.0-or-later](https://commons.wikimedia.org/wiki/File:WordPress_7.0_Dashboard.png?oldid=1267223002) | Default installation, site health and quick draft. No customer dashboard. |
| [audacity.png](https://upload.wikimedia.org/wikipedia/commons/5/5d/Audacity_version_4.0.png) | [Zurel, GPL-2.0-or-later](https://commons.wikimedia.org/wiki/File:Audacity_version_4.0.png?oldid=1293097786) | Aligned timeline and track controls. No audio included. |
| [dbeaver.png](https://upload.wikimedia.org/wikipedia/commons/f/fc/DBeaver_22.0.0_screenshot.png) | [DBeaver developers, VulcanSphere, Apache-2.0](https://commons.wikimedia.org/wiki/File:DBeaver_22.0.0_screenshot.png?oldid=872961810) | Generic schema and column types. Already cropped by the source contributor. Historical interface. |

Check the file's own licensing section and any additional visible content.
No application executable or source code is distributed. Retain the original
PNG as the editable source, notices and license files with any redistribution.
The SHA-256 locks in tests/visual-library.test.ts apply to the exact downloads.
Verify official product links separately from file credits. Test both desktop
and phone queries, single-image project selection, credit and rejection of
missing media. The Penpot media kit describes story coverage. It was not
treated as authorization for inclusion here.

### Desktop workspace additions · 2026-12-24

The five new files use their own Wikimedia Commons license records. Original
download URLs follow. See public/app-screens/NOTICE.txt for pinned file-page
revisions, contributors and full license locations. The PNG and WebP originals
are distributed unchanged. They are independent files, not new grants for
logos, source code or other assets.

| Image | File terms | What was reviewed |
| --- | --- | --- |
| [Jupyter Notebook](https://upload.wikimedia.org/wikipedia/commons/d/d0/Jupyter_Notebook.png) | CC BY 4.0 | Historical cells, paired input/output prompts and matrix display |
| [Dolphin](https://upload.wikimedia.org/wikipedia/commons/e/ea/Dolphin_25.04.0_screenshot_%28light_mode%29.webp) | GPL-2.0-or-later | File navigation and folder pictograms, publisher-cropped WebP |
| [GIMP](https://upload.wikimedia.org/wikipedia/commons/5/57/GIMP-3.png) | GPL-3.0-or-later | Brush settings and docks around a blank document |
| [GNU Octave](https://upload.wikimedia.org/wikipedia/commons/c/c9/Octave-11.1.0.png) | GPL-3.0-or-later | History, variable list, command output and a floating plot |
| [Kdenlive](https://upload.wikimedia.org/wikipedia/commons/7/73/Kdenlive_21.08.png) | CC BY-SA 4.0 screenshot, GPL-3.0-or-later software | Empty startup workspace, alignment of panels and timeline, no footage |

Recheck both the dated file description and the actual file bytes. Download
links can change. Compare with the SHA-256 locks in tests/visual-library.test.ts.
Review any replacement as a new submission. The dates shown are source dates,
not assertions of current release behavior. Exercise mobile browsing separately
from the Phone filter. Desktop-only studies never supply a phone image.
