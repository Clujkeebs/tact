import { describe, expect, it } from "vitest";
import { arcExtremes, reviewMark } from "../src/lib/tools/logo-review";
import { subjectFor } from "../src/lib/tools/logo-brief";
import { LOGO_IDEAS } from "../src/lib/tools/logo-ideas";
import { starterMarks } from "../src/lib/tools/logo-starters";

const colors = { primary: "#3b5bdb", secondary: "#c2255c", ink: "#111111", paper: "#ffffff" };

describe("arc bounds in the logo review", () => {
  it("bounds a quarter circle by its real extent, not a square around its chord", () => {
    const points = arcExtremes(30, 4, 26, 26, 0, false, true, 4, 30)!;
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(4 - 1e-9);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(4 - 1e-9);
    expect(Math.max(...xs)).toBeLessThanOrEqual(30 + 1e-9);
  });

  it("includes the far side of a half circle", () => {
    // From (4,30) to (30,30) bulging up: the top reaches y = 17.
    const ys = arcExtremes(4, 30, 13, 13, 0, false, true, 30, 30)!.map(([, y]) => y);
    expect(Math.min(...ys)).toBeCloseTo(17, 5);
  });

  it("no longer fails a quarter circle inside the safe area as cropped", () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M4 4H30A26 26 0 0 1 4 30Z" fill="#3b5bdb"/><path d="M34 34H60V60H34Z" fill="#3b5bdb"/></svg>`;
    expect(reviewMark(svg, colors).passes).toBe(true);
  });
});

describe("starter marks", () => {
  const brands = ["Northwind", "Acme", "zebra", "Quokka", "Lumen", "Harbor", "Mosaic", "WWW", "7eleven", "Élan", "x", "Mmm Wow"];

  it("returns all three for every name, each passing every gate", () => {
    for (const brand of brands) {
      for (const family of ["Instrument Serif", "Space Grotesk", "Fraunces", "Not A Font"]) {
        const marks = starterMarks(brand, family, colors);
        expect(marks.map((mark) => mark.id), `${brand} / ${family}`).toEqual(["idea", "letter", "wordmark"]);
        for (const mark of marks) expect(reviewMark(mark.svg, colors).passes, `${brand} ${mark.id}`).toBe(true);
      }
    }
  });

  it("draws every letter and digit so that it passes, in a sturdy face and a thin one", () => {
    for (const letter of "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789") {
      for (const family of ["Archivo", "Instrument Serif"]) {
        expect(starterMarks(letter, family, colors).map((mark) => mark.id), `${letter} / ${family}`).toEqual(["idea", "letter", "wordmark"]);
      }
    }
  });

  it("sets the initial in the typeface the name is set in", () => {
    const [serif, sans] = ["Fraunces", "Archivo"].map((family) => starterMarks("Hollis", family, colors)[2].svg);
    expect(serif).not.toBe(sans);
    expect(starterMarks("Hollis", "Instrument Serif", colors)[1].why).toContain("the typeface the name is set in");
  });

  it("draws the business when it knows it, and says nothing about it when it does not", () => {
    const bakery = starterMarks("Crumb", "Fraunces", colors, "bakery")[0];
    const books = starterMarks("Crumb", "Fraunces", colors, "books")[0];
    expect(bakery.svg).not.toBe(books.svg);
    expect(bakery.why).toContain("only true of Crumb");
    const unknown = starterMarks("Crumb", "Fraunces", colors)[0];
    expect(unknown.title).toBe("Initial on a rule");
    expect(unknown.why).toContain("send `industry`");
  });
});

describe("a letter that is one stroke", () => {
  it("is never cut into an exclamation mark, and never stands alone in a tab", () => {
    const [, letter, word] = starterMarks("Iris", "Archivo", colors);
    expect(letter.title).toBe("I, pulled apart");
    expect(letter.svg).not.toContain(colors.paper);
    expect(word.why).toContain("its Ir stands in");
    expect(starterMarks("Iron House", "Archivo", colors)[2].why).toContain("its IH stands in");
  });

  it("uses one initial where two would blur", () => {
    const pair = starterMarks("Paper Trail", "Archivo", colors)[0];
    expect(pair.title).toBe("Initials on a rule");
    expect(pair.small).toBeTruthy();
    expect(pair.small).not.toBe(pair.svg);
  });
});

describe("the drawings behind the idea starters", () => {
  it("are all sound files, and none is a shape in a tile or a shape on its own", () => {
    for (const [subject, ideas] of Object.entries(LOGO_IDEAS)) {
      for (const idea of ideas) {
        const review = reviewMark(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${idea.draw(colors.primary, colors.secondary, colors.paper)}</svg>`, colors);
        expect(review.fixes, `${subject}: ${idea.title}`).toEqual([]);
        expect(review.flags, `${subject}: ${idea.title}`).toEqual([]);
      }
    }
  });

  it("are matched to the business by what was said about it, before its name", () => {
    const id = (industry: string, brand = "Alder") => subjectFor({ brand, industry, vibe: "calm" }).id;
    expect(id("yoga studio")).toBe("movement");
    expect(id("crypto wallet")).toBe("crypto");
    expect(id("independent bookshop")).toBe("books");
    expect(id("florist and garden shop")).toBe("garden");
    expect(id("nursery and preschool")).toBe("children");
    expect(id("employment law firm")).toBe("legal");
    expect(id("coffee roastery", "Lawson")).toBe("coffee");
    expect(id("bike repair")).toBe("trades");
    // Nothing recognised: no guess.
    expect(id("cartography")).toBe("");
    // Every subject that can be found has a drawing.
    for (const word of ["keyboards", "developer tools", "ai assistant", "bakery", "fintech", "dental clinic", "gym", "restaurant", "freight", "clothing", "property", "furniture", "school", "podcast", "security", "travel", "photographer", "design agency", "homeware shop", "charity", "solar panels", "analytics", "recruiting", "hair salon", "barber shop", "dog groomer", "brewery", "contract cleaning", "funeral director", "parish church", "beekeeping", "wedding planner", "car wash", "sauna", "museum", "board games", "ticketing", "weather app", "pottery", "watchmaker", "model railway shop", "church bell restoration"]) {
      expect(LOGO_IDEAS[id(word)], word).toBeTruthy();
    }
  });
});
