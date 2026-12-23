import { esc, labelOf } from "./parts";
import { dashboardOf, saleOf } from "./pack-kinds";
import type { PageDoc } from "./types";

/**
 * The pages that do a job: a signed-in dashboard, a checkout and a product
 * page. Each needs parts a landing page does not have, so each is built here
 * from what the pack says it needs (`pack-kinds`). A Studio project has no pack
 * and gets the parts every page of the kind needs, and nothing about another
 * business.
 */

const field = (label: string, name: string, autocomplete: string, extra = "") =>
  `<label class="field">${label}<input type="text" name="${name}" autocomplete="${autocomplete}" ${extra}required></label>`;

/** A choice the buyer makes before paying: a size, a grind, a departure. Real radio buttons, so it works by keyboard and posts with the form. */
function options(doc: PageDoc): string {
  const option = saleOf(doc.brand.seed)?.option;
  if (!option) return "";
  return `<fieldset class="opts"><legend>${esc(option.label)}</legend><div>${option.values
    .map((value, i) => `<label><input type="radio" name="option" value="${esc(value)}"${i === option.chosen ? " checked" : ""}><span>${esc(value)}</span></label>`)
    .join("")}</div></fieldset>`;
}

export const buyForm = (doc: PageDoc): string =>
  `<form class="buy" id="buy" action="#" method="post">${options(doc)}<button class="btn btn-primary" type="submit">${esc(doc.content.cta)}</button></form>`;

export function checkoutSection(doc: PageDoc): string {
  const c = doc.content;
  const sale = saleOf(doc.brand.seed);
  const needs = sale?.needs ?? "none";
  const total = sale?.total ?? c.product.price;
  const address =
    needs === "goods" || needs === "place"
      ? `<fieldset class="group"><legend>${needs === "goods" ? "Delivery address" : "Where the work is"}</legend>${field("Full name", "name", "name")}${field("Address", "address", "street-address")}<div class="pair">${field("Town or city", "city", "address-level2")}${field("Postcode", "postcode", "postal-code")}</div></fieldset>`
      : needs === "free"
        ? `<fieldset class="group"><legend>Your home</legend>${field("Full name", "name", "name")}${field("Address", "address", "street-address")}<label class="field">Phone<input type="tel" name="phone" autocomplete="tel" required></label></fieldset>`
        : "";
  const card =
    needs === "free"
      ? ""
      : `<fieldset class="group"><legend>Payment</legend><label class="field">Card number<input type="text" name="card" inputmode="numeric" autocomplete="cc-number" required></label><div class="pair">${field(
          "Expiry (MM/YY)",
          "expiry",
          "cc-exp",
          'inputmode="numeric" ',
        )}${field("Security code", "cvc", "cc-csc", 'inputmode="numeric" ')}</div>${field("Name on card", "card-name", "cc-name")}</fieldset>`;
  const lines = sale?.lines ?? [];
  const row = (cls: string, label: string, value: string) => `<div class="${cls}"><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
  return `<section class="pay" id="start"><div class="wrap"><form action="#" method="post"><h1>${esc(sale?.checkout ?? "Checkout")}</h1><fieldset class="group"><legend>Contact</legend><label class="field">Email<input type="email" name="email" autocomplete="email" required></label></fieldset>${address}${card}<button class="btn btn-primary" type="submit">${esc(
    sale?.pay ?? `Pay ${total}`,
  )}</button>${c.reassurance.trim() ? `<p class="note">${esc(c.reassurance)}</p>` : ""}</form><aside class="sum" aria-labelledby="sum-h"><h2 id="sum-h">Order summary</h2><p class="sum-name">${esc(c.product.name)}</p><p class="muted">${esc(
    c.product.detail,
  )}</p><dl>${lines.map(([label, value]) => row("sum-row", label, value)).join("")}${row("sum-row total", needs === "free" ? "To pay" : "Total", total)}</dl></aside></div></section>`;
}

/** The signed-in page: what needs doing now, the records, and the account's own facts. Sample content, and the page says so. */
export function dashboardMain(doc: PageDoc): { main: string; links: [string, string][] } | null {
  const d = dashboardOf(doc.brand.seed);
  if (!d) return null;
  const c = doc.content;
  const help = c.faqs.slice(0, 3);
  const top = d.bars ? Math.max(...d.bars.rows.map(([, value]) => value)) : 1;
  const money = d.bars?.unit === "$";
  const bars = d.bars
    ? `<section aria-labelledby="bars-h"><h2 id="bars-h">${esc(d.bars.title)}</h2><ul class="db-bars">${d.bars.rows
        .map(([label, value]) => `<li><span>${esc(label)}</span><i style="width:${Math.max(1.5, (value / top) * 100).toFixed(1)}%"></i><b>${esc(money ? `$${value}` : `${value}${d.bars!.unit ? ` ${d.bars!.unit}` : ""}`)}</b></li>`)
        .join("")}</ul></section>`
    : "";
  const main = `<header class="db-head"><h1>${esc(c.headline)}</h1><p class="db-sample">Sample data</p></header><section class="db-now" aria-labelledby="now-h"><h2 id="now-h">${esc(d.now.label)}</h2><p class="db-value">${esc(d.now.value)}</p><p>${esc(
    d.now.note,
  )}</p><button class="btn btn-primary" type="button">${esc(d.now.action)}</button></section><div class="db-grid"><section id="records" aria-labelledby="rec-h"><h2 id="rec-h">${esc(d.table.title)}</h2><div class="db-scroll"><table class="db-table"><thead><tr>${d.table.head
    .map((cell) => `<th scope="col">${esc(cell)}</th>`)
    .join("")}</tr></thead><tbody>${d.table.rows
    .map(([first, ...rest]) => `<tr><th scope="row">${esc(first)}</th>${rest.map((cell, i) => `<td data-h="${esc(d.table.head[i + 1])}">${esc(cell)}</td>`).join("")}</tr>`)
    .join("")}</tbody></table></div></section><div class="db-side"><section id="account" aria-labelledby="side-h"><h2 id="side-h">${esc(d.side.title)}</h2><dl>${d.side.rows
    .map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`)
    .join("")}</dl></section>${bars}</div></div>${
    help.length ? `<section id="help" aria-labelledby="help-h"><h2 id="help-h">${esc(labelOf(doc, "faq"))}</h2><div class="qa">${help.map((item) => `<details><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`).join("")}</div></section>` : ""
  }`;
  const links: [string, string][] = [["top", "Overview"], ["records", d.table.title], ["account", d.side.title]];
  if (help.length) links.push(["help", "Help"]);
  return { main, links };
}

export const JOB_CSS = `.opts{border:0;margin:1.75rem 0 0;padding:0;min-width:0}.opts legend{padding:0;margin-bottom:.6rem;font-weight:600}
.opts>div{display:flex;flex-wrap:wrap;gap:.5rem}
.opts label{position:relative;display:block;cursor:pointer}.opts input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
.opts span{display:grid;place-items:center;min-width:3rem;min-height:2.75rem;padding:.4rem .95rem;border:1.5px solid color-mix(in srgb,var(--text) 40%,transparent);border-radius:min(var(--r-control),12px)}
.opts input:checked+span{border-color:var(--text);background:var(--text);color:var(--bg)}.opts input:focus-visible+span{outline:2px solid var(--focus);outline-offset:3px}
.buy .btn{margin-top:1.5rem;min-width:min(100%,16rem)}
.pay fieldset{border:0;margin:0;padding:0;min-width:0;display:grid;gap:1rem}.pay legend{padding:0 0 .8rem;font-size:1.2rem;font-weight:600}
.pay form{gap:2rem}.pay form>.btn{justify-self:start}.pay .note{margin-top:-1rem}
.pair{display:grid;gap:1rem;grid-template-columns:repeat(2,minmax(0,1fr))}.field input{width:100%;min-width:0;font-weight:400}
.sum-name{margin-top:1rem!important;color:var(--text)!important;font-weight:600;font-size:1.1rem}.sum dl{margin:1.25rem 0 0}
.sum-row{padding:.65rem 0;margin:0;border-top:1px solid var(--border);font-weight:400}.sum dd{margin:0;text-align:right}.sum .total{border-top-color:var(--text);font-weight:600;font-size:1.15rem;padding-top:.9rem}
.main:has(.db-head){max-width:76rem}
.db-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:.5rem 2rem}.db-sample{color:var(--muted);font-size:.92rem}
.db-now{margin-top:1.75rem!important;padding:clamp(1.25rem,3vw,2.25rem);border-radius:var(--r-card);background:var(--accent);color:var(--accent-text);--focus:var(--accent-text)}
.db-now h2{font-family:var(--font-body);font-size:1rem;margin:0 0 .4rem;text-transform:none;font-weight:600}.db-value{font-family:var(--font-heading);font-weight:var(--w-h);font-size:clamp(1.7rem,3.8vw,3rem);line-height:1.08;letter-spacing:-.02em;margin-bottom:.6rem;max-width:22ch}
.db-now .btn{margin-top:1.4rem;background:var(--accent-text);color:var(--accent);border-color:transparent}.db-now .btn:hover{background:var(--accent-text);opacity:.88}
.db-grid{display:grid;gap:0 clamp(2rem,4vw,3.5rem)}
.db-table{font-size:1rem}.db-table tbody th{font-weight:600}.db-table td{color:var(--muted)}.db-table td:last-child{color:var(--text)}
@media(max-width:620px){.db-table thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.db-table tr{display:grid;padding:.8rem 0;border-bottom:1px solid var(--border)}.db-table :is(tbody th,td){border:0;padding:.05rem 0}}
.db-side dl{margin:0;border-top:1px solid var(--text)}.db-side dl>div{display:flex;justify-content:space-between;gap:1rem;padding:.75rem 0;border-bottom:1px solid var(--border)}.db-side dd{margin:0;text-align:right;font-weight:600}
.db-bars{list-style:none;margin:0;padding:0;display:grid;gap:.55rem}.db-bars li{display:grid;grid-template-columns:5.2rem minmax(0,1fr) 4.6rem;gap:.75rem;align-items:center;font-size:.95rem}.db-bars i{display:block;height:1rem;background:var(--accent);border-radius:0 min(var(--r-control),4px) min(var(--r-control),4px) 0}.db-bars b{font-weight:600;text-align:right;font-variant-numeric:tabular-nums}
@media(min-width:1080px){.db-grid{grid-template-columns:minmax(0,1.7fr) minmax(0,1fr)}}`;
