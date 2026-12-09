import { CHANGE_LABELS, CHANGELOG } from "@/data/changelog";
import { absoluteUrl, SITE_NAME } from "@/lib/seo";

export const dynamic = "force-static";

function escape(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** RSS 2.0 feed of the changelog. */
export function GET() {
  const link = absoluteUrl("/changelog");
  const items = CHANGELOG.map((entry) => {
    const body = [
      `<p>${escape(entry.summary)}</p>`,
      "<ul>",
      ...entry.changes.map((change) => `<li><strong>${CHANGE_LABELS[change.kind]}:</strong> ${escape(change.text)}</li>`),
      "</ul>",
    ].join("");
    return [
      "<item>",
      `<title>${escape(entry.title)}</title>`,
      `<link>${link}#${entry.date}</link>`,
      `<guid isPermaLink="true">${link}#${entry.date}</guid>`,
      `<pubDate>${new Date(`${entry.date}T12:00:00Z`).toUTCString()}</pubDate>`,
      `<description>${escape(body)}</description>`,
      "</item>",
    ].join("");
  });
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "<channel>",
    `<title>${SITE_NAME} changelog</title>`,
    `<link>${link}</link>`,
    `<atom:link href="${absoluteUrl("/changelog.xml")}" rel="self" type="application/rss+xml" />`,
    "<description>Product changes to the Tact API, newest first.</description>",
    "<language>en</language>",
    ...items,
    "</channel>",
    "</rss>",
  ].join("\n");
  return new Response(xml, {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
