# Operations notes

Internal: deploy history, paid acquisition and dogfooding. Not product documentation.


## Launch status (12 December 2026)

Tact is **live on Freebuff Sites** at [tact.freebuff.site](https://tact.freebuff.site) (Cloudflare Workers, site id in `freebuff-site.json`) with the same Neon Postgres database and key pepper as Vercel, so accounts and API keys work on both (the session cookie is per origin, so a sign-in on one host does not carry to the other). The Workers deploy was published on 12 December 2026; that origin passed the deployed-origin gate **14/14**, a 12-step HTTPS loop (sign-up → key → MCP `create_project`/`update_project` → browser read-back and patch → agent read → export with both edits → delete → 401s), and a browser sign-in → Studio → live MCP agent edit with 0 console errors. The longer 17-step funnel passed on the earlier origin. The Vercel deployment at [tact-clujkeebs-projects.vercel.app](https://tact-clujkeebs-projects.vercel.app) is still up; it was the reference origin until this date: `/api/health` reports `storage: "postgres"`, `auth: "password"` and no warnings; the deployed-origin gate passes **14/14**; and a real HTTPS funnel (sign-up, key, REST, MCP, usage, sign-out, deletion) passed.

The current tree adds **first-touch campaign attribution** (`users.acquisition`, migration `0010_acquisition.sql`), the **paid-ads operator** (typed plan, platform exports, guardrails and a metrics decision engine) and a fix for spoofable client IPs in the per-IP limits. Production runs this build: `vercel-build` applied migration `0010_acquisition.sql`, `/api/health` passes its acquisition probe, and the deployed-origin gate is 14/14.

**Not configured yet:** Stripe (checkout is closed and `features.stripe` is false), Anthropic, and a custom domain. Those need operator credentials, not code. A Supabase deployment is supported but still unverified against a live project.

**Since this note:** the service is at https://www.tactmcp.com with the MCP endpoint at `https://www.tactmcp.com/mcp`, and `/api/health` there reports Stripe configured. The paragraphs above are the record of 12 December.

**Current tree:** run `npm run typecheck`, `npm run lint`, `npm test` and `npm run db:verify` for the current results; this file does not carry test counts, because they go stale. `npm run templates:index -- --check` confirms the committed template index is current. The private preview (`npm run live`) remains available for inspection; production is the reference origin.

See [`LAUNCH_CHECKLIST.md`](../LAUNCH_CHECKLIST.md) for the operator sequence and [`ADS_PLAYBOOK.md`](../ADS_PLAYBOOK.md) for the paid-acquisition rules.

## Growth and paid acquisition

Paid traffic is an experiment with a hard stop, not a channel to leave running. The code is the operator:

```bash
npm run ads:check     # budgets, landing pages, copy length and ad-policy lint
npm run ads:export    # six native Editor CSVs, Reddit worksheet, UTM links, brief
npm run ads:decide -- --metrics ads/metrics/2026-12-15.csv
```

`src/lib/ads/plan.ts` is the single source of truth for campaigns, $10/day, copy and guardrails. `src/lib/ads/metrics.ts` joins platform spend to app-attributed signups and active paid accounts, then recommends pause/hold/scale inside those guardrails. Attribution is first-touch and consent-gated: after analytics consent, a small `tact_acq` cookie stores campaign labels, and `users.acquisition` keeps them once on the account. `ads/attribution.sql` reports signups and MRR by source, campaign and ad group; `ads/AGENT.md` is the day-to-day operator brief. Read [`ADS_PLAYBOOK.md`](../ADS_PLAYBOOK.md) before spending anything.

---

## Dogfooding

The site's design tokens come from the product, not a hand-picked theme. `npm run brand` makes **one `design_page` call** with the brief in `src/data/brand-brief.ts` and writes its output to:

- `src/data/brand.generated.json` — the exact spec: brief, palette, type scale, spacing tokens and section order
- `src/app/brand.css` — the spec's CSS variables
- `tailwind.config.ts` consumes the same JSON for colours, families, type steps, radii and the container width

The current result is **Instrument Serif / Inter on Monochrome Press**: a warm ink palette, a 4.5rem serif display, WCAG AAA text pairs. The landing page renders its hero specimen from that JSON, follows the spec's section order (hero → proof → problem/solution → feature ladder → how it works → objections → final CTA), and its container, radii, colours and type scale are the generated tokens. The layout, spacing between sections, fonts, icon and OG face are applied by hand from that spec. `tests/brand.test.ts` re-runs the same brief and fails if any committed token, spacing step, section order or CSS declaration drifts. Changing the brief and re-running regenerates the spec and CSS; the hand-applied assets would need matching files if the pairing or palette changed.

---

