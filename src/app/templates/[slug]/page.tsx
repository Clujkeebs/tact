import { notFound, redirect } from "next/navigation";
import { parseTemplateSlug } from "@/lib/templates/catalog";

export default async function OldTemplate({ params }: { params: Promise<{slug: string}> }) {
  if (!parseTemplateSlug((await params).slug)) notFound();
  redirect("/templates");
}
