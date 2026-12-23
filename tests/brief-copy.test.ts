import { describe, expect, it } from "vitest";
import { closingLine, parseOffers, readBrief } from "../src/lib/projects/brief-copy";
import { remixFromBrief, RemixInput } from "../src/lib/projects/remix";
import { renderPage } from "../src/lib/templates/render";

const BAKERY = "Millstone Bakery in Leeds. We bake sourdough every morning and run Saturday bread classes for beginners, 45 pounds each, eight people max. We want people to book a class.";
const build = (business: Record<string, unknown>) => remixFromBrief(RemixInput.parse({ business }) as Parameters<typeof remixFromBrief>[0]);

describe("what an owner types becomes page copy", () => {
  it("keeps notes for the builder off the page and takes the action from them", () => {
    const { doc } = build({ name: "Millstone Bakery", description: BAKERY });
    expect(doc.content).toMatchObject({
      eyebrow: "Leeds",
      headline: "We bake sourdough every morning and run Saturday bread classes for beginners.",
      subhead: "45 pounds each, eight people max.",
      cta: "Book a class",
      ctaSecondary: "",
    });
    const html = renderPage(doc);
    expect(html).not.toMatch(/We want people/);
    expect(html).not.toMatch(/Learn more/);
  });

  it.each([
    ["Make your own pizza at home.", "Make your own pizza at home."],
    ["We want every child to read.", "We want every child to read."],
    ["We sell sourdough loaves, rye, and buns to cafes across the whole of north Leeds every day.", "We sell sourdough loaves, rye, and buns to cafes across the whole of north Leeds every day."],
  ])("does not drop or cut a real line: %s", (said, headline) => {
    expect(readBrief("Acme", said).headline).toBe(headline);
  });

  it("keeps every line when all of them are notes", () => {
    expect(readBrief("Acme", "Please make a modern page for my shop.").headline).toBe("Please make a modern page for my shop.");
  });
});

describe("offers, one per line", () => {
  it("reads a name, what it is and a price", () => {
    expect(parseOffers("Sourdough loaf £4.50\n- Bread class: three hours, eight people. £45 each\n\n2. Repairs - same day\nReceipts")).toEqual([
      { title: "Sourdough loaf", body: "£4.50" },
      { title: "Bread class", body: "Three hours, eight people. £45 each" },
      { title: "Repairs", body: "Same day" },
      { title: "Receipts", body: "" },
    ]);
  });

  it("sets priced offers out once, as a price list", () => {
    const { doc } = build({ name: "Millstone Bakery", description: BAKERY, features: parseOffers("Loaf £4.50\nClass: three hours. £45 each\nBuns, £3") });
    expect(doc.sections).toContain("pills");
    expect(doc.sections).not.toContain("features");
    const html = renderPage(doc);
    for (const price of ["£4.50", "£45 each", "£3"]) expect(html.split(`>${price}<`)).toHaveLength(2);
  });

  it("never drops a single offer", () => {
    const html = renderPage(build({ name: "Rook", description: "Emergency plumber.", features: parseOffers("Burst pipes: same visit. £80") }).doc);
    expect(html).toContain("Burst pipes");
    expect(html).toContain("£80");
  });

  it("sets described offers out as blocks and plain names as one line", () => {
    const described = build({ name: "Rook", description: "Emergency plumber.", features: parseOffers("Burst pipes: same visit\nBoilers: all makes") }).doc.sections;
    expect(described).toContain("features");
    expect(described).not.toContain("pills");
    const named = build({ name: "Ledgerly", description: "Bookkeeping software.", features: parseOffers("Bank feeds\nReceipts") }).doc.sections;
    expect(named).toContain("pills");
    expect(named).not.toContain("features");
  });
});

it("closes with a sentence that reads right and asks for no email to make a phone call", () => {
  expect(closingLine("Book a class", "Millstone")).toBe("Book a class with Millstone");
  expect(closingLine("Call us now", "Rook")).toBe("Talk to Rook");
  expect(closingLine("Get in touch", "Oak")).toBe("Get in touch with Oak");
  expect(closingLine("See prices", "Oak")).toBe("Get started with Oak");
  expect(renderPage(build({ name: "Rook", description: "Emergency plumber.", cta: "Call us now" }).doc)).not.toMatch(/type="email"/);
});
