import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/server";
import { outline } from "@/lib/projects/review";
import { getStore } from "@/lib/store";
import { Review } from "./review";

export const dynamic = "force-dynamic";
export const metadata = { title: "One-task outline review", robots: { index: false } };

export default async function Handoff({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser("/studio");
  const project = await getStore().getProject(user.id, id);
  if (!project) notFound();
  return <main className="mx-auto max-w-3xl px-5 py-10" id="main-content">
    <Link className="link-underline" href="/studio">Back to Studio</Link>
    <h1 className="mt-6 font-heading text-3xl">Review a page in any chat</h1>
    <p className="mt-2 text-muted">Saved outline · version {project.version}. Only selected section labels and an opaque review ID leave this page when you copy. No project copy, names, permissions or files.</p>
    <Review project={id} {...outline(project)} />
  </main>;
}
