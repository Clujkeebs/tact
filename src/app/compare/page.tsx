import type { Metadata } from "next";
import { GuideIndex } from "@/components/guide-page";
import { metadataFor, PAGE_SEO } from "@/lib/seo";

export const metadata: Metadata = metadataFor(PAGE_SEO.compare, {
  keywords: ["Tact alternatives", "design MCP server", "component library", "AI website builder", "design rules file"],
});

export default function CompareIndexPage() {
  return (
    <GuideIndex
      kind="compare"
      eyebrow="Compare"
      title="When to choose Tact, and when to choose something else."
      intro="Category comparisons, not attacks. Each page says what the alternative is better at, where Tact fits, and how the two work together."
    />
  );
}
