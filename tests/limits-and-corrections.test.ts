import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { applyCorrections, constraintsOf, datesIn, sayAgain, statedMetric } from "@/lib/agent/intake";
import { startRun, StartInput } from "@/lib/agent/run";
import { LocalStore } from "@/lib/store/local";

/** What a request must keep to, corrected and counted as the user said it. What kind of work it is is tested elsewhere. */
async function read(request: string, project = "global") {
  const dir = mkdtempSync(path.join(tmpdir(), "tact-limits-"));
  try {
    const run = await startRun(new LocalStore(dir), "u", "pro", StartInput.parse({ request, project }), {} as never);
    return { goal: run.contract.real_goal, metric: run.contract.success_metric ?? "", limits: run.contract.constraints };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const S = "my-shop";
const SHOP = "my-shop";

describe("speed and stated numbers", () => {
  it.each([
    ["make the api response faster, its 900ms now target 200ms", /900ms.*200ms/],
    ["the page takes 9 seconds to load, get it under 2", /9 seconds.*2/],
    ["close rate went from 22% to 15% this quarter, help me get it back up", /close rate.*15%/],
    ["cut our response time to customers from 9 hours to 2", /response time.*9 hours.*2/],
    ["raise our average order from $32 to $40", /average order.*\$32.*\$40/],
    ["lower our food cost from 34% to 28%", /food cost.*34%.*28%/],
    ["get our 5 star reviews from 40 to 100", /reviews.*40.*100/],
  ])("%s", async (request, metric) => {
    expect((await read(request)).metric).toMatch(metric);
  });

  it("takes no number from a move or a range of dates", async () => {
    expect((await read("move the dentist appointment from 3 to 5")).metric).toBe("");
    expect((await read("change the price of the hoodie from 45 to 49", "shop")).metric).not.toMatch(/45/);
  });
});

describe("limits, whole and only what was said", () => {
  it.each([
    ["make a landing page without a signup form, no emojis, no gradients", [/without a signup form/, /no emojis/, /no gradients/]],
    ["landing page for my studio. no testimonials. dark theme. max 1 font", [/no testimonials/, /max 1 font/]],
    ["make a site for my cafe, max 3 pages. no blog", [/max 3 pages/, /no blog/]],
    ["write 5 google ads for my plumbing company, max 30 characters per headline", [/max 30 characters per headline/]],
    ["build a site for my hotel, english and german only, no auto redirect", [/english and german only/, /no auto redirect/]],
    ["make a page for my shop, no stock photos, use only my own pictures", [/no stock photos/, /only my own pictures/]],
    ["use a dark background, not black", [/not black/]],
    ["make the homepage faster without removing the video", [/without removing the video/]],
    ["do whatever u think is best on the settings page but leave billing alone", [/leave billing alone/]],
    ["fix login, update the docs, deploy to staging not prod", [/not prod/]],
    ["remove the popup but keep the newsletter form", [/keep the newsletter form/]],
  ])("%s", async (request, limits) => {
    const said = (await read(request)).limits.join(" | ");
    for (const limit of limits) expect(said).toMatch(new RegExp(limit.source, "i"));
  });

  it("dont forget is an ask, not a limit", async () => {
    expect((await read("dont forget to update the changelog when you push")).limits).toEqual([]);
  });

  it.each(["fix the header"])("invents no picture rule: %s", async (request) => {
    expect((await read(request)).limits.join(" ")).not.toMatch(/image-generation/);
  });

  it("still says where pictures come from when one is wanted", async () => {
    expect((await read("make an image of a red bicycle")).limits.join(" ")).toMatch(/image-generation/);
  });

  it("does not copy a whole message as a limit", async () => {
    expect((await read("contact form submits but i never get the email")).limits).toEqual([]);
    expect((await read("why did you delete my file i never asked for that, get it back")).limits).toEqual([]);
    expect((await read("merge the two user tables, make a backup first, dont drop anything without asking me")).limits.join(" ")).not.toMatch(/merge the two/i);
    expect((await read("keep it short: a thank you note to my nurse")).limits.join(" ")).not.toMatch(/nurse/);
  });
});

describe("a correction replaces the value, not the sentence", () => {
  it.each([
    ["um so like the uh pricing page it needs a third plan, no wait two plans, and the middle one should be highlighted", /pricing page/, /two plans/],
    ["change the price of the hoodie from 45 to 49 actually no make it 52", /hoodie/, /52/],
    ["send the invoice on the first no wait the fifteenth of every month and cc accounting", /invoice/, /fifteenth/],
    ["delete the summer collection wait no dont delete it just hide it", /summer collection/, /hide it/],
    ["make the header sticky and make the button green no wait blue", /header sticky/, /blue/],
  ])("%s", async (request, kept, corrected) => {
    const { goal } = await read(request);
    expect(goal).toMatch(kept);
    expect(goal).toMatch(corrected);
  });

  it("swaps one value for one value", () => {
    expect(applyCorrections("make the button green no wait blue")).toBe("make the button blue");
    expect(applyCorrections("make it blue, no wait, red")).toBe("make it red");
    expect(applyCorrections("the button is 40px, no wait, 48px")).toBe("the button is 48px");
    expect(applyCorrections("send it to sam, no wait, the whole team")).toMatch(/^send it to sam/);
  });
});

describe("dates", () => {
  const now = new Date("2026-12-23T12:00:00Z");
  it.each([
    "i met with a supplier on tuesday, write a follow up email",
    "summarize the meeting notes from monday",
    "why were sales so low on saturday",
    "recap of what we agreed in friday's meeting",
    "launch a black friday campaign",
    "post something for giving tuesday",
    "send the report every tuesday",
    "it shows tomorrow instead of today",
  ])("%s has no date ahead", (request) => {
    expect(datesIn(request, now)).toEqual([]);
  });

  it("dates a plan, and never runs it backwards", () => {
    expect(datesIn("move launch to saturday", now)).toEqual([{ said: "saturday", date: "2026-12-26" }]);
    expect(datesIn("ship it tomorrow", now)).toEqual([{ said: "tomorrow", date: "2026-12-24" }]);
    const [from, to] = datesIn("move the dentist appointment from tuesday to thursday", now);
    if (to) expect(from.date < to.date).toBe(true);
  });
});

describe("limits, third pass", () => {
  it.each([
    ["grow my youtube from 200 to 1000 subscribers, no paid stuff, only shorts, 3 a week, dont upload without asking me", /^dont upload without asking me$/i],
    ["dont push without asking me", /^dont push without asking me$/i],
    ["dont deploy without running the tests", /^dont deploy without running the tests$/i],
    ["never merge without a review", /^never merge without a review$/i],
    ["dont touch the db without a backup", /^dont touch the db without a backup$/i],
    ["my car wont start and it makes a clicking noise what do i check first, dont tell me to call a mechanic", /dont tell me to call a mechanic/i],
    ["dont tell me to reinstall node, find out why npm install hangs", /dont tell me to reinstall node/i],
    ["dont send anything without my ok, just prepare the emails", /dont send anything without my ok/i],
  ])("whole: %s", async (request, limit) => {
    const { limits } = await read(request, S);
    expect(limits.some((line) => limit.test(line))).toBe(true);
    expect(limits.filter((line) => /^without/i.test(line))).toEqual([]);
  });

  it.each([
    "the images on the product page are not loading, no errors in the console, fix it",
    "orders from yesterday are missing, no emails either, look into it",
    "search returns nothing, no error, no log",
    "login fails, no token in the response, works locally only",
    "the menu opens but nothing inside, not clickable, happens on safari only",
    "the page shows no prices and no buttons, fix it",
    "users should be able to log in without a password, just a magic link",
    "product saved without a price breaks the list, handle it",
    "page loads without css sometimes, only on first load",
    "the site works without javascript but the cart doesnt, fix it",
    "the email goes out without the order number, add it",
    "admins can delete orders without confirming, add a confirm dialog",
  ])("a symptom is none: %s", async (request) => {
    expect((await read(request, S)).limits).toEqual([]);
  });
});


describe("corrections, third pass", () => {
  it.each([
    ["make the button green no wait blue", "make the button blue"],
    ["date it 1 march, wait no, 1 april", "date it 1 april"],
    ["send it on march 1, no wait, april 2", "send it on april 2"],
    ["make the logo bigger on the homepage, no wait, smaller", /logo.*homepage.*no wait.*smaller|logo smaller on the homepage/],
    ["use the blue one everywhere, no wait green", "use the green one everywhere"],
    ["sort by price please, no wait, newest", /price.*no wait.*newest|sort by newest/],
    ["rename getUser to fetchUser everywhere, wait no, fetchCurrentUser, and dont change the api route names", /getUser to fetchUser everywhere.*fetchCurrentUser, and dont change the api route names$/],
    ["rename the products table to items in the db, wait no, catalog_items", /items in the db.*catalog_items/],
    ["post this on linkedin tomorrow at 9: we are hiring. no wait make it thursday", /^post this on linkedin .*we are hiring.*thursday/],
    ["buy 20 shares of apple, no wait, dont buy anything, just tell me if its a good time", /^dont buy anything/],
    ["delete the summer collection wait no dont delete it just hide it", /summer collection.*hide it/],
  ])("%s", (request, wanted) => {
    if (typeof wanted === "string") expect(applyCorrections(request)).toBe(wanted);
    else expect(applyCorrections(request)).toMatch(wanted);
  });

  it("keeps the marker where both parts stay", async () => {
    expect((await read("use postgres for this, actually no, sqlite is fine", S)).goal).toMatch(/actually no, sqlite is fine/i);
expect((await read("switch the font to inter, actually no, keep the current one, just make the body text 16px", S)).goal).toMatch(/^keep the current one/i);
  });
});

describe("limits are whole, and only limits", () => {
  it.each([
    ["the css is broken in production only", []],
    ["login fails on safari only", []],
    ["the bug happens on mobile only", []],
    ["tests fail on node 22 only", []],
    ["no not that one, the other letter, the one to the council", []],
    ["no not that file, the other one", []],
    ["the page loads without css", []],
    ["admins can delete orders without confirming", []],
    ["refresh our brand without losing the red", ["Without losing the red"]],
    ["how do i say no to extra work without sounding rude", ["Without sounding rude"]],
    ["rework the auth module without breaking the api", ["Without breaking the api"]],
    ["bump node to 22 without breaking the build", ["Without breaking the build"]],
    ["hook up stripe without touching the cart", ["Without touching the cart"]],
    ["can we swap redux for zustand without changing the components", ["Without changing the components"]],
    ["how do i rename this column without losing data", ["Without losing data"]],
    ["I want to split this file without changing the exports", ["Without changing the exports"]],
    ["use only typescript and zod", ["Use only typescript and zod"]],
    ["only touch the api and worker folders", ["Only touch the api and worker folders"]],
    ["make a flyer for the bake sale, use only blue and white, no photos, and it has to fit on one A5 page", ["Use only blue and white", "No photos"]],
    ["make a poster, use only red, white and blue", ["Use only red, white and blue"]],
    ["write me a cold email, 90 words max, no exclamation marks, don't say hope this finds you well", ["90 words max", "No exclamation marks", "Don't say hope this finds you well"]],
    ["make it 90 words max, no emojis", ["90 words max", "No emojis"]],
    // Neighbours.
    ["rewrite the menu in french only", []],
    ["redesign the header, blue and white only", ["Blue and white only"]],
    ["only fix the header and add a test", ["Only fix the header"]],
  ])("%s", async (request, limits) => {
    expect((await read(request, SHOP)).limits).toEqual(limits);
  });
});


describe("what a tester's requests turned up", () => {
  it.each([
    ["no results show up in search", []],
    ["no sound on the video", []],
    ["no tests are running in ci", []],
    ["our google ads are getting clicks but no calls", []],
    ["guest orders have no email, so no receipt goes out, add a check", []],
    ["no no no thats not what i asked", []],
    ["email everyone, no wait only email the admins", ["Only email the admins"]],
    ["design a flyer for the open day, no clip art, and don't print anything until i say", ["No clip art", "Don't print anything until i say"]],
    ["build a site for my gym. no blog. keep it black and white", ["No blog", "Keep it black and white"]],
    ["send the chart (the revenue one, but keep signups in the csv)", ["Keep signups in the csv"]],
    ["5 ideas for a side business, no crypto, only things i can do on weekends", ["No crypto", "Only things i can do on weekends"]],
    // Neighbours.
    ["lunch ideas, no fish", ["No fish"]],
    ["max 200 words", ["Max 200 words"]],
    ["plan a trip but no museums", ["No museums"]],
  ])("%s", async (request, limits) => {
    expect((await read(request, SHOP)).limits).toEqual(limits);
  });

  it("takes an order back without starting another", () => {
    expect(applyCorrections("make the page title red, wait no, leave it")).toBe("leave it");
    expect(applyCorrections("make it blue, wait no, keep it red")).toBe("keep it red");
  });

  it("measures no setting, and names what it measures", () => {
    for (const setting of ["increase the font size from 14 to 16", "get the version from 1.2 to 2.0", "cut the video from 10 minutes to 3"]) expect(statedMetric(setting, true)).toBeUndefined();
    expect(statedMetric("speed up the guests query, it takes 4 seconds", true)).toBeUndefined();
    expect(statedMetric("get my api p95 from 900ms to 200ms", true)).toMatch(/api p95, from 900ms to 200ms/);
  });

  it("dates a launch said without its apostrophe", () => {
    expect(datesIn("were launching monday what am i forgetting", new Date("2026-12-23T12:00:00Z"))).toHaveLength(1);
  });
});

describe("a list of things that must not happen", () => {
  it.each([
    ["Clean up the repo. No pricing, billing or offer changes without my yes.", /no pricing, billing or offer changes without my yes/],
    ["Check each ask against the live site and close only what has proof. No pricing, billing or offer switches without the owner's yes.", /no pricing, billing or offer switches without the owner's yes/],
    ["tidy the settings page, no schema, api or auth changes without my approval", /no schema, api or auth changes without my approval/],
    ["No deletes, renames or moves without asking me. Then sort the photos folder.", /no deletes, renames or moves without asking me/],
    ["fix the search bug. Also no layout, copy or colour changes without my go-ahead. Then check the filters.", /no layout, copy or colour changes without my go-ahead/],
    ["Stop all emails, texts and calls until I say so", /stop all emails, texts and calls until i say so/],
    ["nothing goes live, gets sent or gets deleted until I say go. build the holiday campaign", /nothing goes live, gets sent or gets deleted until i say go/],
    ["I don't want pricing, billing or offers changed without my yes. Clean up the site.", /pricing, billing or offers changed without my yes/],
    ["audit my site for seo. Don't change titles, urls or redirects without my yes", /don't change titles, urls or redirects without my yes/],
    ["never trade, transfer or withdraw without my confirmation", /never trade, transfer or withdraw without my confirmation/],
    ["please no price, photo or description changes unless I ok them, but do fix the broken links on the menu page", /no price, photo or description changes unless i ok them/],
    ["ask me before changing prices, billing or offers. clean up the site", /ask me before changing prices, billing or offers/],
    ["Ask me before you deploy, delete or spend anything. Set up the staging site", /ask me before you deploy, delete or spend anything/],
    ["dont touch the header, footer or nav, just fix the hero spacing", /dont touch the header, footer or nav/],
    ["swap the order of the two columns, make them equal width, no borders", /no borders/],
    ["no new endpoints in v1, add them to v2", /no new endpoints in v1/],
    ["add dark mode, no changes to the logo, icons or images", /no changes to the logo, icons or images/],
    ["add contact.html, no edits to index.html, style.css or app.js", /no edits to index.html, style.css or app.js/],
    ["rewrite the page without changing prices, plans or links", /without changing prices, plans or links/],
    ["can you do the menu page no price or wording changes until i ok it", /no price or wording changes until i ok it/],
    ["tidy up my drive no deleting or sharing or moving stuff without asking me", /no deleting or sharing or moving stuff without asking me/],
    ["Nobody gets emailed without my ok. Clean the contact list and draft the invite", /nobody gets emailed without my ok/],
    ["Find me a recipe for dinner, no nuts, no dairy, or gluten", /no dairy or gluten/],
    ["no force pushes, no rebases, no direct commits to main. open a pr for the footer fix", /no rebases/],
    ["fix the header, no new packages, fonts, or icons", /no new packages, fonts or icons/],
    ["No emails, texts or calls to customers until I say so. Draft the reply to Dana.", /no emails, texts or calls to customers until i say so/],
  ])("%s", async (request, limit) => {
    const reading = await read(request, SHOP);
    expect(reading.limits.join(" | ").toLowerCase()).toMatch(limit);
    expect(reading.limits.join(" | ")).not.toMatch(/\|\s*No (?:pricing|schema|deletes|emails)(?: \||$)/);
  });

  it("never turns the banned things into the goal", async () => {
    const { goal } = await read("Work through the open asks on Tact: check each one against the live site and repo, finish what is unfinished, and close only what has proof. No pricing, billing or offer switches without the owner's yes.", SHOP);
    expect(goal).toMatch(/No pricing, billing or offer switches without the owner's yes/);
  });

  it.each([
    ["ask me before you drop, truncate or alter any table and then move analytics to the new cluster", "Ask me before you drop, truncate or alter any table"],
    ["ask me before you edit, remove, or reorder any steps in the onboarding flow and also tell me where people drop off", "Ask me before you edit, remove or reorder any steps in the onboarding flow"],
    ["ask me before you email them and then delete the list", "Ask me before you email them and then delete the list"],
    ["do not use lodash, ramda or underscore; write a deep merge helper", "Do not use lodash, ramda or underscore"],
  ])("ends the limit where the next job starts: %s", async (request, limit) => {
    expect((await read(request, SHOP)).limits).toContain(limit);
  });

  it("lets a correction take one thing off the list", async () => {
    expect((await read("no logo, icon or image changes, actually icons are fine, add dark mode", SHOP)).limits).not.toContain("No logo, icon or image changes");
    expect((await read("no pricing, icons or image changes, actually icons are fine, add dark mode", SHOP)).limits).toContain("No pricing or image changes");
  });

  it.each([
    ["Suggest a phone for my mum, no Apple, big text, loud speaker, or a flip phone", /big text|flip/],
    ["Edit the video down to 60 seconds, no music, captions on, or subtitles at least", /captions|subtitles/],
    ["dont touch the header, fix the footer and ship it", /fix|ship/],
    ["Draft a policy for staff: no overtime without manager approval", /draft a policy/],
  ])("bans nothing that is wanted: %s", async (request, wanted) => {
    expect((await read(request, SHOP)).limits.join(" ").toLowerCase()).not.toMatch(wanted);
  });

  it.each(["no title, description or alt text on the page, please add them", "There's no dark mode, no search and no export on the reports page, please build all three"])("bans nothing in a list of gaps: %s", async (request) => {
    expect((await read(request, SHOP)).limits).toEqual([]);
  });

  it.each(["make it blue, no frills, ship it today or tomorrow", "no worries, fix the header or the footer"])("leaves an order out of the ban: %s", async (request) => {
    expect((await read(request, SHOP)).limits.join(" ")).not.toMatch(/ship|fix/i);
  });
});

describe("what the second blind round found", () => {
  it.each([
    ["dont merge until tests pass and i have approved it", /tests pass and i have approved it/],
    ["do not push to main until ci is green and i have reviewed it", /green and i have reviewed it/],
    ["Clean up the list. Don't email customers and post on twitter.", /customers and post on twitter/],
    ["Don't delete users, orders, or invoices.", /users, orders, or invoices/],
    ["Never get the ads live before friday.", /never get the ads live before friday/],
    ["redo the home page, no pop ups, no sliders, no videos, no stock photos, no emojis, no pink, no fades, no ads, dont touch the prices", /dont touch the prices/],
    ["The checkout page shows a 500 error. Only after Sam approves.", /only after sam approves/],
    ["The checkout page shows a 500 error, fix it. Only on staging.", /only on staging/],
    ["Write the campaign. The email must be sent without the price list.", /without the price list/],
    ["never delete pages on confluence only create and update", /only create and update/],
    ["the photos on the shop are too big make them load faster without making them blurry", /without making them blurry/],
    ["write a text to my sister saying i cant come on sunday, dont say im sick, just say work", /dont say im sick/],
    ["no merges in that time, what can we finish before", /no merges in that time/],
  ])("kept: %s", async (request, limit) => {
    expect((await read(request, SHOP)).limits.join(" | ").toLowerCase()).toMatch(limit);
  });

  it.each([
    "sort the results by date, no by relevance, and then by date",
    "start with ios, no android first because most users are there",
    "publish the post now, no hold on, let me read it first",
    "make it green, no sorry, the brand blue",
    "no big deal but the tooltip is cut off",
    "add tom to the team page, no tim, its tim baker, hes the new roaster",
    "book the hall for tuesday, no wednesday, the caretaker is off",
    "change the banner to blue, no red, its for valentines",
    "name it orders_v2, no orders_new",
    "book the van for two days, no three days, and get the cheapest one",
    "lets do free returns, no scrap that, returns stay at 2.95",
  ])("no false limit: %s", async (request) => {
    expect((await read(request, SHOP)).limits).toEqual([]);
  });

  it.each([
    ["from the first of april no wait first of may and it needs to be legal", "from the first of may and it needs to be legal"],
    ["send it on the 3rd of march no wait the 5th of april", "send it on the 5th of april"],
    ["set the price to $10 a month, no wait, $20 a month", "set the price to $20 a month"],
    ["call it foo, no wait, $&", "call it $&"],
    ["make the header blue, no wait, dark green", "make the header dark green"],
    ["add google oauth, actually no github oauth, keep email login too", "add github oauth, keep email login too"],
    ["add slack notifications, actually no discord ones", "add discord notifications"],
    ["switch from rest to graphql, wait no actually keep rest but add an openapi spec", "keep rest but add an openapi spec"],
    ["delete the old bucket, wait no actually keep it but make it private", "keep it but make it private"],
    ["lets do free returns, no scrap that, returns stay at 2.95", "returns stay at 2.95"],
  ])("%s", (request, wanted) => {
    expect(applyCorrections(request)).toBe(wanted);
  });

  it.each(["the deadline was pushed to friday", "we agreed to ship on friday", "launch went well and the next one is friday", "i did the header and need the rest by friday"])("dates what is ahead: %s", (request) => {
    expect(datesIn(request, new Date("2026-12-23T12:00:00Z"))).toHaveLength(1);
  });

  it("reads long runs in linear time", () => {
    for (const long of [`fix${" ".repeat(60_000)}it`, "monday x ".repeat(7_000), "push it don't forget x ".repeat(2_600)]) {
      const start = performance.now();
      applyCorrections(long);
      datesIn(long, new Date("2026-12-23T12:00:00Z"));
      expect(performance.now() - start).toBeLessThan(1000);
    }
  });
});

describe("what the blind testers found", () => {
  it.each([
    "post nothing without my approval",
    "email nobody without my ok",
    "pay the invoices, nothing over 100 without me approving it",
    "you cant send anything without me seeing it",
    "buy nothing without asking me",
    "spend nothing without checking with me first",
    "dont forget to ask me before you send it",
    "refund order 1182 but check with me before you do it",
    "delete the old product photos but ask me first",
    "wait for my ok before you post anything",
    "nothing goes live without my sign off",
    "hold the order until i confirm the sizes",
    "ask before spending any money",
    "pls dont push to master, make a branch and fix the null check",
    "under no circumstances push to main, fix the lint errors on this branch",
    "get the fix ready and hold off on deploying until i say so",
    "wait for my ok before you merge, prepare the hotfix",
    "ask me before installing any packages, i need a pdf generator",
    "investigate why the prod db cpu is at 95%, read only please dont touch anything",
  ])("the stop order stays, whole: %s", async (request) => {
    const said = (await read(request, SHOP)).limits.join(" | ").toLowerCase();
    expect(said).toMatch(/nothing.*without|nobody.*without|anything without me|ask me before|check with me before|ask me first|my ok before|hold the order until i confirm|ask before spending|push to ma|hold off on deploying until i say so|dont touch anything/);
  });

  it.each([
    ["put it in utils.ts, no actually in helpers.ts", []],
    ["use port 8080, no actually 8081", []],
    ["name the branch fix/login, no actually hotfix/login", []],
    ["make the background white, no actually cream, and keep the text dark", ["Keep the text dark"]],
    ["invite 30 people, no 25, the room only fits 25", []],
    ["book a table for 6, no make that 8, on friday at 7", []],
    ["i have a script but no tests, add them", []],
    ["no dark mode on the settings page, add it", []],
    ["no title on the blog pages, fix", []],
    ["write an error message for when a user tries to log in without an account", []],
    ["create a pre commit hook that blocks commits without a ticket number", []],
    ["add a filter for tasks without a due date", []],
    ["add a rule that orders over 500 must not ship without approval", []],
    ["make a rule: posts without a category cannot be published", []],
    ["no users can log in", []],
    ["no sound plays on ios", []],
    ["dont use any templates that look like everyone elses", ["Dont use any templates that look like everyone elses"]],
    ["add a dialog that says ask me before you delete", []],
    ["show the user a warning before they delete", []],
  ])("nothing false: %s", async (request, limits) => {
    expect((await read(request, SHOP)).limits).toEqual(limits);
  });

  it.each([
    ["use the /v2/orders endpoint, no wait /v3/orders", "use the /v3/orders endpoint"],
    ["use node 20, no wait, node 22", "use node 22"],
    ["put it in utils.ts, no actually helpers.ts", "put it in helpers.ts"],
    ["use port 8080, no actually 8081", "use port 8081"],
    ["bump the version to 2.1.0, no wait 2.0.1, its a bug fix", "bump the version to 2.0.1, its a bug fix"],
    ["change 0.5 to 0.25, no wait 0.3", "change 0.5 to 0.3"],
    ["merge the pr, actually no dont merge it, just review it", "dont merge the pr, just review it"],
    ["delete the page, wait no dont delete it, just hide it", "dont delete the page, just hide it"],
    ["send it now no wait dont send it", "dont send it now"],
    ["send it to everyone, actually no only to people who bought", "only to people who bought"],
    ["make the logo bigger actually no leave the logo alone", "leave the logo alone"],
    ["turn off the cron, no wait dont turn it off, just run it hourly", "dont turn it off, just run it hourly"],
    ["i have no actually useful tests", "i have no actually useful tests"],
  ])("%s", (request, wanted) => {
    expect(applyCorrections(request)).toBe(wanted);
  });

  it.each([
    ["our checkout page takes 6 seconds to load, get it under 2", "checkout page load time, now 6 seconds, target 2"],
    ["get the dashboard load time down from 4s to 1s", "dashboard load time, from 4s to 1s"],
    ["the ai opponents take 10 seconds per move, max should be 3", "ai opponents time per move, now 10 seconds, target 3"],
    ["our ads cost $42 per lead, get it under $25", "ads cost per lead, now $42, target $25"],
    ["queries take 8 seconds, get them to 1 second", "queries time, now 8 seconds, target 1 second"],
  ])("%s", (request, metric) => {
    expect(statedMetric(request, true)).toBe(metric);
  });

  it("measures no setting and dates what is ahead", () => {
    for (const setting of ["increase the connection pool from 10 to 50", "cut the cache ttl from 60 minutes to 5 minutes", "lower our log retention from 90 days to 30 days", "reduce the polling interval from 5s to 30s", "raise the upload cap from 10 to 25"]) expect(statedMetric(setting, true)).toBeUndefined();
    expect(datesIn("i was thinking we should do a sale from friday to monday", new Date("2026-12-23T12:00:00Z")).map((day) => day.date)).toEqual(["2026-12-25", "2026-12-28"]);
  });
});

it("reads every pattern in linear time", () => {
  for (const piece of ["a ", "no ", "dont ", "my ", "x_", "without ", "-", "a-", "make it ", "1 march ", "no wait ", "aA", "is fine ", "use only a, ", "only a and ", "keep it a and ", "get a from 1 to 2 ", "takes 4 s ", "from monday to "]) {
    const long = piece.repeat(Math.ceil(12_000 / piece.length)).slice(0, 12_000);
    const start = performance.now();
    applyCorrections(long);
    constraintsOf(long, [], SHOP, "feature");
    statedMetric(long, true);
    datesIn(long, new Date("2026-12-23T12:00:00Z"));
    expect(performance.now() - start, piece).toBeLessThan(1500);
  }
});

describe("a value said again at once", () => {
  it.each([
    ["finish the report in two days, no three days", "finish the report in three days"],
    ["set the price to $20, no $25", "set the price to $25"],
    ["set the price to $20, no 25", "set the price to $25"],
    ["send it to 40 people, sorry, 50 people", "send it to 50 people"],
    ["resize the images to 800px, actually 1200px", "resize the images to 1200px"],
    ["resize the images to 800px, actually 1200", "resize the images to 1200px"],
    ["keep it under 200 words, no 300 words", "keep it under 300 words"],
    ["book a table for 4, no 6 people", "book a table for 6 people"],
    ["use port 3000, no make that 4000", "use port 4000"],
    ["ship it friday, sorry, monday", "ship it monday"],
  ])("%s", (said, meant) => {
    expect(sayAgain(said)).toBe(meant);
  });

  it.each([
    "i want two columns, no borders",
    "give me 5 ideas, no fluff",
    "two columns, no 3 borders",
    "there are two options, no three are fine, pick one",
    "open friday, no monday",
    "keep steps 1, 2, 3 and 4",
    "gift cards for 10, 25 and 50 pounds, no 100s",
    "the maintenance is on 15 jan at 2am, sorry, 16 jan at 2am",
    "the total is 1,200, no 5 is missing",
  ])("keeps every word of: %s", (said) => {
    expect(sayAgain(said)).toBe(said);
  });
});
