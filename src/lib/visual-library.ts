import { demoImage, panelFor, panels, sizes } from "./commerce-studies";
import { approvedScreens } from "./app-screens";
import { flows } from "./product-flows";
import { referenceRecords } from "./reference-screens";
import type { Reference } from "./design-references";
import { frameFor } from "./reference-captures";

// Tasks are manually reviewed against both views. A screenshot license alone
// doesn't qualify a source. Keep drill-down notes out of the visual index.
const tasks = new Map([
  ["bootstrap-checkout", ["Checkout demo","basket","cart","payment","billing","card","errors","validation","recovery","commerce","form","field","error"]],
  ["bootstrap-pricing", ["Plan comparison demo","pricing","SaaS","tiers","subscription","comparison"]],
  ["wordpress-admin", ["Dashboard","cms","publishing","widgets","draft","sidebar","admin"]],
  ["jupyter-notebook", ["Notebook","cells","analysis","code","results","matrix"]],
  ["dolphin-files", ["File browser","folders","sidebar","grid","navigation"]],
  ["gimp-brush", ["Tool settings","canvas","color","brush","inspector","layers"]],
  ["octave-workspace", ["Chart workspace","plot","console","history","variables"]],
  ["kdenlive-workspace", ["Empty project","video","timeline","effects","mixer"]],
  ["audacity-timeline", ["Timeline","tracks","waveform","mixing","audio"]],
  ["dbeaver-schema", ["Schema inspector","sql","database","table","tree","columns","tabs"]],
  ...approvedScreens.map(({slug,tags}): [string,string[]] => [slug,tags]),
  ["tact", ["Product introduction", "AI", "SaaS", "hero", "demo"]],
  ["tcg", ["File upload", "fulfillment", "shipping", "import", "sample", "orders"]],
  ...flows.map(({slug,tags}): [string,string[]] => [slug,tags]),
  ["commits", ["Product introduction", "hero", "navigation", "gradient", "docs"]],
  ["bootstrap-pricing", ["Pricing","Compare a row of paid plans with the stacked phone view."]],
  ["tact-plans", ["Pricing", "comparison", "tiers", "subscriptions", "plans"]],
  ["choose", ["Decision guide", "comparison", "options", "cards", "navigation"]],
  ["oss", ["Guide library", "grid", "cards", "browse", "navigation"]],
  ["tact-prompts", ["Editor", "input", "AI", "draft", "split", "form"]],
  ["comments", ["Code review", "feedback", "examples", "comparison", "docs"]],
  ["semver", ["Specification", "docs", "long form", "article", "typography"]],
]);

// Editorial order after reviewing the action, hierarchy and thumbnail.
// An unlisted screen remains available in search and the full collection.
export const jobs = ["Picks","Checkout","Onboarding","Settings","Forms","Results","Pricing","Compact"] as const;
const picks = new Map<string,[typeof jobs[number],string]>([
  ["bootstrap-checkout", ["Checkout","Follow the cart from billing to field errors at three widths."]],
  ["blanket-mixer", ["Settings","Compare active controls with the master action."]],
  ["calendar-agenda", ["Compact","Compare a month grid with its narrow agenda."]],
  ["tact-connect", ["Onboarding","Choose a client before showing setup steps."]],
  ["keypunch-results", ["Results","Pair speed with accuracy before the next action."]],
  ["dialect-picker", ["Settings","Keep the chosen language visible during search."]],
  ["tally-counters", ["Forms","Adjust a quantity without leaving its row."]],
  ["valuta-conversion", ["Forms","Distinguish an entered amount from its result."]],
  ["graphs-series", ["Results","Match chart lines to their controls."]],
  ["tact-login", ["Onboarding","Separate sign-in from registration."]],
  ["tcg-route", ["Forms","Pair a numeric input with an optional shipping choice."]],
  ["bootstrap-pricing", ["Pricing","Compare a row of paid plans with the stacked phone view."]],
  ["tact-plans", ["Pricing","Compare limits beside each plan action."]],
  ["tact-color", ["Settings","Group palette preferences beneath the brand name."]],
  ["tcg-join", ["Onboarding","Explain eligibility and benefits before the application."]],
]);

export function visualFor(site: Reference) {
  const capture = frameFor(site);
  const tags = tasks.get(site.slug);
  if (!tags || !capture || !("observed" in site)) return;
  return {site, capture, tags, traits:site.observed, pick:picks.get(site.slug)};
}

export const visuals = [...new Set([...picks.keys(),...tasks.keys()])].flatMap(id => {
  const site = referenceRecords.find(s => s.slug === id);
  return site && visualFor(site) || [];
});

export function searchVisuals(input: string, phone = false, tablet = false) {
  const tokens = input.toLowerCase().slice(0,80).split(/\s+/).filter(Boolean);
  const filters = tokens.filter(t=>jobs.some(job=>job.toLowerCase()===t));
  const terms = tokens.filter(t=>!filters.includes(t));
  return visuals.filter(({site,tags,capture,pick}) => {
    if (!filters.every(t=>t==="compact"?!!capture.compact:pick && (t==="picks"||t===pick[0].toLowerCase()))) return false;
    if (tablet && site.rights!=="public-demo") return false;
    if (phone && !capture.phone) return false;
    const text = [site.slug,site.canonical,site.name,site.screen,site.industry,...tags].join(" ").toLowerCase();
    return terms.every(t => text.includes(t));
  });
}

export function visualResults(base: string, input = "", page = 1) {
  const root = base.replace(/\/$/,"");
  const device = /\b(phone|mobile)\b/i.test(input) ? "phone" : /\btablet\b/i.test(input)?"tablet":"desktop";
  const results = searchVisuals(input.replace(/\b(phone|desktop|mobile|web|tablet)\b/gi," "), device==="phone",device==="tablet");
  const offset = (page-1)*3;
  return {
    total:results.length, device, page, more:offset+3 < results.length,
    items:results.slice(offset,offset+3).map(({site,capture,tags,traits,pick})=>{
      const demo=site.rights==="public-demo";
      const panel=panelFor(site.slug,input);
      const study=root+"/references/"+site.slug;
      return {
      ...(pick && {job:pick[0],why:pick[1]}),
      id:site.slug, name:site.name, category:site.industry, task:tags[0], original:site.source,
      image:root+(demo?demoImage(panel,device):device==="phone"?capture.phone:capture.desktop),
      ...(demo && {medium:"Official example · offline browser capture · no live transaction",
        state:panels[panel].label,notice:root+"/commerce/NOTICE.txt",
        views:(panel==="pricing"?["pricing" as const]:["basket","payment","errors"] as const)
          .map(id=>({state:panels[id].label,image:root+demoImage(id,device),check:panels[id].note}))}),
      ...(capture.terms ? {viewport:null, imagePixels:capture.width+"x"+capture.height, medium:capture.compact?"Desktop and compact app windows":"Published desktop screenshot only", terms:root+capture.terms} :
        {viewport:sizes[device].join("x")}),
      ...(capture.catalog?{captured:null,reviewed:capture.date}:{captured:capture.date}), credit:capture.author,
      ...(capture.compact && {compact:{image:root+capture.compact.path,provenance:capture.compact.proof,
        imagePixels:capture.compact.width+"x"+capture.compact.height,layout:traits.mobile,device:"Window size only, phone unverified"}}),
      rights:demo?"MIT and CC BY 3.0":capture.terms ? capture.license : capture.license==="owner"?"Owner permission for Tact display":"CC BY "+capture.license,
      provenance:capture.proof ?? capture.source, study:demo?study+"?device="+device+"&state="+panel:study,
      layout:device==="phone"?traits.mobile:traits.layout, typography:traits.type,
      adapt:site.proposal.adapt, tradeoff:site.proposal.cost,
      proposedFlow:site.proposal.flow, redesign:root+"/redesign?refs="+site.slug,
      };
    }),
    use:"Inspect the linked capture before making visual claims. Preserve the user's audience, brand and constraints. Adapt the pattern with original assets. Test on phone and desktop.",
  };
}
