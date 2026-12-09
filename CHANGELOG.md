# Changelog

<!-- Generated from src/data/changelog.ts by `npm run changelog`. Edit that file, not this one. -->

Product changes to Tact, newest first. Also at /changelog and /changelog.xml.

## 2026-12-09 — 1,152 audited templates, Studio and remix

A browsable library of finished pages, a shared workspace where you and your agent edit the same page, and a remix that rebuilds an existing site in a new style.

### Added

- A template library of 1,152 pages across 16 page types, 24 industries and three styles. Every template is generated from the same palette and font engines as the API, scored by audit_page, and published only at grade A or B (the weakest is 81/100). Browse, filter and preview them at /templates.
- Studio: a project workspace for a whole page, with a live preview. You edit copy, colours, section order and page type in the browser; your agent creates and edits the same project over MCP with list_templates, create_project, get_project, update_project, export_project and list_projects. Each change lands as a small patch, so your edit and your agent's edit to different fields both survive, and the activity feed says who changed what.
- Remix: give Studio or remix_site a URL (or pasted HTML) and Tact keeps its headline, calls to action, features, steps, FAQs, pricing and brand colour, drops the sections it has nothing to fill, and rebuilds the page as an editable project in a new style. Scripts, markup and images from the source are never copied.
- Project export: any Studio project becomes one self-contained HTML file with inline CSS and no JavaScript, from the browser, REST at /api/v1/projects/{id}/html, or the export_project MCP tool.

### Improved

- Every template page has a live preview, its audit grade and score, its palette and fonts, and a copy-ready agent prompt. The sitemap lists the whole library.

## 2026-12-08 — Logos, ad creatives, guided prompts and reprompting

Two new tools make brand assets as files, agents get a full brief for common jobs, and every audit now ends with the exact next instruction — including when to stop.

### Added

- design_logo: logo concepts as SVG — a geometric symbol, monogram or wordmark — each with a mark, horizontal and stacked lockups, a 512px app icon, a favicon, a one-colour version and usage rules. Colours and type come from the same engines as pick_colors and pick_fonts, and every mark is contrast-checked.
- make_creatives: social and ad images as SVG at each placement's exact size (Open Graph, X, LinkedIn, Instagram square and story, Reddit, and three Google Display sizes), with safe zones and contrast, length and truncation checks. Copy comes only from your own words.
- A rebuilt live demo: logo, creatives, fonts, colour and a live page audit with its reprompt, rendered visually with downloads and a copy-as-curl for each call.
- Free logo maker and ad creative generator pages, plus About, Contact and Security pages, and a footer that links every page.
- A paid-plan waitlist on /pricing while checkout is closed, and a contact form; both are stored for the operator, who can review and export them as CSV.
- Nine workflow prompts — build_landing_page, waitlist_page, redesign_page, fix_audit_findings, brand_identity, brand_system, launch_creatives, conversion_copy and reprompt. Each names the tools to call in order, a definition of done and the rules that keep agents from inventing proof. They are MCP prompts (slash commands in Claude Code), REST at /api/v1/prompts, and a page at /prompts.
- Reprompting. audit_page and verify_fix responses carry meta.reprompt: up to five fixes in priority order, a check for each, and a status — done, retry, revert, fix_input or escalate. A three-attempt budget ends stuck loops with a report to the user. Also available as POST /api/v1/reprompt and the reprompt MCP prompt.
- Saved prompts. Keep up to 50 of your own briefs in the dashboard; your agent sees them as my_<name> prompts over MCP and at /api/v1/prompts with your key.
- This changelog, with an RSS feed at /changelog.xml.
- A "Made with Tact" showcase on the homepage: three sample brands' logos, app icons and ads, rendered live from design_logo and make_creatives.

### Improved

- The free logo maker, ad creative generator and landing page audit pages now run the tool inline, with no key.
- API docs trim long example values (SVG files, CSS), cutting the page by about a fifth.
- Tact now runs on Cloudflare's edge through Freebuff Sites, with the same database, accounts and keys.

### Fixed

- audit_page no longer counts hidden spam-trap (honeypot) fields when it judges whether a form is too long.
- The sign-in page description still mentioned one-time email codes; it now says email and password.

## 2026-12-07 — Campaign attribution and a client-IP fix

Know which campaign produced each account, without tracking anyone who has not opted in.

### Added

- First-touch campaign attribution. After analytics consent, one first-party cookie remembers the campaign labels that brought a visitor, and the account keeps them once. Declining sets nothing and removes an existing cookie.

### Security

- Per-IP limits now use the address the proxy appended, not the first X-Forwarded-For entry, which a client can set.

## 2026-12-05 — Production on Postgres, passwords and account deletion

Accounts, keys and usage live in Postgres, and you can delete your account yourself.

### Added

- Email and password sign-in.
- Self-serve account deletion: keys are revoked immediately, usage and billing rows are removed, and the address cannot silently re-register.

### Improved

- A Postgres store with versioned migrations applied on deploy; quota reservations stay atomic under concurrent calls.

## 2026-12-04 — A site designed by its own API

Tact's own type, colour, spacing and section order now come from one design_page call.

### Improved

- Renamed to Tact. API keys start with tct_live_ and the MCP server is named tact.
- Accessibility pass: skip link, focus management, no horizontal scroll at 375px, and zero axe violations on every public page.

## 2026-12-03 — design_page, verify_fix and first-call activation

One call for a whole page spec, and proof that a fix actually worked.

### Added

- design_page: section order, fonts and type scale, a WCAG-checked palette, spacing, CSS variables, a Tailwind theme and section classes from one brief.
- verify_fix: audits a baseline and the current page and reports which findings were resolved, which persist and which are new.
- A dashboard flow from a new key to a completed first call, and a live deployment status page.

### Improved

- Only completed calls count against quota; a failed call never costs you one.

## 2026-12-02 — Launch

Design and conversion intelligence for coding agents, over MCP and REST with one key.

### Added

- pick_fonts, pick_colors, optimize_copy, choose_images, get_layout_patterns and audit_page, each returning structured JSON.
- 50 free calls a month, with Pro and Builder plans for more.
- OpenAPI, llms.txt and a public tool catalogue at /api/v1 so agents can discover everything without a key.
