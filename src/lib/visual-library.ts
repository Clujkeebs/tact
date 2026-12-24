import { approvedScreens } from "./app-screens";
import { flows } from "./product-flows";
import { referenceRecords } from "./reference-screens";
import type { Reference } from "./design-references";
import { frameFor } from "./reference-captures";

// Tasks are manually reviewed against both views. A screenshot license alone
// doesn't qualify a source. Keep drill-down notes out of the visual index.
const tasks = new Map([
  ["wordpress-admin", ["Dashboard","cms","publishing","widgets","draft","sidebar","admin"]],
  ["jupyter-notebook", ["Notebook","cells","analysis","code","results","matrix"]],
  ["dolphin-files", ["File browser","folders","sidebar","grid","navigation"]],
  ["gimp-brush", ["Tool settings","canvas","color","brush","inspector","layers"]],
  ["octave-workspace", ["Chart workspace","plot","console","history","variables"]],
  ["kdenlive-workspace", ["Empty project","video","timeline","effects","mixer"]],
  ["audacity-timeline", ["Timeline","tracks","waveform","mixing","audio"]],
  ["dbeaver-schema", ["Schema inspector","sql","database","table","tree","columns","tabs"]],
  ...approvedScreens.map(({slug,tags}): [string,string[]] => [slug,tags]),
  ["tact", ["Onboarding", "AI", "SaaS", "hero", "setup", "demo"]],
  ["tcg", ["File upload", "fulfillment", "shipping", "import", "sample", "orders"]],
  ...flows.map(({slug,tags}): [string,string[]] => [slug,tags]),
  ["commits", ["Product introduction", "hero", "navigation", "gradient", "docs"]],
  ["tact-plans", ["Pricing", "comparison", "tiers", "subscriptions", "plans"]],
  ["choose", ["Decision guide", "comparison", "options", "cards", "navigation"]],
  ["oss", ["Guide library", "grid", "cards", "browse", "navigation"]],
  ["tact-prompts", ["Editor", "input", "AI", "draft", "split", "form"]],
  ["comments", ["Code review", "feedback", "examples", "comparison", "docs"]],
  ["semver", ["Specification", "docs", "long form", "article", "typography"]],
]);

export function visualFor(site: Reference) {
  const capture = frameFor(site);
  const tags = tasks.get(site.slug);
  if (!tags || !capture || !("observed" in site)) return;
  return {site, capture, tags, traits:site.observed};
}

export const visuals = [...tasks.keys()].flatMap(id => {
  const site = referenceRecords.find(s => s.slug === id);
  return site && visualFor(site) || [];
});

export function searchVisuals(input: string, phone = false) {
  const tokens = input.toLowerCase().slice(0,80).split(/\s+/).filter(Boolean);
  return visuals.filter(({site,tags,capture}) => {
    if (phone && !capture.phone) return false;
    const text = [site.slug,site.canonical,site.name,site.screen,site.industry,...tags].join(" ").toLowerCase();
    return tokens.every(t => text.includes(t));
  });
}

export function visualResults(base: string, input = "", page = 1) {
  const root = base.replace(/\/$/,"");
  const device = /\b(phone|mobile)\b/i.test(input) ? "phone" : "desktop";
  const results = searchVisuals(input.replace(/\b(phone|desktop|mobile|web)\b/gi," "), device==="phone");
  const offset = (page-1)*3;
  return {
    total:results.length, device, page, more:offset+3 < results.length,
    items:results.slice(offset,offset+3).map(({site,capture,tags,traits})=>({
      id:site.slug, name:site.name, category:site.industry, task:tags[0], original:site.source,
      image:root+capture[device],
      ...(capture.terms ? {viewport:null, imagePixels:capture.width+"x"+capture.height, medium:"Published desktop screenshot only", terms:root+capture.terms} :
        {viewport:device==="phone"?"390x844":"1300x900"}),
      captured:capture.date, credit:capture.author,
      rights:capture.terms ? capture.license : capture.license==="owner"?"Owner permission for Tact display":"CC BY "+capture.license,
      provenance:capture.proof ?? capture.source, study:root+"/references/"+site.slug,
      layout:device==="phone"?traits.mobile:traits.layout, typography:traits.type,
      adapt:site.proposal.adapt, tradeoff:site.proposal.cost,
      proposedFlow:site.proposal.flow, redesign:root+"/redesign?refs="+site.slug,
    })),
    use:"Inspect the linked capture before making visual claims. Preserve the user's audience, brand and constraints. Adapt the pattern with original assets. Test on phone and desktop.",
  };
}
