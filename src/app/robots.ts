import type { MetadataRoute } from "next";
import { absoluteUrl, NAMED_CRAWLERS, ROBOTS_DISALLOW } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  const base = absoluteUrl("/").replace(/\/$/, "");
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ROBOTS_DISALLOW },
      { userAgent: NAMED_CRAWLERS, allow: "/", disallow: ROBOTS_DISALLOW },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
