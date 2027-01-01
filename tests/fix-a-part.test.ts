import { describe, expect, it } from "vitest";
import { classifyGoal } from "../src/lib/agent/mission";

describe("fixing a working part of a site", () => {
  it.each([
    "Fix the search engine ping so a page changed twice in one day is announced again",
    "Fix the page cache so edits show up straight away",
    "Fix the redirect from the old pricing page",
    "Fix the page counter, it counts twice",
    "Fix the API so it returns 404 for a deleted page",
    "Fix the code that sends a page to the printer",
    "Fix the search on my site",
    "Fix the tests for the pricing page",
    "Can you fix the page cache",
  ])("is a code fix: %s", (request) => expect(classifyGoal(request)).toBe("bugfix"));

  it.each([
    "Fix the look of the pricing page",
    "Fix the layout of the landing page on phones",
    "Fix the upload on the portfolio page and redesign the hero",
    "Fix the search box color on the homepage",
    "Fix the code block styling on the site",
    "Fix the download section of the site",
    "Fix the SEO of the pages and the sitemap",
    "Fix the schema on my product pages",
    "Fix the login page, it looks cheap",
  ])("stays design or search work: %s", (request) => expect(classifyGoal(request)).not.toBe("bugfix"));
});
