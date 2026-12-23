import { describe, expect, it } from "vitest";
import { closingLine, parseOffers, readBrief } from "../src/lib/projects/brief-copy";
import { remixFromBrief, remixFromHtml, RemixInput } from "../src/lib/projects/remix";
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

describe("a page someone already has", () => {
  const read = (html: string) => remixFromHtml(html, RemixInput.parse({ html }) as Parameters<typeof remixFromHtml>[1], null).doc;
  const page = `<title>Acme</title><h1>Ship faster</h1><div><p>We move boxes.</p></div>
    <h3>1. Pick a box</h3><p>Any size you like.</p><h3>2. Book a van</h3><p>Same day in town.</p>
    <h3>Tracking</h3><p>See each van on a map.</p><h3>Insurance</h3><p>Cover up to a set value.</p><h3>Storage</h3><p>Dry units by the week.</p><h3>News</h3><p>More &gt;&gt;&gt;</p>`;

  it("reads numbered headings as steps and names each offer once", () => {
    const doc = read(page);
    expect(doc.content.steps.map((step) => step.title)).toEqual(["Pick a box", "Book a van"]);
    expect(doc.content.features.map((feature) => feature.title)).toEqual(["Tracking", "Insurance", "Storage"]);
    expect(doc.sections).not.toContain("pills");
    expect(doc.content.ctaSecondary).toBe("See how it works");
  });

  it("keeps a space between two blocks that touch in the markup", () => {
    const doc = read(`<title>Acme</title><h1>Ship faster</h1><ol><li><strong>Ask</strong><div>In Claude Code</div><pre>add a webhook</pre></li><li><strong>Send</strong><p>Done.</p></li></ol>`);
    expect(doc.content.steps[0].body).toBe("In Claude Code add a webhook");
  });

  it("has no second button when there is nothing for it to open", () => {
    expect(read(`<title>Acme</title><h1>Ship faster</h1><p>We move boxes across town.</p>`).content.ctaSecondary).toBe("");
  });

  it("gives each heading its own paragraph or none", () => {
    const doc = read(`<title>Acme home page</title><h1>Acme</h1><p>Boxes.</p><div><p>We are raising money this month.</p><h2>News</h2><ul><li>One</li></ul><h2>Vans</h2><div><p>Same day in town.</p></div><section><h2>Storage</h2><div><p>Dry units by the week.</p></div></section></div>`);
    expect(doc.content.features).toEqual([
      { title: "Vans", body: "Same day in town." },
      { title: "Storage", body: "Dry units by the week." },
    ]);
    expect(doc.brand.name).toBe("Acme");
  });

  it("takes buttons, the promise and the closing line without their neighbours", () => {
    const doc = read(`<title>Acme</title><h1>Ship faster</h1><p>We move boxes.</p><button>Start typing... K</button><a>&hearts; Donate</a><a>Book a van</a><p>Connect now</p><p>No card needed, free for 30 days</p><h2>Useful links</h2><footer><a>Careers</a></footer>`);
    expect(doc.kind).toBe("saas_landing");
    expect([doc.content.cta, doc.content.ctaSecondary]).toEqual(["Donate", "Book a van"]);
    expect(doc.content.reassurance).toBe("No card needed, free for 30 days");
    expect(doc.content.closing).toBe("Get started with Acme");
  });
});
