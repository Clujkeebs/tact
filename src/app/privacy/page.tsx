import { DIGEST_TTL_SECONDS, MAX_DIGESTS } from "@/lib/agent/digest";
import { MARKETING_LIMITS } from "@/lib/agent/marketing";
import { IMPROVE_LIMITS } from "@/lib/agent/improve";
import { effectiveDate, growthState } from "@/lib/growth/offer";
import { JOURNEY_LIMITS } from "@/lib/agent/journey";
import { GA4_ID } from "@/lib/ga4-config";
import { X_PIXEL_ENABLED } from "@/lib/x-pixel-config";
import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { ASK_LIMITS } from "@/lib/agent/asks";
import { OWNER_ACTIONS_MAX } from "@/lib/agent/owner-actions";
import { MEMORY_LIMITS } from "@/lib/agent/memory";
import { SESSION_LIMITS } from "@/lib/agent/session";
import { MAX_ACTIVE_MISSIONS } from "@/lib/agent/slash";
import { PLANS, PLAN_ORDER } from "@/lib/plans";
import { PROJECT_LIMIT } from "@/lib/projects/service";
import { breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";
import { supportEmail } from "@/lib/support";
import type { Plan } from "@/lib/types";

export const metadata: Metadata = metadataFor(PAGE_SEO.privacy);

/** Made at every request: a kept copy would go to the first visitor after an offer starts, without its terms. */
export const dynamic = "force-dynamic";

const crumbs = breadcrumbs([{ name: "Privacy", path: "/privacy" }]);

const X_PIXEL_COOKIE = {
  name: "_twclid, personalization_id (X)",
  purpose:
    "Only after you allow analytics: set by the X (Twitter) ads pixel so X can credit a signup or upgrade to the X ad you clicked. Governed by X's privacy policy.",
  life: "Up to 2 years (set by X)",
  kind: "Advertising",
};

const COOKIES = [
  {
    name: "tact_session",
    purpose: "Keeps you signed in to the dashboard.",
    life: "30 days, or 400 days for a guest account with no email",
    kind: "Essential",
  },
  {
    name: "tact_analytics_consent",
    purpose: "Remembers whether you allowed product analytics.",
    life: "180 days",
    kind: "Preference",
  },
  {
    name: "tact_acq",
    purpose:
      "Only after you allow analytics, remembers the campaign that first brought you here so a signup can be credited to the right ad. Campaign labels only, no identifier.",
    life: "30 days",
    kind: "Measurement",
  },
  {
    name: "tact_ref",
    purpose:
      "Set only when you open someone's referral link (/r/...): remembers their referral code so both of you get the bonus calls if you sign up. The code only, nothing about you.",
    life: "30 days",
    kind: "Functional",
  },
  ...(GA4_ID ? [
    { name: "tact_ga4_consent", purpose: "Remembers your current Google Analytics choice.", life: "180 days", kind: "Preference" },
    { name: "_ga, _ga_*", purpose: "Google Analytics distinguishes browser visits and sessions.", life: "Up to 2 years", kind: "Measurement" },
  ] : []),
  ...(X_PIXEL_ENABLED ? [X_PIXEL_COOKIE] : []),
];

/** "20, 200 or 1,000", read from the plans so the page cannot drift from what is enforced. */
function byPlan(read: (plan: Plan) => number): string {
  const values = PLAN_ORDER.map((id) => read(id).toLocaleString("en-US"));
  return `${values.slice(0, -1).join(", ")} or ${values[values.length - 1]}`;
}

/**
 * What the agent manager keeps for an account. Each row is one JSON document
 * in the key/value store, written by the module named in the comment; change
 * the row when that module changes what it stores.
 */
const AGENT_DATA = [
  {
    // src/lib/agent/memory.ts
    name: "Memories",
    stored:
      "Each sentence your agent sends to remember, with its kind (rule, preference, stack choice, brand fact, permission, lesson, fact or design system), its project name, who it came from (you, the agent or a finished run) and, for a lesson, how many times it has come up. finish adds the problems it reports as lessons and your corrections as preferences, and a mission step reported as failed adds its one-line reason as a lesson.",
    limit: `${byPlan((plan) => MEMORY_LIMITS[plan])} memories, by plan`,
  },
  {
    // src/lib/agent/inventory.ts
    name: "Setup",
    stored:
      "For each client: its name, the model name if the agent gave one, the time of the last sync, and the name, type and description of every MCP server, skill, plugin and connector the agent listed, with a tool count for each server and how often each item was used and worked. A server's tool names are read to work out what it can do. They are not kept.",
    limit: `${byPlan((plan) => PLANS[plan].agent.setups)} clients, by plan`,
  },
  {
    // src/lib/agent/run.ts
    name: "Run log",
    stored:
      "One entry per start: a goal trimmed to 160 characters, up to 2,000 characters of the original request when shortened, the kind of work, the project name, the client, when it started and finished, the outcome, a summary trimmed to 200 characters and the ids of the skills used. For draft checks we keep detected rules, including quoted phrases from the request, retry counts and measurements of missed limits. We also keep the ids of the skills and shared lessons that start sent and, when no skill fitted, up to two fixed subject names.",
    limit: `The newest ${byPlan((plan) => PLANS[plan].agent.runHistory)} runs, by plan`,
  },
  {
    // src/lib/agent/asks.ts
    name: "Open asks",
    stored:
      "Each thing you asked for, in your words and trimmed to 240 characters, with its project, its state (open, waiting on you, done or dropped), how often you have asked for it, what it waits on you for and the line that closed it. An open ask is removed 180 days after it was last said or changed and a closed one after 30 days, each the next time the list is saved.",
    limit: `${ASK_LIMITS.total} asks, ${ASK_LIMITS.perProject} open per project`,
  },
  {
    // src/lib/agent/owner-actions.ts
    name: "Waiting on you",
    stored:
      "Each thing only you can do, such as approving an email: what it is, what it holds up and the step to take, with its project, how often you were reminded, when it comes back if you said later, and your words that closed it, trimmed to 160 characters. Closed ones are removed after 30 days and the list 180 days after its last change.",
    limit: `${OWNER_ACTIONS_MAX} items`,
  },
  {
    // src/lib/agent/slash.ts
    name: "Missions",
    stored:
      "For each long job: its goal, your asks in your words, its steps, which step it reached, what it asked you for and the project it belongs to, so a later session can carry on. Removed 30 days after the last step, the next time the list is saved.",
    limit: `${MAX_ACTIVE_MISSIONS} missions, one per project`,
  },
  {
    // src/lib/agent/session.ts
    name: "Session links",
    stored:
      "For every start, from any client: a one-way fingerprint of the request and the run it opened, for 10 minutes. With the hooks of the Claude Code plugin on: the client's session id, the runs that session opened, and how often Tact held or reminded it, for 7 days. The hooks send the request start was just given, to make the same fingerprint; it is not stored from there. They do not send your other messages, Claude's replies, file paths or commands.",
    limit: `${SESSION_LIMITS.sessions} sessions`,
  },
  {
    // src/lib/agent/journey.ts
    name: "Account milestones",
    stored:
      "The dates this account first connected a client, finished a run and had an earlier lesson used again, and the days it started or finished a run. Dates only, used to see where people get stuck, counted across accounts. Kept for 400 days after the last one.",
    limit: `${JOURNEY_LIMITS.days} days`,
  },
  {
    // src/lib/agent/user-skills.ts
    name: "Saved skills",
    stored:
      "What your agent sends to save_skill: the title, when to use it, the steps, the check, the tool names and the project name, with how often the skill was used and how often it worked.",
    limit: `${byPlan((plan) => PLANS[plan].agent.savedSkills)} skills, by plan`,
  },
  {
    // src/lib/agent/training.ts
    name: "Training",
    stored:
      "Corrections you made that are not a rule yet, in your words, with how often you made them and on which runs; the ids of the runs you corrected; which review questions you answered and when; and which practice drills your agent was given and whether each answer followed the rule. The examples you teach with and your agent's drill answers are read once and not kept, apart from the rules you save from them. A correction is removed when it becomes a rule, when you drop it, or when you delete all memories.",
    limit: "60 corrections, 1,000 run ids, 300 answers and 200 drill results",
  },
  {
    // src/lib/agent/marketing.ts
    name: "Marketing plan",
    stored:
      "What your agent sends to marketing_plan: the product, audience, offer, proof, voice, goal and channels; each campaign with its budget and link; each draft with the exact text you approved; and the results you log, such as spend, clicks and signups. Tact does not connect to an ad account and never posts or spends.",
    limit: `${MARKETING_LIMITS.projects} plans with ${MARKETING_LIMITS.campaigns} campaigns each; ${MARKETING_LIMITS.creatives} drafts and ${MARKETING_LIMITS.results} result rows per campaign`,
  },
  {
    // src/lib/agent/digest.ts
    name: "Long documents",
    stored:
      "When your agent sends a document or transcript to digest_text: its text, so a section can be read word for word later, with what Tact recognizes as a key or password removed first. Logs, test runs, JSON and diffs are read once and not kept, and nothing is kept when your agent passes keep false.",
    limit: `${MAX_DIGESTS} documents, ${DIGEST_TTL_SECONDS / 3600} hours each`,
  },
  {
    // src/lib/agent/learning.ts
    name: "Skill win counts",
    stored:
      "For each built-in skill a finished run reports: the skill id and a count of wins and losses for your account. The same win or loss is also added to a table shared by all accounts. That table holds skill ids and counts only: no text, and nothing that points to an account.",
    limit: "One row per skill",
  },
  {
    // src/lib/agent/improve.ts
    name: "Offer counts",
    stored:
      "For each built-in skill Tact offered your agent, by kind of work: how often it was offered, used and passed over, and how often the run held up. For each shared lesson your agent was shown: a short code made from its text, and whether the next run was clean or hit the same problem. For this week: how many runs you finished by kind of work and, when no skill fitted a request, which of about 60 fixed subject names it was about, such as travel or databases. A limited part of these counts is added to tables shared by all accounts. Those tables hold skill ids, kinds of work, subject names, lesson codes and counts only: no request, no text, and nothing that points to an account.",
    limit: `${IMPROVE_LIMITS.ownRows.toLocaleString("en-US")} skill and kind pairs, ${IMPROVE_LIMITS.ownLessons} lesson codes`,
  },
  {
    // src/lib/agent/commons.ts
    name: "Shared lessons",
    stored:
      "When a finished run reports a problem together with its fix, a scrubbed copy of that one lesson is added to a table shared by all accounts: the lesson text with email addresses, links, file paths, IP addresses, keys, tokens and long ids removed, the kind of work, and a one-way code per reporting account (a keyed hash, used only so one account is not counted twice; it cannot be turned back into the account). No account id, email, project name or request text is stored. Another account is shown a shared lesson only after at least two accounts reported the same problem. On by default; turn it off on the dashboard.",
    limit: "500 lessons in all",
  },
];

export default function PrivacyPage() {
  const email = supportEmail();
  // False while the invite offer is off: then the page is as it was.
  const offer = growthState() !== "off";
  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1}>
        <section className="relative overflow-hidden border-b border-line/30">
          <div className="grid-bg absolute inset-0 opacity-20" aria-hidden="true" />
          <div className="container-page relative py-12 lg:py-16">
            <Breadcrumbs items={crumbs} />
            <div className="mt-8 max-w-3xl">
              <h1 className="font-heading text-4xl tracking-tight sm:text-5xl">
                Privacy, cookies and analytics consent.
              </h1>
              <p className="mt-4 text-lg leading-relaxed text-muted">
                The short version: Tact keeps your plan, a key digest, usage counts and your email if you give one. What your agent sends it to
                keep (memories, its setup, the run log and saved skills) is private to your account, kept for a year
                after the last change and deleted with the account. A problem your agent fixed is shared, scrubbed
                and without your account, so other users&apos; agents avoid it too; you can turn that off. Analytics is
                four first-party product events{GA4_ID ? " plus optional Google Analytics page views" : ""}, and off until you allow it.
              </p>
              <p className="mt-4 text-sm text-muted">Effective {effectiveDate("2026-12-23")}</p>
            </div>
          </div>
        </section>

        <div className="container-page grid gap-12 py-12 lg:grid-cols-[minmax(0,1fr)_260px]">
          <div className="prose-tact min-w-0 max-w-3xl">
            <h2>Who operates this deployment</h2>
            <p>
              Tact is a hosted MCP server that manages a coding agent. The operator of the deployment you are using is
              the data controller for account and usage data. Privacy questions and deletion requests go to{" "}
              <a href={`mailto:${email}`} className="text-ink link-underline">
                {email}
              </a>
              .
            </p>

            <h2>What we collect</h2>
            <ul>
              <li>
                <strong className="text-ink">Account data.</strong> Your email address, the date the account was
                created and your plan. You can start as a guest with no email: the account then has a made-up address and a
                cookie in your browser, and we learn your email only if you add it. If you pay, Stripe is the processor and we store the Stripe customer and
                subscription identifiers, never card details.
              </li>
              <li>
                <strong className="text-ink">Campaign attribution.</strong> When a link carries campaign labels (or
                you arrive from another site), we store which campaign first brought you here: the source, medium and
                campaign labels, the referring site&apos;s host and the landing path. There is no identifier, it is not
                used for cross-site tracking, it is never shared with an advertising network, and it is cleared when
                you delete your account.
              </li>
              <li>
                <strong className="text-ink">Signups by channel.</strong> Whether or not you allow analytics, the
                sign-in form sends the source label from the link you arrived on (for example &quot;x / social&quot;),
                held in the page&apos;s memory only, never in a cookie or local storage. When a new account is created
                we add one to that month&apos;s count for that label. The label is not stored on your account.
              </li>
              <li>
                <strong className="text-ink">API keys.</strong> Only an HMAC-SHA256 digest, a short prefix and the
                last four characters. The plaintext key is shown once and never stored.
              </li>
              <li>
                <strong className="text-ink">Usage data.</strong> One row per tool call: tool name, latency, token
                counts, whether it was a cache hit, whether it was billable, and the month. This is what the quota and
                your dashboard are built from.
              </li>
              <li>
                <strong className="text-ink">Analytics events.</strong> Only after consent: signup, first API call,
                upgrade click and upgrade success. Event rows contain an event name, your account id (if signed in),
                and a small set of product properties such as the tool or plan. They do not contain the content you
                send to a tool, and we do not store your IP address with them.
              </li>
              <li>
                <strong className="text-ink">Tool input.</strong> Tact sees only what your agent sends it. In the loop
                that is the request text, the names and descriptions of what it has installed, what happened on the
                task, and the rules and lessons it reports. Tact cannot read your files or your repository. A page
                reaches Tact only when the agent sends its URL or HTML to a tool that takes one: audit_page, verify_fix
                or remix_site. Design tool inputs are hashed to build a cache key, and the cache stores the tool
                output, not your raw request. Copy briefs are sent to Anthropic only when you call optimize_copy and
                an API key is configured.
              </li>
              <li>
                <strong className="text-ink">Prompt previews and voice.</strong> Typing in the homepage preview or
                checking an answer on /prompts happens in your browser. Try the optimizer passes the request
                through this tab’s session storage and removes it on arrival. When you choose Speak, your browser may
                send audio to its speech recognition provider. Tact receives no audio. Opening a prompt in another
                app can put its text in the link and your browser history.
              </li>
              <li>
                <strong className="text-ink">Agent draft checks.</strong> Your agent can send a draft to Tact in
                the optional response_text field of finish. Tact checks this field in memory and omits it from
                the run log. Keep sensitive drafts out of tool calls and summaries.
              </li>
              <li>
                <strong className="text-ink">Studio projects.</strong> A page you or your agent build in Studio is
                stored with your account: its name, the page document (brand, copy, sections and image briefs), the
                template it started from, the address it was remixed from, and a short log of who changed what. You
                can keep {PROJECT_LIMIT} projects. A project stays until you delete it or the account.
              </li>
              <li>
                <strong className="text-ink">Saved prompts.</strong> Prompts you save in the dashboard are stored with
                your account so your agent can use them; you can delete them at any time.
              </li>
              <li>
                <strong className="text-ink">Checkpoints.</strong> When your agent calls save_checkpoint, the job state it
                sends (goal, progress, decisions, next steps, file paths and notes) is stored with your account for 30
                days so it can resume later. load_checkpoint with forget removes one, and deleting your account removes
                them all.
              </li>
              <li>
                <strong className="text-ink">Connected apps.</strong> When you approve an app through sign-in, we store
                the app&apos;s name, when you connected it and a hashed refresh token, so the app can keep calling Tact
                as you. The app never receives your password or API keys. Disconnecting it on the dashboard, or
                deleting your account, ends its access immediately.
              </li>
              <li>
                <strong className="text-ink">What your agent asks Tact to keep.</strong> Memories, the setup, the run
                log, open asks, what waits on you, missions, saved skills and skill win counts. The next section lists each one exactly.
              </li>
              <li>
                <strong className="text-ink">Waitlist and contact forms.</strong> If you join the paid-plan waitlist we
                store your email and the plan you chose, and email you once when checkout opens. If you write to us we
                store your name, email, topic and message to reply. Neither is used for marketing lists.
              </li>
              <li>
                <strong className="text-ink">Our notes on contacts.</strong> For people who sign up, write to us or
                whom we contact ourselves, we may keep a sales stage, a name or company, a follow-up task with its
                date and a short note under the email address. Only Tact&apos;s operators see them. They never change your access
                or your bill, and they send no email.
              </li>
            </ul>

            <h2 id="agent-data">What the agent manager keeps</h2>
            <p>
              Tact manages your agent by keeping the things below for your account. Each is written only when your agent
              calls Tact, or when the hooks of the Claude Code plugin do. Unless a row says otherwise it is kept for one
              year from its last write, and every new write starts the year again.
            </p>
            <div
              role="region"
              tabIndex={0}
              aria-label="What the agent manager keeps for each account"
              className="not-prose my-5 overflow-x-auto rounded-card border border-line/40"
            >
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead className="bg-surface/60 text-xs text-muted">
                  <tr>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      What
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      Exactly what is stored
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      How much
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {AGENT_DATA.map((row) => (
                    <tr key={row.name} className="border-t border-line/30 align-top">
                      <th scope="row" className="whitespace-nowrap px-3 py-3 font-medium text-ink">
                        {row.name}
                      </th>
                      <td className="px-3 py-3 leading-relaxed text-muted">{row.stored}</td>
                      <td className="px-3 py-3 text-muted">{row.limit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              All of it is private to your account and is never shown to, or used for, another account, with
              exceptions described in the last three rows: the shared skill and offer counts, which carry no text and no account,
              and shared lessons, which carry scrubbed lesson text and no account. Your agent can remove a memory,
              every memory, a saved skill or a client&apos;s setup with the forget tool, and close an open ask or a mission
              when you say to drop it. Deleting your account removes the memories, the setup, the run log, the open
              asks, the missions, the session links, the saved skills, the training data, the marketing plans, the long documents, your own skill and offer counts and your code from every
              shared lesson; a shared lesson only your account reported is deleted with it. The shared skill and offer counts
              stay, because nothing in them points to you.
            </p>

            <h3 id="shared-lessons">Shared lessons</h3>
            <p>
              This is how Tact gets better for everyone: when your agent finishes a run and reports a problem and its
              fix, other users&apos; agents are warned about the same problem before they hit it, and you get the
              fixes they found. Only solved problems are shared, never the request, your memories, your rules or
              your code. Before a lesson is stored, email addresses, links, file paths under a home folder, IP
              addresses, keys, tokens and long ids are taken out, and a lesson that still carries too many of them is
              not shared at all. A lesson is shown to other accounts only once at least two different accounts have
              reported the same problem. Shared lessons are not used to train AI models. Sharing is on by default:
              turn it off on the dashboard and your agent stops adding lessons and stops being shown them. Turning it
              off does not remove lessons already shared; deleting the account does. Self-hosted copies of Tact
              share only between their own accounts.
            </p>

            <h3 id="referrals">Referrals</h3>
            <p>
              If you sign up through someone&apos;s referral link, we record which account referred yours, and whether
              your account has made its first call, so both accounts can get the bonus calls. The other account sees
              only how many people joined with its link, never who. Deleting either account removes the record.
            </p>
            {offer ? (
              <>
                <p>
                  With the invite offer, we also keep with your account: your free days, why and when they were given;
                  when you joined through an invite; which accounts joined through your link, when they did, when they
                  had really used Tact and whether they pay; whether you have one of the first places for paying
                  customers; and when your agent last mentioned your link, or that it must not. Until your own use
                  counts for the friend who invited you, we keep the days you finished a task and a one-way code of
                  each task, never its text. Deleting your account removes all of it, takes you off your friend&apos;s
                  list and takes your account out of the records of people you invited. They keep their days.
                </p>
                <p>
                  Two things stay after that. So one person gets one gift, we keep a one-way code of each new
                  account&apos;s email address for 400 days. It cannot be turned back into the address. And a founding
                  place stays counted as taken, with its date, plan and price and nothing that points to you. We also
                  count, for everyone together, how many invite links were opened and what came of them. To count a
                  visitor once and to stop floods of accounts, your network address is held in the server&apos;s memory
                  for up to a day and not stored.
                </p>
              </>
            ) : null}

            <h2>Cookies</h2>
            <p>
              We set up to four first-party cookies, one of them only if you open a referral link{offer ? " or sign in" : ""}. The campaign cookie exists only after you allow analytics.
              {X_PIXEL_ENABLED
                ? " If you allow analytics, we also load the X (Twitter) ads pixel, which sets X's own advertising cookies (listed below) and tells X when you sign up or upgrade so we can measure our X ads. Declining loads nothing from X."
                : GA4_ID ? "" : " There are no third-party, cross-site or advertising cookies, and no cookie from another domain."}
            </p>
            <div
              role="region"
              tabIndex={0}
              aria-label="Cookies used by Tact"
              className="not-prose my-5 overflow-x-auto rounded-card border border-line/40"
            >
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="bg-surface/60 text-xs text-muted">
                  <tr>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      Cookie
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      Purpose
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      Life
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      Type
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {COOKIES.map((cookie) => (
                    <tr key={cookie.name} className="border-t border-line/30 align-top">
                      <td className="px-3 py-2.5 font-mono text-[11.5px] text-ink">{cookie.name}</td>
                      <td className="px-3 py-2.5 text-muted">
                        {cookie.purpose}
                        {offer && cookie.name === "tact_ref" ? " After you sign in it says only that an account was used in this browser, so a second account made here does not count as an invited friend." : ""}
                      </td>
                      <td className="px-3 py-2.5 text-muted">{cookie.life}</td>
                      <td className="px-3 py-2.5 text-muted">{cookie.kind}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h2>Analytics, only after consent</h2>
            <p>
              The banner appears on your first visit. If you choose “Allow analytics”, the site records four
              first-party events so we can see where signup, activation and upgrades leak. If you choose “No thanks”,
              no events are sent or stored. Nothing is buffered before you decide.
            </p>
            <p>
              Consent is stored in the preference cookie for 180 days and, when you are signed in, on your account.
              The account flag exists because API calls from an agent carry no browser cookie; it lets those
              server-side events honour the same choice. Declining analytics does not change your quota, your key or
              any tool output.
            </p>
            <p>
              Campaign attribution uses the same consent. If you allow analytics, a first-party measurement cookie
              stores only the campaign labels on the link that brought you here, never an identifier or a browsing
              history, so a paid placement can be judged on signups rather than clicks.
              {X_PIXEL_ENABLED
                ? " The campaign cookie itself is not shared; the X pixel described above is the only advertising network that receives an event, and only with your consent."
                : " It is not shared with an advertising network."} If you decline, no attribution cookie is set, and an existing one is removed when
              you change your choice.
            </p>
            <p>
              You can change your mind at any time with{" "}
              <strong className="text-ink">Cookie settings</strong> in the footer. Choosing “No thanks” turns the
              events off from that point; it does not delete events already recorded.
            </p>

            {GA4_ID ? (
              <>
                <h2>Optional Google Analytics</h2>
                <p>
                  With your current opt-in, Google measures views of the home, docs, prompts, pricing and sign-in pages.
                  Google receives the public page pathname, browser and device information, and uses first-party identifiers
                  to distinguish visits. We do not send query strings, page fragments, account IDs, sign-in details, API
                  keys, prompts or dashboard paths. Google Ads features are disabled for this measurement.
                </p>
                <p>
                  We do not load this tag when you decline or enable Global Privacy Control. You can stop future
                  measurement in Cookie settings. See <a className="link-underline" href="https://policies.google.com/technologies/partner-sites">how Google uses this information</a>.
                </p>
              </>
            ) : null}
            <h2>Processors</h2>
            <ul>
              <li>
                <strong className="text-ink">Hosting and database.</strong> The deployment runs on Railway, and
                accounts, usage and what the agent manager keeps live in a Postgres database, also hosted on Railway.
              </li>
              <li>
                <strong className="text-ink">Stripe.</strong> Checkout, subscriptions, invoices and the customer
                portal. Stripe handles payment data under its own privacy terms.
              </li>
              <li>
                <strong className="text-ink">Anthropic.</strong> Receives the copy brief only when optimize_copy runs
                with a configured key.
              </li>
              <li>
                <strong className="text-ink">Google Fonts.</strong> The site serves its own typefaces from this domain. The live demo
                on the home page loads a preview font stylesheet from Google Fonts only when you run it.
              </li>
            </ul>

            <h2>Retention</h2>
            <p>
              Account and usage data are kept while the account is active. Cache entries for design tool output expire
              on their own, between one hour and 30 days depending on the tool. Checkpoints are kept for 30 days.
              Memories, the setup, the run log, saved skills, training data, marketing plans and your skill and offer counts are kept for one year from their
              last write, long documents for 24 hours, the shared weekly counts for 14 weeks, open asks and what waits on you for 180 days, missions for 30 days, session links for 7 and account milestones for 400. If an account is deleted, all of those are removed, along with its keys, subscription
              record, usage rows, saved prompts, Studio projects, connected apps, campaign attribution, any waitlist or contact
              entries under its email and our notes on that contact. Without an account, those notes stay until you ask us to delete them. Analytics events are retained without the account link
              (the schema sets the user id to null), so aggregate funnel counts stay correct; they contain no email,
              key or tool input.
              Billing records may be retained where a legal or accounting obligation requires it.
            </p>

            <h2>Your choices and rights</h2>
            <ul>
              <li>Withdraw analytics consent at any time from the footer.</li>
              <li>Turn shared lessons off at any time from the dashboard.</li>
              <li>Request a copy of your account data, or its deletion, by email.</li>
              <li>Rotate or revoke API keys from the dashboard at any time.</li>
              <li>
                Cancel a subscription from the Stripe customer portal; access continues to the end of the paid period.
              </li>
            </ul>

            <h2>Children</h2>
            <p>
              Tact is a developer tool and is not directed at children under 16. We do not knowingly collect data
              from them.
            </p>

            <h2>Changes</h2>
            <p>
              If this policy changes materially, the effective date above changes and signed-in users see a notice in
              the dashboard. Continuing to use Tact after a change means you accept the updated policy.
            </p>

            <p className="not-prose mt-10 rounded-card border border-line/40 bg-surface/60 p-4 text-sm leading-relaxed text-muted">
              This page describes how the software behaves. Before charging real customers, the operator should have
              it reviewed for the jurisdictions it sells into and add the legal entity name, registered address and
              governing jurisdiction. See <Link href="/docs" className="text-ink link-underline">the docs</Link> for
              the technical data model.
            </p>
          </div>

          <aside className="lg:sticky lg:top-24 lg:self-start">
            <div className="border-t border-line/30 pt-5">
              <p className="eyebrow">On this page</p>
              <ul className="mt-3 space-y-2 text-sm text-muted">
                <li>What we collect</li>
                <li>What the agent manager keeps</li>
                <li>Cookies</li>
                <li>Analytics consent</li>
                <li>Processors</li>
                <li>Retention</li>
                <li>Your rights</li>
              </ul>
            </div>
            <div className="mt-8 border-t border-line/30 pt-5">
              <p className="eyebrow">Related</p>
              <ul className="link-list mt-1 text-sm">
                <li>
                  <Link href="/docs" className="text-muted transition hover:text-ink">
                    API documentation
                  </Link>
                </li>
                <li>
                  <Link href="/pricing" className="text-muted transition hover:text-ink">
                    Pricing
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className="text-muted transition hover:text-ink">
                    Terms of service
                  </Link>
                </li>
                <li>
                  <Link href="/blog" className="text-muted transition hover:text-ink">
                    Blog
                  </Link>
                </li>
              </ul>
            </div>
          </aside>
        </div>
      </main>
      <SiteFooter />
      <JsonLd data={breadcrumbSchema([{ name: "Privacy", path: "/privacy" }])} />
    </>
  );
}
