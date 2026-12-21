import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { StudioNewButton } from "@/components/studio-new";
import { RemixForm } from "@/components/remix-form";
import { requireUser } from "@/lib/auth/server";
import { formatDateTime } from "@/lib/format";
import { isAdmin } from "@/lib/leads";
import { projectLimit } from "@/lib/projects/service";
import { metadataFor, PAGE_SEO } from "@/lib/seo";
import { getStore } from "@/lib/store";
import { KIND_LABELS } from "@/lib/templates/catalog";
import { LIBRARY_SIZE } from "@/lib/templates/library";
import { PAGE_KINDS } from "@/lib/templates/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = metadataFor(PAGE_SEO.studio);

export default async function StudioHome() {
  const user = await requireUser("/studio");
  const projects = await getStore().listProjects(user.id);

  return (
    <>
      <SiteNav variant="minimal" />
      <main id="main-content" tabIndex={-1} className="container-page py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Studio</p>
            <h1 className="mt-2 font-heading text-3xl tracking-tight">Your pages</h1>
            <p className="mt-1 max-w-xl text-sm text-muted">
              Edit here while your agent edits the same page over MCP. Every change shows up on both sides.{" "}
              {projects.length} of {projectLimit(isAdmin(user.email))} projects.
            </p>
          </div>
          <Link href="/studio/qa" className="btn-ghost">QA sandbox preview</Link>
          <Link href="/templates" className="btn-ghost !min-h-0 !py-2.5">
            Browse {LIBRARY_SIZE.toLocaleString("en-US")} templates
          </Link>
        </div>

        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          <section className="card p-5" aria-labelledby="remix-heading">
            <h2 id="remix-heading" className="font-heading text-xl tracking-tight">
              Remix a site, or borrow a look
            </h2>
            <p className="mt-1 text-sm text-muted">
              Paste your page, or describe your business. Name a site you like, say apple.com, and Tact rebuilds yours in
              that style with your own words.
            </p>
            <div className="mt-4">
              <RemixForm />
            </div>
          </section>
          <section className="card p-5" aria-labelledby="blank-heading">
            <h2 id="blank-heading" className="font-heading text-xl tracking-tight">
              Start blank
            </h2>
            <p className="mt-1 text-sm text-muted">Pick a page type; you can switch it later.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {PAGE_KINDS.slice(0, 8).map((kind) => (
                <StudioNewButton key={kind} kind={kind} label={KIND_LABELS[kind]} returnTo="/studio" className="btn-ghost !min-h-0 !px-3 !py-2 text-xs" />
              ))}
            </div>
          </section>
        </div>

        <section className="mt-10" aria-labelledby="projects-heading">
          <h2 id="projects-heading" className="font-heading text-xl tracking-tight">
            Projects
          </h2>
          {projects.length === 0 ? (
            <p className="mt-3 text-sm text-muted">
              No projects yet. Start from a <Link href="/templates" className="text-ink link-underline">template</Link>, remix a
              site, or ask your agent to call create_project.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-line/30 rounded-card border border-line/40">
              {projects.map((project) => (
                <li key={project.id} className="grid items-center sm:grid-cols-[minmax(0,1fr)_auto]">
                  <Link href={`/studio/${project.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-surface/60">
                    <span className="text-sm text-ink">{project.name}</span>
                    <span className="font-mono text-[10.5px] uppercase tracking-wide text-muted">
                      v{project.version} · last edit by {project.updated_by === "agent" ? "your agent" : "you"} · {formatDateTime(project.updated_at)}
                    </span>
                  </Link>
                  <div className="flex flex-wrap items-center gap-2 p-2">
                    <Link href={`/studio/${project.id}/brief`} className="btn-ghost min-h-12 text-sm">Project brief</Link>
                    <Link href={`/studio/${project.id}/handoff`} className="btn-ghost min-h-12 text-sm">Copy for any chat</Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
