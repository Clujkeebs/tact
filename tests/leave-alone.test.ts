import { describe, expect, it } from "vitest";
import { intake } from "@/lib/agent/intake";

const limits = (request: string) =>
  intake(request, { memories: [], profile: null, project: "global", runs: [], skills: [], now: new Date("2026-12-23T00:00:00Z") } as unknown as Parameters<typeof intake>[1]).constraints;

describe("a part ruled out without the word don't", () => {
  it.each([
    ["clean up the repo. auth, billing and migrations are off limits", "Auth, billing and migrations are off limits"],
    ["fix the login bug, the billing code is off limits", "The billing code is off limits"],
    ["fix the checkout page, nothing on pricing, billing or refunds", "Nothing on pricing, billing or refunds"],
    ["update the site but leave the header, footer and logo alone", "Leave the header, footer and logo alone"],
    ["stay away from the payments folder and speed up search", "Stay away from the payments folder"],
    ["redesign the homepage but the logo stays as is", "The logo stays as is"],
    ["delete all branches that are merged except main and develop", "Except main and develop"],
    ["update all the dependencies except react, next and typescript", "Except react, next and typescript"],
    ["delete the old products from last summer but not the linen shirts", "Not the linen shirts"],
    ["Add rate limiting to the public API. Internal routes should be left untouched.", "Internal routes should be left untouched"],
    ["Work out a cleaning rota. My study is a no-go zone.", "My study is a no-go zone"],
    ["make the cart drawer faster without touching the checkout, payments or tax code", "without touching the checkout, payments or tax code"],
    ["continue where you left off but skip the ios part", "Skip the ios part"],
  ])("%s", (request, limit) => {
    expect(limits(request).map((line) => line.toLowerCase())).toContain(limit.toLowerCase());
  });
  it.each([
    "fix the button that works everywhere except on mobile",
    "leave comments in the code and tidy it up",
    "leave me a note when done and fix the header",
    "add an off limits section to the park map",
    "write a page on leaving kids home alone",
    "there is nothing on the dashboard, fix it",
    "Everyone on the team can see the dashboard apart from Priya, she gets a 403. Can you check her role?",
    "explain python's try / except / else / finally",
    "fix the flaky test in checkout.spec.ts",
  ])("rules nothing out: %s", (request) => {
    expect(limits(request)).toEqual([]);
  });
  it("never turns a job into a limit", () => {
    expect(limits("fix the login bug, tidy the nav and the billing code is off limits")).toEqual(["The billing code is off limits"]);
    expect(limits("please refrain from editing the generated files and regenerate the client").join()).not.toContain("regenerate");
  });
});
