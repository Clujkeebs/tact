import { projectView } from "@/lib/projects/service";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StudioEditor, type StudioProject } from "@/components/studio-editor";
import { requireUser } from "@/lib/auth/server";
import { appUrl } from "@/lib/env";
import { metadataFor, PAGE_SEO } from "@/lib/seo";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata: Metadata = metadataFor(PAGE_SEO.studio);

export default async function StudioProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/studio/${id}`);
  const project = await getStore().getProject(user.id, id);
  if (!project) notFound();

  return (
    <div className="min-h-screen">
      <header className="flex h-16 items-center justify-between gap-4 border-b border-line/40 px-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/studio" className="text-sm text-muted hover:text-ink">
            Back to Studio
          </Link>
          <h1 className="truncate font-heading text-lg tracking-tight">{project.name}</h1>
        </div>
        <span className="hidden font-mono text-[10.5px] uppercase tracking-wide text-muted sm:inline">live with your agent</span>
      </header>
      <main id="main-content" tabIndex={-1}>
        <StudioEditor
          initial={JSON.parse(JSON.stringify(projectView(project))) as StudioProject}
          mcpUrl={`${appUrl().replace(/\/$/, "")}/api/mcp`}
        />
      </main>
    </div>
  );
}
