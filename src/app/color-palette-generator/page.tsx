import type { Metadata } from "next";
import { SeoLanding } from "@/components/seo-landing";
import { getSeoPage } from "@/content/seo-pages";
import { metadataFor } from "@/lib/seo";

const page = getSeoPage("color-palette-generator")!;

export const metadata: Metadata = metadataFor(
  { path: `/${page.slug}`, title: page.title, description: page.description },
  { keywords: page.keywords },
);

export default function ColorPaletteGeneratorPage() {
  return <SeoLanding page={page} />;
}
