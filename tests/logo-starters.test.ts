import { describe, expect, it } from "vitest";
import { arcExtremes, reviewMark } from "../src/lib/tools/logo-review";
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
        expect(marks.map((mark) => mark.id), `${brand} / ${family}`).toEqual(["signed", "tile", "geometric"]);
        for (const mark of marks) expect(reviewMark(mark.svg, colors).passes, `${brand} ${mark.id}`).toBe(true);
      }
    }
  });

  it("gives different names different geometric marks", () => {
    const geometric = new Set(brands.map((brand) => starterMarks(brand, "Sora", colors)[2].svg));
    expect(geometric.size).toBeGreaterThanOrEqual(brands.length - 2);
  });
});
