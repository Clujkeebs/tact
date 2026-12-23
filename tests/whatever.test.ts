import { describe, expect, it } from "vitest";
import { intake } from "@/lib/agent/intake";

const goal = (request: string) => intake(request, { memories: [], profile: null, project: "global", runs: [], skills: [], now: new Date() } as never).real_goal;

describe('"whatever" stays when it says what to act on', () => {
  it.each([
    ["Run the install commands and fix whatever fails", /fix whatever fails/i],
    ["bump react to 19 and fix whatever breaks", /fix whatever breaks/i],
    ["speed up the checkout page, use whatever library you like", /whatever library/i],
    ["refresh the token or whatever is best", /or whatever is best/i],
  ])("%s", (request, kept) => {
    expect(goal(request)).toMatch(kept);
  });

  it.each(["tweak the gravity or whatever to make the jump feel snappier", "fix the footer links or whatever", "whatever, fix the footer links"])("drops it as filler: %s", (request) => {
    expect(goal(request)).not.toMatch(/whatever/i);
  });
});

describe("a filler word stays wherever it means something", () => {
  it.each([
    ["Add a like button to each post", /a like button/i],
    ["Add like and share buttons under the article", /like and share/i],
    ["users can comment and like a post", /like a post/i],
    ["i dont like the current nav, redesign it", /dont like the current nav/i],
    ["Recommend a book like The Martian", /like the martian/i],
    ["Explain it to me like im five", /like im five/i],
    ["Is it okay to delete the old branch", /okay to delete/i],
    ["Change the button text from Cancel to Okay", /to okay/i],
    ["Write a page on what kind of insurance I need", /kind of insurance/i],
    ["Write an email that says what I think about the delay", /what i think/i],
    ["Ask if you know the wifi password", /if you know/i],
    ["Translate just the first paragraph", /just the first/i],
    ["Ship it anyway if the lint fails", /anyway/i],
    ["Buy a chair or something similar under 100", /or something similar/i],
    ["treat replies such as yep, yeah and sure as a yes", /yeah and sure/i],
    ["write down everything you know about the export bug", /everything you know/i],
    ["the draft is pretty much finished, so only fix typos", /pretty much finished/i],
    ["Reply to Alright Studios about the invoice", /alright studios/i],
  ])("%s", (request, kept) => {
    expect(goal(request)).toMatch(kept);
  });

  it.each([
    ["um can you like fix the login", /\blike\b|\bum\b/i],
    ["so basically i want like a dark mode", /\blike\b|basically/i],
    ["the page takes like 5 seconds to load, fix it", /\blike\b/i],
    ["okay so make the footer smaller", /okay/i],
    ["yeah add a dark mode", /yeah/i],
    ["i think the nav is broken, fix it", /i think/i],
    ["fix the menu or something", /something/i],
    ["just fix the typo", /just/i],
    ["add a banner you know what i mean", /you know/i],
  ])("still drops it: %s", (request, gone) => {
    expect(goal(request)).not.toMatch(gone);
  });

  it("does not turn a dislike into a limit", () => {
    const read = intake("don't like the hero, make it calmer", { memories: [], profile: null, project: "global", runs: [], skills: [], now: new Date() } as never);
    expect(read.constraints.join(" ")).not.toMatch(/hero/);
  });

  it("hears a limit that ends in just", () => {
    const read = intake("make a landing page for the workshop, no form just my phone number", { memories: [], profile: null, project: "global", runs: [], skills: [], now: new Date() } as never);
    expect(read.constraints.join(" ")).toMatch(/no form/i);
  });
});
