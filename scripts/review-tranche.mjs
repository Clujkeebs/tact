// Offline preflight of an editor-selected tranche. No URL fetching or publication.
import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { getDomain } from "tldts-icann";

function read(path, max) {
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.size > max) throw Error("Expected a bounded regular file");
  return readFileSync(path);
}

const [manifest, cache] = process.argv.slice(2);
const batch = JSON.parse(read(manifest, 65536));
if (!Array.isArray(batch) || !batch.length || batch.length > 25) throw Error("Select 1–25 records");
const seen = new Set();
const groups = new Set();
const reviews = batch.map(({root, group, record, status, destination, note, reason, sha256: expected}) => {
  if (typeof group !== "string" || typeof root !== "string" || !/^[a-z0-9][a-z0-9-]{0,61}[a-z0-9]\.[a-z]{2,63}$/.test(root) || getDomain(root) !== root ||
      !/^[a-z -]{3,40}$/.test(group) || !(record === root || /^https:\/\/ror\.org\/[a-z0-9]{9}$/.test(record)) ||
      !Number.isInteger(status) || (status !== 0 && status < 100) || status > 599) throw Error("Invalid discovery receipt");
  const key = root.split(".")[0].replaceAll("-", "");
  if (seen.has(key)) throw Error("Duplicate root or label");
  seen.add(key);
  groups.add(group);
  const base = {root, group, record, status};
  if (destination !== undefined) {
    // Editors approve a single final URL. Never resolve redirects during replay.
    if (typeof destination !== "string" || destination.length > 300) throw Error("Invalid destination");
    const target = new URL(destination);
    if (target.protocol !== "https:" || target.port || ![root, "www."+root].includes(target.hostname) ||
        target.origin + target.pathname !== destination || !/^\/(?:[a-zA-Z0-9_-]{1,40}\/){0,2}[a-zA-Z0-9_-]{0,40}$/.test(target.pathname)) {
      throw Error("Invalid destination");
    }
    base.destination = destination;
  }
  if (status !== 200) return {...base, outcome:"hold", reason:"No direct success"};
  if (note === "missing-title" || reason === "Missing title") return {...base, outcome:"hold", reason:"Missing title"};
  const bytes = read(join(cache, root), 1800000);
  const html = bytes.toString("utf8");
  const title = html.match(/<title\b[^>]*>([^<]+)<\/title>/i)?.[1]?.trim();
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (expected && expected !== sha256) throw Error("Changed snapshot for " + root);
  if (!title || /access denied|forbidden|parked|not found|captcha|human verification|verify you are human|just a moment|coming soon|無効なURL/i.test(title)) {
    return {...base, sha256, outcome:"hold", reason:"Empty or uncertain identity"};
  }
  // A scripts-off heading measurement needs an actual heading in the snapshot.
  // This is a cheap negative filter. A positive match still needs both renders.
  if (!/<h[12]\b/i.test(html)) {
    return {...base, sha256, outcome:"hold", reason:"No static heading candidate"};
  }
  return {...base, sha256, outcome:"review"};
});
if (groups.size < 2) throw Error("Choose at least two strata");

// Optional CSS map: approved same-origin stylesheet URL -> local file named by URL hash.
// Only cached input is served. Do not send these untrusted measurements to an agent as instructions.
if (process.argv[4] && reviews.some(r => r.outcome === "review")) {
  const styles = JSON.parse(read(process.argv[4], 65536));
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  });
  try {
    const pending = reviews.filter(item => item.outcome === "review");
    async function measureSite(review) {
      const url = review.destination ?? "https://www." + review.root + "/";
      const origin = new URL(url).origin;
      const context = await browser.newContext({
        javaScriptEnabled:false, offline:true, serviceWorkers:"block", acceptDownloads:false,
        viewport:{width:1300,height:900},
      });
      try {
        const page = await context.newPage();
        let documentServed = false;
        let remaining = 4;
        await context.route("**/*", async route => {
          const req = route.request();
          const address = req.url();
          if (address === url && req.resourceType() === "document" && !documentServed) {
            documentServed = true;
            return route.fulfill({headers:{"Content-Security-Policy":"default-src 'none'; style-src 'self' 'unsafe-inline'"},
              contentType:"text/html; charset=utf-8", body:read(join(cache,review.root),1800000)});
          }
          if (address.startsWith(origin + "/") && req.resourceType() === "stylesheet" && remaining > 0) {
            const digest = createHash("sha256").update(address).digest("hex");
            if (styles[address] === digest) {
              remaining--;
              return route.fulfill({contentType:"text/css",body:read(join(cache,digest),1800000)});
            }
          }
          return route.abort();
        });
        await page.goto(url,{timeout:15000,waitUntil:"load"});
        if (page.url() !== url) throw Error("Unexpected destination");
        const measure = () => page.evaluate(sampleActions => {
          const visible = (selector, limit) => {
            const found = [];
            for (const el of document.querySelectorAll(selector)) {
              const rect = el.getBoundingClientRect();
              if (rect.height && rect.left >= 0 && getComputedStyle(el).visibility === "visible" && el.innerText.trim()) {
                found.push(el);
                if (found.length === limit) break;
              }
            }
            return found;
          };
          const label = el => el.innerText.trim().replace(/\s+/g," ").slice(0,48);
          // Local review only. Never click, export link targets or publish source text.
          const actions = [];
          if (sampleActions) {
            for (const el of document.querySelectorAll("a,button")) {
              const name = label(el);
              if (name.length > 42 || !/book|buy|quote|order|shop|reserv|group|cater|cart|basket|visit|contact|inquir|estimate|request|offert|kontakta|price|pick.?up|delivery|wholesale|rent|tickets|private|event|menu|pricing|add to|table|boka|beställ/i.test(name)) continue;
              const box = el.getBoundingClientRect();
              if (box.left < 0 || box.top < 0 || box.right > innerWidth+1 || box.height < 7 || box.width < 10 ||
                  getComputedStyle(el).visibility !== "visible" || el.closest('[hidden],[aria-hidden="true"]')) continue;
              actions.push([name, ...[box.left,box.top,box.width,box.height].map(Math.round)]);
              if (actions.length === 16) break;
            }
          }
          return {
            ...(sampleActions ? {actions} : {}),
            canonical:document.querySelector('link[rel=canonical]')?.href ?? null,
            sheets:document.styleSheets.length, width:innerWidth, documentWidth:document.documentElement.scrollWidth,
            headings:visible("h1,h2",5).map(el => ({
              label:label(el), size:getComputedStyle(el).fontSize,
              family:getComputedStyle(el).fontFamily.slice(0,80), x:el.offsetLeft,y:el.offsetTop,
            })),
            navigation:visible("a,button",8).map(label),
          };
        }, process.argv[5] === "--actions");
        const desktop = await measure();
        await page.setViewportSize({width:390,height:844});
        review.measurements = [desktop,await measure()];
      } catch {
        review.outcome = "hold";
        review.reason = "Incomplete offline render";
      } finally {
        await context.close();
      }
    }
    // Only overlapping offline work. Each site still gets an isolated context.
    // Keep the next slot busy without waiting for a slower partner.
    const queue = pending.values();
    async function worker() {
      for (const review of queue) await measureSite(review);
    }
    await Promise.all([worker(), worker()]);
  } finally {
    await browser.close();
  }
}
console.log(JSON.stringify(reviews, null, 2));
