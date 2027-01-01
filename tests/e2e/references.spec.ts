import reviewed from "../../src/data/reviewed-screens.json";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

test("browse real references, compare a mobile pattern and hand off without transmitting notes", async ({page, context, baseURL}) => {
  await context.addCookies([{ name:"tact_analytics_consent", value:"denied", url:baseURL! }]);
  await context.grantPermissions(["clipboard-read","clipboard-write"]);
  const sent: string[] = [];
  page.on("request", req => {
    if ((req.url() + req.postData()).includes("LOCAL_EXAMPLE") || new URL(req.url()).hostname === "www.apple.com") sent.push(req.url());
  });
  for (const [width,height] of [[375,812],[820,1180],[1280,800]]) {
    await page.setViewportSize({width,height});
    await page.goto("/references?collection=notes");
    await page.getByLabel("Industry").selectOption("Hardware");
    await page.getByRole("button", {name:"Filter", exact:true}).click();
    await expect(page.getByRole("status").filter({hasText:"Showing 1 of"})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.getByRole("link",{name:/Study & agent brief for Apple/}).click();
    await expect(page.getByRole("link",{name:/Open original site/})).toHaveAttribute("href","https://www.apple.com/newsroom/2026/09/apple-unveils-iphone-duo/");
    await expect(page.getByText("Phone layout", {exact:true})).toBeVisible();
    await expect(page.locator("main pre")).toContainText("measures");
    for (const label of ["Interaction","Scroll & 3D","Page structure","Navigation","Calls to action"]) {
      await page.getByRole("button",{name:label,exact:true}).click();
      await expect(page.locator("main pre")).toContainText(label + " /");
    }
    await page.getByLabel("Proposed label").fill("LOCAL_EXAMPLE");
    await page.getByRole("button",{name:"Copy DESIGN.md"}).click();
    await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toContain("LOCAL_EXAMPLE");
    const brief = await page.evaluate(()=>navigator.clipboard.readText());
    expect(brief).toContain("palette, voice");
    expect(brief).toContain("Proof still needed");
    expect(brief).toContain("Tradeoff");
    expect(brief).toContain("https://www.apple.com/");
    expect(brief.length).toBeLessThan(1800);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }
  expect(sent).toEqual([]);
});

test("old template links explain retirement and no longer serve generated documents", async ({page, request}) => {
  const slug = "saas-landing--coffee--signature";
  await page.goto("/templates/" + slug);
  await expect(page.getByRole("heading",{name:"Generated templates have been retired"})).toBeVisible();
  // Permanent: a temporary redirect kept search engines coming back for pages that are gone.
  const moved = await request.get("/templates/" + slug, {maxRedirects: 0});
  expect(moved.status()).toBe(308);
  expect(moved.headers().location).toMatch(/\/templates$/);
  for (const url of ["/templates/"+slug+"/html","/api/v1/templates","/api/v1/templates/"+slug]) {
    expect((await request.get(url)).status()).toBe(410);
  }
});

test("reference suggestions open a blank public proposal without forwarding search context", async ({page, context, baseURL}) => {
  await context.addCookies([{name:"tact_analytics_consent", value:"denied", url:baseURL!}]);
  const outbound: string[] = [];
  await page.route("https://github.com/**", async route => {
    const req = route.request();
    outbound.push([req.method(), req.url(), req.headers().referer, req.postData()].join("|"));
    await route.fulfill({status:204});
  });
  await page.goto("/references?q=LOCAL_TEST");
  await expect(page.getByText(/GitHub issues are public/)).toBeVisible();
  const link = page.getByRole("link", {name:"Suggest on GitHub"});
  for (const width of [375,820]) {
    await page.setViewportSize({width,height:900});
    expect(await link.evaluate(el => el.getBoundingClientRect().height >= 44 && el.getBoundingClientRect().right <= innerWidth)).toBe(true);
  }
  expect(outbound).toEqual([]);
  await link.click();
  await expect.poll(()=>outbound).toEqual(["GET|https://github.com/Clujkeebs/tact/issues/new?template=reference.yml||"]);
});

test("source evidence stays separate from proposals across search and direct visits", async ({page,context,baseURL}) => {
  await context.addCookies([{name:"tact_analytics_consent", value:"denied", url:baseURL!}]);
  for (const [width,height] of [[375,812],[820,1180]]) {
    await page.setViewportSize({width,height});
    await page.goto("/references?collection=notes");
    await page.getByRole("link",{name:/All studies/}).click();
    const all = await page.locator('main article a[href^="/references/"]').count();
    expect(all).toBeGreaterThanOrEqual(14);
    await page.getByRole("search").getByRole("textbox").fill("metmuseum.org");
    await page.getByRole("button", {name:"Filter",exact:true}).click();
    await expect(page.getByRole("status").filter({hasText:"Showing 1 of"})).toBeVisible();
    await page.getByRole("link",{name:/Study & agent brief for .*Metropolitan Museum/}).click();
    await expect(page).toHaveURL(/references\/met$/);
    await expect(page.getByRole("link",{name:/Open original/})).toHaveAttribute("href","https://www.metmuseum.org/");
    await expect(page.getByText("Editorial proposal · untested")).toBeVisible();
    await expect(page.locator("main pre")).toContainText("Proposed adaptation (untested)");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.goto("/references/python");
    await expect(page.getByRole("heading",{name:"Python",exact:true})).toBeVisible();
    await expect(page.locator("main pre")).toContainText("Observed with scripts off");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }
});

test("publisher studies keep source filters, attribution and limits on mobile", async ({page,context,baseURL}) => {
  await context.addCookies([{name:"tact_analytics_consent", value:"denied", url:baseURL!}]);
  await context.grantPermissions(["clipboard-read","clipboard-write"]);
  for (const width of [375,820,1280]) {
    await page.setViewportSize({width,height:900});
    await page.goto("/references?collection=notes");
    await page.locator('select[name="origin"]').selectOption("publisher");
    await page.getByRole("button", {name:"Filter",exact:true}).click();
    await page.getByRole("link",{name:"Next",exact:true}).click();
    await expect(page).toHaveURL(/origin=publisher.*page=2/);
    await expect(page.locator("main")).toContainText("Page 2 of");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.getByRole("search").getByRole("textbox").fill("kagi.com");
    await page.getByRole("button", {name:"Filter",exact:true}).click();
    await page.locator('main a[href="/references/kagi"]').click();
    await expect(page.getByRole("link",{name:/Read the source guide/})).toHaveAttribute("href","https://opendesignmd.com/designs/kagi/DESIGN.md");
    await expect(page.locator("main")).toContainText("MIT license");
    await expect(page.locator("main")).not.toContainText("Observed with scripts off");
    await page.getByRole("button",{name:"Copy DESIGN.md"}).click();
    await expect(page.getByRole("button",{name:"Copied",exact:true})).toBeVisible();
    const text = await page.evaluate(()=>navigator.clipboard.readText());
    const download = page.getByRole("link",{name:"Download brief"});
    await expect(download).toHaveAttribute("download","kagi-DESIGN.txt");
    expect(await download.getAttribute("href")).toBe("data:text/plain;charset=utf-8,"+encodeURIComponent(text));
    for (const part of ["https://opendesignmd.com","https://www.tactmcp.com/reference-notice.txt","/kagi/DESIGN.md","not rechecked","Tradeoff","Proof still needed"]) expect(text).toContain(part);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }
});

test("live links lead every card and Shuffle uses multiple pages of the filtered set", async ({page,context,baseURL}) => {
  await context.addCookies([{name:"tact_analytics_consent",value:"denied",url:baseURL!}]);
  const cards = page.locator('main article a[href^="/references/"]');
  const links = () => cards.evaluateAll(els=>els.map(el=>el.getAttribute("href")!));
  for (const [width,height] of [[390,844],[820,1180],[1180,820]]) {
    await page.setViewportSize({width,height});
    await page.goto("/references?collection=notes&origin=publisher");
    await cards.last().scrollIntoViewIfNeeded();
    expect(await cards.evaluateAll(els=>els.every(el=>{
      const card = el.closest("article");
      const live = card?.querySelector("a");
      return live?.href.startsWith("https://") && live.textContent?.includes("Open live site") &&
        !card?.querySelector("img, svg, iframe, image") && el.getBoundingClientRect().height >= 44;
    }))).toBe(true);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await expect(page.locator('main a[href="#suggest"]')).toBeVisible();
    const shuffle = page.getByRole("button",{name:"Shuffle"});
    expect(await shuffle.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  }
  const before = await links();
  await page.getByRole("link",{name:"Next",exact:true}).click();
  await expect(page).toHaveURL(/page=2/);
  const all = [...before,...await links()];
  const button = page.getByRole("button",{name:"Shuffle"});
  await button.focus();
  await button.press("Enter");
  await expect(page).toHaveURL(/origin=publisher.*seed=\d+/);
  await expect(page.getByRole("status").filter({hasText:"Shuffled"})).toBeVisible();
  const first = await links();
  expect(first).not.toEqual(before);
  await page.reload();
  expect(await links()).toEqual(first);
  const seed = new URL(page.url()).searchParams.get("seed");
  await page.getByRole("link",{name:"Next",exact:true}).click();
  await expect(page).toHaveURL(/page=2/);
  expect(new URL(page.url()).searchParams.get("seed")).toBe(seed);
  const shuffled = [...first,...await links()];
  expect(new Set(shuffled).size).toBe(48);
  expect(shuffled.some(url => !all.includes(url))).toBe(true);
  await page.setViewportSize({width:390,height:844});
  await page.goto("/references?collection=notes&origin=publisher&q=evilmartians.com");
  await page.locator('main a[href="/references/evilmartians"]').click();
  await expect(page.locator("main")).toContainText("Automated selection");
  await expect(page.locator("main pre")).toContainText("Link and title checked");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

test("first-party studies preserve evidence and a local brief on a tablet", async ({page,context,baseURL}) => {
  await context.addCookies([{name:"tact_analytics_consent",value:"denied",url:baseURL!}]);
  await page.setViewportSize({width:820,height:1180});
  await page.goto("/references?collection=notes&origin=direct&q=redcross.fi");
  const card = page.locator('main a[href="/references/redcross"]');
  await expect(card).toContainText("Study & agent brief");
  await card.click();
  await expect(page.getByRole("link",{name:/Open original/})).toHaveAttribute("href","https://www.redcross.fi/");
  await expect(page.getByText("Phone layout",{exact:true})).toBeVisible();
  await expect(page.locator("main pre")).toContainText("Observed with scripts off");
  await expect(page.locator("main pre")).toContainText("Proof still needed");
  await expect(page.locator("main")).not.toContainText("Reported by OpenDesignMD");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

test("the link directory is opt-in and isolated from study search", async ({page,context,baseURL}) => {
  await context.addCookies([{name:"tact_analytics_consent",value:"denied",url:baseURL!}]);
  const outbound: string[] = [];
  page.on("request", req => { if (new URL(req.url()).hostname === "www.brown.edu") outbound.push(req.url()); });
  for (const width of [390,820]) {
    await page.setViewportSize({width,height:900});
    await page.goto("/references?collection=notes&q=brown.edu");
    await expect(page.getByRole("status").filter({hasText:"No matches"})).toBeVisible();
    const summary = page.locator("main summary").filter({hasText:"Explore real sites"});
    if (Date.now() >= Date.parse("2027-01-21")) {
      await expect(page.locator('a[href="https://www.brown.edu/"]')).toHaveCount(0);
      continue;
    }
    const link = page.getByRole("link",{name:/Brown University/});
    await expect(link).toBeHidden();
    await summary.focus();
    await summary.press("Enter");
    await expect(link).toHaveAttribute("href","https://www.brown.edu/");
    await expect(link).toHaveAttribute("rel",/noreferrer/);
    expect(await link.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1)).toBe(true);
  }
  expect(outbound).toEqual([]);
});

for (const [slug,domain,action,tradeoff,source] of [
  ["sfmoma","sfmoma.org","Find an exhibition","returning members","https://www.sfmoma.org/"],
  ["wellways","wellways.org","Find a local service","contact the service team","https://www.wellways.org/"],
  ["marintransit","marintransit.gov","Check route alerts","live arrival","https://marintransit.gov/"],
  ["enapter","enapter.com","Compare models","suitable model","https://enapter.com/en/"],
  ["nspower","nspower.ca","Check outage status","reporting one","https://www.nspower.ca/"],
  ["macba","macba.cat","Compare tours","different dates","https://www.macba.cat/ca/"],
  ["chipotle","chipotle.com","Compare group options","who pays","https://www.chipotle.com/"],
  ["protolabs","protolabs.com","Compare quote routes","production quantity","https://www.protolabs.com/"],
  ["gregoryscoffee","gregoryscoffee.com","Compare cafe orders","overshadow catering","https://gregoryscoffee.com/"],
  ["nordicmuseum","nordicmuseum.org","Plan museum admission","increasing text size","https://nordicmuseum.org/"],
]) {
  test("turn "+slug+" into a source-linked brief on a tablet", async ({page,context,baseURL}) => {
    await context.addCookies([{name:"tact_analytics_consent",value:"denied",url:baseURL!}]);
    await context.grantPermissions(["clipboard-read","clipboard-write"]);
    await page.setViewportSize({width:820,height:1180});
    await page.goto("/references?collection=notes&origin=direct&q="+domain);
    const card = page.locator('main a[href="/references/'+slug+'"]');
    await expect(card).toContainText("Study & agent brief");
    await card.click();
    await page.getByRole("button",{name:"Calls to action",exact:true}).click();
    await page.getByLabel("Proposed label").fill(action);
    await page.getByRole("button",{name:"Copy DESIGN.md"}).click();
    await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toContain(action);
    const brief = await page.evaluate(()=>navigator.clipboard.readText());
    for (const phrase of ["Calls to action /",source,"Observed with scripts off","Tradeoff",tradeoff,"Proof still needed","No approval to deploy"]) {
      expect(brief).toContain(phrase);
    }
    expect(brief.length).toBeLessThan(1800);
  });
}

test("compare catering actions on a phone and a tablet without opening the provider",async ({page})=>{
  const requests:string[]=[];
  page.on("request",req=>{if(new URL(req.url()).hostname.endsWith("chipotle.com"))requests.push(req.url())});
  await page.goto("/references/chipotle");
  const diagram=page.locator("main figure");
  for(const width of [390,820]){
    await page.setViewportSize({width,height:900});
    await expect(diagram).toContainText("Where the actions sit");
    await expect(diagram).toContainText("370 × 60px");
    await expect(diagram).toContainText("288 × 60px");
    const fractions=await diagram.locator('[aria-hidden="true"] > div').evaluateAll(bars=>
      bars.map(bar=>bar.getBoundingClientRect().width/bar.parentElement!.getBoundingClientRect().width));
    expect(fractions).toHaveLength(4);
    expect(fractions[0]).toBeCloseTo(370/1300,2);
    expect(fractions[1]).toBeCloseTo(288/390,2);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  }
  expect(requests).toEqual([]);
});

test("the live catalog's final shuffled page agrees with sitemap membership", async ({page,context,baseURL,request}) => {
  await context.addCookies([{name:"tact_analytics_consent",value:"denied",url:baseURL!}]);
  await page.setViewportSize({width:820,height:1180});
  const xml = await (await request.get("/sitemap-references.xml")).text();
  const paths = [...xml.matchAll(/<loc>[^<]*(\/references\/[a-z0-9-]+)<\/loc>/g)].map(m=>m[1]);
  expect(new Set(paths).size).toBe(paths.length);
  await page.goto("/references?collection=notes");
  const total = Number((await page.getByRole("link",{name:/^All studies \(\d+\)$/}).innerText()).match(/\d+/)![0]);
  const last = Math.ceil(total / 24);
  expect(last).toBeGreaterThan(1);
  await page.goto("/references?collection=notes&seed=731324&page="+(last-1));
  const cards = page.locator('main article a[href^="/references/"]');
  const links = () => cards.evaluateAll(els=>els.map(el=>el.getAttribute("href")!));
  const previous = await links();
  expect(previous).toHaveLength(24);
  const next = page.getByRole("link",{name:"Next",exact:true});
  await next.click();
  await expect(page).toHaveURL(url=>url.searchParams.get("page")===String(last) && url.searchParams.get("seed")==="731324");
  await expect(next).toHaveCount(0);
  const end = await links();
  expect(end).toHaveLength(total-24*(last-1));
  const unique = new Set([...previous,...end]);
  expect(unique.size).toBe(24+end.length);
  // A study is in the sitemap exactly when its own page lets search engines index it.
  for (const link of unique) {
    const noindex = /<meta name="robots" content="[^"]*noindex/.test(await (await request.get(link)).text());
    expect(paths.includes(link), link).toBe(!noindex);
  }
  await page.getByRole("link",{name:"Previous",exact:true}).click();
  await expect.poll(links).toEqual(previous);
});

test("product picks open the official site separately from a stable study", async ({page,context}) => {
  const ikea = "https://www.ikea.com/us/en/";
  const outbound: string[] = [];
  await context.route("https://www.ikea.com/**", route => {
    outbound.push(route.request().url());
    return route.fulfill({contentType:"text/plain",body:"Fixture only"});
  });
  for (const width of [390,820]) {
    await page.setViewportSize({width,height:1000});
    await page.goto("/references");
    const cards = page.locator("main article");
    await expect(cards).toHaveCount(28+reviewed.length);
    const order = () => cards.getByRole("link",{name:/Open live site/}).evaluateAll(els=>els.map(el=>el.getAttribute("href")));
    const first = await order();
    await expect(cards.locator("svg,iframe")).toHaveCount(0);
    await expect(cards.locator("img")).toHaveCount(28+reviewed.length);
    await expect(page.getByText(`${15+reviewed.length} products · 2 demos · ${56+reviewed.length+reviewed.filter(r=>r.record.catalog?.compact).length} screenshots`)).toBeVisible();
    expect(new Set(first).size).toBe(28+reviewed.length);
    await expect(page.getByText(/Live link only/)).toHaveCount(0);
    await expect(cards.locator("img[loading=lazy]")).toHaveCount(24+reviewed.length);
    for (const img of await cards.locator("img").all()) await img.scrollIntoViewIfNeeded();
    await expect.poll(() => cards.locator("img").evaluateAll(images => images.every(img => img instanceof HTMLImageElement && img.naturalWidth === Number(img.getAttribute("width")) && img.naturalHeight === Number(img.getAttribute("height"))))).toBe(true);
    await page.getByRole("button",{name:"Shuffle"}).click();
    await expect(page).toHaveURL(/seed=/);
    expect(await order()).not.toEqual(first);
    await page.getByRole("search").getByRole("textbox").fill("ikea.com");
    await page.getByRole("button",{name:"Filter",exact:true}).click();
    await expect(cards).toHaveCount(0);
    await expect(page.getByText(/No matching screenshots/)).toBeVisible();
    await page.goto("/references?collection=notes&q=ikea.com");
    await expect(cards).toHaveCount(1);
    await expect(cards.locator("img")).toHaveCount(0);
    const primary = cards.getByRole("link",{name:/Open live site/});
    await expect(primary).toHaveAttribute("href",ikea);
    await expect(primary).toHaveAttribute("rel",/noreferrer/);
    await expect(cards.getByRole("link",{name:/Study & agent brief/})).toHaveAttribute("href","/references/ikea");
    const popup = context.waitForEvent("page");
    await cards.getByRole("heading").click();
    await (await popup).close();
    await cards.getByRole("link",{name:/Study & agent brief/}).click();
    await expect(page).toHaveURL(/references\/ikea$/);
    await expect(page.locator("main pre")).toContainText(ikea);
    await expect(page.getByText("Style study",{exact:true})).toHaveCount(0);
  }
  expect(outbound).toEqual([ikea,ikea]);
});

test("a selected publisher guide changes the actual comparison prompt and keeps the brand", async ({page,context,baseURL})=>{
  await context.addCookies([{name:"tact_analytics_consent",value:"denied",url:baseURL!}]);
  await context.grantPermissions(["clipboard-read","clipboard-write"]);
  await page.setViewportSize({width:390,height:844});
  await page.goto("/references/railway");
  await page.getByRole("link",{name:"Use in redesign"}).click();
  const brand = page.getByLabel("Brand",{exact:true});
  await brand.fill("Example Design");
  const copy = page.getByRole("button",{name:"Copy three-option prompt"});
  await copy.click();
  const first = await page.evaluate(()=>navigator.clipboard.readText());
  expect(first).toContain("Example Design");
  expect(first).toContain("https://opendesignmd.com/designs/railway/DESIGN.md");
  expect(first).not.toContain("ikea.com");
  await page.getByLabel("Compare another product").selectOption("tact-plans");
  await page.getByRole("link",{name:"Add comparison"}).click();
  await expect(page.getByRole("complementary",{name:"Selected references"})).toContainText("Tact · Plans");
  await expect(brand).toHaveValue("Example Design");
  await copy.click();
  const second = await page.evaluate(()=>navigator.clipboard.readText());
  expect(second).toContain("https://www.tactmcp.com/pricing");
  expect(second).toContain("tact-plans-390.webp");
  await expect(page.getByRole("complementary",{name:"Selected references"}).locator("img")).toHaveCount(2);
  expect(second).toContain("Example Design");
  expect(second).not.toContain("Use no external references.");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

test("phone search only presents decoded captures and a failed asset removes its card",async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  let asked = 0;
  await page.route("**/captures/tcg-390.webp", route=>{ asked += 1; return route.abort(); });
  await page.goto("/references?collection=all&device=phone");
  // The failing upload image may be below the lazy-load boundary after editorial sorting.
  // A lazy image is asked for only after the browser has drawn it in view, so wait for that before scrolling back.
  await page.evaluate(()=>document.querySelector('img[src="/captures/tcg-390.webp"]')?.scrollIntoView({behavior:"instant"}));
  await expect.poll(()=>asked).toBeGreaterThan(0);
  await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
  await expect(page.getByRole("status").filter({hasText:"Some screenshots could not load"})).toContainText("19 screens");
  await expect(page.locator("main article")).toHaveCount(19);
  for (const img of await page.locator("main article img").all()) await img.scrollIntoViewIfNeeded();
  await expect.poll(()=>page.locator("main article img").evaluateAll(images=>images.every(
    img=>img instanceof HTMLImageElement && img.naturalWidth===390 && img.naturalHeight===844))).toBe(true);
  await page.getByRole("search").getByRole("textbox").fill("editor");
  await page.getByRole("button",{name:"Filter",exact:true}).click();
  await expect(page.locator("main article")).toHaveCount(1);
  await page.getByRole("link",{name:/Study & agent brief/}).click();
  await expect(page.locator("main pre")).toContainText("tact-prompts-390.webp");
  await expect(page.locator("main pre")).toContainText("Tradeoff");
});

test("guide metadata stays outside the phone gallery and calculator handoff",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/references?device=phone&q=calculator");
  await expect(page.locator("main article img")).toHaveAttribute("src","/captures/tcg-profit-390.webp");
  await page.getByRole("link",{name:/Study & agent brief/}).click();
  await expect(page.locator("main pre")).toContainText("tcg-profit-390.webp");
  await page.goBack();
  await page.getByRole("link",{name:/Guide links · unreviewed/}).click();
  await expect(page.getByRole("status")).toContainText("631 links");
  await expect(page.locator("main img,main article")).toHaveCount(0);
  await page.getByRole("link",{name:"Next",exact:true}).click();
  await expect(page.getByRole("status")).toContainText("Page 2");
  await page.getByRole("textbox",{name:"Search guide links"}).fill("agentation.dev");
  await page.getByRole("search").getByRole("button").click();
  await expect(page.getByRole("link",{name:/agentation.dev/})).toHaveAttribute("href","https://opendesignmd.com/designs/agentation-dev/DESIGN.md");
  await expect(page.getByText("Use in redesign")).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("desktop product screens carry licenses through the tablet handoff and stay out of phone results",async({page})=>{
  await page.setViewportSize({width:820,height:1100});
  await page.goto("/references?q=wordpress&device=phone");
  await expect(page.locator("main article")).toHaveCount(0);
  await page.getByRole("link",{name:"Check desktop screens."}).click();
  await expect(page.locator("main article img")).toHaveAttribute("src","/app-screens/wordpress.png");
  await page.getByRole("link",{name:/Study & agent brief/}).click();
  await expect(page.locator("main figure img")).toHaveCount(1);
  await expect(page.locator("main pre")).toContainText("Desktop screenshot only");
  await expect(page.locator("main pre")).not.toContainText("1300px");
  await page.getByRole("link",{name:"Use in redesign"}).click();
  const selected = page.getByRole("complementary",{name:"Selected references"});
  await expect(selected.locator("img")).toHaveCount(1);
  await expect(selected).toContainText("GPL-2.0-or-later");
  await expect(selected).toContainText("oldid=1267223002");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(820);
});

test("capacity and confirmation remix keeps the last seat readable and cancellation reversible",async({page})=>{
  for(const width of [390,820,1440]) {
    await page.setViewportSize({width,height:900});
    await page.setContent(readFileSync("examples/seat-release.html","utf8"));
    await expect(page.getByText("1 seat available")).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
    const open=page.getByRole("button",{name:"Release seat"});
    await open.click();
    await expect(page.getByText("Keep my seat")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(open).toBeFocused();
    await expect(page.getByText("23 reserved · 24 total")).toBeVisible();
    await open.click();
    await page.getByText("Release 1 seat").click();
    await expect(page.getByText("2 seats available")).toBeVisible();
    await expect(open).toHaveCount(0);
    await page.goto("about:blank");
  }
});

test("task filters and compact examples carry the right view to redesign",async ({page})=>{
  await page.setViewportSize({width:820,height:1100});
  await page.goto("/references");
  const nav=page.getByRole("navigation",{name:"Browse by task"});
  await nav.getByText("Onboarding").click();
  await expect(page.locator("main article").first()).toContainText("Client setup");
  await nav.getByText("Compact").click();
  await expect(page.locator("main article")).toHaveCount(2);
  await page.getByRole("link",{name:/Use in redesign for GNOME Calendar/}).click();
  const chosen=page.getByRole("complementary",{name:"Selected references"});
  await expect(chosen.getByRole("img",{name:/compact window/})).toHaveAttribute("width","410");
  await expect(chosen).toContainText("capture date unknown");
  await expect(chosen).toContainText("day-by-day agenda");
});

test("checkout demo preserves tablet selection and exposes validation without a transaction",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/references");
  await page.getByRole("navigation",{name:"Browse by task"}).getByText("Checkout").click();
  await expect(page).toHaveURL(/q=checkout/);
  await expect(page.locator("main article")).toHaveCount(1);
  await page.getByRole("link",{name:"Tablet",exact:true}).click();
  await expect(page).toHaveURL(/device=tablet.*q=checkout/);
  await expect.poll(()=>page.locator("main article img").evaluate(img=>new URL((img as HTMLImageElement).src).pathname)).toBe("/commerce/basket-820.webp");
  await page.getByRole("link",{name:/Study & agent brief/}).click();
  const viewer=page.locator("main figure");
  await expect(viewer.getByRole("button",{name:/tablet/i})).toHaveAttribute("aria-pressed","true");
  await viewer.getByText("Payment fields",{exact:true}).click();
  await expect.poll(()=>viewer.locator("img").evaluate(img=>new URL((img as HTMLImageElement).src).pathname)).toBe("/commerce/payment-820.webp");
  await viewer.getByText("Field errors",{exact:true}).click();
  await viewer.getByRole("button",{name:/phone/i}).press("Enter");
  await expect.poll(()=>viewer.locator("img").evaluate(img=>new URL((img as HTMLImageElement).src).pathname)).toBe("/commerce/errors-390.webp");
  await expect.poll(()=>viewer.locator("img").evaluate(img=>img instanceof HTMLImageElement && img.naturalWidth)).toBe(390);
  await expect(page.locator("main pre")).toContainText("No live transaction");
  await viewer.getByText("Compare plan layouts").click();
  await expect.poll(()=>page.locator("main figure img").evaluate(img=>new URL((img as HTMLImageElement).src).pathname)).toBe("/commerce/pricing-390.webp");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
