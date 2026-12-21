import { z } from "zod";

// Only original observations and schematics. No remote image or HTML fields.
const note = z.string().trim().min(12).max(240);
const site = z.strictObject({
  canonical: z.string().regex(/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/),
  slug: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(2),
  industry: z.string().min(2),
  screen: z.string().min(3),
  source: z.url().refine(value => {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password && !u.port && !u.search && !u.hash;
  }),
  checked: z.iso.date(),
  rights: z.literal("original-notes-only"),
  layout: note, mobile: note, type: note, adapt: note, cost: note,
  flow: z.tuple([z.string().min(2), z.string().min(2), z.string().min(2)]),
  pattern: z.enum(["story", "tiles", "objects", "feature", "search", "languages", "index", "canvas"]),
});

export type Reference = z.infer<typeof site>;

export function reviewSites(rows: unknown) {
  const sites = z.array(site).parse(rows);
  const domains = new Set(sites.map(s => s.canonical));
  for (const entry of sites) {
    const host = new URL(entry.source).hostname;
    if (host !== entry.canonical && !host.endsWith("." + entry.canonical)) throw new Error("Check first-party source.");
    const parts = entry.canonical.split(".");
    if (parts.slice(1).some((_, i) => domains.has(parts.slice(i + 1).join(".")))) throw new Error("Group subdomains with their parent site.");
  }
  for (const keys of [
    sites.map(s => s.canonical), sites.map(s => s.name.trim().toLowerCase()),
    sites.map(s => new URL(s.source).hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "")),
    sites.map(s => s.slug), sites.map(s => s.layout.toLowerCase()), sites.map(s => s.adapt.toLowerCase()),
  ]) {
    if (new Set(keys).size !== keys.length) throw new Error("Duplicate site or reused analysis. Review before publishing.");
  }
  return sites;
}

const review = { checked: "2026-12-21", rights: "original-notes-only" };
export const sites = reviewSites([
  {
    ...review, slug: "apple", name: "Apple", screen: "iPhone Duo launch", industry: "Hardware",
    canonical: "apple.com", source: "https://www.apple.com/newsroom/2026/09/apple-unveils-iphone-duo/", pattern: "story",
    layout: "A short product announcement opens a linear story. Displays, durability and the camera each get a separate section.",
    mobile: "The product category row gives way to a compact Newsroom header.",
    type: "SF Pro Text leads the headline stack. The sampled title stayed at 34px at both widths.",
    flow: ["Announcement", "Display design", "Durability"],
    adapt: "Put one unfamiliar feature first, then answer the most likely objection in its own chapter.",
    cost: "A sequential reveal builds understanding but slows comparison. Add a direct route to specifications for returning visitors.",
  },
  {
    ...review, slug: "amazon", name: "Amazon", screen: "Newsroom", industry: "Retail",
    canonical: "aboutamazon.com", source: "https://www.aboutamazon.com/", pattern: "tiles",
    layout: "Editorial headlines lead into issue coverage. News, corporate information and impact sit beside a subscription action.",
    mobile: "The leading headline drops from 40px to 32px while the three topic labels remain available.",
    type: "The leading headline requests AmazonEmberModernDisplay, a dedicated display face.",
    flow: ["News", "Feature headline", "Topic coverage"],
    adapt: "Keep a single featured story and give recurring readers a persistent entry to topics.",
    cost: "The feature creates emphasis but costs vertical space. Check how far a phone reader must scroll to reach the second story.",
  },
  {
    ...review, slug: "teenage-engineering", name: "Teenage Engineering", screen: "Store navigation", industry: "Audio",
    canonical: "teenage.engineering", source: "https://teenage.engineering/", pattern: "objects",
    layout: "Compact utility navigation separates store and retailer routes from newsletter, terms and contact links.",
    mobile: "Checkout and menu labels come forward on the narrow screen.",
    type: "The body requests te-20 with a Unicode fallback at 16px at both widths.",
    flow: ["Menu", "Store", "Checkout"],
    adapt: "Reserve the small-screen header for the purchase path. Group supporting information beneath a clearly named menu.",
    cost: "Sparse controls leave room for product photography but hide choices. Test whether a first-time visitor can find a local retailer.",
  },
  {
    ...review, slug: "nasa", name: "NASA", screen: "Mission coverage", industry: "Science",
    canonical: "nasa.gov", source: "https://www.nasa.gov/", pattern: "feature",
    layout: "Exploration and media categories frame a mission feature, followed by a news section and a topic collection.",
    mobile: "Space station and expedition links appeared before the broader category links in the narrow view.",
    type: "The sampled heading stack requests Inter with a sans-serif fallback.",
    flow: ["Mission feature", "News", "Topic collection"],
    adapt: "Use a specific project to introduce a technical field, then supply a route to related updates.",
    cost: "A timely lead can orient newcomers but bury evergreen resources. Keep an obvious way to browse the whole subject.",
  },
  {
    ...review, slug: "gov-uk", name: "GOV.UK", screen: "Service finder", industry: "Public services",
    canonical: "gov.uk", source: "https://www.gov.uk/", pattern: "search",
    layout: "Search sits alongside a short list of frequently needed tasks. Broader service categories follow.",
    mobile: "Skip, menu and search controls are present in the narrow layout as well.",
    type: "Navigation headings request GDS Transport, then Arial and a generic sans-serif.",
    flow: ["Search", "Popular tasks", "All services"],
    adapt: "Offer a search route for people who know the term and plain-language tasks for those who do not.",
    cost: "Popular tasks save time for frequent needs but can crowd out rare ones. Check discovery of a less common service.",
  },
  {
    ...review, slug: "wikipedia", name: "Wikipedia", screen: "Language chooser", industry: "Education",
    canonical: "wikipedia.org", source: "https://www.wikipedia.org/", pattern: "languages",
    layout: "Language names and edition sizes sit around a central identity, followed by a search field and a longer directory.",
    mobile: "Links in different writing systems remain visible together on the phone layout.",
    type: "The title requests Linux Libertine then Hoefler Text and Georgia. Multiple writing systems require fallback coverage.",
    flow: ["Language choices", "Search", "Directory"],
    adapt: "Display language names in their own scripts. Keep a second path for visitors outside the initial set.",
    cost: "Familiar scripts speed recognition but varied label widths strain a grid. Test long translations at large text sizes.",
  },
  {
    ...review, slug: "w3c", name: "W3C", screen: "Standards hub", industry: "Standards",
    canonical: "w3.org", source: "https://www.w3.org/", pattern: "index",
    layout: "Language shortcuts precede standards and participation links. A mission statement leads into stakeholder and news sections.",
    mobile: "The skip link and Japanese and Chinese routes stay early in the narrow reading order.",
    type: "The first heading requests Trebuchet MS and Geneva, scaling from about 29px to 27px.",
    flow: ["Language routes", "Standards", "Participation"],
    adapt: "Separate the path for reading a specification from the path for joining a working group.",
    cost: "Distinct routes clarify intent but add choices. Check the tab count before the first content link.",
  },
  {
    ...review, slug: "openstreetmap", name: "OpenStreetMap", screen: "Map toolbar", industry: "Mapping",
    canonical: "openstreetmap.org", source: "https://www.openstreetmap.org/", pattern: "canvas",
    layout: "Editing, history and export actions share a toolbar above the map area. Community destinations follow.",
    mobile: "The site title stays visible while the desktop action labels leave the first row.",
    type: "The title uses an 18px system UI stack at both sampled widths.",
    flow: ["Map", "History", "Export"],
    adapt: "Group actions by what they do to the current view. Preserve the location when moving between views.",
    cost: "Collapsing tools frees canvas space but obscures export. Test returning from the menu without losing the selected area.",
  },
]);
