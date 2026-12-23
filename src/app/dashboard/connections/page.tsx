import { TestRead } from "./test-read";
import { requireUser } from "@/lib/auth/server";
import { appUrl } from "@/lib/env";
import { broker } from "@/lib/portable/broker";
import { READ_IDS, READS } from "@/lib/portable/catalogue";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "GitHub connection", robots: { index: false } };

export default async function Connections({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const user = await requireUser("/dashboard/connections");
  const state = await broker(getStore(), user.id, appUrl()).status();
  const { result } = await searchParams;
  const labels: Record<string, string> = {
    disabled: "Disabled on this deployment", disconnected: "Ready to review",
    awaiting_verification: "Waiting for GitHub", expired: "Authorization expired",
    authorized_locally: "Authorized in Tact",
  };
  const active = state.status === "authorized_locally";
  const field = "mt-1 min-h-12 w-full rounded-control border border-line/60 bg-elevated px-3";
  // Shown in UTC so the page reads the same wherever it is rendered. The exact time stays in the time element.
  const expires = "expires" in state ? new Date(state.expires).toISOString() : "";
  const expiresShown = expires.slice(0, 16).replace("T", " ") + " UTC";
  return <main className="mx-auto max-w-4xl px-5 py-10" id="main-content">
    <a href="/dashboard" className="link-underline">Back to dashboard</a>
    <p className="eyebrow mt-7">Workspace · Preview</p>
    <h1 className="mt-1 font-heading text-3xl">Connections</h1>
    <p className="mt-3">Read public facts about one GitHub repository and branch: the head commit and any extra reads you allow. Host plugins and sign-ins stay in their original app.</p>
    <div className="mt-7 grid items-start gap-5 md:grid-cols-[14rem_minmax(0,1fr)]">
    <aside className="grid gap-3">
      <p className="eyebrow">Supported app</p>
      <a className="btn-ghost justify-start" href="#github" aria-current="location">GitHub · Public branch</a>
      <a className="link-underline py-2 text-sm" href="/docs#connections">How access works</a>
    </aside>
    <section id="github" className="card grid min-w-0 gap-4 p-5 sm:p-7">
      <p className="eyebrow">GitHub · Read only</p>
      <h2 className="font-heading text-xl">{labels[state.status]}</h2>
      {!state.saved && result === "local_only" && <p role="alert">Tact access removed. Check GitHub settings to revoke provider access.</p>}
      {["invalid", "failed"].includes(result ?? "") && <p role="alert">Could not verify the request. Check the public branch and signed-in account. Remove any pending link before retrying.</p>}
      <dl className="grid gap-3 border-y border-line/40 py-4 text-sm leading-relaxed">
        <div><dt className="font-medium">What clients can request</dt><dd className="text-muted">The reads you allow on one public repository and branch, for 24 hours. No file contents, private repositories or writes.</dd></div>
        <div><dt className="font-medium">Who can use it</dt><dd className="text-muted">Clients signed into this Tact account that support the setup tool. Full and lean MCP were tested with a simulated provider. Live app compatibility is unverified.</dd></div>
      </dl>
      <details className="text-sm leading-relaxed">
        <summary className="min-h-11 cursor-pointer py-3">My app doesn’t support MCP</summary>
        <p>That app cannot use this connection. Check the branch here in your browser or <a href="/docs#oauth" className="link-underline">set up a compatible client</a>. For a manual page review, <a className="link-underline" href="/docs#chat-handoff">copy a selected outline</a> instead.</p>
      </details>
      {state.status === "awaiting_verification" && <p>Return to this browser profile and Tact account within ten minutes. A new tab is fine. If the window closed, remove the pending link and start again.</p>}
      {state.status === "expired" && <p>Remove the expired link before choosing a new branch.</p>}
      {!state.configured && <p>No new connections or reads are available.</p>}
      {"repo" in state && <dl className="grid gap-3 text-sm leading-relaxed">
        <div><dt className="font-medium">{active ? "Connected" : "Selected"}</dt><dd className="break-all font-mono">{state.repo} · {state.branch}</dd></div>
        <div><dt className="font-medium">Allowed reads</dt><dd className="text-muted"><ul className="list-disc pl-5">
          {state.reads.map(id => <li key={id}>{READS[id].label}</li>)}
        </ul></dd></div>
        {active && <div><dt className="font-medium">Expires</dt><dd className="font-mono"><time dateTime={expires}>{expiresShown}</time></dd></div>}
      </dl>}
      {state.last && <p>Last event · {state.last.event.replaceAll("_", " ")} · {state.last.at}</p>}
      {active && <TestRead />}
      {state.saved && <p className="text-sm text-muted">Removing access stops new Tact requests. To revoke GitHub’s own grant, use your GitHub settings. To change the allowed reads, remove access and connect again.</p>}
      {state.saved ? <form action="/api/connections/github" method="post">
        <button className="btn-ghost" name="revoke" value="yes">Remove Tact access</button>
      </form> : state.configured && <form className="grid gap-4" action="/api/connections/github" method="post">
        <label>Public owner/repository<input name="repo" className={field} maxLength={140} required /></label>
        <label>Branch (simple names only)<input name="branch" className={field} maxLength={80} required /></label>
        <fieldset className="grid gap-3">
          <legend className="mb-2 font-medium">Reads to allow</legend>
          <label><input type="checkbox" name="consent" value="public_head" required /> <span className="font-medium">{READS.public_head.label} (required).</span> {READS.public_head.consent}</label>
          {READ_IDS.filter(id => id !== "public_head").map(id => <label key={id}>
            <input type="checkbox" name="reads" value={id} /> <span className="font-medium">{READS[id].label}.</span> {READS[id].consent}
          </label>)}
          <p className="text-sm text-muted">Titles, names and descriptions are written by GitHub users. Clients receive them marked as untrusted text.</p>
        </fieldset>
        <p>Return in the same browser profile, even if approval opens another app. Continue only with your own account and public read access. Cancel if asked for extra permissions. Revoke provider access in GitHub settings.</p>
        <button className="btn-primary">Continue to GitHub via Composio</button>
      </form>}
    </section>
    </div>
  </main>;
}
