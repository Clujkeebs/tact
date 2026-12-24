import { demoFrame } from "./commerce-studies";
import { appScreens } from "./app-screens";
import type { Reference } from "./design-references";

// Separate from the text license. Review the exact page and files again on recapture.
type Permission = { date: string; source: string; author: string; license: "owner" | "3.0" | "4.0"; proof?: string };
const approved = new Map<string, Permission>([
  ["tact", { date: "2026-12-22", source: "https://www.tactmcp.com/", author: "Tact", license: "owner" }],
  ["tact-plans", { date: "2026-12-24", source: "https://www.tactmcp.com/pricing", author: "Tact", license: "owner" }],
  ["tact-prompts", { date: "2026-12-24", source: "https://www.tactmcp.com/prompts", author: "Tact", license: "owner" }],
  ["tcg", { date: "2026-12-22", source: "https://tcgspeedshipper.com/", author: "TCG Speed Shipper", license: "owner" }],
  ["tact-connect", { date: "2026-12-24", source: "https://www.tactmcp.com/go?client=codex", author: "Tact", license: "owner" }],
  ["tcg-address", { date: "2026-12-24", source: "https://tcgspeedshipper.com/tools/address-request-message.html", author: "TCG Speed Shipper", license: "owner" }],
  ["tact-color", { date: "2026-12-24", source: "https://www.tactmcp.com/color-palette-generator", author: "Tact", license: "owner" }],
  ["tcg-profit", { date: "2026-12-24", source: "https://tcgspeedshipper.com/tools/card-flip-profit-calculator.html", author: "TCG Speed Shipper", license: "owner" }],
  ["tact-login", { date: "2026-12-24", source: "https://www.tactmcp.com/login", author: "Tact", license: "owner" }],
  ["tcg-route", { date: "2026-12-24", source: "https://tcgspeedshipper.com/tools/pwe-or-tracked.html", author: "TCG Speed Shipper", license: "owner" }],
  ["tact-check", { date: "2026-12-24", source: "https://www.tactmcp.com/claude-md-checker", author: "Tact", license: "owner" }],
  ["tcg-join", { date: "2026-12-24", source: "https://tcgspeedshipper.com/partners.html", author: "TCG Speed Shipper", license: "owner" }],
  ["tact-audit", { date: "2026-12-24", source: "https://www.tactmcp.com/landing-page-audit", author: "Tact", license: "owner" }],
  ["semver", { date: "2026-12-22", source: "https://semver.org/", author: "Tom Preston-Werner", license: "3.0" }],
  ["choose", { date: "2026-12-22", source: "https://choosealicense.com/", author: "GitHub, Inc. and contributors", license: "3.0" }],
  ["commits", { date: "2026-12-22", source: "https://www.conventionalcommits.org/en/v1.0.0/", author: "Conventional Commits contributors", license: "3.0" }],
  ["comments", { date: "2026-12-22", source: "https://conventionalcomments.org/", author: "Conventional Comments contributors", license: "3.0" }],
  ["oss", { date: "2026-12-22", source: "https://opensource.guide/", author: "Open Source Guides authors", license: "4.0", proof: "https://github.com/github/opensource.guide/blob/main/notices.md" }],
]);

export function captureFor(site: Reference) {
  const grant = approved.get(site.slug);
  if (!grant || grant.source !== site.source || site.checked !== grant.date ||
      !("observed" in site) || site.rights==="public-demo" || site.evidence.assets !== "viewport-capture") return;
  return { ...grant, desktop: "/captures/" + site.slug + "-1300.webp", phone: "/captures/" + site.slug + "-390.webp" };
}

export function frameFor(site: Reference) {
  if (site.rights==="public-demo") return demoFrame(site);
  if (site.rights !== "licensed-screen") {
    const pair = captureFor(site);
    return pair && {...pair,width:1300,height:900,terms:undefined,compact:undefined,catalog:false};
  }
  const record = appScreens.find(s=>s.slug===site.slug);
  if (!record || record.source!==site.source || record.checked!==site.checked) return;
  const {width,height,license,proof,file,author,catalog} = record.evidence;
  const terms = "/app-screens/" + {
    "Apache-2.0":"apache-2.txt", "GPL-2.0-only":"gpl-2.txt", "GPL-2.0-or-later":"gpl-2.txt", "GPL-3.0-or-later":"gpl-3.txt",
    "CC BY 4.0":"cc-by.txt", "CC BY-SA 4.0":"cc-by-sa.txt",
  }[license];
  const compact=catalog?.compact && {...catalog.compact,path:"/app-screens/"+file+"-compact.png"};
  return {width,height,license,proof,author,terms,compact,catalog:!!catalog,source:record.source,date:record.checked,
    desktop:"/app-screens/"+file+(record.evidence.assets==="original-webp"?".webp":".png"),phone:undefined};
}

export function captureCredit(site: Reference) {
  const shot = frameFor(site);
  if (!shot) return;
  if (site.rights==="public-demo") return "Official Bootstrap demo · "+shot.date+" · The Bootstrap Authors · MIT and CC BY 3.0 · https://www.tactmcp.com/commerce/NOTICE.txt · https://www.tactmcp.com/references/"+site.slug+" · No payment or live purchase verified.";
  if (shot.catalog) return [
    "Official app screenshot · reviewed "+shot.date+" · capture date unknown",shot.author,shot.license,
    "https://www.tactmcp.com"+shot.desktop,
    ...(shot.compact?["Compact window (not a phone capture) https://www.tactmcp.com"+shot.compact.path]:[]),
    "https://www.tactmcp.com/app-screens/NOTICE.txt",
  ].join(" · ");
  if (shot.terms) return `Desktop screenshot only · ${shot.width}×${shot.height} pixels · ${shot.date} · ${shot.author} · ${shot.license} · ${shot.proof} · https://www.tactmcp.com${shot.desktop}`;
  const rights = shot.license === "owner" ? "Owner permission for Tact display" : "CC BY " + shot.license;
  return `Screenshots · ${shot.author} · ${shot.date} · ${rights}. Desktop 1300×900 https://www.tactmcp.com${shot.desktop} Phone 390×844 https://www.tactmcp.com${shot.phone}`;
}
