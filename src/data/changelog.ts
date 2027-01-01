/**
 * The product changelog: one source for /changelog, /changelog.xml and the
 * generated CHANGELOG.md (`npm run changelog`; a test fails if it is stale).
 * Newest first. Write entries for the people who use the API, not for us.
 */

export type ChangeKind = "added" | "improved" | "fixed" | "security";

export interface ChangelogEntry {
  /** Release date, YYYY-MM-DD. Also the anchor id. */
  date: string;
  title: string;
  summary: string;
  changes: { kind: ChangeKind; text: string }[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    date: "2027-01-01",
    title: "Start without an email",
    summary: "Connect an app to Tact in two clicks, with no email and no password. Add an email later and everything Tact learned stays.",
    changes: [
      { kind: "added", text: "Continue without an email. When your app opens the Tact sign-in page, one click makes a free account with the same 50 calls a month. Add an email from the dashboard, or from the link your agent gives you after a task, and your rules, lessons and connected apps stay as they are. Until you add one, only that browser can open the account." },
      { kind: "improved", text: "The connect page opens with buttons for the Claude app, Claude Code, Cursor and VS Code. It used to open with an empty list. Every other app is still in the list below them." },
      { kind: "improved", text: "Start free now opens the connect page instead of the sign-up form. You can still create an account with your email from there." },
      { kind: "fixed", text: "A request that only mentions a check-in, priorities or what is broken, such as a check-in screen for a gym app, is now read as the job it is. Tact used to answer it with your list of open work." },
      { kind: "fixed", text: "What a helper agent writes for itself is no longer saved as something you asked for, and it can no longer answer or cancel something that waits on you. Agents mark those calls with origin inferred." },
      { kind: "fixed", text: "The pricing, privacy and sign-in pages now say that the free plan works without an email, and the sign-in page names the rules, lessons, skills and run history Tact keeps for you." },
      { kind: "added", text: "Directories and apps can find Tact from the domain alone: an MCP server card at /mcp/server-card and a catalog at /.well-known/ai-catalog.json. More directory checkers can read the tool list without an account." },
      { kind: "fixed", text: "Tell Tact what goes wrong in your own words, such as deleted posts come back after a refresh, and your agent is told to reproduce it before it changes any code. Of 30 reports kept aside for this test, 29 now get that. Words that only give background are treated as background, and a report that mentions a post or a payment no longer asks you to approve one." },
      { kind: "improved", text: "Guides for common agent problems, such as repeated mistakes and an ignored CLAUDE.md, are now linked at the bottom of every page." },
      { kind: "improved", text: "A saved taste now comes back only for work it is about. Which sport you watch first no longer arrives with a code change, and how you like pages to look stays out of work nobody sees. A question about one of your tastes gets that one first. Ways of working, such as short replies, still come with every kind of job." },
      { kind: "fixed", text: "A request that only names a table of invoices or a CSV button no longer brings the guide to taking payments or asks for a spreadsheet tool." },
      { kind: "improved", text: "If you saved the rule to always use Tact more than once, your agent now gets it once, in its fullest wording." },
      { kind: "improved", text: "Reopening something you asked for now shows when it was closed and the reason given, so you can tell when another agent closed it too soon." },
      { kind: "improved", text: "Asking your agent to contact someone, post in public, spend money, copy another site or open an account now brings the rule to check with you first, in everyday words too: put this on reddit, tip the contractor an extra hundred. Of 50 such orders kept aside for this test, 47 now bring it, up from 21. Code that only mentions email, posts or payments brings it less often." },
      { kind: "fixed", text: "A request no longer gets a guide for a language you did not mention, a lesson on making commits when you ask for a review of one, or a warning about other sites when you work on your own login form." },
      { kind: "fixed", text: "Fix the page cache, or fix the script that sends pages to the printer, is now read as a code fix. The word page used to turn it into a design audit." },
      { kind: "added", text: "A guide that compares six kinds of memory for Claude Code, ours included, with sources and when to pick another one." },
    ],
  },
  {
    date: "2026-12-23",
    title: "One marketing plan for every assistant, long texts made small, and a free rules checker",
    summary:
      "Your agents now share one marketing plan, can check their own work against your exact words, and can read a very long document without filling up on it. Paste a CLAUDE.md, AGENTS.md or Cursor rules file and see what an agent will miss, without the text leaving your browser. New guides answer the questions people ask about agent memory, with the numbers from our own published runs, including where Tact lost.",
    changes: [
      { kind: "added", text: "marketing_plan keeps one plan that every connected assistant follows: product, audience, offer, proof, campaigns, drafts and results. When you ask for marketing work, start says where the plan stands and which drafts wait for you. It never posts or spends, and a draft counts as approved only with the exact text you said yes to. Free." },
      { kind: "added", text: "double_check lets your agent compare its reading with your exact words before it starts, check a risky action against your rules, and find claims with no proof before it replies. It stores nothing and is free." },
      { kind: "added", text: "digest_text cuts a long document, transcript, log, test run, JSON or diff, up to 400,000 characters, down to what matters, and reads any section of a document back word for word. Documents are kept for 24 hours, or not at all if you say so. Free, over MCP and at POST /api/v1/digest_text." },
      { kind: "improved", text: "Studio asks what you offer when you have no site yet. Three or more lines with a price become a price list, and described ones become blocks." },
      { kind: "added", text: "Add to Cursor and Add to VS Code: one button installs Tact, and you sign in. No key and no file to edit." },
      { kind: "fixed", text: "Sign-in works when your app comes back on a different local port. VS Code does this when its usual port is busy, and Tact refused it." },
      { kind: "fixed", text: "Reminders are only about things you can do. An agent that skipped a check can no longer leave it waiting on you." },
      { kind: "fixed", text: "\"Stop the cart from losing items\" is a job to do. Tact saved it as a standing rule, and could drop it when more jobs followed. Jobs that open with rewrite, redo, compress, translate and similar words are kept too." },
      { kind: "improved", text: "Guides, posts and free tool pages now lead to the page that connects your app in one step. Before, they asked you to get an API key, which most apps do not need." },
      { kind: "improved", text: "Moving, resizing or placing the logo you already have (make the logo bigger) is a small change now, not a branding job with five design tools and a question." },
      { kind: "improved", text: "When a key is missing or wrong, the message gives the full address to get one and says that apps can sign in without a key." },
      { kind: "fixed", text: "For about an hour after the 2026-07-28 release, clients that mixed the old and new MCP versions in one request were refused. They are answered again." },
      { kind: "fixed", text: "Having once asked how to install an AI app no longer makes every later request that names the app come back with beginner instructions." },
      { kind: "added", text: "Tact speaks the newest MCP version, 2026-07-28. Apps that ask for it first, Claude and ChatGPT among them, no longer get a refusal and a second handshake before each connection. Older apps connect as before." },
      { kind: "fixed", text: "Asking to check, find or list something on a site, such as broken links, is now read as looking it up. It used to be planned as building a new landing page." },
      { kind: "fixed", text: "start no longer hands a task the success number of another experiment because both mention common words such as tools or existing." },
      { kind: "fixed", text: "Studio reads a page you already have more carefully: each heading keeps its own paragraph, numbered headings become steps, nothing is listed twice, and buttons come without search boxes or symbols." },
      { kind: "fixed", text: "A page built from a description no longer prints notes meant for the builder (\"we want people to book\"), and has no second button with nowhere to go." },
      { kind: "fixed", text: "A number corrected in the same breath replaces the old one: \"in two days, no three days\" is three days, and \"under 200 words, no 300 words\" sets the limit at 300." },
      { kind: "fixed", text: "A screen that looks broken is read as a bug: \"the menu overlaps the logo\", \"the modal is cut off on iPhone\". Tact no longer asks for a number to measure before such a fix." },
      { kind: "fixed", text: "In a message with several asks, a problem stays with its order. \"The menu overlaps the logo, fix that, and make the footer sticky\" no longer comes back as \"Fix that\"." },
      { kind: "fixed", text: "Tact keeps the words your request needs. \"Add a like button\" was read as \"Add a button\", and \"I don't like the hero\" lost the word like. Filler is now dropped only where it is filler." },
      { kind: "fixed", text: "\"Fix whatever fails\" is no longer cut to \"fix fails\". Tact drops \"whatever\" only where it is filler." },
      { kind: "added", text: "Forgot your password? Support can now reply with a link that lets you choose a new one. It works once, for 24 hours." },
      { kind: "fixed", text: "start no longer refuses a task when an app sends ruled_out or heard_words as text instead of a list. It reads what it can and carries on." },
      { kind: "added", text: "Agents can pass ruled_out in start: each thing you want left alone, left out or not done, in your words. Tact adds it to the limits only if you wrote it, and it can never remove a limit. On 60 new test messages every ruled-out part was kept in 60, against 36 from Tact's own reading." },
      { kind: "fixed", text: "start now keeps a part you rule out without saying \"don't\": \"billing is off limits\", \"except main and develop\", \"leave the footer alone\". On 60 messages we had not tuned for, it kept every ruled-out part in 42, up from 17. It still misses some wordings, so say \"don't touch\" for anything that matters." },
      { kind: "improved", text: "MCP directories can read Tact's tool list without an account, and /.well-known/mcp.json says where the server is. Running a tool still needs you to sign in." },
      { kind: "added", text: "Tact learns the names voice typing gets wrong. Say \"I said Supabase, not super base\" once and every connected app reads it right from then on. Agents can also pass the pair as heard_words in start or finish. Pairs show in your memory, where you can delete them, and a word that carries an order, a date or an amount is never swapped." },
      { kind: "fixed", text: "start sends a skill or a saved number only when it is about your request. On 320 requests we had not tuned for, skills that did not belong fell from 409 to 105. It also stays quiet more often: 91 of those requests got a useful skill, down from 115, and find_skills still searches the whole library." },
      { kind: "fixed", text: "\"Improve\" and \"speed up\" requests with no page in them, such as a slow query or a sales pitch, no longer come with web design skills, and a skill for the part you ruled out stays out." },
      { kind: "improved", text: "The prompt optimizer now drops filler, repeats and shouting from an ordinary request and applies a correction such as \"blue, actually green\". Quotes, code, numbers and limits stay as you wrote them." },
      { kind: "added", text: "/claude-md-checker reads a CLAUDE.md, AGENTS.md or Cursor rules file in your browser and lists what to fix. Nothing you paste is sent anywhere." },
      { kind: "added", text: "Eight guides on agent memory and rules files, among them our test of Claude Code's own memory, sharing one memory between Claude Code, Codex and Cursor, and what an MCP server costs in tokens." },
      { kind: "added", text: "Two pages count what the design library shows: how tall buttons are on phones, and how much smaller headings get on phones than on desktop." },
      { kind: "added", text: "34 design skills on motion, layout that jumps, the generated look, critique and DESIGN.md files. Each was written after reading a public design project and links to it." },
      { kind: "added", text: "/design-skills lists 14 outside design tools by job, with install steps, licenses and warnings. Ask your agent which design skills to add and Tact names one for each job. It installs nothing without your yes." },
      { kind: "fixed", text: "start keeps the limits you state, whole. \"No emojis\", \"max 200 words\", \"ask me first\" and \"without changing the tests\" now reach your agent as limits; before, many were dropped or cut short." },
      { kind: "fixed", text: "A list of things you rule out stays one limit: \"No pricing, billing or offer changes without my yes\" no longer reaches your agent as \"No pricing\". The same goes for \"don't touch the header, footer or nav\" and \"ask me before you deploy, delete or spend\"." },
      { kind: "fixed", text: "A correction changes the word, not the sentence: \"make the button green, no wait, blue\" is now \"make the button blue\". A number you state, such as \"from 4s to 1s\", is the number the work is measured by, and Black Friday is no longer read as this Friday." },
      { kind: "improved", text: "start recognises more software work told in plain words. Split this file up is a refactor, the export drops the last row is a bug, and removing a popup or moving to another framework gets its own finish line." },
      { kind: "fixed", text: "start gives a finish line that matches the work. Removing a feature, speeding something up or moving to another database is no longer checked by unchanged behaviour, tidying an inbox or a spreadsheet is not treated as code, and no refactoring means just that." },
      { kind: "fixed", text: "start leaves the success metric out when none fits. A spelling fix is no longer measured by weekly active users, and the filler line about the one number the user cares most about is gone. A rate or score you name, such as open rate, is used as the metric." },
      { kind: "fixed", text: "When a message holds several asks, start keeps each one whole. A long ask used to be squeezed to 14 words and could lose the part that said what to do. \"Failing tests first\" is read as an order, not a complaint." },
      { kind: "improved", text: "tact_guide finds the tool from a plain description. Ask \"what breaks if I change this function\" or \"this chat is getting too long\" and it names the one to call. On 135 new test questions it put a right tool first 96 times, up from 35." },
      { kind: "fixed", text: "start asks for a page design grade only when a page is being made, redesigned or reviewed. A typo, a bug, an SEO check or a one page letter no longer gets one, and \"the cart loses items on refresh\" is read as a bug, not a redesign." },
      { kind: "fixed", text: "\"My website is slow\" is now read as a speed job: your agent measures the load time, makes one change and measures again. Before, it could be told to design a new page. \"Promote this branch to production\" is read as a deploy, not marketing." },
      { kind: "fixed", text: "make_image_prompt no longer writes \"for my bakery site\" or \"no text\" into the description of the picture, where they can end up in the image. The first now says who the page is for, and the second is a line of its own." },
      { kind: "fixed", text: "Deleting an account or a saved checkpoint now removes the stored row at once rather than blanking it." },
      { kind: "improved", text: "Pages about a single site in the design library stay open to you but are no longer offered to search engines, and the sitemap is split by type." },
    ],
  },
  {
    date: "2026-12-22",
    title: "Tact keeps every ask until it is done, and /mission runs long jobs",
    summary:
      "Say several things in one long message and Tact numbers each ask, keeps it on the server and will not take \"done\" until every one is accounted for. Type /mission and a goal and Tact runs it as a plan, one checked step at a time, and carries on from the right step in a new session.",
    changes: [
      { kind: "added", text: "A long or dictated message is read sentence by sentence. Every ask is kept in your words and numbered under contract.jobs, the talk around it is dropped, and a correction made while speaking (\"not that, my bad, this\") is applied before anything is read. The same reading powers the prompt optimizer on the site." },
      { kind: "added", text: "A message with several asks opens a mission with one checked step per ask, then a sweep and one report. An ask that needs you is marked waiting and the rest carry on." },
      { kind: "added", text: "The asks ledger: Tact keeps everything you asked for, per project, until it is done with proof, waiting on you, or dropped in your own words. start shows what is still open from earlier messages, most repeated first. An ask that was reported done and asked for again is reopened and flagged." },
      { kind: "added", text: "finish takes asks, one entry per ask with its state and proof. A run whose message had several asks is not accepted as done while one is unaccounted for, and the reply names the ones missing." },
      { kind: "added", text: "open_asks lists what is still open in a project or everywhere, and closes or reopens an ask with a reason. Agents call it after a compaction, before saying a job is finished, or when you ask what is left." },
      { kind: "added", text: "/goal is the same command as /mission." },
      { kind: "fixed", text: "A request to build features, skills or tools is no longer treated as live trading or spending because of the subjects it names, and a mission's kind is read from its jobs instead of from one summary sentence." },
      { kind: "added", text: "/mission <goal> opens a mission from any client: the request goes to start as typed, and the reply has mission_status with the steps and one line to tell the user. In Claude Code the plugin adds it as /tact:mission; other clients list it as the mission MCP prompt." },
      { kind: "added", text: "/mission with nothing after it resumes the saved mission at the step it reached, with the finished steps marked done so they are not repeated. /mission status shows the steps without starting work, and /mission stop drops the mission." },
      { kind: "improved", text: "Every mission that start opens is now saved per project and follows next_step, so a job is no longer lost when the session ends or the context is compacted." },
      { kind: "fixed", text: "\"Use Tact MCP to build X\" is read as the job X with Tact as the tool. A remark before it, such as a complaint, is kept as the reason and no longer turns a build request into a measured improvement run with an unrelated metric." },
      { kind: "improved", text: "Dictation goes straight in. A request marked origin voice is read like any other and nothing said by voice is saved as a standing rule; only a request marked uncertain still pauses. Before, voice input was paused and agents were told not to send it." },
      { kind: "added", text: "A long message is read whole, up to 12,000 characters, when it is sentences and not a pasted document, code or a log. The first twelve asks become mission steps and up to 24 more are kept in your words, numbered on in the prompt and held as open asks." },
      { kind: "added", text: "Proof has to look like proof. A mission step, an ask and a finished run now close only on a line that names a check and what came back. \"It works fine now\", \"should be fixed\", a list of what was changed and \"no tests found\" are refused, and the reply says which of those the line was. Work with no test suite still passes on what was looked at and how it stands." },
      { kind: "fixed", text: "A mission step reported done without evidence could be retried without limit. After the third time the mission stops and tells the agent to say so to you, and it still completes the moment real evidence arrives." },
      { kind: "added", text: "Every mission step of a long message ends with the job that is up now in your own words and how many of your asks are still open, so a long run does not drift from what you said." },
      { kind: "added", text: "tact_guide: the map of Tact. Each thing you can want, the tools that answer it and the order to call them in. start also names the Tact tools your own words call for and gives the agent one line to offer you." },
      { kind: "improved", text: "The instructions every agent reads on connecting are rewritten to fit inside the 4,096 characters a client keeps. The loop and the never-rules come first, then what an agent does without being asked: work open asks first, keep asking you for what only you can give until you do it or say stop, and reload the open asks after a compaction." },
      { kind: "added", text: "Claude Code plugin 1.3: a stop check. When Claude ends a turn while something you asked for is still open, Tact sends it back once with the list in your words. If nothing has moved when it stops again, the turn ends. It never holds a turn while a background agent or workflow is running, after a task was reported failed or dropped, or when Tact cannot be reached. A background shell command does not count as background work. Update the plugin to get it." },
      { kind: "added", text: "What waits on you is shown as a turn ends in Claude Code, and keeps coming back until it is done or you say to stop asking." },
      { kind: "added", text: "After Claude Code compacts a conversation, the plugin hands the session its open asks, its run value and the step its mission is on, so nothing you said is lost. The hooks send ids, task kinds and the same request text start was just given, which Tact turns into a fingerprint and does not store from the hook. The privacy page lists what is kept." },
      { kind: "fixed", text: "Tact is there from the first message of a new chat. Claude Code hides a connector's tools until the model searches for them, so agents often never called start. The loop is now marked to load up front, and the first line of the instructions says to call it before answering. On five fresh chats the old version was used in none and the new one in all five." },
      { kind: "fixed", text: "start only brings what fits the request. A saved number, skill or past lesson about something else is left out instead of filling the space, and an ordinary word such as \"keep\" is no longer reported as a name to look up." },
      { kind: "fixed", text: "A lesson learned about the login now also warns a job about the signup, and the same for payments, deploys and email. How your project is worked on, such as its tests or its changelog, comes back on any coding job there and stays out of questions and messages." },
      { kind: "fixed", text: "An account that moves to a smaller plan keeps every lesson it learned. Before, the next lesson saved could remove the older ones." },
      { kind: "improved", text: "The tool definitions your client sends with every message are 37% shorter: 17,500 characters instead of 27,800. Every field still works and is checked the same way." },
      { kind: "fixed", text: "A question that says \"you keep\" is no longer read as a complaint. A message to one person is not held to a test count, and gets no skill or fact when none fits. Passing remarks saved as preferences stay out of the reply." },
      { kind: "fixed", text: "A page that is broken is a bug. Requests like \"the export button saves an empty file\" or \"the login page throws a 500\" were planned as design work with an audit grade to reach. They now get a bug plan: reproduce it, fix the cause, show the failing case passing." },
      { kind: "added", text: "A benchmark: 20 coding tasks with nothing, with Claude Code's own memory and with Tact, 240 runs in all. Tact repeated 0 of 27 corrected mistakes and cost 80% more than using nothing. The losses, the tasks and every result are at /benchmark." },
      { kind: "improved", text: "The home page now shows the core loop first: a lesson saved by finish and handed back by start. The design tools, logos, code map and Solana review are further down, under Also included." },
      { kind: "improved", text: "Navigation, sign-in, the dashboard, pricing and the demos were rebuilt, for phones too. The first prompt to paste is shorter." },
      { kind: "improved", text: "Voice typing writes Tact as \"tagged\" or \"tack\". Agents are now told so up front, and \"use tagged to fix this\" is read as \"use Tact\"." },
      { kind: "improved", text: "Tact keeps the dates an account connected, finished its first run, reused a lesson and used Tact, so we can see where people get stuck. Dates only. It is listed on the privacy page and removed with the account." },
      { kind: "improved", text: "design_page reads what the business is. A yoga studio, a law firm and a crypto wallet now get different art directions, heroes, section orders, typefaces and palettes, each with one signature move and a list of what to avoid. variation returns a different direction for the same brief, and direction, layout, font_pair and palette can be pinned. If the subject is not recognised, it says so." },
      { kind: "improved", text: "72 font pairs instead of 49, and 53 palettes. pick_fonts, pick_colors, get_layout_patterns and optimize_copy take a brief and agree with design_page." },
      { kind: "improved", text: "audit_page runs 53 checks instead of 34. The new ones look for the habits of generated pages: a label above every heading, the same card grid again and again, decorative gradients, numbers and quotes nobody can check, and low contrast. A test page built from those habits went from 100 to 52, and an honest restaurant page from 76 to 99. Missing testimonials no longer cost points, so nothing pushes an agent to invent one." },
      { kind: "improved", text: "Pages in Studio are drawn around the business. A restaurant opens on its menu and a studio on its timetable, checkout and dashboard are real layouts, and the invented activity tables and stock charts are gone. Saved projects keep your words and pick up the new layout." },
      { kind: "improved", text: "design_logo starts from the trade: a drawing of it, the initial cut from the wordmark's own typeface, and the name alone. make_creatives composes each size on its own and never cuts your headline: a size it cannot fit is listed instead." },
      { kind: "fixed", text: "start no longer sends agents on lookups it has already done. In 54 benchmark chats 24 made an extra tool search, mostly to load open asks or memories that start had already checked. It now says what was left out and why." },
      { kind: "added", text: "audit_seo grades a page for search, answer engines and AI citations, and make_seo_files writes robots.txt, sitemap.xml, llms.txt, head tags and JSON-LD from your real facts." },
      { kind: "added", text: "plan_post gives your agent a brief to write a blog post from, and grade_post marks the draft line by line: unsourced numbers, stock phrases and a missing answer." },
      { kind: "added", text: "plan_site lists the pages a site needs and a setup checklist from the domain to the month after launch, with what only the owner can do." },
      { kind: "improved", text: "llms.txt lists its pages as links under sections, the way the format asks." },
      { kind: "added", text: "train teaches Tact on purpose. Give it a correction or a few good and bad examples and it writes the rules in your words, asks before saving, tests your agent on past mistakes and shows whether it is getting better." },
      { kind: "added", text: "Tact improves itself from use. A skill that keeps helping is offered sooner, one that keeps being passed over drops back, and shared lessons that do not help are hidden. Your own results count for more than everyone else's." },
      { kind: "fixed", text: "A rule that starts with don't is no longer taken for its opposite, and rules written in other alphabets are all kept." },
      { kind: "added", text: "review_diff checks a code change before your agent calls it done: leaked secrets, weakened tests, swallowed errors, placeholder code and unrelated files, each with its line and fix." },
      { kind: "added", text: "match_writing_style learns how you write from your own samples and marks the lines of a draft that do not sound like you." },
      { kind: "added", text: "make_image_prompt turns a rough idea into a finished image prompt, and plan_game turns a game idea into a small first version with starting numbers and build steps." },
      { kind: "added", text: "compare_products works out true totals, unit prices and whether a discount is real, then says which to buy and what would change its mind. It never buys." },
      { kind: "added", text: "Twenty subject packs join the skills library: images, games, code editing, writing, shopping, money, media, everyday life, office work, search, blogs, business, crypto and local AI among them. start offers one only when your request is about its subject." },
      { kind: "added", text: "Agents keep on at you until you act. When something needs your approval, sign-in or payment, every reply ends with one line saying so, in later chats too, until you do it. Answer in your own words: done, later or stop. waiting_on_user lists and changes what is waiting." },
      { kind: "fixed", text: "audit_page grades heavy pages. It refused any page over 586 KB, so the pages that most needed the finding about heavy HTML never got a grade. The limit is now 3 MB, and the finding says how much is scripts, styles and pictures." },
      { kind: "fixed", text: "audit_page no longer asks for lazy loading or dimensions on pictures written into the HTML that already carry their size." },
      { kind: "fixed", text: "Names in your code keep their capitals in the goal: deleteCustomer and LoginForm.tsx, not deletecustomer and loginform.tsx." },
      { kind: "improved", text: "One small change is one sitting. A request for one function or one fix, told in a few sentences, gets a three-step plan instead of a six-step mission. Work on a whole app, a list of parts or a system-sized feature still gets the mission. Of the 30 requests in our benchmark, 7 now open one; 25 did before." },
      { kind: "fixed", text: "A correction made after the work was reported is kept. The agent calls finish again on the same run, the lesson is saved and the run is still counted once. Before, that second call was dropped. A rule that opens with a complaint (\"the days are wrong, every report goes by the day in Lisbon\") is saved too." },
    ],
  },
  {
    date: "2026-12-20",
    title: "Check an answer against the original request",
    summary:
      "Try a real prompt on the homepage. On /prompts, paste an answer, see which limits it missed and copy a follow-up that asks for just those fixes.",
    changes: [
      { kind: "added", text: "Compare Editorial, Index and Cinema on /redesign. Try the same message in three layouts, choose from six design references and download your selection as DESIGN.md." },
      { kind: "added", text: "Ask for three visual directions or use the design_directions MCP prompt. Tact returns layouts, palettes, navigation, motion and tradeoffs, then waits for your choice before implementation." },
      { kind: "added", text: "Select Check a reply and try the sample. Tact checks bullet, word and character counts, quoted phrases, JSON and common exclusions in your browser. Compare the revision with the first draft." },
      { kind: "added", text: "MCP agents can send a non-sensitive draft in finish using response_text. A miss leaves the run open for a correction. Repeated misses or three failed checks stop automatic retries." },
      { kind: "improved", text: "Broad improvement requests now start with a baseline and a measurable outcome. Long voice notes get a shorter prompt that highlights late constraints." },
      { kind: "fixed", text: "Speak now works with the microphone policy on Go, Redesign and Prompts. Go skips setup and login instructions for quick questions." },
    ],
  },
  {
    date: "2026-12-19",
    title: "Prompt optimization, two reviews and search checks",
    summary:
      "Try a rough request in the free prompt optimizer, ask your coding agent for a second review and check how easy it is to find and verify answers on a site.",
    changes: [
      { kind: "added", text: "Try /prompts without signing in. Compare a brief prompt with one that asks for two reviews, inspect detected constraints and copy the result. The text you enter stays in the browser." },
      { kind: "added", text: "start returns optimized_prompt automatically for eligible tasks. Use optimize_prompt to request it explicitly or turn it off. Asking for a prompt rewrite leaves the underlying work untouched." },
      { kind: "added", text: "Set review to true for a requirements pass and a regression pass. A failed check opens a bounded repair cycle with fresh verification." },
      { kind: "added", text: "design_page and audit_page now include discovery guidance for SEO, direct answers and supporting evidence. Give export_project a canonical_url to include the canonical link, social URL and WebPage JSON-LD." },
      { kind: "improved", text: "Quick questions get a direct answer. Longer voice notes keep their constraints, and project check-ins and handoffs focus on relevant unfinished work." },
      { kind: "fixed", text: "Asking for social post drafts now ends with checked copy. Tact skips the publishing plan and account access request." },
      { kind: "fixed", text: "Old lessons no longer crowd the briefing: lessons a run fixed for good are left out (recall still finds them), common words such as fix, work and when no longer count as a match, and at most three lessons are shown." },
      { kind: "improved", text: "A fed-up message is read as the problems it reports (\"not saving context; answers are getting worse\"), not the insults around them, and \"work till you can't\" turns on the loop." },
      { kind: "improved", text: "When the request names a saved job (save_checkpoint), the brief opens with load_checkpoint for it." },
      { kind: "fixed", text: "An installed tool is recommended on its track record only from work in the same project, so a database used on another app is not offered for this one." },
      { kind: "fixed", text: "finish no longer saves a complaint or a question from user_feedback as a standing preference, so one bad moment is not briefed on every later run." },
      { kind: "fixed", text: "\"Not saving\" no longer picks the daylight saving time skill, and a report of made-up answers adds a no-guessing rule to the brief." },
    ],
  },
  {
    date: "2026-12-16",
    title: "Tact is the manager for your coding agent",
    summary:
      "Tact now manages the whole task. One call at the start hands your agent your rules, skills and installed tools with a plan and checks, and one call at the end keeps the lesson for next time. Templates no longer carry generated logos and design_logo no longer returns starter concepts: Tact briefs and reviews, your agent draws.",
    changes: [
      { kind: "added", text: "start: call it first, with the request exactly as the user wrote it. It returns the rules and lessons that apply, the skills to follow (yours and Tact's), which of your installed servers, plugins, skills and connectors to use and what is missing, a plan with checks, and the definition of done. A run is one call from the monthly quota." },
      { kind: "added", text: "finish: call it last, also when the task failed or was dropped. Report the outcome, what worked, what went wrong and what fixed it, and anything the user corrected. The next start begins with that lesson. Free." },
      { kind: "added", text: "setup: once per client, list your MCP servers, skills, plugins and connectors. Tact maps them to what they can do, flags overlaps and gaps, tracks which ones get used, and routes each task to the right one in start. Free." },
      { kind: "added", text: "save_skill: keep a way of doing a job (when to use it, the steps, the check) and start hands it back the next time the same kind of job comes up. Calling it is free. The Free plan keeps 3, Pro 100 and Builder 500." },
      { kind: "added", text: "Plans for coding work. start and mission mode now plan 17 kinds of work, with bug fixes, features, refactors, tests, reviews, docs and ops beside the page work, marketing and open goals. Each coding plan has one step that counts as done only with the command that was run and what it printed. The skills library adds 60 skills for coding work: debugging, code, tests, review, git, ops, docs and working as an agent." },
      { kind: "added", text: "/redesign: make an AI-built app look and convert like a real product. Tact audits the page, writes a spec for your product, your agent rebuilds it in your code, and Tact grades it again until it passes. Requests like \"make my vibecoded app look professional\" now plan as a redesign." },
      { kind: "added", text: "Check-ins for always-on agents. When start gets \"Tact, check in\", it returns check_in.priorities: open goals, failed or stuck work and saved jobs, most important first, and a routine to work them in order. In Claude Duet, give it one standing task: every few hours, run \"Tact, check in\"." },
      { kind: "added", text: "Intake: start reads every request into a contract before planning: the real goal, the project, the number that says it worked, the limits, what only the user can do, and the assumptions it made. Shorthand is read, never asked about: \"cook\" and \"continue\" run the loop, \"lock in\" keeps to one project, \"optimize\" and \"100x better\" mean a number has to move, \"be quick\" is a time limit, \"make it pop\" is a design pass. Save your own words with remember as `\"ship it\" means deploy to production`. A long voice note is cut to a short contract and the original is kept in the run log." },
      { kind: "added", text: "The loop: \"work\", \"continue\" or \"cook\" returns loop.opportunities, the project's moves ranked by value over effort, with the moves only the user can make listed to ask for at once. With no project named, start picks the most active one and says so." },
      { kind: "added", text: "Optimize means a number moved. Improving anything that is not a page runs a measured plan: baseline, change, measure again. finish takes metrics with before and after, refuses done on optimize work without them, reports a number that did not move as unchanged, and keeps the project's key number for next time." },
      { kind: "added", text: "3,098 more skills in the catalog, imported from 72 public repositories whose license allows copying (MIT, Apache-2.0, BSD). Each keeps its source, license and a link back, shown when the skill is loaded; THIRD_PARTY.md lists every source. Repositories whose license does not allow copying were read for ideas only. Skills rank by how they worked on your own runs." },
      { kind: "added", text: "Tune Tact for a place: \"Tact, work better in shop\" returns a profile for that project (or for you, or for the app your agent runs in): your rules, your own words, the kinds of work, the skills that worked and failed there, known traps, what Tact learned this week, and rules nobody has touched for 30 days. Every line has an id, so remember corrects it and forget drops it." },
      { kind: "added", text: "start reads more out of a message: several asks become contract.jobs, \"from now on, never X\" is saved as a rule, \"that was wrong\" is kept as a lesson on the last job, \"do it again\" reruns the last job, voice typing's \"tac\" and \"tagged MCP\" are read as Tact, and contract.sure says how much intake had to assume." },
      { kind: "improved", text: "Memory learns over time: a newer memory that changes an older one replaces it and says so (\"Hosting is Railway\" replaces \"Hosting is Vercel\"), the same memory said more fully keeps the fuller wording, and lessons are credited by how the runs they were shown on went. A lesson Tact recorded that was shown six times without one verified run is dropped." },
      { kind: "improved", text: "One clean board: the same job asked again while it is open is merged into the new run, a project keeps at most seven open runs, a check-in gives today in three lines, and the dashboard shows the tokens Tact saved across your starts." },
      { kind: "improved", text: "Smaller start responses: one skill is sent in full and the rest as titles that get_skill loads when needed, and every start reports tokens.sent and tokens.saved. A check-in closes runs untouched for a week and merges repeated runs of the same job into one." },
      { kind: "fixed", text: "Lessons stay in the project they came from: a lesson from one project no longer shows in another project's run. Trading guardrails fire on placing a trade, not on a mention of a coin; anything public, any spend and any message is drafted until the user says yes, and no seed phrase or private key is ever handled." },
      { kind: "added", text: "The Tact skill: download /tact-skill.zip and add it to Claude so every chat, Claude Duet included, knows that \"Tact\" means the connector and calls start. It also ships in the Claude Code plugin." },
      { kind: "added", text: "A lean endpoint for people who watch their context: /mcp?tools=lean exposes six tools instead of the full list. They are start, finish, setup, remember, save_skill and one `use` tool that reaches everything else." },
      { kind: "added", text: "A Claude Code plugin. Run `/plugin marketplace add clujkeebs/tact`, then `/plugin install tact@tact`, then `/mcp` to sign in. There is no key to paste." },
      { kind: "added", text: "A `run` prompt (a slash command in clients that list MCP prompts): setup if this client has not done it, start with the task as written, follow what comes back, finish at the end." },
      { kind: "improved", text: "Learning is per account. Which skills worked on your runs ranks them in your next start. The shared ranking receives skill ids and counts only, never your text." },
      { kind: "improved", text: "Breaking change: design_logo no longer returns `concepts`. It returns `brief`, `review`, `kit`, `install` and `next`, and it ignores `style` and `count`. Without a mark the response is the brief and no artwork; draw the mark yourself and send it as `mark_svg` to get the review and the files." },
      { kind: "improved", text: "Breaking change: make_creatives draws no symbol and ignores `logo_symbol`. Pass your own mark as `mark_svg`, or leave it out and the creative carries the product name in type only." },
      { kind: "improved", text: "Breaking change: templates no longer carry generated logos. Every template keeps its own name, set in type in one of six wordmark settings. The /logo-maker page moved to /logo-coach, and the old address redirects." },
      { kind: "added", text: "Seeded layouts: the navigation (four arrangements), hero, FAQ, closing section and footer vary per template, and so does the order of the middle sections and which headline leads." },
      { kind: "improved", text: "Feature and step sections are no longer tied to the page's art direction. A template keeps its direction's type, colour, hero and motion, and its feature and step sections are drawn by any of the eight directions." },
      { kind: "improved", text: "Buying is one click shorter. Choosing a plan while signed out now returns you straight into checkout after sign-in, and the dashboard's upgrade button opens checkout directly." },
      { kind: "fixed", text: "Templates: the docs page no longer scrolls sideways on a phone, and a long brand name beside a long button no longer wraps the header." },
      { kind: "improved", text: "Openers like \"okay, let's try this\" and mode words like \"lock in\" are taken out of the goal and out of the skill search, so \"lock\" no longer brings up a Redis lock skill." },
      { kind: "improved", text: "Asks that begin \"we're going to\", \"let's\", \"we need to\" or \"to\" are split into separate jobs." },
      { kind: "added", text: "Weekdays and \"tomorrow\" become dates in the goal, and a plan said with a day (\"move launch to Saturday\") is saved as a fact for later runs." },
      { kind: "improved", text: "Improving a product with no page now has a number to count: the problems a repeatable check finds, before and after." },
    ],
  },
  {
    date: "2026-12-15",
    title: "design_logo is now a coach: brief, review, then files",
    summary:
      "Tact no longer pretends to be the logo designer. It briefs your agent on what to draw, checks the mark the agent sends back against nine gates, and builds the logo files around it.",
    changes: [
      { kind: "added", text: "design_logo returns `brief`: notes on the name (length, initials, repeated letters, the shape of the first letter), three directions to draw, the clichés to avoid for the industry, and construction rules on a 64 grid with the colours to use." },
      { kind: "added", text: "Send the mark your agent drew as `mark_svg` and the response adds `review`: nine gates (square canvas, plain shapes, no live text, simplicity, flat colour, colour count, 3:1 contrast, stroke width at 16px, fill and centring), each pass or fail with the fix. The checks are read from the markup, so the same file always gets the same review." },
      { kind: "added", text: "Send a mark Tact can read and the response adds `kit`, every file built around it: lockups with the name outlined in the real typeface, a 512px app icon, a favicon and a one-colour version. Scripts, images, styles and external references are stripped first." },
      { kind: "improved", text: "On this date the response still carried starter concepts of Tact's own, led by a wordmark and a monogram. They were removed on 16 December: design_logo now returns no artwork that your agent did not draw." },
      { kind: "improved", text: "The logo page, the live demo, the brand-kit prompt and the mission step now follow the same loop: read the brief, draw, send it back, fix, then show a person." },
    ],
  },
  {
    date: "2026-12-14",
    title: "Templates rebuilt: eight art directions, photography, and borrow-a-look",
    summary:
      "The template library used to be one layout in three colourways. It is now eight art directions, two of them led by photography, and remix_site can rebuild your page in the look of a site you like.",
    changes: [
      { kind: "added", text: "Borrow a look: give remix_site (or the Studio form) a reference_url such as apple.com and Tact rebuilds your page in that site's style. It reads design traits only: light or dark, colour family, type, corners, hero style and section order. It never copies the reference's words, images, logo or code." },
      { kind: "added", text: "No site yet? Pass remix_site a short business brief (name, what it is, offers, steps, FAQs) instead of a URL. Only what you write is used; sections with nothing to fill are left out." },
      { kind: "added", text: "Pages have photograph slots (images.hero and images.detail). Every remix returns image_briefs, ready-made prompts an agent with an image model can generate and set with update_project. Studio has matching fields for a link, alt text and the prompt." },
      { kind: "improved", text: "A page built from a brief starts with the nearest photograph from Tact's library as a labelled stand-in, so it is never empty, and keeps a prompt written for your business to replace it. Pages with a photograph now share with it (og:image)." },
      { kind: "improved", text: "Photo-led pages no longer show an app window that a shop or a kitchen does not have. They carry a slow band of the brand's own promises in display type instead." },
      { kind: "added", text: "Two photo-led art directions: Cinematic (a full-bleed photograph with the headline over it) and Atelier (a split hero with a framed photograph and a floating product card). Every brand in the library has generated photography." },
      { kind: "added", text: "Answers and comparisons: short, sourced pages at /answers and /compare, plus /llms-full.txt, a single file that describes every tool for AI assistants." },
      { kind: "improved", text: "The home page moves: a load sequence in the hero and a drifting wall of real template pages. Motion stops for visitors who prefer reduced motion." },
      { kind: "improved", text: "Every template now comes in eight art directions: Cinematic, Atelier, Editorial, Kinetic, Product, Poster, Organic and Blueprint. A direction changes the layout from the hero down, the graphics that lead the page and how it moves, so two takes on one page no longer look like recolours of each other. The library grows from 1,152 to 3,072 audited pages." },
      { kind: "added", text: "Templates carry real graphics: a product window drawn from the page's own words, generative artwork that is different for every brand, drawn diagrams, and small charts that animate. All of it is HTML, SVG and CSS with no script, and it stops for visitors who prefer reduced motion." },
      { kind: "added", text: "Art direction is a setting in Studio and in update_project (restyle.direction or style.direction), so you or your agent can switch a page between directions without rewriting it." },
      { kind: "improved", text: "The home page showcase is now live: pick a brief, change the direction and the real page rebuilds in front of you. The library no longer lists several takes on one brand side by side." },
      { kind: "improved", text: "Pricing cards compare the plans line by line and show the price per 1,000 calls." },
      { kind: "improved", text: "design_logo draws better logos. Names are set in the real typeface and converted to outlines, so a logo looks the same in a browser tab, an image viewer or an email, with or without the font installed. Marks are one colour with tints instead of two clashing colours, there are 14 symbols instead of 9, and monograms can be built from a single geometric stroke (tile, line, ring or disc). Removed on 16 December: design_logo no longer draws." },
      { kind: "improved", text: "make_creatives has three art directions chosen from the vibe (poster, flood and frame), a large cropped brand mark as the graphic, headlines fitted by measuring the real letters, and type as outlines, so rasterising needs no fonts. Without logo_symbol it uses the mark design_logo would recommend. Changed on 16 December: make_creatives draws no symbol of its own, so pass your mark as mark_svg." },
      { kind: "fixed", text: "Links to templates published under the old style names (signature, minimal, bold) open the matching new direction." },
    ],
  },
  {
    date: "2026-12-13",
    title: "Mission mode, 200+ skills and MCP research",
    summary:
      "Give your agent a goal and Tact walks it through the job one checked step at a time, with a skills library, live MCP server search and source checking built in.",
    changes: [
      {
        kind: "added",
        text: "Sign in instead of pasting a key: the MCP endpoint now supports OAuth 2.1 (authorization code with PKCE, dynamic client registration, discovery at /.well-known/oauth-protected-resource). Add the /mcp URL as a connector in a client that supports sign-in, approve it on Tact, and you are connected. Connected apps are listed on the dashboard and can be disconnected at once. API keys work exactly as before.",
      },
      {
        kind: "improved",
        text: "Missions no longer accept an unchanged retry. A failed step needs a one-line reason; the same failure twice stops and asks you, and a different failure earns one more attempt aimed at the new problem.",
      },
      {
        kind: "fixed",
        text: "After signing in from a page that asked you to (Studio, an app approval), you now return to that page instead of the dashboard.",
      },
      {
        kind: "added",
        text: "Memory: remember saves a rule, preference, stack choice, brand fact, permission or lesson; recall returns it as a briefing at the start of every session, ranked for the task; forget deletes one or all. A failed or blocked mission step saves its reason as a lesson automatically, and start_mission now opens with what Tact knows about you and any job left unfinished. Private to your account. Free keeps 25 memories, Pro 300, Builder 1,000.",
      },
      {
        kind: "added",
        text: "review_plan challenges a plan before work starts: no check that proves the work, deletes, deploys, messages or payments with nothing guarding them, secrets without a home, too many steps for one context, plus your own rules and past mistakes that apply.",
      },
      {
        kind: "added",
        text: "export_rules writes what Tact has learned into the rules file your client reads on its own (CLAUDE.md, Cursor rules, AGENTS.md, Windsurf or Copilot instructions), with a safe permission list for Claude Code.",
      },
      {
        kind: "added",
        text: "Context management for long jobs: save_checkpoint stores a compact state of the work (goal, done, decisions, next steps, key files and the mission token), load_checkpoint returns it as a resume prompt after a context compaction or in a new session, and context_budget tells your agent how full its window is and what to drop or condense first. Checkpoints are private, kept 30 days and free.",
      },
      {
        kind: "added",
        text: "Quality gates in mission mode: the steps that judge the page complete only with proof. Pass evidence.grade from audit_page (B or better) or evidence.verdict from verify_fix to next_step; below the bar, your agent gets the top fixes and goes again, up to three rounds before it asks you. The final summary reports the best grade and any gate that was skipped.",
      },
      {
        kind: "improved",
        text: "Lower prices: Pro is now $7 a month for 2,000 calls and Builder $19 a month for 10,000 calls. Free still includes 50 calls.",
      },
      {
        kind: "improved",
        text: "Faster pages: the stylesheet is inlined and the hero text paints immediately instead of fading in.",
      },
      {
        kind: "added",
        text: "A GitHub Action design gate: add clujkeebs/tact to a workflow and every preview deploy is graded with audit_page. The scores and top fixes go to the job summary, and the check fails below the grade you set (B by default). See the CI design gate section of the docs.",
      },
      {
        kind: "added",
        text: "Mission mode: start_mission turns a goal into a short plan and returns the first step with its tools, skills and a check. The agent does the step and calls next_step with the outcome; each reply is its next instruction, so it keeps working until the mission is complete. A failed step gets one retry with a different approach; a blocked step stops with one clear question for you. Also available as the mission_mode prompt.",
      },
      {
        kind: "added",
        text: "A skills library of over 200 playbooks across design, copy, conversion, accessibility, performance, SEO, motion, brand, research, launch, app UI, docs, email, pricing, security, testing and deployment, plus every section of Tact's page layouts. Search with find_skills, read with get_skill.",
      },
      {
        kind: "added",
        text: "find_mcp_servers searches the official MCP Registry live when your agent needs a capability it does not have, and checks every result: active, source repository, remote endpoint or package, updated in the last year, with a trust level and a link to the registry entry.",
      },
      {
        kind: "added",
        text: "Browse every skill at /skills, and see mission mode's real output on the homepage.",
      },
      {
        kind: "added",
        text: "check_sources fetches up to five public pages and confirms the exact quote a claim relies on is really there, so agents state outside facts only when the source checks out.",
      },
      {
        kind: "improved",
        text: "Skills learn from outcomes: when agents report which skills they used and whether the step worked, find_skills ranks the ones that keep working higher. Only skill ids and counts are kept, never your project.",
      },
    ],
  },
  {
    date: "2026-12-09",
    title: "1,152 audited templates, Studio and remix",
    summary:
      "A browsable library of finished pages, a shared workspace where you and your agent edit the same page, and a remix that rebuilds an existing site in a new style.",
    changes: [
      {
        kind: "added",
        text: "A template library of 1,152 pages across 16 page types, 24 industries and three styles. Every template is generated from the same palette and font engines as the API, scored by audit_page, and published only at grade A or B (the weakest is 81/100). Browse, filter and preview them at /templates.",
      },
      {
        kind: "added",
        text: "Studio: a project workspace for a whole page, with a live preview. You edit copy, colours, section order and page type in the browser; your agent creates and edits the same project over MCP with list_templates, create_project, get_project, update_project, export_project and list_projects. Each change lands as a small patch, so your edit and your agent's edit to different fields both survive, and the activity feed says who changed what.",
      },
      {
        kind: "added",
        text: "Remix: give Studio or remix_site a URL (or pasted HTML) and Tact keeps its headline, calls to action, features, steps, FAQs, pricing and brand colour, drops the sections it has nothing to fill, and rebuilds the page as an editable project in a new style. Scripts, markup and images from the source are never copied.",
      },
      {
        kind: "added",
        text: "Project export: any Studio project becomes one self-contained HTML file with inline CSS and no JavaScript, from the browser, REST at /api/v1/projects/{id}/html, or the export_project MCP tool.",
      },
      {
        kind: "improved",
        text: "Every template page has a live preview, its audit grade and score, its palette and fonts, and a copy-ready agent prompt. The sitemap lists the whole library.",
      },
    ],
  },
  {
    date: "2026-12-08",
    title: "Logos, ad creatives, guided prompts and reprompting",
    summary:
      "Two new tools make brand assets as files, agents get a full brief for common jobs, and every audit now ends with the exact next instruction, including when to stop.",
    changes: [
      {
        kind: "added",
        text: "design_logo: logo concepts as SVG (a geometric symbol, monogram or wordmark), each with a mark, horizontal and stacked lockups, a 512px app icon, a favicon, a one-colour version and usage rules. Colours and type come from the same engines as pick_colors and pick_fonts, and every mark is contrast-checked. Removed on 16 December: design_logo now briefs and reviews a mark your agent draws.",
      },
      {
        kind: "added",
        text: "make_creatives: social and ad images as SVG at each placement's exact size (Open Graph, X, LinkedIn, Instagram square and story, Reddit, and three Google Display sizes), with safe zones and contrast, length and truncation checks. Copy comes only from your own words.",
      },
      {
        kind: "added",
        text: "A rebuilt live demo: logo, creatives, fonts, colour and a live page audit with its reprompt, rendered visually with downloads and a copy-as-curl for each call.",
      },
      {
        kind: "added",
        text: "A free logo page and an ad creative generator page, plus About, Contact and Security pages, and a footer that links every page. The logo page became the logo coach at /logo-coach on 16 December.",
      },
      {
        kind: "added",
        text: "A paid-plan waitlist on /pricing while checkout is closed, and a contact form; both are stored for the operator, who can review and export them as CSV.",
      },
      {
        kind: "added",
        text: "Nine workflow prompts: build_landing_page, waitlist_page, redesign_page, fix_audit_findings, brand_identity, brand_system, launch_creatives, conversion_copy and reprompt. Each names the tools to call in order, a definition of done and the rules that keep agents from inventing proof. They are MCP prompts (slash commands in Claude Code), REST at /api/v1/prompts, and a page at /prompts.",
      },
      {
        kind: "added",
        text: "Reprompting. audit_page and verify_fix responses carry meta.reprompt: up to five fixes in priority order, a check for each, and a status: done, retry, revert, fix_input or escalate. A three-attempt budget ends stuck loops with a report to the user. Also available as POST /api/v1/reprompt and the reprompt MCP prompt.",
      },
      {
        kind: "added",
        text: "Saved prompts. Keep up to 50 of your own briefs in the dashboard; your agent sees them as my_<name> prompts over MCP and at /api/v1/prompts with your key.",
      },
      { kind: "added", text: "This changelog, with an RSS feed at /changelog.xml." },
      {
        kind: "added",
        text: "A \"Made with Tact\" showcase on the homepage: three sample brands' logos, app icons and ads, rendered live from design_logo and make_creatives. The generated logos left with the 16 December release.",
      },
      { kind: "improved", text: "The free logo, ad creative generator and landing page audit pages now run the tool inline, with no key." },
      { kind: "improved", text: "API docs trim long example values (SVG files, CSS), cutting the page by about a fifth." },
      { kind: "fixed", text: "audit_page no longer counts hidden spam-trap (honeypot) fields when it judges whether a form is too long." },
      {
        kind: "improved",
        text: "Tact now runs on Cloudflare's edge through Freebuff Sites, with the same database, accounts and keys. The site has since moved to another host.",
      },
      { kind: "fixed", text: "The sign-in page description still mentioned one-time email codes; it now says email and password." },
    ],
  },
  {
    date: "2026-12-07",
    title: "Campaign attribution and a client-IP fix",
    summary: "Know which campaign produced each account, without tracking anyone who has not opted in.",
    changes: [
      {
        kind: "added",
        text: "First-touch campaign attribution. After analytics consent, one first-party cookie remembers the campaign labels that brought a visitor, and the account keeps them once. Declining sets nothing and removes an existing cookie.",
      },
      {
        kind: "security",
        text: "Per-IP limits now use the address the proxy appended, not the first X-Forwarded-For entry, which a client can set.",
      },
    ],
  },
  {
    date: "2026-12-05",
    title: "Production on Postgres, passwords and account deletion",
    summary: "Accounts, keys and usage live in Postgres, and you can delete your account yourself.",
    changes: [
      { kind: "added", text: "Email and password sign-in." },
      {
        kind: "added",
        text: "Self-serve account deletion: keys are revoked immediately, usage and billing rows are removed, and the address cannot silently re-register.",
      },
      {
        kind: "improved",
        text: "A Postgres store with versioned migrations applied on deploy; quota reservations stay atomic under concurrent calls.",
      },
    ],
  },
  {
    date: "2026-12-04",
    title: "A site designed by its own API",
    summary: "Tact's own type, colour, spacing and section order now come from one design_page call.",
    changes: [
      { kind: "improved", text: "Renamed to Tact. API keys start with tct_live_ and the MCP server is named tact." },
      {
        kind: "improved",
        text: "Accessibility pass: skip link, focus management, no horizontal scroll at 375px, and zero axe violations on every public page.",
      },
    ],
  },
  {
    date: "2026-12-03",
    title: "design_page, verify_fix and first-call activation",
    summary: "One call for a whole page spec, and proof that a fix actually worked.",
    changes: [
      {
        kind: "added",
        text: "design_page: section order, fonts and type scale, a WCAG-checked palette, spacing, CSS variables, a Tailwind theme and section classes from one brief.",
      },
      {
        kind: "added",
        text: "verify_fix: audits a baseline and the current page and reports which findings were resolved, which persist and which are new.",
      },
      { kind: "added", text: "A dashboard flow from a new key to a completed first call, and a live deployment status page." },
      { kind: "improved", text: "Only completed calls count against quota; a failed call never costs you one." },
    ],
  },
  {
    date: "2026-12-02",
    title: "First release",
    summary: "The first version: six design tools for coding agents, over MCP and REST with one key.",
    changes: [
      {
        kind: "added",
        text: "pick_fonts, pick_colors, optimize_copy, choose_images, get_layout_patterns and audit_page, each returning structured JSON.",
      },
      { kind: "added", text: "50 free calls a month, with Pro and Builder plans for more." },
      { kind: "added", text: "OpenAPI, llms.txt and a public tool catalogue at /api/v1 so agents can discover everything without a key." },
    ],
  },
];

export const CHANGE_LABELS: Record<ChangeKind, string> = {
  added: "Added",
  improved: "Improved",
  fixed: "Fixed",
  security: "Security",
};

/** CHANGELOG.md, generated so the repository and the site never disagree. */
export function changelogMarkdown(entries: ChangelogEntry[] = CHANGELOG): string {
  const lines = [
    "# Changelog",
    "",
    "<!-- Generated from src/data/changelog.ts by `npm run changelog`. Edit that file, not this one. -->",
    "",
    "Product changes to Tact, newest first. Also at /changelog and /changelog.xml.",
  ];
  for (const entry of entries) {
    lines.push("", `## ${entry.date}: ${entry.title}`, "", entry.summary);
    for (const kind of Object.keys(CHANGE_LABELS) as ChangeKind[]) {
      const items = entry.changes.filter((change) => change.kind === kind);
      if (items.length === 0) continue;
      lines.push("", `### ${CHANGE_LABELS[kind]}`, "", ...items.map((change) => `- ${change.text}`));
    }
  }
  return `${lines.join("\n")}\n`;
}
