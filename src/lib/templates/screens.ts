import { esc } from "./escape";

/**
 * What each software pack's first screen shows. A budgeting app opens on a
 * number, a code review tool on a thread, a security scanner on a list of
 * findings: the picture in the hero is the product, not a window with charts
 * in it. Everything in these is sample content and the screen says so.
 *
 * Found through the template's seed, like the pack labels, so a Studio project
 * never inherits another product's screen: it gets the plain sketch in `parts`.
 */

type Row = string[];

type Demo =
  /** A table with an optional headline figure. The last column is a state, set in the text colour. */
  | { kind: "table"; title: string; figure?: [label: string, value: string]; head: Row; rows: Row[] }
  | { kind: "thread"; title: string; context: string; notes: [who: string, said: string][]; link: string }
  | { kind: "draft"; title: string; lines: [text: string, source: number][]; sources: string[] }
  | { kind: "player"; title: string; note: string; at: string; length: string; played: number; next: Row[] }
  | { kind: "funnel"; title: string; bars: [label: string, value: number][]; note: string };

const DEMOS: Record<string, Demo> = {
  devtools: {
    kind: "thread",
    title: "Add saved addresses to checkout",
    context: "saved-addresses into main, 6 files changed",
    link: "saved-addresses.preview",
    notes: [
      ["Preview", "Built from the latest commit. Seeded with the checkout fixtures."],
      ["Mara, on the address card", "The second line wraps under the radio button at phone width."],
      ["Theo", "Fixed in the last push. Same link, reload it."],
    ],
  },
  "ai-assistant": {
    kind: "draft",
    title: "Cycling to school: briefing, draft 2",
    lines: [
      ["More children rode to school in the months after the protected lanes opened.", 1],
      ["Parents had named traffic at two junctions as the main reason for driving.", 2],
      ["The scheme cost less than the council had planned.", 0],
    ],
    sources: ["Council travel survey, page 14", "Parent interviews, spring"],
  },
  budgeting: {
    kind: "table",
    title: "Today",
    figure: ["Safe to spend", "$42"],
    head: ["Before payday", "Amount", ""],
    rows: [["Rent", "$1,150", "Set aside"], ["Phone", "$28", "Set aside"], ["Electricity", "$64", "Due Friday"], ["Lisbon in June", "$90", "Goal"]],
  },
  accounting: {
    kind: "table",
    title: "April, ready to close",
    head: ["Payee", "Amount", "Receipt"],
    rows: [["Paper supplier", "$214.00", "Matched"], ["Card payout", "$1,860.50", "Matched"], ["Van hire", "$96.00", "Matched"], ["Train to Leeds", "$48.20", "Needs a receipt"], ["Studio rent", "$900.00", "Matched"]],
  },
  wellness: { kind: "player", title: "Evening wind-down", note: "Breathe out for longer than you breathe in.", at: "4:20", length: "12:00", played: 36, next: [["Box breathing", "5 min"], ["Three good things", "4 min"]] },
  recruiting: {
    kind: "table",
    title: "Workshop manager",
    head: ["Candidate", "Next step", "Scorecards"],
    rows: [["Ines M.", "Second interview, Tuesday", "3 of 3"], ["Tomas R.", "Offer drafted", "3 of 3"], ["Aisha K.", "Phone call, Thursday", "1 of 3"], ["Joel P.", "New application", "None yet"]],
  },
  security: {
    kind: "table",
    title: "Findings, most urgent first",
    head: ["Finding", "Where", "Risk"],
    rows: [["Storage bucket is open to the public", "invoices-archive", "High"], ["Admin without two-step sign-in", "2 accounts", "High"], ["Access key has not been rotated", "deploy-bot", "Medium"], ["Port 22 open to any address", "staging", "Medium"]],
  },
  logistics: {
    kind: "table",
    title: "Needs attention",
    head: ["Order", "Last scan", "Status"],
    rows: [["1048", "Held at depot, Lyon", "Late by 2 days"], ["1051", "Out for delivery, Porto", "Due today"], ["1052", "Address query, Leeds", "Call customer"], ["1057", "Collected, Ghent", "On time"]],
  },
  "saas-analytics": { kind: "funnel", title: "Where do people leave sign-up?", bars: [["Opened the form", 100], ["Entered an email", 71], ["Confirmed it", 44], ["Created a project", 38]], note: "Most people leave before they confirm the email." },
};

const cell = (tag: "th" | "td", value: string) => `<${tag}>${esc(value)}</${tag}>`;

function body(demo: Demo): string {
  switch (demo.kind) {
    case "table":
      return `${demo.figure ? `<p class="sc-fig"><span>${esc(demo.figure[0])}</span><b>${esc(demo.figure[1])}</b></p>` : `<p class="sc-t">${esc(demo.title)}</p>`}<table><thead><tr>${demo.head.map((x) => cell("th", x)).join("")}</tr></thead><tbody>${demo.rows
        .map((row) => `<tr>${row.map((x) => cell("td", x)).join("")}</tr>`)
        .join("")}</tbody></table>`;
    case "thread":
      return `<p class="sc-t">${esc(demo.title)}</p><p class="sc-m">${esc(demo.context)}</p><p class="sc-link">${esc(demo.link)}</p><ul class="sc-notes">${demo.notes.map(([who, said]) => `<li><b>${esc(who)}</b><span>${esc(said)}</span></li>`).join("")}</ul>`;
    case "draft":
      return `<p class="sc-t">${esc(demo.title)}</p><p class="sc-draft">${demo.lines.map(([line, source]) => (source ? `${esc(line)}<sup>${source}</sup>` : `<mark>${esc(line)}</mark>`)).join(" ")}</p><ol class="sc-src">${demo.sources
        .map((x) => `<li>${esc(x)}</li>`)
        .join("")}</ol><p class="sc-flag">No source found for one sentence</p>`;
    case "player":
      return `<div class="sc-play"><p class="sc-t">${esc(demo.title)}</p><p class="sc-m">${esc(demo.note)}</p><p class="sc-bar"><i style="width:${demo.played}%"></i></p><p class="sc-time"><span>${esc(demo.at)}</span><span>${esc(demo.length)}</span></p></div><table><thead><tr><th>Next</th><th></th></tr></thead><tbody>${demo.next
        .map((row) => `<tr>${row.map((x) => cell("td", x)).join("")}</tr>`)
        .join("")}</tbody></table>`;
    case "funnel":
      return `<p class="sc-t">${esc(demo.title)}</p><ul class="sc-fun">${demo.bars.map(([name, value]) => `<li><span>${esc(name)}</span><b>${value}%</b><i style="width:${value}%"></i></li>`).join("")}</ul><p class="sc-m">${esc(demo.note)}</p>`;
  }
}

/** The product screen for a template's pack, or "" when it has none. */
export function demoScreen(seed: string | undefined, brand: string): string {
  const pack = seed?.split("--")[1] ?? "";
  if (!Object.prototype.hasOwnProperty.call(DEMOS, pack)) return "";
  const demo = DEMOS[pack];
  return `<div class="screen sc" role="img" aria-label="${esc(`Sample ${brand} screen: ${demo.title}`)}"><div class="screen-in" aria-hidden="true"><div class="screen-bar"><b>${esc(brand)}</b><span>Sample data</span></div><div class="sc-body">${body(demo)}</div></div></div>`;
}

export const DEMO_CSS = `.sc{font-size:.92rem;line-height:1.45}
.sc .screen-bar{justify-content:space-between;padding:.75rem 1.2rem}.sc .screen-bar b{margin:0;font-size:.92rem}.sc .screen-bar span{color:var(--muted);font-size:.8rem}
.sc-body{padding:clamp(1.1rem,2.5vw,1.7rem) clamp(1.1rem,2.5vw,1.7rem) 1.5rem}
.sc-t{font-weight:600;font-size:1.15rem;line-height:1.3}
.sc-m{color:var(--muted);margin-top:.25rem}
.sc table{margin-top:1rem;font-size:.9rem}.sc :is(th,td){padding:.65rem .6rem .65rem 0}.sc :is(th,td):last-child{text-align:right;padding-right:0}
.sc thead th{color:var(--muted);font-weight:400;border-bottom-color:var(--border)}.sc td:first-child{font-weight:600}.sc tbody tr:last-child td{border-bottom:0;padding-bottom:0}.sc td:nth-child(2){font-variant-numeric:tabular-nums}
.sc-fig{display:grid;gap:.1rem}.sc-fig span{color:var(--muted)}.sc-fig b{font-family:var(--font-heading);font-weight:var(--w-h);font-size:clamp(3.4rem,8vw,5.2rem);line-height:1;letter-spacing:-.03em}
.sc-link{display:inline-block;margin-top:.9rem;padding:.45rem .8rem;border-radius:min(var(--r-control),8px);background:var(--accent);color:var(--accent-text);font-weight:600}
.sc-notes{list-style:none;margin:1.1rem 0 0;padding:0}.sc-notes li{display:grid;gap:.1rem;padding:.7rem 0;border-top:1px solid var(--border)}.sc-notes li:last-child{padding-bottom:0}.sc-notes span{color:var(--muted)}
.sc-draft{margin-top:.8rem;font-size:1.08rem;line-height:1.65}.sc-draft sup{font-size:.7em;font-weight:700;line-height:0;margin-left:.12em}
.sc-draft mark{background:none;color:inherit;text-decoration:underline wavy;text-decoration-thickness:1px;text-underline-offset:.3em}
.sc-src{margin:1.1rem 0 0;padding:.9rem 0 0 1.2rem;border-top:1px solid var(--border);color:var(--muted)}.sc-flag{margin-top:.7rem;font-weight:600}
.sc-bar{height:4px;margin-top:2.2rem;border-radius:2px;background:var(--border)}.sc-bar i{display:block;height:100%;border-radius:2px;background:var(--accent)}
.sc-time{display:flex;justify-content:space-between;margin-top:.5rem;color:var(--muted);font-variant-numeric:tabular-nums}
.sc-play .sc-t{font-family:var(--font-heading);font-weight:var(--w-h);font-size:clamp(1.6rem,3vw,2.2rem)}
.sc-fun{list-style:none;margin:1.1rem 0;padding:0;display:grid;gap:.85rem}.sc-fun li{display:grid;grid-template-columns:1fr auto;gap:.3rem}.sc-fun i{grid-column:1/-1;height:1.1rem;background:var(--accent);border-radius:2px}`;
