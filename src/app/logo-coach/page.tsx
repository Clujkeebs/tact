import type { Metadata } from "next";
import { SeoLanding } from "@/components/seo-landing";
import { getSeoPage } from "@/content/seo-pages";
import { metadataFor } from "@/lib/seo";

const page = getSeoPage("logo-coach")!;

export const metadata: Metadata = metadataFor(
  { path: `/${page.slug}`, title: page.title, description: page.description },
  { keywords: page.keywords },
);

export default function LogoCoachPage() {
  return <SeoLanding page={page} />;
}
