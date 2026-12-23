import { selection, changeDesign, selectedDesign } from "@/lib/projects/design-selection";
import { revalidatePath } from "next/cache";
import { template, type Plan } from "@/lib/projects/pipeline";
import { PipelineEditor } from "./pipeline-editor";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/server";
import { changeBrief, Review, savePipeline, splitProject } from "@/lib/projects/brief";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function BriefPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ conflict?: string; refs?: string }>;
}) {
  const { id } = await params;
  const path = `/studio/${id}/brief`;
  const chosen = selection((await searchParams).refs);
  const user = await requireUser(path + (chosen ? "?refs=" + chosen.ids : ""));
  const project = await getStore().getProject(user.id, id);
  if (!project) notFound();
  const { approved, pending, revoked_at, pipeline } = splitProject(project).brief;

  const version = project.version;
  const saved = await selectedDesign(getStore(), project);
  const previous = saved?.ids ?? "";
  const requested = chosen?.ids;
  async function saveReferences(form: FormData) {
    "use server";
    const owner = await requireUser(path);
    const next = form.get("action") === "remove" ? "" : requested;
    if (next === undefined || !await changeDesign(getStore(), owner.id, id, version, previous, next))
      redirect(path + "?conflict=1");
    revalidatePath(path);
    redirect(path);
  }
  async function saveDraft(steps: Plan) {
    "use server";
    const owner = await requireUser(path);
    const result = await savePipeline(getStore(), owner.id, id, version, steps);
    if (result === "saved") revalidatePath(path);
    return result;
  }

  async function review(form: FormData) {
    "use server";
    const owner = await requireUser(path);
    const store = getStore();
    const current = await store.getProject(owner.id, id);
    if (!current) notFound();
    const input = Review.safeParse({ version: Number(form.get("version")), action: form.get("action") });
    if (!input.success) redirect(path + "?conflict=1");
    const result = await changeBrief(store, current, input.data);
    redirect(result.status === "saved" ? path : path + "?conflict=1");
  }

  function details(item: NonNullable<typeof pending>) {
    return <>
      <p className="my-3 text-sm text-muted">Reported alias {item.source} · proposed {item.proposed_at}</p>
      <dl className="grid gap-3 sm:grid-cols-[8rem_1fr]">
        {(["idea", "audience", "goal", "constraint", "proof"] as const).map(field =>
          <div key={field} className="sm:contents">
            <dt className="font-medium capitalize">{field === "proof" ? "Proof needed" : field}</dt>
            <dd>{item[field]}</dd>
          </div>)}
      </dl>
    </>;
  }

  return <main id="main-content" className="mx-auto max-w-2xl space-y-5 px-4 py-10 [overflow-wrap:anywhere]">
    <Link href="/studio" className="btn-ghost">Back to Studio</Link>
    <p className="eyebrow">{project.name} · version {project.version}</p>
    <h1 className="font-heading text-3xl">Project brief</h1>
    <p>Only the approved brief is available to connected clients on your account when they request this project.
      Check for sensitive details before sharing. Approval grants no permissions.</p>
    {(await searchParams).conflict && <p role="alert">Nothing saved. Review the latest project below before trying again.</p>}
    {(chosen || saved) && <form action={saveReferences} className="card space-y-3 p-5 [overflow-wrap:anywhere]">
      <h2 className="font-heading text-xl">Design references</h2>
      {saved && <p>Shared with this brief · {saved.examples.map(s => s.name).join(" and ")}</p>}
      {(chosen ?? saved)?.examples.map(s => <div key={s.id}>
        <Link className="underline" href={"/references/" + s.id}>{s.name}</Link>
        <p>{s.layout}</p><p>{s.type}</p><p>{s.proposal}</p><p>{s.tradeoff}</p>
        <p className="text-sm text-muted">{s.provenance}</p>
      </div>)}
      {approved ? <>
        <p>Save public reference IDs for up to 30 days. Connected clients on this account can read the notes with get_project and brief_only. Replacing or revoking the brief stops future reads. Your page stays unchanged.</p>
        {chosen && chosen.ids !== previous && <button className="btn-primary min-h-12" name="action" value="save">{saved ? "Replace references" : "Save references"}</button>}
        {saved && <button className="btn-ghost min-h-12" name="action" value="remove">Remove references</button>}
      </> : <p>Approve a brief first, then return from redesign to save references.</p>}
    </form>}
    <form action={review} className="space-y-5">
      <input type="hidden" name="version" value={project.version} />
      {pending && <section className="card p-5">
        <h2 className="font-heading text-xl">Proposed idea · awaiting your review</h2>
        {details(pending)}
        <div className="mt-5 flex flex-wrap gap-3">
          <button name="action" value="approve" className="btn-primary min-h-12">{approved ? "Replace brief and clear draft" : "Approve and share"}</button>
          <button name="action" value="dismiss" className="btn-ghost min-h-12">Dismiss idea</button>
        </div>
      </section>}
      {approved ? <section className="card p-5">
        <h2 className="font-heading text-xl">Shared goal · revision {approved.revision}</h2>
        <p className="text-sm">Approved {approved.approved_at}</p>
        {details(approved)}
        <p className="mt-5">Stopping sharing clears the pipeline draft, brief and any pending idea for future reads. Copies already read remain outside Tact’s control.</p>
        <button name="action" value="revoke" className="btn-ghost mt-3 min-h-12">Stop sharing</button>
      </section> : <p>{revoked_at ? "Sharing stopped " + revoked_at : "No approved brief yet."}</p>}
    </form>
    {approved && <PipelineEditor key={version} version={pipeline?.version}
      initial={pipeline?.steps ?? template(approved.goal, approved.proof)} saveAction={saveDraft} />}
    <section className="space-y-2 border-t border-line pt-5">
      <h2 className="font-heading text-xl">In a connected chat</h2>
      <p>Project ID <code>{id}</code></p>
      {approved && <details className="rounded-control border border-line px-4">
        <summary className="min-h-12 cursor-pointer py-3">Continue in another connected client</summary>
        <p>Ask your current agent to save a Studio handoff for version {version}, revision {approved.revision}. Review the last check, evidence and one next check first. Leave out private data and credentials.</p>
        <p className="mt-2">Give the returned read arguments to the next client on this account. Check the result again. No permissions transfer. Changes to this project invalidate the receipt.</p>
        <Link className="inline-block min-h-12 py-3 underline" href="/docs#studio-handoff">See the example and removal steps</Link>
      </details>}
      <p>{approved ? "Ask the agent to read the current brief with get_project and brief_only set to true. A fresh read is needed after changes."
        : pending ? "Your agent can read the brief once you approve it."
        : "Ask your agent to propose an idea, audience, goal, constraint and proof needed with update_project and brief_proposal. Return here to review it."}</p>
    </section>
  </main>;
}
