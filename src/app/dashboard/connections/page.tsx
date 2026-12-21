import { requireUser } from "@/lib/auth/server";
import { appUrl } from "@/lib/env";
import { broker } from "@/lib/portable/broker";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "GitHub connection", robots: { index: false } };

export default async function Connections({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const user = await requireUser("/dashboard/connections");
  const state = await broker(getStore(), user.id, appUrl()).status();
  const { result } = await searchParams;
  return <main className="mx-auto max-w-xl px-5 py-12" id="main-content">
    <a href="/dashboard" className="link-underline">Back to dashboard</a>
    <h1 className="mt-6 font-heading text-3xl">GitHub branch check</h1>
    <p className="mt-3">Read the current commit ID on one public branch. Host plugins and sign-ins stay in their original app.</p>
    <section className="card mt-6 grid gap-4 p-5">
      <h2 className="font-heading text-xl">{state.configured ? state.status.replaceAll("_", " ") : "Disabled on this deployment"}</h2>
      {result === "local_only" && <p role="alert">Tact access removed. Check GitHub settings to revoke provider access.</p>}
      {["invalid", "failed"].includes(result ?? "") && <p role="alert">Could not verify the request. Check the public branch and signed-in account. Remove any pending link before retrying.</p>}
      {!state.configured && <p>No new connections or reads are available.</p>}
      {"repo" in state && <p className="break-all">{state.repo} · {state.branch} · Expires {new Date(state.expires).toISOString()}</p>}
      {state.last && <p>Last event · {state.last.event.replaceAll("_", " ")} · {state.last.at}</p>}
      {state.saved ? <form action="/api/connections/github" method="post">
        <button className="btn-ghost" name="revoke" value="yes">Remove Tact access</button>
      </form> : state.configured && <form className="grid gap-4" action="/api/connections/github" method="post">
        <label>Public owner/repository<input name="repo" className="input w-full" maxLength={140} required /></label>
        <label>Branch (simple names only)<input name="branch" className="input w-full" maxLength={80} required /></label>
        <label><input type="checkbox" name="consent" value="public_head" required /> Allow every client signed into this Tact account to check this branch for 24 hours. Tact sends a pseudonymous account ID and the branch request to Composio, which handles GitHub authorization. Tact tests the read on return and keeps the selection and last event for up to a day.</label>
        <p>Continue only with your own account and public read access. Cancel if asked for extra permissions. Revoke provider access in GitHub settings.</p>
        <button className="btn-primary">Continue to GitHub via Composio</button>
      </form>}
    </section>
  </main>;
}
