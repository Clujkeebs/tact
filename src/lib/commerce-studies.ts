import type { Reference } from "./design-references";

export const sizes = { desktop:[1300,900], tablet:[820,1180], phone:[390,844] } as const;
export type View = keyof typeof sizes;
const demo = {
  canonical:"getbootstrap.com",aliases:[],checked:"2026-12-24",industry:"Commerce demo",
  rights:"public-demo",pattern:"columns",evidence:{method:"offline-demo",widths:[1300,820,390]},
} as const;

export const commerce = [
  {
    ...demo,aliases:[],slug:"bootstrap-checkout",name:"Bootstrap · Checkout demo",
    source:"https://getbootstrap.com/docs/5.3/examples/checkout/",screen:"Cart, payment fields and error recovery",
    observed:{
      layout:"The cart sits to the right of billing. At tablet width both columns remain visible, with less space for the labels and discount field.",
      mobile:"The cart moves above billing. Payment fields stack vertically, putting the final action a long scroll from the first possible error.",
      type:"A blue heading and count mark the cart. Bold totals separate the amount due from the muted line descriptions.",
    },
    proposal:{
      adapt:"Give shoppers a way to revisit the total near the final action. After validation, link a short error summary to the affected fields.",
      cost:"Repeated totals can disagree. Change a quantity and check both amounts, then verify focus returns to the first missing field.",
      flow:["Review the total","Inspect payment choices","Recover from a missing field"],
    },
  },
  {
    ...demo,aliases:[],slug:"bootstrap-pricing",name:"Bootstrap · Pricing demo",
    source:"https://getbootstrap.com/docs/5.3/examples/pricing/",screen:"Plan selection and comparison",
    observed:{
      layout:"Three cards keep their actions aligned above a feature table. A blue header singles out the last tier, even at tablet width.",
      mobile:"One plan fills most of the first view. The next tier starts below it and the feature matrix falls beyond the initial viewport.",
      type:"The monthly interval is quieter than the number. Repeated feature labels below the cards support a second, more detailed comparison.",
    },
    proposal:{
      adapt:"Let buyers compare one meaningful limit before they choose a plan. Expose the feature table from the first card on a small screen.",
      cost:"A highlighted plan can bias the choice. Test whether someone can still find the lowest tier that meets their requirement.",
      flow:["Compare plan limits","Check the feature table","Identify a suitable tier"],
    },
  },
] satisfies Reference[];

export const panels = {
  basket:{label:"Review cart",note:"Find the discount and the final total. Compare the cart position across widths."},
  payment:{label:"Payment fields",note:"The payment choices precede the card fields. No payment was entered or processed."},
  errors:{label:"Field errors",note:"An empty attempt reveals inline errors. On phone, compare the distance back to the first error."},
  pricing:{label:"Compare plans",note:"Compare the order of tiers and how much of the feature table is visible."},
};
export type Panel=keyof typeof panels;
export function panelFor(slug:string,q=""):Panel {
  if(slug==="bootstrap-pricing") return "pricing";
  if(/\b(errors?|validation|recovery)\b/i.test(q)) return "errors";
  return /\b(payment|card)\b/i.test(q)?"payment":"basket";
}
export function demoImage(panel:Panel,view:View) {
  return "/commerce/"+panel+"-"+sizes[view][0]+".webp";
}
export function demoFrame(site:Reference) {
  const record=commerce.find(x=>x.slug===site.slug);
  if(!record || site.rights!=="public-demo" || site.source!==record.source || site.checked!==record.checked) return;
  const panel=panelFor(site.slug);
  return {source:site.source,date:site.checked,author:"The Bootstrap Authors",license:"3.0" as const,
    proof:"https://getbootstrap.com/docs/5.3/about/license/",terms:undefined,compact:undefined,catalog:false,
    width:1300,height:900,desktop:demoImage(panel,"desktop"),phone:demoImage(panel,"phone")};
}
