import { captureFor } from "./reference-captures";
import captures from "../data/references/captures.json";
import tech from "../data/references/tech-guides.json";
import journeys from "../data/references/journeys.json";
import services from "../data/references/services.json";
import commerce from "../data/references/commerce.json";
import navigation from "../data/references/navigation.json";
import routes from "../data/references/routes.json";
import regional from "../data/references/regional.json";
import field from "../data/references/field.json";
import institutions from "../data/references/institutions.json";
import { z } from "zod";
import { contrastRatio } from "./wcag";
import studies from "../data/references/studies.json";
import guides from "../data/references/opendesignmd.json";
import initial from "../data/references/initial.json";
import expansion from "../data/references/public-services-and-commerce.json";

const normalize = (value: string) => value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const label = z.string().trim().min(2).max(80).regex(/^[^<>\r\n]+$/).refine(s => normalize(s).length >= 2);
const note = z.string().trim().min(45).max(240).regex(/^[^<>\r\n]+$/)
  .refine(s => normalize(s).length >= 32 && !/https?:\/\/|\b(?:todo|tbd|lorem ipsum)\b/i.test(s));
// Editorial site keys, not arbitrary hostnames. Review new multi-label suffixes explicitly.
const domain = z.string().max(253).regex(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.[a-z]{2,63}$/)
  .refine(d => !/^(?:www\.|.*\.(?:internal|local|test|example|invalid|localhost)$)/.test(d));

const direct = z.strictObject({
  canonical: domain,
  aliases: z.array(domain).max(12),
  slug: z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  name: label, industry: label, screen: label,
  source: z.url().max(320).refine(value => {
    const u = new URL(value);
    return value === u.href && u.protocol === "https:" && !u.username && !u.password &&
      !u.port && !/[?#]/.test(value) && !u.hostname.endsWith(".");
  }),
  checked: z.iso.date().refine(date => date <= new Date().toISOString().slice(0,10), "Review date is in the future"),
  rights: z.literal("original-notes-only"),
  evidence: z.strictObject({
    method: z.literal("chromium-static"),
    widths: z.tuple([z.literal(1300), z.literal(390)]),
    assets: z.enum(["original-schematic","viewport-capture"]),
    externalAssets: z.literal("none"),
  }),
  observed: z.strictObject({ layout: note, mobile: note, type: note }),
  proposal: z.strictObject({
    adapt: note, cost: note,
    flow: z.tuple([label, label, label]).refine(steps => new Set(steps.map(normalize)).size === 3),
  }),
  pattern: z.enum(["story", "tiles", "objects", "feature", "search", "languages", "index", "canvas", "columns", "headlines"]),
});

// Keep reported findings separate. No invented viewport, asset or observation date.
const swatch = z.string().regex(/^[0-9a-f]{6}$/);
export const screenFields = direct.omit({aliases:true,rights:true,evidence:true});

const publisher = direct.omit({pattern:true, observed:true}).extend({
  rights: z.literal("opendesignmd-mit"),
  evidence: z.strictObject({
    method: z.literal("publisher"),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
    updated: z.iso.date(),
    titleChecked: z.iso.date().optional(),
    palette: z.tuple([swatch, swatch, swatch]).optional(),
    externalAssets: z.literal("none"),
  }),
  reported: z.strictObject({layout:note, type:note}),
}).refine(row => {
  const { palette, titleChecked } = row.evidence;
  if (palette || titleChecked) {
    if (!palette || titleChecked !== row.checked || new Set(palette).size !== 3 ||
        contrastRatio(palette[0], palette[1]) < 4.5) return false;
  }
  const data = JSON.stringify(row);
  return row.evidence.updated <= row.checked && (row.slug === row.canonical.split(".")[0] || row.slug === row.canonical.replace(".", "-")) && row.source === "https://" + row.canonical + "/" &&
    !/[`<>$\\]|!\[|\]\(|https?:\/\//i.test(data.replace(row.source, ""));
}, "Only reviewed plain text and a canonical site link are allowed");
const site = z.discriminatedUnion("rights", [direct, publisher]);
export type Reference = z.infer<typeof site> | (Omit<z.infer<typeof direct>, "rights"|"evidence"> & {
  rights:"public-demo"; evidence:{method:"offline-demo"; widths:readonly [1300,820,390]};
}) | (Omit<z.infer<typeof direct>, "rights"|"evidence"> & {
  rights:"licensed-screen";
  evidence:{method:"published"; assets:"original-png"|"original-webp"; width:number; height:number; file:string; catalog?:{appId:string; compact?:{width:number;height:number;proof:string}}; author:string; license:"GPL-2.0-only"|"GPL-2.0-or-later"|"Apache-2.0"|"GPL-3.0-or-later"|"CC BY 4.0"|"CC BY-SA 4.0"; proof:string};
});

export function reviewSites(rows: unknown) {
  const entries = z.array(site).min(1).parse(rows);
  const seen = new Map<string, string>();
  for (const entry of entries) {
    if ("observed" in entry && entry.evidence.assets === "viewport-capture" && !captureFor(entry)) throw new Error("Unapproved capture");
    const host = new URL(entry.source).hostname;
    if (host !== entry.canonical && !host.endsWith("." + entry.canonical)) {
      throw new Error("Check first-party source for " + entry.slug);
    }
    function reserve(key: string) {
      if (seen.has(key)) throw new Error("Duplicate site or reused notes in " + entry.slug + " and " + seen.get(key));
      seen.set(key, entry.slug);
    }
    for (const d of [entry.canonical, ...entry.aliases]) reserve("domain/" + d);
    reserve("root-name/" + normalize(entry.canonical.split(".")[0]));
    reserve("slug/" + entry.slug);
    reserve("name/" + normalize(entry.name));
    const { adapt, cost } = entry.proposal;
    if ("reported" in entry) reserve("blob/" + entry.evidence.sha256);
    const notes = "reported" in entry ? entry.reported : entry.observed;
    for (const value of [...Object.values(notes), adapt, cost]) reserve("note/" + normalize(value));
  }
  return entries;
}

export const sites = reviewSites([...initial, ...expansion, ...institutions, ...field, ...regional, ...routes, ...navigation, ...commerce, ...services, ...journeys, ...guides, ...studies, ...captures, ...tech]);
export const directCount = sites.filter(s => "observed" in s).length;

/** Validate a local batch against published sites without modifying the registry. */
export function checkBatch(input: unknown) {
  if (!Array.isArray(input) || !input.length || input.length > 25) throw new Error("Review 1–25 sites at a time");
  const combined = reviewSites([...sites, ...input]);
  return { published: sites.length, candidates: input.length, ifApproved: combined.length };
}
