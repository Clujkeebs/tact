import { describe, expect, it } from "vitest";
import { namedColour } from "../src/lib/tools/brand-type";
import { designLogo } from "../src/lib/tools/design-logo";
import { conceptQuestions, subjectFor } from "../src/lib/tools/logo-brief";
import { LOGO_IDEAS } from "../src/lib/tools/logo-ideas";
import { DesignLogoInput } from "../src/lib/tools/schemas-brand";

const id = (industry: string | undefined, vibe = "calm", brand = "Alder") => subjectFor({ brand, industry, vibe }).id;

describe("what a business does comes from what it says it does", () => {
  it("does not let the mood choose the trade", () => {
    expect(id("church bell restoration and tuning", "patient, resonant, old")).toBe("bells");
    expect(id("independent watchmaker", "patient, exact")).toBe("watches");
    expect(id("model railway shop", "nostalgic, precise")).toBe("hobby");
    expect(id("contract cleaning for offices", "reliable, plain")).toBe("cleaning");
    expect(id("ceramics studio", "for homes, warm")).toBe("ceramics");
  });

  it("leaves a field it does not know unknown, whatever the name or the mood suggests", () => {
    expect(id("cartography", "caring, medical", "Bakery Maps")).toBe("");
    expect(id(undefined, "a calm bakery feeling", "Alder")).toBe("");
    expect(id(undefined, "calm", "Alder Bakery")).toBe("bakery");
  });

  it("puts the trade before the way it is sold", () => {
    expect(id("dog training")).toBe("pets");
    expect(id("veterinary clinic")).toBe("pets");
    expect(id("dental clinic")).toBe("health");
    expect(id("letting agent")).toBe("property");
    expect(id("travel agent")).toBe("travel");
    expect(id("hair salon")).toBe("hair");
    expect(id("wedding planning")).toBe("wedding");
    expect(id("wedding photography")).toBe("photography");
    expect(id("energy switching service")).toBe("energy");
    expect(id("homeware shop")).toBe("retail");
  });

  it("has two drawings or more for every trade, so two rivals need not match", () => {
    for (const [subject, ideas] of Object.entries(LOGO_IDEAS)) expect(ideas.length, subject).toBeGreaterThanOrEqual(2);
    const titles = new Set(["Alder", "Birch", "Cedar", "Dahlia", "Elm", "Fern"].map((brand) => designLogo(DesignLogoInput.parse({ brand, industry: "bakery" })).starters[0].title));
    expect(titles.size).toBeGreaterThan(1);
  });

  it("says so when it does not know the field", () => {
    const { brief } = designLogo(DesignLogoInput.parse({ brand: "Meridian", industry: "cartography" }));
    expect(brief.summary).toContain('does not know the field "cartography"');
    expect(brief.avoid[0]).toContain("used for any company");
    expect(conceptQuestions({ brand: "Meridian", industry: "cartography", vibe: "calm" })[0]).not.toContain("in the field");
    expect(designLogo(DesignLogoInput.parse({ brand: "Meridian", industry: "bakery" })).brief.summary).toContain("three quick starting points");
  });
});

describe("the colour follows the brief when the brief names one", () => {
  const hue = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)];
    const h = max === r ? ((g - b) / (max - min)) % 6 : max === g ? (b - r) / (max - min) + 2 : (r - g) / (max - min) + 4;
    return (h * 60 + 360) % 360;
  };
  const primary = (vibe: string, base_color?: string) => designLogo(DesignLogoInput.parse({ brand: "Alder", industry: "bell foundry", vibe, base_color })).brief.construction.colors.mark;

  it("reads colours and materials", () => {
    expect(hue(primary("bronze, resonant"))).toBeGreaterThan(15);
    expect(hue(primary("bronze, resonant"))).toBeLessThan(45);
    expect(hue(primary("coastal, clean"))).toBeGreaterThan(180);
    expect(hue(primary("neon pink, loud"))).toBeGreaterThan(300);
  });

  it("does not use a colour the brief rules out, and a given hex wins", () => {
    expect(namedColour("no blue, plain")).toBeUndefined();
    expect(namedColour("not pink, copper")).toBe("#A6522B");
    expect(namedColour("calm and clear")).toBeUndefined();
    expect(hue(primary("bronze", "#1F47B5"))).toBeGreaterThan(200);
  });
});
