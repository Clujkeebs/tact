import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GuideArticle } from "@/components/guide-page";
import { ANSWERS, getAnswer } from "@/content/answers";
import { guidePath } from "@/content/guides";
import { metadataFor, PAGE_SEO } from "@/lib/seo";

export const dynamicParams = false;

export function generateStaticParams() {
  return ANSWERS.map((page) => ({ slug: page.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const page = getAnswer((await params).slug);
  if (!page) return metadataFor(PAGE_SEO.answers, { title: "Answer not found", noindex: true });
  return metadataFor(PAGE_SEO.answers, {
    title: page.title,
    description: page.description,
    path: guidePath(page),
    type: "article",
    publishedTime: page.date,
    modifiedTime: page.updated,
    keywords: [page.tag, "coding agents", "MCP"],
  });
}

export default async function AnswerPage({ params }: { params: Promise<{ slug: string }> }) {
  const page = getAnswer((await params).slug);
  if (!page) notFound();
  return <GuideArticle page={page} />;
}
