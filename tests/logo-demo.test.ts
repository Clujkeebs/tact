import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import saved from "@/data/demo-tools.generated.json";
import { AuditRegrade } from "../src/components/audit-regrade";
import { EXAMPLE_FIRST_DRAFT, LogoResult, type LogoData } from "../src/components/demo-results";
import { LiveDemo } from "../src/components/live-demo";
import type { SavedDemos } from "../src/lib/demo-tools";
import { designLogo } from "../src/lib/tools/design-logo";
import { DesignLogoInput } from "../src/lib/tools/schemas-brand";

// The demo shows the logo coach to people who have no key. It opens on three
// starter logos built from the name, each passing every gate; picking one, or
// sending a drawing that passes, builds the files. A draft that fails never
// gets files on screen.

const input = { brand: "Northwind", industry: "developer tools", vibe: "technical, bold, editorial", scheme: "light" };
const coach = (mark?: string) => designLogo(DesignLogoInput.parse(mark ? { ...input, mark_svg: mark } : input));

const render = (props: Omit<Parameters<typeof LogoResult>[0], "brand">) =>
  renderToStaticMarkup(React.createElement(LogoResult, { brand: input.brand, onReview: () => {}, ...props }));

const tools = saved as unknown as SavedDemos;
// The demo page's tour of every tool, and the logo coach page's own panel. Each
// opens on a saved result, so a panel cannot be mounted without one.
const tour = () =>
  renderToStaticMarkup(React.createElement(LiveDemo, { saved: tools, audit: React.createElement(AuditRegrade, { level: 2, intro: false }) }));
const logoPage = () => renderToStaticMarkup(React.createElement(LiveDemo, { only: "design_logo", saved: tools.design_logo }));

const count = (text: string, pattern: RegExp) => (text.match(pattern) ?? []).length;
// A logo reaches the screen as an image. The audit's grade ring is drawn inline and is not one.
const logoPictures = (html: string) => count(html, /<img|<canvas|<picture|data:image|background-image/g);

describe("the demo opens away from the logo coach", () => {
  it("selects the audit tab first and lists the logo coach last", () => {
    const html = tour();
    // Each tab carries its name and, under it, what the demo proves.
    const tabs = [...html.matchAll(/<button[^>]*role="tab"[^>]*aria-selected="(true|false)"[^>]*><span[^>]*>([^<]*)<\/span>/g)].map((tab) => ({
      label: tab[2],
      selected: tab[1] === "true",
    }));
    expect(tabs.map((tab) => tab.label)).toEqual(["Audit", "Fonts", "Colour", "Creatives", "Logos"]);
    expect(tabs.filter((tab) => tab.selected).map((tab) => tab.label)).toEqual(["Audit"]);
    // The audit is what is on screen: its saved grade, and no other tool's form.
    expect(html).toContain(">Apply the fixes</button>");
    expect(html).not.toContain("POST /api/demo/");
    expect(html).not.toContain("Three logos for");
    expect(logoPictures(html)).toBe(0);
  });

  it("opens the logo coach page on three saved logos, with no review and no files before a call", () => {
    const html = logoPage();
    expect(html).toContain("POST /api/demo/design_logo");
    expect(html).toContain(">Show me logos</button>");
    expect(html).toContain("Three logos built from the name");
    expect(html).not.toMatch(/run logo|generate|logo maker/i);
    // The saved result is the brief alone: three starters, each a lockup and a favicon.
    expect(html).toContain("1. Three logos for Northwind");
    expect(count(html, /<img/g)).toBe(6);
    expect(html).toContain("Saved example for Northwind");
    expect(html).toContain("Nothing sent yet.");
    expect(html).not.toContain("2. The files");
    expect(html).not.toContain("download=");
    // The request it shows an agent sends the fields alone: no drawing.
    expect(html).not.toContain("mark_svg");
  });
});

describe("the logo coach result", () => {
  it("opens on three starter logos, with the brief for drawing your own behind them", () => {
    const data = coach();
    expect(data).toMatchObject({ review: null, kit: null });
    const html = render({ data: data as LogoData });
    expect(html).toContain("1. Three logos for Northwind");
    // Each starter shows as a lockup and a favicon.
    expect(count(html, /<img/g)).toBe(6);
    for (const starter of data.starters) expect(html).toContain(starter.title);
    expect(html).toContain("Or have your agent draw its own");
    for (const direction of data.brief.directions) expect(html).toContain(direction.title);
    expect(html).not.toContain("2. The files");
  });

  it("lets a visitor pick a starter, or send a drawing or the example draft", () => {
    const html = render({ data: coach() as LogoData });
    const buttons = [...html.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map((button) => button[1]);
    expect(buttons).toEqual(["Use this one", "Use this one", "Use this one", "Check this mark", "Send an example first draft"]);
  });

  it("builds the files around a starter that is picked", () => {
    const first = coach().starters[0];
    const data = coach(first.mark_svg);
    expect(data.review?.passes).toBe(true);
    const html = render({ data: data as LogoData, submitted: { svg: first.mark_svg, sample: false } });
    expect(html).toContain("2. The files, built around that mark");
    expect(html).toContain("download=");
  });

  it("never lets the example draft pass, so no files are shown for it", () => {
    const data = coach(EXAMPLE_FIRST_DRAFT);
    expect(data.review?.passes).toBe(false);
    expect(data.review?.fixes.length).toBeGreaterThan(0);

    const html = render({ data: data as LogoData, submitted: { svg: EXAMPLE_FIRST_DRAFT, sample: true } });
    // One picture: the draft as it was sent, labelled as an example and not as Tact's.
    expect(count(html, /<img/g)).toBe(1);
    expect(count(html, /data:image/g)).toBe(1);
    expect(html).not.toMatch(/<svg|<canvas|<picture|background-image/);
    expect(html).toContain('alt="The example first draft, as it was sent"');
    expect(html).toContain("It is not a logo from Tact.");
    expect(html).toMatch(/This example draft needs \d+ fix(es)? before a person sees it\./);
    expect(html).toContain("The files appear here once a mark passes every gate.");
    expect(html).not.toContain("2. The files");
    expect(html).not.toContain("download=");
  });

  it("holds the files back for any draft that fails, even when the response carries them", () => {
    // A readable draft that breaks a gate still comes back with files built from it.
    const paper = coach().brief.construction.colors.paper;
    const faint = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="6" y="6" width="52" height="52" rx="12" fill="${paper}"/></svg>`;
    const data = coach(faint);
    expect(data.review?.passes).toBe(false);
    expect(data.kit).not.toBeNull();

    const html = render({ data: data as LogoData, submitted: { svg: faint, sample: false } });
    expect(count(html, /<img/g)).toBe(1);
    expect(count(html, /data:image/g)).toBe(1);
    expect(html).toContain('alt="The draft that was sent"');
    expect(html).not.toContain("2. The files");
    expect(html).not.toContain("download=");
  });

  it("builds the files around the mark that was sent once it passes", () => {
    const { mark, paper } = coach().brief.construction.colors;
    const sent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="6" y="6" width="52" height="52" rx="12" fill="${mark}"/><rect x="18" y="14" width="28" height="28" rx="6" fill="${paper}"/></svg>`;
    const data = coach(sent);
    expect(data.review?.passes).toBe(true);

    const html = render({ data: data as LogoData, submitted: { svg: sent, sample: false } });
    expect(html).toContain("2. The files, built around that mark");
    expect(html).toContain("The mark you picked or sent.");
    // Every file on screen carries the sender's own shape.
    const files = [...html.matchAll(/(?:src|href)="data:image\/svg\+xml;charset=utf-8,([^"]+)"/g)].map((file) => decodeURIComponent(file[1]));
    expect(files.length).toBeGreaterThan(6);
    for (const file of files) expect(file).toContain('rx="12"');
  });
});
