import { contrastRatio, parseHex, toHex } from "../wcag";
import type { PageStyle } from "./types";

/**
 * Each pack's colours, chosen by hand from its own photograph and materials:
 * ember and chalk for the gym, copper and burlap for the roastery, oxblood book
 * spines for the law firm.
 *
 * The ranker that serves pick_colors knows moods, not pictures. Asked for a
 * gym it returned an emerald green beside a black and orange photograph, and
 * its third choice for one pack was often its second for another. A template
 * has a photograph, so its colours can come from it.
 *
 * Four colours are named per look and the rest are worked out from them, with
 * contrast checked: the page, the ink, the accent and a second colour. The
 * first look is the closest to the picture, and the two directions where colour
 * covers the most ground use it.
 */

type Seed = [name: string, page: string, ink: string, accent: string, second: string];

const LIGHT: Record<string, [Seed, Seed, Seed]> = {
  devtools: [["City at night", "#F4F5FA", "#14162B", "#2B2F8F", "#B45309"], ["Added lines", "#F4F8F5", "#10201A", "#14713D", "#B3261E"], ["Amber console", "#FAFAF7", "#1D1B12", "#8A5A00", "#2B2F8F"]],
  "ai-assistant": [["Blue-black ink", "#F4F5F8", "#161A2B", "#1E2B5C", "#A35A0B"], ["Red pencil", "#FAFAFA", "#1B1B1E", "#B3202C", "#28407A"], ["Highlighter", "#FFFFFF", "#1C1A14", "#FFD34D", "#1E2B5C"]],
  budgeting: [["Banknote", "#F2F7F2", "#13251D", "#1F5F4A", "#A8541F"], ["Plum jam", "#FBF6F9", "#2A1524", "#6B2A5B", "#B7791F"], ["Blue ledger line", "#F5F8FC", "#14202F", "#1E4E8C", "#B7791F"]],
  accounting: [["Shop apron", "#F5F7FA", "#121C2E", "#16305E", "#4D7C3A"], ["Cut stems", "#F5F8F3", "#17231A", "#2E5339", "#1F3A68"], ["Carbon copy", "#FEF8F9", "#23151B", "#A8325A", "#16305E"]],
  clinic: [["Scrubs", "#F1F8F8", "#0F2528", "#0F5C66", "#B8492F"], ["Waiting room sky", "#F5F8FD", "#13203A", "#2B5FA8", "#B8492F"], ["Plaster pink", "#FEF8F6", "#2B1713", "#B83F2B", "#0F5C66"]],
  wellness: [["Dawn", "#FBF4F6", "#2B1620", "#8C3F5E", "#B7652A"], ["Early sea", "#F3F6FA", "#16202C", "#3D5A80", "#B7652A"], ["Eucalyptus", "#F4F7F2", "#1C241A", "#4F6B4A", "#8C3F5E"]],
  fitness: [["Ember and chalk", "#F5F4F2", "#17120F", "#C93A06", "#2B2B2B"], ["Cast iron", "#F4F4F2", "#141416", "#1F2023", "#C93A06"], ["Competition plate", "#F5F6F8", "#12161F", "#1546A0", "#B3201F"]],
  coffee: [["Copper roaster", "#FAF8F5", "#241610", "#8F431B", "#23402F"], ["Roastery green", "#F3F6F1", "#152019", "#23402F", "#A3561F"], ["Coffee cherry", "#FDF7F7", "#2A1114", "#9E1B32", "#5B3A21"]],
  restaurant: [["Oven mouth", "#F7F5F2", "#1C1512", "#B03212", "#5E6B2F"], ["Wine glass", "#FAF6F7", "#251116", "#6B1D33", "#A66A18"], ["Olive branch", "#F7F8F1", "#1E210F", "#55601F", "#A63D1C"]],
  fashion: [["Undyed", "#F2F0EC", "#26221E", "#2A2622", "#806F5B"], ["Overcast", "#F4F5F6", "#1D2327", "#3F4A52", "#8A6847"], ["Lichen", "#F5F6F1", "#20231A", "#4A5138", "#806F5B"]],
  furniture: [["Walnut", "#F8F6F3", "#25170F", "#5A3420", "#9A6829"], ["Milk paint", "#F4F7F4", "#16211B", "#2F4A3C", "#9A5B22"], ["Shop coat", "#F6F7F8", "#171E2E", "#2C3E66", "#9A6829"]],
  "real-estate": [["Dusk", "#F5F8FB", "#111E2F", "#1F3F66", "#B5651A"], ["Front door", "#FBF8F7", "#281413", "#9B2C2C", "#2F4858"], ["Front garden", "#F6F8F3", "#1A2414", "#3A5A2B", "#A8621B"]],
  travel: [["Open water", "#F2F9FB", "#0C2430", "#0B5E7E", "#A86E00"], ["Bougainvillea", "#FFF6FA", "#2F0F1F", "#B01E66", "#0B5E7E"], ["Azulejo", "#F6F8FF", "#111B3D", "#1D3FA0", "#A86E00"]],
  course: [["Workbook", "#F5F8FC", "#11203A", "#1D4F91", "#A66E00"], ["Pencil yellow", "#FFFEFA", "#1B1A14", "#FFC627", "#1D4F91"], ["Chalkboard", "#F3F7F5", "#10231C", "#1F5645", "#B8502F"]],
  nonprofit: [["Crate of oranges", "#FFFAF5", "#27160A", "#B84A07", "#2F6B2F"], ["Greens", "#F4F9F2", "#13240F", "#2E6B34", "#B84A07"], ["Aubergine", "#FAF6FB", "#24102A", "#5A2A5E", "#A36A00"]],
  studio: [["Cobalt proof", "#F4F4F3", "#111113", "#1F3FD1", "#C93A25"], ["Coral proof", "#FFFFFF", "#111113", "#FF6B54", "#1F3FD1"], ["Black proof", "#F1F1F0", "#111113", "#19191C", "#1F3FD1"]],
  photography: [["Grey backdrop", "#F2F2F1", "#1B1B1C", "#232325", "#7B604B"], ["Canvas", "#F5F6F3", "#22231B", "#55563F", "#7B604B"], ["Safelight", "#F9F7F7", "#1B1414", "#A3161C", "#3B3B3E"]],
  legal: [["Book spine", "#FAF8F7", "#231214", "#6E1F26", "#7D5C2C"], ["Blue bag", "#F6F7FA", "#141C2C", "#1C2C4C", "#84571F"], ["Desk lamp", "#F5F8F6", "#12211A", "#1D4536", "#7D5C2C"]],
  recruiting: [["Teal shirt", "#F2F9F8", "#0E2424", "#0F6A6A", "#B8432C"], ["Coral jacket", "#FFF8F7", "#2D1413", "#BB3A38", "#0F6A6A"], ["Interview notes", "#F7F6FC", "#1C1833", "#4A3F8C", "#B8432C"]],
  security: [["Hazard tape", "#F7F7F5", "#15161A", "#F5B700", "#1F5C4D"], ["Rack steel", "#F4F6F8", "#141D26", "#26405A", "#B23A08"], ["Alarm", "#FAF7F7", "#231113", "#A61B29", "#26405A"]],
  logistics: [["Racking orange", "#F6F7F8", "#17191C", "#FF7A1A", "#1B4B9B"], ["Racking blue", "#F5F8FC", "#101B2E", "#1B4B9B", "#A85608"], ["Carton", "#F9F7F4", "#271A0F", "#7A5230", "#1B4B9B"]],
  energy: [["Clear morning", "#F3F8FD", "#0E1F33", "#0A5CA8", "#966300"], ["Noon", "#FFFEF9", "#1A2230", "#FFC21A", "#0A5CA8"], ["Lawn", "#F6FAF2", "#17240D", "#3B6B1F", "#966300"]],
  podcast: [["Studio curtain", "#FAF7F7", "#25100F", "#8E1730", "#8F5A14"], ["Tungsten", "#FEFCF9", "#21160D", "#E8A23A", "#8E1730"], ["Baize", "#F5F8F6", "#12201B", "#24463B", "#8F5A14"]],
  "saas-analytics": [["Lilac jumper", "#F8F6FC", "#1D1530", "#6A3FA0", "#8A6400"], ["Sticky note", "#FFFFFF", "#1E1A2B", "#FFD84D", "#6A3FA0"], ["Whiteboard marker", "#F4F9FB", "#0F222B", "#17607A", "#8A6400"]],
};

const DARK: Record<string, [Seed, Seed]> = {
  devtools: [["City at night", "#0E1024", "#ECEDFB", "#9BA2FF", "#FFB454"], ["Added lines", "#101916", "#E6F1EA", "#7CCB98", "#FF9A8A"]],
  "ai-assistant": [["Desk lamp", "#15131C", "#F1ECE4", "#F0B35B", "#9AA9EC"], ["Blue hour", "#101729", "#E9EDF8", "#A9BBFF", "#EFA48A"]],
  fitness: [["Ember and chalk", "#17110E", "#F7F1EA", "#FF7A3D", "#E5D3B0"], ["Cast iron", "#17181B", "#F2F3F5", "#FF6A5E", "#C9CDD4"]],
  restaurant: [["Oven mouth", "#17110E", "#F6EBDF", "#F08A4B", "#C9B27C"], ["Olive branch", "#16180F", "#F1F0E2", "#C3C67A", "#E98B63"]],
  studio: [["Coral proof", "#121215", "#F3F2EF", "#FF6B54", "#8B9EFF"], ["Cobalt proof", "#0E1125", "#EEF0FF", "#8FA2FF", "#FF8A74"]],
  security: [["Status light", "#0D161A", "#E4F0F1", "#63D3C5", "#FFC24B"], ["Hazard tape", "#16161B", "#F0F0F4", "#FFC24B", "#8FC0FF"]],
  podcast: [["Tungsten", "#1A1011", "#F6EAE4", "#F0A24E", "#E58290"], ["Studio curtain", "#1B1315", "#F3E9E6", "#F08C95", "#DDBB6A"]],
};

function mix(a: string, b: string, share: number): string {
  const [one, two] = [parseHex(a)!, parseHex(b)!];
  const at = (x: number, y: number) => Math.round(x + (y - x) * share);
  return toHex({ r: at(one.r, two.r), g: at(one.g, two.g), b: at(one.b, two.b) });
}

function expand([name, page, ink, accent, second]: Seed, scheme: "light" | "dark"): Pick<PageStyle, "scheme" | "roles" | "paletteName"> {
  const surface = mix(page, ink, scheme === "light" ? 0.045 : 0.07);
  // The quietest text that still reads on the tinted surface as well as on the page.
  let share = 0.42;
  while (share > 0 && contrastRatio(mix(ink, page, share), surface) < 4.9) share -= 0.02;
  const dark = scheme === "light" ? ink : page;
  return {
    scheme,
    paletteName: name,
    roles: {
      background: page,
      surface,
      border: mix(page, ink, scheme === "light" ? 0.16 : 0.2),
      text: ink,
      textMuted: mix(ink, page, share),
      accent,
      accentText: contrastRatio("#FFFFFF", accent) >= 4.5 ? "#FFFFFF" : dark,
      secondary: second,
    },
  };
}

/** A pack's hand-picked colours. `pick` 0 is the closest to its photograph. */
export function packPalette(pack: string, scheme: "light" | "dark", pick: number) {
  const seeds = scheme === "dark" ? DARK[pack] : undefined;
  const own: Seed[] = seeds ?? LIGHT[pack];
  return expand(own[pick % own.length], seeds ? "dark" : "light");
}
