import { describe, expect, it } from "vitest";
import { splitAsks } from "@/lib/agent/intake";

describe("a problem stays with the order that points at it", () => {
  it.each([
    ["the menu overlaps the logo on mobile, fix that, and make the footer sticky", ["The menu overlaps the logo on mobile, fix that", "Make the footer sticky"]],
    ["the invoice email says dear undefined, fix that, add a unit test, and update the changelog", ["The invoice email says dear undefined, fix that", "Add a unit test", "Update the changelog"]],
    ["the search returns nothing for accents. fix it. then add paging to the results", ["The search returns nothing for accents, fix it", "Add paging to the results"]],
    ["our prices went up. update them on the site. then draft an email to customers", ["Our prices went up, update them on the site", "Draft an email to customers"]],
  ])("%s", (request, jobs) => {
    expect(splitAsks(request)).toEqual(jobs);
  });

  it("keeps a reported fault that has no order of its own", () => {
    expect(splitAsks("the export button is dead, add a loading state to the table, and remove the old banner")[0]).toMatch(/export button is dead/i);
  });

  it("leaves plain background and limits out of the jobs", () => {
    expect(splitAsks("I run a bakery in Leeds, write a menu page, and make a logo")).toEqual(["Write a menu page", "Make a logo"]);
    expect(splitAsks("Don't touch the header. Fix the footer. Add a favicon.")).toEqual(["Fix the footer", "Add a favicon"]);
  });

  it("changes nothing when every part is an order", () => {
    expect(splitAsks("Fix the login. Add dark mode. Rename the app to Loop")).toEqual(["Fix the login", "Add dark mode", "Rename the app to loop"]);
  });
});
