"use client";
import { useState } from "react";
import { Result, fact, finding, packet } from "@/lib/projects/handoff";

const messages: Record<string, string> = {
  duplicate: "This version already has a review checkpoint. Nothing changed.",
  full: "Checkpoint storage is full. Review saved checkpoints before importing.",
  mismatch: "Wrong account or version. Reopen the project and check its current outline.",
  forbidden: "Sign in again to this account before saving.",
};

export function Review({ project, ticket, sections }: { project: string; ticket: string; sections: string[] }) {
  const [selected, select] = useState<string[]>([]);
  const [rule, setRule] = useState(false);
  const [raw, paste] = useState("");
  const [acceptFact, chooseFact] = useState(false);
  const [acceptFinding, chooseFinding] = useState(false);
  const [notice, notify] = useState("");
  const [copy, setCopy] = useState("");
  const [busy, setBusy] = useState(false);
  const chosen = sections.filter(s => selected.includes(s));
  const text = chosen.length ? packet(ticket, chosen, rule) : "";
  function parse() {
    if (!raw || raw.length > 1024) return;
    try {
      const r = Result.parse(JSON.parse(raw));
      if (r.ticket === ticket && chosen.includes(r.section) &&
          !(rule && chosen[0] === r.section && r.finding.startsWith("move"))) return r;
    } catch { return; }
  }
  const result = parse();
  function reset(value = "") {
    paste(value);
    chooseFact(false);
    chooseFinding(false);
    setCopy("");
    notify("");
  }
  async function save() {
    if (!result || busy || (!acceptFact && !acceptFinding)) return;
    setBusy(true);
    try {
      const response = await fetch("/api/handoff", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ project, result, acceptFact, acceptFinding }) });
      const { status } = await response.json();
      if (status === "saved") reset();
      notify(status === "saved" ? "Private checkpoint saved. Load " + ticket + " on this account within 30 days. No page edits." :
        messages[status] ?? "Could not confirm the save. Check your checkpoints before retrying.");
    } catch { notify("Save unconfirmed. Check your connection and saved checkpoints."); }
    finally { setBusy(false); }
  }
  return <>
    <fieldset className="card mt-6 grid gap-4 p-5 min-w-0" disabled={busy}>
      <h2 className="font-heading text-xl">1. Select the source</h2>
      <p className="text-sm">Pick the sections you want reviewed. Leave anything sensitive unchecked. On another device, reopen this project version and select the same sections.</p>
      <div className="flex flex-wrap gap-2">{sections.map(s =>
        <label className="btn-ghost gap-2" key={s}><input type="checkbox" checked={selected.includes(s)}
          onChange={e => { select(e.target.checked ? [...selected, s] : selected.filter(x => x !== s)); reset(); }} />{s}</label>)}</div>
      <label className="py-2"><input type="checkbox" checked={rule} onChange={e => { setRule(e.target.checked); reset(); }} /> Keep the first selected section in place for this review only</label>
      {text && <textarea aria-label="Exact outgoing text" className="w-full rounded-control bg-elevated p-3 text-sm" readOnly rows={10} value={text} />}
      <button disabled={!text} className="btn-primary disabled:opacity-50" onClick={async () => {
        try { await navigator.clipboard.writeText(text); setCopy("Copied. Paste into a chat you trust. Return with just the JSON."); }
        catch { setCopy("Select and copy the preview manually."); }
      }}>Copy for any chat</button>
      <p role="status">{copy}</p>
    </fieldset>
    <fieldset disabled={busy} className="card mt-5 grid min-w-0 gap-4 p-5">
      <h2 className="font-heading text-xl">2. Review the reply</h2>
      <p className="text-sm">Paste only the structured reply, never a conversation or credentials. No chat app is connected. This review cannot verify completion or change a page.</p>
      <textarea rows={5} value={raw} aria-label="JSON reply" onChange={e => reset(e.target.value.slice(0, 1025))} className="w-full rounded-control bg-elevated p-3" />
      {raw && !result && <p role="alert">Check the selected section, rule and review ID. Use the exact JSON format, up to 1,024 characters.</p>}
      {result && <>
        <p>Choose what to keep in a new private checkpoint. One review per saved version while retained.</p>
        <label className="py-3"><input type="checkbox" checked={acceptFact} onChange={e => chooseFact(e.target.checked)} /> {fact(result)}</label>
        <label className="py-3"><input type="checkbox" checked={acceptFinding} onChange={e => chooseFinding(e.target.checked)} /> {finding(result)}</label>
        <button className="btn-primary disabled:opacity-50" disabled={!acceptFact && !acceptFinding} onClick={save}>Save selected items</button>
      </>}
      <p role="status" className="break-words">{notice}</p>
    </fieldset>
  </>;
}
