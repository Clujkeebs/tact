import { commerce } from "./commerce-studies";
import { appScreens } from "./app-screens";
import { flows } from "./product-flows";
import { captureFor } from "./reference-captures";
import { sites, type Reference } from "./design-references";

// Child screens share the parent's canonical identity. Only editorial data,
// never a URL or slug from the request, can extend the visual library.
const tact = sites.find(s => s.slug === "tact");
if (!tact || !("observed" in tact)) throw new Error("Missing Tact study");
const parent = { ...tact, checked:"2026-12-24" };
export const screens: Reference[] = [
  {
    ...parent, slug:"tact-plans", source:"https://www.tactmcp.com/pricing",
    name:"Tact · Plans", screen:"Comparing subscription tiers", pattern:"columns",
    observed:{
      layout:"Three columns align the monthly prices and plan actions. The entry tier uses a filled button, while both upgrades use outlines.",
      mobile:"Each tier becomes a short row with a right-aligned action. Limits and cancellation notes move below the comparison.",
      type:"A large serif price distinguishes the tiers on desktop. Compact labels leave space for actions on a phone.",
    },
    proposal:{
      adapt:"Keep the billing unit and included volume next to each price. Compare tiers with the same units before asking for a choice.",
      cost:"Condensed rows speed up scanning but hide feature differences. Test whether a buyer can explain the limits before checkout.",
      flow:["Identify the unit","Compare limits","Choose a tier"],
    },
  },
  {
    ...parent, slug:"tact-prompts", source:"https://www.tactmcp.com/prompts",
    name:"Tact · Prompt editor", screen:"Starting a draft from an example", pattern:"canvas",
    observed:{
      layout:"Small task selectors sit above a split editor. A sample request sits on the left and a structured draft on the right.",
      mobile:"The selectors wrap into two rows above the input. The output is outside the first viewport, so the starting example leads.",
      type:"The large serif heading spans two lines. Smaller sans serif labels separate the example, controls and editable content.",
    },
    proposal:{
      adapt:"Offer a few recognizable starting tasks with editable examples. Show the input beside its transformation when width permits.",
      cost:"Examples reduce blank-page friction but can look like saved user content. Make replacement and clearing obvious.",
      flow:["Choose an example","Edit the input","Inspect the draft"],
    },
  },
];
for (const {slug,parent,source,date,tags,screen,observed,proposal} of flows) {
  const site = sites.find(s=>s.slug===parent);
  if (!site || !("observed" in site) || new URL(source).origin !== new URL(site.source).origin ||
      !slug.startsWith(parent+"-") || [...sites,...screens].some(s=>s.slug===slug || s.source===source))
    throw Error("Review screen identity: "+slug);
  const child = {...site,slug,source,checked:date,name:site.name+" · "+tags[0],screen,observed,proposal};
  if (!captureFor(child)) throw Error("Missing exact capture permission: "+slug);
  screens.push(child);
}
export const referenceRecords = [...sites,...screens,...appScreens,...commerce];
