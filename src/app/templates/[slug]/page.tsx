import { notFound, permanentRedirect } from "next/navigation";
import { parseTemplateSlug } from "@/lib/templates/catalog";

export default async function OldTemplate({ params }: { params: Promise<{slug: string}> }) {
  if (!parseTemplateSlug((await params).slug)) notFound();
  // Permanent, so search engines stop coming back for pages that are gone for good.
  permanentRedirect("/templates");
}
