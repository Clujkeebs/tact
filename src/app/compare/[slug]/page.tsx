import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GuideArticle } from "@/components/guide-page";
import { COMPARISONS, getComparison } from "@/content/comparisons";
import { guidePath } from "@/content/guides";
import { metadataFor, PAGE_SEO } from "@/lib/seo";

export const dynamicParams = false;

export function generateStaticParams() {
  return COMPARISONS.map((page) => ({ slug: page.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const page = getComparison((await params).slug);
  if (!page) return metadataFor(PAGE_SEO.compare, { title: "Comparison not found", noindex: true });
  return metadataFor(PAGE_SEO.compare, {
    title: page.title,
    description: page.description,
    path: guidePath(page),
    type: "article",
    publishedTime: page.date,
    modifiedTime: page.updated,
    keywords: [page.tag, "Tact alternatives", "coding agents"],
  });
}

export default async function ComparisonPage({ params }: { params: Promise<{ slug: string }> }) {
  const page = getComparison((await params).slug);
  if (!page) notFound();
  return <GuideArticle page={page} />;
}
