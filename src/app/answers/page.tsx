import type { Metadata } from "next";
import { GuideIndex } from "@/components/guide-page";
import { metadataFor, PAGE_SEO } from "@/lib/seo";

export const metadata: Metadata = metadataFor(PAGE_SEO.answers, {
  keywords: ["MCP server", "Claude Code", "Cursor", "design system", "landing page audit", "accessible contrast"],
});

export default function AnswersIndexPage() {
  return (
    <GuideIndex
      kind="answer"
      eyebrow="Answers"
      title="Direct answers about design, MCP and coding agents."
      intro="Each page answers one question in its first two sentences, then gives the steps, a short table and the follow-up questions. The advice applies whichever tools you use."
    />
  );
}
