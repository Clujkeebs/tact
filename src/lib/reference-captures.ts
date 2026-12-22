import type { Reference } from "./design-references";

// Separate from the text license. Review the exact page and files again on recapture.
type Permission = { date: string; source: string; author: string; license: "owner" | "3.0" | "4.0"; proof?: string };
const approved = new Map<string, Permission>([
  ["tact", { date: "2026-12-22", source: "https://www.tactmcp.com/", author: "Tact", license: "owner" }],
  ["tcg", { date: "2026-12-22", source: "https://tcgspeedshipper.com/", author: "TCG Speed Shipper", license: "owner" }],
  ["semver", { date: "2026-12-22", source: "https://semver.org/", author: "Tom Preston-Werner", license: "3.0" }],
  ["choose", { date: "2026-12-22", source: "https://choosealicense.com/", author: "GitHub, Inc. and contributors", license: "3.0" }],
  ["commits", { date: "2026-12-22", source: "https://www.conventionalcommits.org/en/v1.0.0/", author: "Conventional Commits contributors", license: "3.0" }],
  ["comments", { date: "2026-12-22", source: "https://conventionalcomments.org/", author: "Conventional Comments contributors", license: "3.0" }],
  ["oss", { date: "2026-12-22", source: "https://opensource.guide/", author: "Open Source Guides authors", license: "4.0", proof: "https://github.com/github/opensource.guide/blob/main/notices.md" }],
]);

export function captureFor(site: Reference) {
  const grant = approved.get(site.slug);
  if (!grant || grant.source !== site.source || site.checked !== grant.date ||
      !("observed" in site) || site.evidence.assets !== "viewport-capture") return;
  return { ...grant, desktop: "/captures/" + site.slug + "-1300.webp", phone: "/captures/" + site.slug + "-390.webp" };
}
