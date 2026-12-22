import { describe, expect, it } from "vitest";
import { AUDIT_RULE_COUNT, auditPage } from "../src/lib/tools/audit-page";
import { AuditPageOutput } from "../src/lib/tools/schemas";
import { verifyFix } from "../src/lib/tools/verify-fix";

const page = (css: string, main: string, head = "") => `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Harbour Bikes, repairs on the quay since Monday</title>${head}<style>${css}</style></head><body><main>${main}</main>
<footer><a href="/privacy">Privacy policy</a> <a href="tel:+441234567890">01234 567890</a></footer></body></html>`;
type Kind = "landing" | "article" | "docs" | "app";
const audit = (html: string, kind: Kind = "landing") => auditPage({ html, goal: "signup", kind });
async function evidence(id: string, html: string, kind: Kind = "landing"): Promise<string | null> {
  return (await audit(html, kind)).findings.find((finding) => finding.id === id)?.evidence ?? null;
}
const LONG = "We strip the wheel, true it on the stand and check every spoke by hand before it goes back on the bike. ".repeat(3);
const section = (title: string, body = "<p>We open at eight and close at six.</p>", before = "") => `<section>${before}<h2>${title}</h2>${body}</section>`;

describe("audit_page craft checks fire on the habit and stay quiet on the choice", () => {
  it("labels above headings", async () => {
    const css = ".tag{text-transform:uppercase;letter-spacing:.2em}.plain{color:#555}";
    const make = (name: string, labels: string[]) => page(css, `<h1>Bikes fixed by Friday</h1>${labels.map((label, i) => section(`Heading ${i}`, undefined, `<p class="${name}">${label}</p>`)).join("")}`);
    const found = await evidence("craft-eyebrows", make("tag", ["Features", "About us", "Pricing"]));
    expect(found).toContain('3 of 4 headings');
    expect(found).toContain('"Features"');
    expect(await evidence("craft-eyebrows", make("plain", ["Features", "About us", "Pricing"]))).toBeNull();
    expect(await evidence("craft-eyebrows", make("tag", ["12 March 2026", "Step 2", "From £40"]))).toBeNull();
    // The same habit in utility classes.
    expect(await evidence("craft-eyebrows", make("uppercase tracking-widest", ["Features", "About us", "Pricing"]))).not.toBeNull();
    expect(await evidence("craft-eyebrows", make("tag", ["Features", "About us", "Pricing"]), "docs")).toBeNull();
  });

  const cards = (extra = "") => `<div class="grid">${["Fast", "Safe", "Simple"].map((title) => `<div class="card">${extra}<h3>${title}</h3><p>It does the job you need it to do.</p></div>`).join("")}</div>`;
  const CARD_CSS = ".grid{display:grid;grid-template-columns:repeat(3,1fr)}.card{border:1px solid #ddd;border-radius:16px}@media(max-width:700px){.grid{grid-template-columns:1fr}}";

  it("one card grid down the page", async () => {
    const found = await evidence("craft-card-grids", page(CARD_CSS, `<h1>Bikes fixed by Friday</h1>${section("One", cards())}${section("Two", cards())}${section("Three", cards())}`));
    expect(found).toContain("3 of 3 sections");
    expect(await evidence("craft-card-grids", page(CARD_CSS, `<h1>Bikes fixed by Friday</h1>${section("One", cards())}${section("Two")}${section("Three")}`))).toBeNull();
    const shelf = cards('<img src="/a.webp" alt="A blue bike" width="600" height="400"><p>£240</p>');
    expect(await evidence("craft-card-grids", page(CARD_CSS, `<h1>Bikes for sale</h1>${section("City", shelf)}${section("Road", shelf)}${section("Kids", shelf)}`))).toBeNull();
  });

  it("three icon cards as the whole argument", async () => {
    for (const icon of ['<div class="icon">⚡</div>', "<svg viewBox='0 0 24 24'><path d='M0 0h9'/></svg>", '<span class="tile"><i class="bolt"></i></span>']) {
      expect(await evidence("craft-icon-cards", page(CARD_CSS, `<h1>Bikes fixed by Friday</h1>${section("Why us", cards(icon))}`))).toContain('"Fast"');
    }
    const shown = `${section("Why us", cards('<div class="icon">⚡</div>'))}${section("Prices", "<table><tr><td>Puncture</td><td>£12</td></tr></table>")}`;
    expect(await evidence("craft-icon-cards", page(CARD_CSS, `<h1>Bikes fixed by Friday</h1>${shown}`))).toBeNull();
    expect(await evidence("craft-icon-cards", page(CARD_CSS, `<h1>Bikes fixed by Friday</h1>${section("Why us", cards())}`))).toBeNull();
  });

  it("gradients as decoration, not scrims, stripes or grey", async () => {
    const h1 = '<h1>Bikes <span class="g">fixed by Friday</span></h1>';
    expect(await evidence("craft-gradients", page(":root{--w:linear-gradient(90deg,#8b5cf6,#06b6d4)}.g{background:var(--w);-webkit-background-clip:text;color:transparent}", h1))).toContain('"fixed by Friday"');
    const three = `<h1>Bikes</h1>${["One", "Two", "Three"].map((title) => `<section class="s"><h2>${title}</h2><p>Open at eight.</p></section>`).join("")}`;
    expect(await evidence("craft-gradients", page(".s{background:linear-gradient(135deg,#8b5cf6,#06b6d4)}", three))).toContain("3 parts");
    for (const quiet of ["linear-gradient(rgba(0,0,0,.6),rgba(0,0,0,.1))", "linear-gradient(#8b5cf6 1px,transparent 1px)", "linear-gradient(90deg,#8b5cf6 50%,#fff 50%)", "linear-gradient(rgba(139,92,246,.5),transparent),url(/a.jpg)"]) {
      expect(await evidence("craft-gradients", page(`.s{background:${quiet}}`, three)), quiet).toBeNull();
    }
  });

  it("a dressed-up word in the h1", async () => {
    const css = "h1{color:#111}.hot{color:#e11d48}.same{white-space:nowrap}";
    expect(await evidence("craft-headline-accent", page(css, '<h1>Bikes fixed by <span class="hot">Friday</span></h1>'))).toContain('sets "Friday" in a different colour');
    expect(await evidence("craft-headline-accent", page(css, "<h1>Bikes fixed by <em>Friday</em></h1>"))).toContain("italic");
    expect(await evidence("craft-headline-accent", page(css, '<h1>Bikes fixed by <span class="same">Friday</span></h1>'))).toBeNull();
    expect(await evidence("craft-headline-accent", page(css, "<h1>What <em>Middlemarch</em> knows about work</h1>"), "article")).toBeNull();
  });

  it("everything centred", async () => {
    const body = `<h1>Bikes fixed by Friday</h1><p>Bring it in before nine.</p>${["We mend wheels here", "We sell old bikes", "Find us by water", "Ask us anything today"].map((title) => section(title)).join("")}`;
    expect(await evidence("craft-centred", page("main{text-align:center}", body))).toContain("4 of 4 section headings");
    expect(await evidence("craft-centred", page("h1{text-align:center}", body))).toBeNull();
  });

  it("typefaces beyond two, not counting code or cuts of one family", async () => {
    const body = `<h1>Bikes fixed by Friday on the quay</h1>${section("We mend wheels and gears by hand", `<p>${LONG}</p>`)}<ul>${"<li>Bring the bike before nine in the morning</li>".repeat(3)}</ul><pre>npm install and then run the thing again and again</pre>`;
    const css = (third: string) => `body{font-family:"Work Sans",sans-serif}h1,h2{font-family:"Young Serif",serif}li{font-family:${third},sans-serif}pre{font-family:"Fira Code",monospace}`;
    expect(await evidence("craft-typefaces", page(css("Lobster"), body))).toContain("Lobster");
    expect(await evidence("craft-typefaces", page(css('"Work Sans Condensed"'), body))).toBeNull();
  });

  it("arrows on the buttons", async () => {
    const buttons = (arrow: string) => ["Book a repair", "See the prices", "Call the shop"].map((label) => `<a class="btn" href="/x">${label}${arrow}</a>`).join("");
    expect(await evidence("craft-cta-arrows", page("", `<h1>Bikes</h1>${buttons(" →")}`))).toContain("3 of 3 buttons");
    expect(await evidence("craft-cta-arrows", page('.btn::after{content:"\\2192"}', `<h1>Bikes</h1>${buttons("")}`))).not.toBeNull();
    expect(await evidence("craft-cta-arrows", page("", `<h1>Bikes</h1>${buttons("")}<a class="btn" href="/next">Next bike →</a>`))).toBeNull();
  });

  it("numbers without a source", async () => {
    const band = (items: string[], after = "") => page("", `<h1>Bikes fixed by Friday</h1><section><div class="stats">${items.map((item) => `<div>${item}</div>`).join("")}</div>${after}</section>`);
    const boast = ["<b>10,000+</b><span>happy riders</span>", "<b>99.9%</b><span>satisfaction</span>", "<b>4.9/5</b><span>average rating</span>"];
    expect(await evidence("craft-unsourced-numbers", band(boast))).toContain('"10,000+ happy riders"');
    expect(await evidence("craft-unsourced-numbers", band(boast, '<p>Counted in our workshop log, November 2026.</p>'))).toBeNull();
    expect(await evidence("craft-unsourced-numbers", band(["<b>£12</b><span>puncture</span>", "<b>£45</b><span>service</span>", "<b>£90</b><span>rebuild</span>"]))).toBeNull();
    expect(await evidence("craft-unsourced-numbers", band(["<b>9:00</b><span>doors</span>", "<b>10:30</b><span>ride out</span>", "<b>13:00</b><span>lunch</span>"]))).toBeNull();
    expect(await evidence("craft-unsourced-numbers", band(["<b>60%</b><span>wool</span>", "<b>30%</b><span>silk</span>", "<b>10%</b><span>linen</span>"]))).toBeNull();
    expect(await evidence("craft-unsourced-numbers", page("", "<h1>Bikes</h1><p>Used by 1,400 teams.</p>"))).toBeNull();
    expect(await evidence("craft-unsourced-numbers", page("", "<h1>Bikes</h1><p>Trusted by 12,400 customers.</p><p>Rated 4.9 stars.</p>"))).toContain("12,400 customers");
  });

  it("quotes that lead nowhere", async () => {
    const quote = (link: string) => page("", `<h1>Bikes</h1><figure><blockquote>They rebuilt my wheel while I had a coffee.</blockquote><figcaption>${link}</figcaption></figure>`);
    expect(await evidence("craft-unsourced-quotes", quote("Sarah Johnson, CEO"))).toContain("Sarah Johnson");
    expect(await evidence("craft-unsourced-quotes", quote('<a href="https://maps.example/review/1">Sarah Johnson</a>'))).toBeNull();
    expect(await evidence("craft-unsourced-quotes", page("", '<h1>Bikes</h1><p>The sign on the door says "ring the bell twice and wait a moment" because the workshop is loud.</p>'))).toBeNull();
    expect(await evidence("craft-unsourced-quotes", quote("Sarah Johnson, CEO"), "article")).toBeNull();
  });

  it("placeholder copy, names and images", async () => {
    for (const body of ["<p>Lorem ipsum dolor sit amet.</p>", "<p>[Your headline here]</p>", "<div><span>Acme</span><span>Globex</span><span>Initech</span></div>", '<img src="https://placehold.co/600x400" alt="Shop" width="600" height="400">']) {
      expect(await evidence("craft-placeholder", page("", `<h1>Bikes</h1>${body}`)), body).not.toBeNull();
    }
    for (const body of ["<p>We never ship lorem ipsum.</p>", "<p>Acme sent us a parcel.</p><span>Acme</span>", "<pre>Hello {{name}}, lorem ipsum dolor sit amet</pre>"]) {
      expect(await evidence("craft-placeholder", page("", `<h1>Bikes</h1>${body}`)), body).toBeNull();
    }
  });

  it("line length, from the nearest limit it can work out", async () => {
    const at = (css: string) => evidence("craft-line-length", page(`h1{margin:0}${css}`, `<h1>Bikes</h1><div class="w"><p>${LONG}</p></div>`));
    expect(await at(".w{color:#111}")).toContain("no maximum width");
    expect(await at(".w{max-width:1200px}")).toContain("150 characters");
    for (const fine of [".w{max-width:65ch}", ".w{max-width:min(40rem,100%)}", ".w{display:grid;grid-template-columns:1fr 2fr}", ".w{width:50%}", ".w{columns:3}"]) expect(await at(fine), fine).toBeNull();
  });

  it("focus outlines taken away with nothing drawn instead", async () => {
    const at = (css: string) => evidence("craft-focus-removed", page(css, '<h1>Bikes</h1><button class="b">Book a repair</button>'));
    expect(await at("*:focus{outline:none}")).toContain("*:focus { outline: none }");
    expect(await at("button{outline:0}")).not.toBeNull();
    for (const fine of ["", "*:focus{outline:none}:focus-visible{outline:2px solid}", ":focus:not(:focus-visible){outline:none}", ".b:focus{outline:none;box-shadow:0 0 0 3px #06c}", "h1:focus{outline:none}"]) expect(await at(fine), fine).toBeNull();
  });

  it("animation with no reduced-motion rule", async () => {
    const css = "@keyframes up{from{opacity:0;transform:translateY(20px)}}section{animation:up .6s ease both}";
    const body = `<h1>Bikes</h1>${section("One")}${section("Two")}${section("Three")}`;
    expect(await evidence("craft-motion", page(css, body))).toContain("opens 3 sections");
    expect(await evidence("craft-motion", page(`${css}@media (prefers-reduced-motion:reduce){*{animation:none!important}}`, body))).toBeNull();
    expect(await evidence("craft-motion", page("a{transition:color .2s}", body))).toBeNull();
  });
});

describe("audit_page measures contrast and names the quiet defaults", () => {
  const at = (css: string, body = `<h1>Bikes fixed by Friday</h1><p class="t">${LONG}</p>`) => audit(page(css, body));
  const skip = (out: Awaited<ReturnType<typeof at>>) => out.page.skipped.find((rule) => rule.id === "craft-low-contrast");

  it("quotes the pair and the ratio, and holds the page at a C when running text fails", async () => {
    const out = await at("body{background:#fff}.t{color:#D5D5D5}");
    expect(out.findings.find((finding) => finding.id === "craft-low-contrast")?.evidence).toContain("#D5D5D5 on #FFFFFF is 1.47:1 and needs 4.5:1");
    expect(out.scores.overall).toBeLessThanOrEqual(79);
    expect(out.next.join(" ")).toContain("too faint to read");
  });

  it("follows variables, inheritance and see-through colours", async () => {
    const id = async (css: string) => (await at(css)).findings.some((finding) => finding.id === "craft-low-contrast");
    expect(await id(":root{--m:hsl(0,0%,80%)}main{color:var(--m)}h1{color:#111}")).toBe(true);
    expect(await id("body{background:#111;color:#fff}.t{color:rgba(255,255,255,.3)}")).toBe(true);
    expect(await id("body{background:#111;color:#fff}.t{color:rgba(255,255,255,.8)}")).toBe(false);
    // 3:1 is enough for large text.
    expect(await id(".t{color:#8a8a8a;font-size:28px}")).toBe(false);
    expect(await id(".t{color:#8a8a8a}")).toBe(true);
  });

  it("says it could not measure text over a picture or behind another stylesheet", async () => {
    const over = await at("main{background:url(/a.jpg);color:#fff}");
    expect(over.findings.some((finding) => finding.id === "craft-low-contrast")).toBe(false);
    expect(skip(over)?.why).toContain("a picture");
    expect(over.passed).not.toContain("Text on plain colours passes WCAG AA");
    const linked = await audit(page(".t{color:#ddd}", `<h1>Bikes fixed by Friday</h1><p class="t">${LONG}</p>`, '<link rel="stylesheet" href="/site.css">'));
    expect(skip(linked)?.why).toContain("external stylesheet");
  });

  it("knows the two stock colour schemes from a chosen one", async () => {
    const look = (css: string) => evidence("craft-stock-look", page(css, '<h1>Bikes fixed by Friday</h1><a class="b" href="/book">Book a repair</a>'));
    expect(await look("body{background:#FAF6EF}h1{font-family:Fraunces,serif}.b{background:#C2562F;color:#fff}")).toContain("Cream (#FAF6EF)");
    expect(await look("body{background:#0A0A0A;color:#fff}.b{background:#C6FF3D;color:#000}")).toContain("Near-black");
    expect(await look("body{background:#FAF6EF}h1{font-family:Fraunces,serif}.b{background:#1F4E79;color:#fff}")).toBeNull();
    expect(await look("body{background:#fff}h1{font-family:Fraunces,serif}.b{background:#C2562F;color:#fff}")).toBeNull();
    expect(await look("body{background:#0A0A0A;color:#fff}.b{background:#8FB8DE;color:#000}")).toBeNull();
  });

  it("asks what a headline is about", async () => {
    for (const vague of ["Work that feels like yours again", "Supercharge your workflow", "The future of business is here together"]) {
      const found = await evidence("craft-vague-headline", page("", `<h1>${vague}</h1>`));
      expect(Boolean(found), vague).toBe(!/here/.test(vague));
    }
    for (const real of ["Bikes fixed by Friday", "Ship 40 parcels a day", "Work in Lisbon", "Harbour"]) expect(await evidence("craft-vague-headline", page("", `<h1>${real}</h1>`)), real).toBeNull();
  });

  it("counts strings of dotted facts", async () => {
    const list = (n: number) => page("", `<h1>Bikes</h1><ul>${Array.from({ length: n }, (_, i) => `<li>Bike ${i} · Steel · 12 kg</li>`).join("")}</ul>`);
    expect(await evidence("craft-dot-metas", list(5))).toContain("5 lines");
    expect(await evidence("craft-dot-metas", list(2))).toBeNull();
  });
});

describe("audit_page does not report what is not wrong", () => {
  const body = (main: string, head = "") => page("", main, head);
  const ids = async (html: string) => (await audit(html)).findings.map((finding) => finding.id);

  it("reads a link's name from wherever it is given", async () => {
    const link = (inside: string, attrs = "") => body(`<h1>Bikes</h1><a href="/x" ${attrs}>${inside}</a>`);
    for (const fine of [link('<img src="/a.svg" alt="Instagram">'), link("<svg><title>Instagram</title></svg>"), link('<svg aria-label="Instagram"></svg>'), link("<svg></svg>", 'aria-label="Instagram"'), link("<svg></svg>", 'aria-hidden="true"'), `${link("<svg></svg>", 'aria-labelledby="n"')}<i id="n">Instagram</i>`]) expect(await ids(fine), fine).not.toContain("icon-link-no-label");
    expect(await ids(link("<svg></svg>"))).toContain("icon-link-no-label");
    expect(await ids(link('<img src="/a.svg" alt="">'))).toContain("icon-link-no-label");
  });

  it("takes an empty alt as an answer and asks only about logos and figures", async () => {
    const img = (src: string, alt: string) => body(`<h1>Bikes</h1><img src="${src}" ${alt} width="60" height="40">`);
    expect(await ids(img("/swirl.webp", 'alt=""'))).not.toEqual(expect.arrayContaining(["image-alt-missing"]));
    expect(await ids(img("/swirl.webp", 'alt=""'))).not.toContain("image-alt-empty");
    expect(await ids(img("/swirl.webp", ""))).toContain("image-alt-missing");
    expect(await ids(img("/bosch-logo.webp", 'alt=""'))).toContain("image-alt-empty");
  });

  it("counts one headline once, and hidden ones not at all", async () => {
    expect(await ids(body('<h1 class="big">Bikes fixed by Friday</h1><h1 class="small">Bikes fixed by Friday</h1><h1 aria-hidden="true">Bikes</h1>'))).not.toContain("h1-multiple");
    expect(await ids(body("<h1>Bikes</h1><h1>Repairs</h1>"))).toContain("h1-multiple");
  });

  it("hears proof in the page's own words and sees a footer by its role", async () => {
    const out = await audit(body("<h1>Bikes</h1><div>4 million</div><div>people ride with us</div>"));
    expect(out.page.skipped.map((rule) => rule.id)).not.toContain("social-proof-missing");
    const bare = (end: string) => `<html lang="en"><body><main><h1>Bikes</h1></main>${end}</body></html>`;
    expect(await ids(bare('<div role="contentinfo">Mare Street</div>'))).not.toContain("footer-missing");
    expect(await ids(bare('<div class="site-footer">Mare Street</div>'))).not.toContain("footer-missing");
    expect(await ids(bare("<div>Mare Street</div>"))).toContain("footer-missing");
  });

  it("leaves menus, dialogs and cookie banners out of the count of actions", async () => {
    const seven = ["Book a repair", "Buy a bike", "Join the club", "Rent a trailer", "Order a part", "Donate a frame", "Call the shop"].map((label) => `<a href="/x">${label}</a>`).join("");
    expect(await ids(body(`<h1>Bikes</h1><nav>${seven}</nav><dialog>${seven}</dialog><div id="cookie-banner"><button>Submit</button></div>`))).not.toEqual(expect.arrayContaining(["cta-too-many"]));
    expect(await ids(body(`<h1>Bikes</h1><div class="cookie-banner"><button>More</button></div><a href="/book">Book a repair</a>`))).not.toContain("cta-vague");
    expect(await ids(body(`<h1>Bikes</h1>${seven}`))).toContain("cta-too-many");
  });

  it("asks for a short signup form, not a short contact form", async () => {
    const fields = '<input name="a"><input name="b"><input name="c"><input name="d"><input name="e">';
    expect(await ids(body(`<h1>Bikes</h1><form>${fields}<button>Create account</button></form>`))).toContain("form-too-long");
    expect(await ids(body(`<h1>Bikes</h1><form>${fields}<textarea name="m"></textarea><button>Send your question</button></form>`))).not.toContain("form-too-long");
  });

  it("does not hold a page at a C for a missing h1 alone, nor count data as a script", async () => {
    const out = await audit(body(`<h2>Bikes fixed by Friday</h2><p>${LONG}</p>`));
    expect(out.findings.map((finding) => finding.id)).toContain("h1-missing");
    expect(out.next.join(" ")).not.toContain("held at 79");
    expect(await ids(body("<h1>Bikes</h1>", '<script type="application/json">{}</script>'.repeat(20)))).not.toContain("scripts-heavy");
    expect(await ids(body("<h1>Bikes</h1>", '<script src="/a.js"></script>'.repeat(8)))).toContain("scripts-heavy");
  });

  it("says what an A means", async () => {
    const out = await audit(page("p{max-width:60ch}", `<h1>Bikes fixed by Friday</h1><a href="/book">Book a repair</a><h2>Hours</h2><p>${LONG}</p><p>${LONG}</p><p>${LONG}</p>`, '<meta name="description" content="Bike repairs on the quay, booked by the hour, with every wheel trued by hand."><link rel="canonical" href="/">'));
    expect(out.grade).toBe("A");
    expect(out.next.join(" ")).toContain("does not mean the page is well designed");
  });
});

const GENERIC = page(
  `body{font-family:Inter}*:focus{outline:none}.s{text-align:center;animation:up 1s}@keyframes up{from{opacity:0;transform:translateY(9px)}}.e{text-transform:uppercase;letter-spacing:.2em}
.g{background:linear-gradient(90deg,#8b5cf6,#06b6d4);background-clip:text;color:transparent}.grid{display:grid;grid-template-columns:repeat(3,1fr)}.c{border:1px solid #333;border-radius:24px}`,
  `<section class="s"><h1>Supercharge your <span class="g">workflow</span></h1><p>Free to try, no card needed today.</p><a class="btn" href="/signup">Get started →</a><a class="btn" href="/demo">Book a demo →</a></section>
${["Features built for you", "How it all works", "Loved by teams everywhere"].map((title) => `<section class="s"><p class="e">Overview</p><h2>${title}</h2><div class="grid">${"<div class='c'><div class='icon'>⚡</div><h3>Lightning fast</h3><p>Performance that keeps you moving all day.</p></div>".repeat(3)}</div></section>`).join("")}
<section class="s"><div><span>Acme</span><span>Globex</span><span>Hooli</span></div><a class="btn" href="/signup">Start now →</a></section>`,
);

describe("the grade means something about craft", () => {
  it("fails the page assembled from every habit and says what to do", async () => {
    const out = AuditPageOutput.parse(await audit(GENERIC));
    expect(["C", "D", "F"]).toContain(out.grade);
    expect(out.stats.craft_findings).toBeGreaterThanOrEqual(9);
    for (const finding of out.findings) {
      expect(finding.fix).not.toMatch(/[\u2013\u2014]/);
      expect(finding.evidence).not.toMatch(/undefined|NaN/);
    }
    expect(await audit(GENERIC)).toEqual(out);
  });

  it("does not ask a restaurant for a signup form, and does not reward made-up proof", async () => {
    const honest = page(`body{font-family:Barlow}p{max-width:60ch}`, `<h1>Tonight on Mare Street</h1><a href="/book">Book a table</a><h2>To start</h2><p>Puntarelle, anchovy, lemon. ${LONG}</p><h2>Hours</h2><p>Tuesday to Friday, 17:30 to 22:30. ${LONG}</p>`);
    const faked = honest.replace("</main>", `<section><h2>Trusted by 12,400 customers</h2><p>Rated 4.9 stars from 2,300 reviews.</p><blockquote>Simply the best pasta in all of London.</blockquote><p>Sarah Johnson</p></section></main>`);
    const [a, b] = [await audit(honest), await audit(faked)];
    expect(a.findings.map((finding) => finding.id)).not.toEqual(expect.arrayContaining(["cta-missing"]));
    for (const id of ["cta-missing", "form-missing", "risk-reducer-missing", "trust-none"]) expect(a.findings.some((finding) => finding.id === id), id).toBe(false);
    expect(b.scores.overall).toBeLessThan(a.scores.overall);
    expect(b.grade).not.toBe("A");
    expect((await verifyFix({ before_html: honest, after_html: faked, goal: "signup" })).comparison.verdict).toBe("regressed");
    const cleaned = await verifyFix({ before_html: faked, after_html: honest, goal: "signup" });
    expect(cleaned.comparison.verdict).toBe("improved");
    expect(cleaned.notes.join(" ")).toContain("nobody can check");
  });

  it("says it could not look when the CSS is in another file", async () => {
    const out = await audit(page("", "<h1>Bikes</h1><p>Open at eight.</p>", '<link rel="stylesheet" href="/site.css"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter">'));
    expect(out.page.skipped.find((rule) => rule.id === "craft-focus-removed")?.why).toContain("external stylesheet");
    expect(out.passed).not.toContain("Keyboard focus stays visible");
  });

  it("one <article> card does not turn a landing page into an article", async () => {
    const html = page("", `<h1>Bikes</h1><article><h2>News</h2><p>${LONG}</p></article><p>${LONG.repeat(5)}</p>`);
    expect((await auditPage({ html, goal: "signup" })).page.kind).toBe("landing");
  });

  it("counts fixed columns in a page that never adapts", async () => {
    expect(await evidence("fixed-width", GENERIC)).toContain("3 fixed columns on .grid");
  });

  it("survives broken and hostile CSS in bounded time", async () => {
    const started = Date.now();
    for (const css of ["a{".repeat(20_000), `a{font:${"clamp(".repeat(600)}1px}`, ".x{color:var(--x);--x:var(--x)}", "@media{", ":nope(,{color:red}"]) await audit(page(css, "<h1 class='x'>Bikes</h1><a href='/'>Home page</a>"));
    await audit(page("", `<h1>Bikes</h1>${"<div>x".repeat(1000)}`));
    expect(Date.now() - started).toBeLessThan(8000);
  });

  it("publishes the count the site quotes", () => {
    expect(AUDIT_RULE_COUNT).toBe(53);
  });
});
