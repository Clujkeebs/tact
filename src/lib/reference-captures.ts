import type { Reference } from "./design-references";

// Separate from the text license. Review the exact page and files again on recapture.
const approved = new Map([
  ["tact", { source: "https://www.tactmcp.com/", author: "Tact", cc: false }],
  ["tcg", { source: "https://tcgspeedshipper.com/", author: "TCG Speed Shipper", cc: false }],
  ["semver", { source: "https://semver.org/", author: "Tom Preston-Werner", cc: true }],
  ["choose", { source: "https://choosealicense.com/", author: "GitHub, Inc. and contributors", cc: true }],
]);

export function captureFor(site: Reference) {
  const grant = approved.get(site.slug);
  if (!grant || grant.source !== site.source || site.checked !== "2026-12-22" ||
      !("observed" in site) || site.evidence.assets !== "viewport-capture") return;
  return { ...grant, desktop: "/captures/" + site.slug + "-1300.webp", phone: "/captures/" + site.slug + "-390.webp" };
}
